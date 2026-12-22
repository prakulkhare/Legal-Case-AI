import React, { useEffect, useState } from "react";
import { useAuthState } from "react-firebase-hooks/auth";
import { auth } from "../firebaseConfig";
import { toast } from "react-toastify";
import { FaCheck, FaCreditCard } from "react-icons/fa";

const API_URL = "http://localhost:5000/api";

function loadRazorpay() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function usageLabel(used, limit) {
  if (limit == null) return `${used} / unlimited`;
  return `${used} / ${limit}`;
}

export default function Billing() {
  const [user, loading] = useAuthState(auth);
  const [plans, setPlans] = useState([]);
  const [subscription, setSubscription] = useState(null);
  const [busyPlan, setBusyPlan] = useState("");

  const load = async () => {
    if (!user) return;
    const [plansRes, subRes] = await Promise.all([
      fetch(`${API_URL}/billing/plans`),
      fetch(
        `${API_URL}/billing/subscription?userId=${user.uid}&email=${encodeURIComponent(
          user.email || ""
        )}`
      ),
    ]);
    if (plansRes.ok) setPlans(await plansRes.json());
    if (subRes.ok) setSubscription(await subRes.json());
  };

  useEffect(() => {
    load();
  }, [user]);

  const activate = async (payload) => {
    const res = await fetch(`${API_URL}/billing/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Payment could not be confirmed");
    setSubscription(data.subscription);
    toast.success(data.message || "Plan updated");
  };

  const choosePlan = async (plan) => {
    if (!user) return;
    setBusyPlan(plan.id);
    try {
      const res = await fetch(`${API_URL}/billing/order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.uid,
          planId: plan.id,
          email: user.email,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start checkout");

      if (data.mode === "free") {
        setSubscription(data.subscription);
        toast.success("You are on the Free plan");
        return;
      }

      if (data.mode === "demo") {
        const confirmed = window.confirm(
          `Razorpay keys are not set, so this is a demo checkout for ${plan.name} (₹${plan.priceInr}). Activate the plan without a real charge?`
        );
        if (!confirmed) return;
        await activate({
          userId: user.uid,
          planId: plan.id,
          email: user.email,
          demo: true,
        });
        return;
      }

      const ready = await loadRazorpay();
      if (!ready) throw new Error("Could not load Razorpay checkout");

      const checkout = new window.Razorpay({
        key: data.keyId,
        amount: data.order.amount,
        currency: data.order.currency,
        name: "Lawlytics",
        description: `${plan.name} plan`,
        order_id: data.order.id,
        prefill: { email: user.email || "" },
        theme: { color: "#2563eb" },
        handler: async (response) => {
          try {
            await activate({
              userId: user.uid,
              planId: plan.id,
              email: user.email,
              ...response,
            });
          } catch (error) {
            toast.error(error.message);
          }
        },
      });
      checkout.open();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyPlan("");
    }
  };

  const cancelPlan = async () => {
    if (!user) return;
    setBusyPlan("cancel");
    try {
      const res = await fetch(`${API_URL}/billing/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.uid }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not cancel");
      setSubscription(data.subscription);
      toast.info(data.message);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyPlan("");
    }
  };

  if (loading || !subscription) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-gray-500 dark:text-gray-400">
        <p>Loading billing...</p>
      </div>
    );
  }

  const currentId = subscription.plan?.id;

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-800 dark:text-gray-100 flex items-center gap-3">
          <FaCreditCard className="text-blue-600" />
          Billing
        </h1>
        <p className="text-gray-500 dark:text-gray-400 mt-1">
          Current plan: <span className="font-semibold">{subscription.plan.name}</span>
          {subscription.cancelAtPeriodEnd && subscription.currentPeriodEnd
            ? ` · ends ${new Date(subscription.currentPeriodEnd).toLocaleDateString()}`
            : ""}
        </p>
      </div>

      {!subscription.paymentsEnabled && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-800 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
          Razorpay keys are not configured. Paid plans use a demo checkout so you can test limits. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to the backend .env for live payments.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          ["Analyses", subscription.usage.analyses, subscription.limits.analyses],
          ["Chat messages", subscription.usage.chats, subscription.limits.chats],
          ["Documents", subscription.usage.documents, subscription.limits.documents],
        ].map(([label, used, limit]) => (
          <div
            key={label}
            className="bg-white dark:bg-gray-800 rounded-xl shadow p-4"
          >
            <p className="text-sm text-gray-500 dark:text-gray-400">{label} this period</p>
            <p className="text-2xl font-bold mt-1">{usageLabel(used, limit)}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {plans.map((plan) => {
          const current = plan.id === currentId;
          return (
            <div
              key={plan.id}
              className={`rounded-xl bg-white dark:bg-gray-800 shadow p-5 flex flex-col ${
                current ? "ring-2 ring-blue-600" : ""
              }`}
            >
              <h2 className="text-xl font-bold">{plan.name}</h2>
              <p className="text-3xl font-bold mt-2">
                ₹{plan.priceInr}
                <span className="text-sm font-normal text-gray-500"> / month</span>
              </p>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">{plan.description}</p>
              <ul className="mt-4 space-y-2 text-sm flex-1">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <FaCheck className="text-green-600 mt-1 flex-shrink-0" />
                    {feature}
                  </li>
                ))}
              </ul>
              <button
                onClick={() => choosePlan(plan)}
                disabled={current || busyPlan === plan.id}
                className="mt-5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white py-2 rounded-lg font-medium"
              >
                {current ? "Current plan" : busyPlan === plan.id ? "Working..." : plan.priceInr === 0 ? "Switch to Free" : "Subscribe"}
              </button>
            </div>
          );
        })}
      </div>

      {currentId !== "free" && !subscription.cancelAtPeriodEnd && (
        <button
          onClick={cancelPlan}
          disabled={busyPlan === "cancel"}
          className="text-sm text-red-600 hover:underline"
        >
          Cancel paid plan at period end
        </button>
      )}
    </div>
  );
}
