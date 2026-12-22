const express = require("express");
const router = express.Router();
const {
  listPlans,
  getSubscription,
  createCheckout,
  verifyCheckout,
  cancelPlan,
} = require("../controllers/billingController");

router.get("/plans", listPlans);
router.get("/subscription", getSubscription);
router.post("/order", createCheckout);
router.post("/verify", verifyCheckout);
router.post("/cancel", cancelPlan);

module.exports = router;
