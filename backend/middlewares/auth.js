const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "syntropy_super_secret_jwt_key";

// ─── JWT Auth Middleware ──────────────────────────────────────────────────────
const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ success: false, error: "Authorization token required" });
  }
  const token = authHeader.split(" ")[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // { wallet_address, role, iat, exp }
    next();
  } catch {
    return res.status(401).json({ success: false, error: "Invalid or expired token" });
  }
};

// ─── Role Guard Middleware ────────────────────────────────────────────────────
// Usage: router.get("/route", authMiddleware, requireRole("node"), handler)
const requireRole = (role) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: "Not authenticated" });
  }
  if (req.user.role !== role) {
    return res.status(403).json({
      success: false,
      error: `Access denied. This endpoint requires role: ${role}. Your role: ${req.user.role}`,
    });
  }
  next();
};

// ─── Generate JWT ─────────────────────────────────────────────────────────────
const generateToken = (wallet_address, role = "user") => {
  return jwt.sign(
    { wallet_address: wallet_address.toLowerCase(), role },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES || "7d" }
  );
};

module.exports = { authMiddleware, requireRole, generateToken };
