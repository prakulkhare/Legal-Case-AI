const PLANS = {
  free: {
    id: "free",
    name: "Free",
    priceInr: 0,
    analyses: 5,
    chats: 20,
    documents: 1,
    description: "Try case analysis and a single document.",
    features: [
      "5 case analyses per month",
      "20 document chat messages per month",
      "1 trained document",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    priceInr: 999,
    analyses: 100,
    chats: 500,
    documents: 25,
    description: "For practicing lawyers who work with their own files.",
    features: [
      "100 case analyses per month",
      "500 document chat messages per month",
      "25 trained documents",
      "RAG-grounded analysis",
    ],
  },
  firm: {
    id: "firm",
    name: "Firm",
    priceInr: 2499,
    analyses: null,
    chats: null,
    documents: null,
    description: "Unlimited usage for a small legal team.",
    features: [
      "Unlimited case analyses",
      "Unlimited document chat",
      "Unlimited trained documents",
      "Priority support",
    ],
  },
};

function getPlan(planId) {
  return PLANS[planId] || null;
}

module.exports = { PLANS, getPlan };
