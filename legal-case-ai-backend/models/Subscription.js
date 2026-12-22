const mongoose = require("mongoose");

const subscriptionSchema = new mongoose.Schema({
  userId: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  email: {
    type: String,
    default: "",
  },
  plan: {
    type: String,
    enum: ["free", "pro", "firm"],
    default: "free",
  },
  status: {
    type: String,
    enum: ["active", "cancelled"],
    default: "active",
  },
  currentPeriodEnd: {
    type: Date,
    default: null,
  },
  cancelAtPeriodEnd: {
    type: Boolean,
    default: false,
  },
  razorpayOrderId: {
    type: String,
    default: "",
  },
  razorpayPaymentId: {
    type: String,
    default: "",
  },
  usage: {
    analyses: { type: Number, default: 0 },
    chats: { type: Number, default: 0 },
    periodStart: { type: Date, default: Date.now },
  },
});

module.exports = mongoose.model("Subscription", subscriptionSchema);
