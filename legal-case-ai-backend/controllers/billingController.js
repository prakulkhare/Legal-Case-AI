const {
  PLANS,
  usageSnapshot,
  createOrder,
  verifyPayment,
  cancelSubscription,
} = require("../services/billingService");

function sendError(res, error, fallback) {
  const status = error.statusCode || 500;
  res.status(status).json({ error: error.message || fallback });
}

const listPlans = (_req, res) => {
  res.json(Object.values(PLANS));
};

const getSubscription = async (req, res) => {
  try {
    const { userId, email } = req.query;
    if (!userId) return res.status(400).json({ error: "userId is required" });
    const snapshot = await usageSnapshot(userId, email || "");
    res.json(snapshot);
  } catch (error) {
    console.error("Error loading subscription:", error);
    sendError(res, error, "Failed to load subscription");
  }
};

const createCheckout = async (req, res) => {
  try {
    const { userId, planId, email } = req.body;
    if (!userId || !planId) {
      return res.status(400).json({ error: "userId and planId are required" });
    }
    const checkout = await createOrder(userId, planId, email || "");
    res.json(checkout);
  } catch (error) {
    console.error("Error creating checkout:", error);
    sendError(res, error, "Failed to start checkout");
  }
};

const verifyCheckout = async (req, res) => {
  try {
    const subscription = await verifyPayment(req.body || {});
    res.json({ message: "Plan activated", subscription });
  } catch (error) {
    console.error("Error verifying payment:", error);
    sendError(res, error, "Failed to verify payment");
  }
};

const cancelPlan = async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: "userId is required" });
    const subscription = await cancelSubscription(userId);
    res.json({
      message: "Plan will stay active until the current period ends, then return to Free.",
      subscription,
    });
  } catch (error) {
    console.error("Error cancelling plan:", error);
    sendError(res, error, "Failed to cancel plan");
  }
};

module.exports = {
  listPlans,
  getSubscription,
  createCheckout,
  verifyCheckout,
  cancelPlan,
};
