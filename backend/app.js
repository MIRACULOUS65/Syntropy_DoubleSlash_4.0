require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { getAllNodes, getNearbyNodes } = require("./controllers/nodeController");

const authRoutes = require("./routes/authRoutes");
const nodeRoutes = require("./routes/nodeRoutes");
const transactionRoutes = require("./routes/transactionRoutes");
const voucherRoutes = require("./routes/voucherRoutes");
const qrRoutes = require("./routes/qrRoutes");
const adminRoutes = require("./routes/adminRoutes");
const errorHandler = require("./middlewares/errorHandler");

const app = express();
const PORT = process.env.PORT || 5000;

// ─── Security Middleware ──────────────────────────────────────────────────────
app.use(helmet({
  crossOriginEmbedderPolicy: false,
}));

app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (like mobile apps) or any origin (for dev)
    callback(null, true);
  },
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
}));

// Rate limiting (generous for hackathon but still in place)
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500,
  message: { success: false, error: "Too many requests, please slow down" },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// ─── Body Parsing ─────────────────────────────────────────────────────────────
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// ─── Request Logging ─────────────────────────────────────────────────────────
if (process.env.NODE_ENV === "development") {
  app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
    next();
  });
}

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get("/health", (req, res) => {
  res.json({
    success: true,
    service: "SYNTROPY Backend",
    version: "1.0.0-v1",
    timestamp: new Date().toISOString(),
    status: "operational",
  });
});

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use("/auth", authRoutes);
app.use("/node", nodeRoutes);
app.use("/transaction", transactionRoutes);
app.use("/voucher", voucherRoutes);
app.use("/qr", qrRoutes);
app.use("/admin", adminRoutes);

// Top-level convenience routes (used by frontend)
app.get("/nodes/nearby", getNearbyNodes);
app.get("/nodes", getAllNodes);

// ─── API Documentation ────────────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({
    name: "SYNTROPY API",
    version: "1.0.0",
    tagline: "We keep money usable when systems fail.",
    endpoints: {
      nodes: {
        "POST /node/register": "Register a liquidity node",
        "POST /node/update-liquidity": "Update node liquidity",
        "GET /node/:id": "Get node by ID",
        "PUT /node/:id/verify": "Verify a node (admin)",
        "GET /nodes/nearby?lat=&lng=&radius=": "Get nearby nodes",
        "GET /nodes": "Get all active nodes",
      },
      transactions: {
        "POST /transaction/create": "Create escrow transaction",
        "POST /transaction/confirm": "Confirm by user or node",
        "POST /transaction/dispute": "Trigger dispute",
        "GET /transaction/:id": "Get transaction",
        "GET /transaction/user/:wallet": "Get user transactions",
      },
      vouchers: {
        "POST /voucher/create": "Create signed voucher",
        "GET /voucher/verify/:id": "Verify voucher",
        "POST /voucher/redeem": "Redeem voucher (node)",
      },
      qr: {
        "POST /qr/generate": "Node generates QR nonce",
        "POST /qr/verify": "Verify user presence via wallet signature",
      },
    },
  });
});

// ─── 404 Handler ──────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, error: `Route ${req.method} ${req.originalUrl} not found` });
});


// ─── Error Handler ────────────────────────────────────────────────────────────
app.use(errorHandler);

// ─── Start Server ─────────────────────────────────────────────────────────────
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log("\n");
  console.log("━".repeat(50));
  console.log("🔀 SYNTROPY Backend — Decentralized Liquidity Protocol");
  console.log("━".repeat(50));
  console.log(`🚀 Server running on http://0.0.0.0:${PORT} (LAN accessible)`);
  console.log(`📊 Environment: ${process.env.NODE_ENV || "development"}`);
  console.log(`📖 API Docs: http://localhost:${PORT}`);
  console.log("━".repeat(50));
});

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("SIGTERM received. Closing server...");
  server.close(() => process.exit(0));
});

process.on("SIGINT", () => {
  console.log("SIGINT received. Closing server...");
  server.close(() => process.exit(0));
});

module.exports = app;
