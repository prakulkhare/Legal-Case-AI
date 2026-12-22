const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/database");
const analyzeRoute = require("./routes/analyze");
const casesRoute = require("./routes/cases");
const profileRoute = require("./routes/profile");
const documentsRoute = require("./routes/documents");
const chatRoute = require("./routes/chat");
const trainRoute = require("./routes/train");
const billingRoute = require("./routes/billing");

// Connect to MongoDB
connectDB();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(bodyParser.json());

app.use(cors({
  origin: "http://localhost:3000", // allow frontend
  methods: ["GET", "POST", "PUT", "DELETE"]
}));

// Routes
app.get("/", (req, res) => {
  res.send("AI Case Analysis Backend Running 🚀");
});

app.use("/api/analyze", analyzeRoute);
app.use("/api/cases", casesRoute);
app.use("/api/profile", profileRoute);
app.use("/api/documents", documentsRoute);
app.use("/api/chat", chatRoute);
app.use("/api/train", trainRoute);
app.use("/api/billing", billingRoute);

// Start server
app.listen(PORT, () => {
  console.log(`✅ Server running on http://localhost:${PORT}`);
});
