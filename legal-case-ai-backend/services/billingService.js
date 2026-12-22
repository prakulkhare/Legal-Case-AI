const crypto = require("crypto");
const Razorpay = require("razorpay");
const Subscription = require("../models/Subscription");
const Document = require("../models/Document");
const { getPlan, PLANS } = require("./plans");

const PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

function razorpayClient() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    return null;
  }
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
}

function paymentsEnabled() {
  return Boolean(razorpayClient());
}

async function getOrCreateSubscription(userId, email = "") {
  let sub = await Subscription.findOne({ userId });
  if (!sub) {
    sub = await Subscription.create({
      userId,
      email,
      plan: "free",
      status: "active",
      usage: { analyses: 0, chats: 0, periodStart: new Date() },
    });
  }

  const now = Date.now();
  const periodStart = new Date(sub.usage.periodStart || sub.createdAt || now).getTime();
  let changed = false;

  if (now - periodStart >= PERIOD_MS) {
    sub.usage.analyses = 0;
    sub.usage.chats = 0;
    sub.usage.periodStart = new Date();
    changed = true;
  }

  if (
    sub.plan !== "free" &&
    sub.currentPeriodEnd &&
    new Date(sub.currentPeriodEnd).getTime() < now
  ) {
    sub.plan = "free";
    sub.status = "active";
    sub.cancelAtPeriodEnd = false;
    changed = true;
  }

  if (changed) await sub.save();
  return sub;
}

function limitFor(plan, action) {
  const limits = { analyses: plan.analyses, chats: plan.chats, documents: plan.documents };
  return limits[action];
}

async function usageSnapshot(userId, email = "") {
  const sub = await getOrCreateSubscription(userId, email);
  const plan = getPlan(sub.plan);
  const documents = await Document.countDocuments({ userId });

  return {
    plan,
    status: sub.status,
    currentPeriodEnd: sub.currentPeriodEnd,
    cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
    paymentsEnabled: paymentsEnabled(),
    usage: {
      analyses: sub.usage.analyses,
      chats: sub.usage.chats,
      documents,
    },
    limits: {
      analyses: plan.analyses,
      chats: plan.chats,
      documents: plan.documents,
    },
  };
}

async function assertCanUse(userId, action) {
  const sub = await getOrCreateSubscription(userId);
  const plan = getPlan(sub.plan);
  const limit = limitFor(plan, action);

  if (limit == null) return sub;

  let used = 0;
  if (action === "documents") {
    used = await Document.countDocuments({ userId });
  } else {
    used = sub.usage[action] || 0;
  }

  if (used >= limit) {
    const error = new Error(
      `${plan.name} plan limit reached for ${action} (${used}/${limit}). Upgrade on the Billing page.`
    );
    error.statusCode = 402;
    throw error;
  }

  return sub;
}

async function recordUsage(userId, action) {
  if (action !== "analyses" && action !== "chats") return;
  await Subscription.updateOne(
    { userId },
    { $inc: { [`usage.${action}`]: 1 } }
  );
}

async function activatePlan(userId, planId, payment = {}) {
  const plan = getPlan(planId);
  if (!plan) {
    const error = new Error("Unknown plan");
    error.statusCode = 400;
    throw error;
  }

  const sub = await getOrCreateSubscription(userId, payment.email || "");
  sub.plan = plan.id;
  sub.status = "active";
  sub.cancelAtPeriodEnd = false;
  sub.email = payment.email || sub.email;
  sub.razorpayOrderId = payment.orderId || sub.razorpayOrderId;
  sub.razorpayPaymentId = payment.paymentId || "";
  sub.currentPeriodEnd =
    plan.priceInr === 0 ? null : new Date(Date.now() + PERIOD_MS);
  await sub.save();
  return usageSnapshot(userId, sub.email);
}

async function createOrder(userId, planId, email = "") {
  const plan = getPlan(planId);
  if (!plan) {
    const error = new Error("Unknown plan");
    error.statusCode = 400;
    throw error;
  }

  await getOrCreateSubscription(userId, email);

  if (plan.priceInr === 0) {
    const subscription = await activatePlan(userId, "free", { email });
    return { mode: "free", plan, subscription };
  }

  const client = razorpayClient();
  if (!client) {
    return { mode: "demo", plan, amount: plan.priceInr * 100, currency: "INR" };
  }

  const order = await client.orders.create({
    amount: plan.priceInr * 100,
    currency: "INR",
    receipt: `law_${userId.slice(0, 8)}_${Date.now()}`,
    notes: { userId, planId },
  });

  return {
    mode: "razorpay",
    plan,
    keyId: process.env.RAZORPAY_KEY_ID,
    order: { id: order.id, amount: order.amount, currency: order.currency },
  };
}

async function verifyPayment({
  userId,
  planId,
  email,
  demo,
  razorpay_order_id,
  razorpay_payment_id,
  razorpay_signature,
}) {
  const plan = getPlan(planId);
  if (!plan || plan.priceInr === 0) {
    const error = new Error("Choose a paid plan to checkout");
    error.statusCode = 400;
    throw error;
  }

  if (!paymentsEnabled()) {
    if (!demo) {
      const error = new Error("Razorpay is not configured");
      error.statusCode = 400;
      throw error;
    }
    return activatePlan(userId, planId, { email, orderId: "demo", paymentId: "demo" });
  }

  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");

  if (expected !== razorpay_signature) {
    const error = new Error("Payment signature did not match");
    error.statusCode = 400;
    throw error;
  }

  return activatePlan(userId, planId, {
    email,
    orderId: razorpay_order_id,
    paymentId: razorpay_payment_id,
  });
}

async function cancelSubscription(userId) {
  const sub = await getOrCreateSubscription(userId);
  if (sub.plan === "free") return usageSnapshot(userId);
  sub.cancelAtPeriodEnd = true;
  sub.status = "cancelled";
  await sub.save();
  return usageSnapshot(userId);
}

module.exports = {
  PLANS,
  paymentsEnabled,
  usageSnapshot,
  assertCanUse,
  recordUsage,
  createOrder,
  verifyPayment,
  cancelSubscription,
};
