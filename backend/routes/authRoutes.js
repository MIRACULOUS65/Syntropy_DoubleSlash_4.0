const express = require("express");
const router = express.Router();
const { getNonce, verifySignature, getMe, logout, adminLogin } = require("../controllers/authController");
const { authMiddleware } = require("../middlewares/auth");

// Public — no auth needed
router.post("/nonce", getNonce);         // Step 1: get message to sign
router.post("/verify", verifySignature); // Step 2: submit signature → get JWT
router.post("/admin-login", adminLogin); // Admin email/password login

// Protected — JWT required
router.get("/me", authMiddleware, getMe);         // Get current session
router.post("/logout", authMiddleware, logout);   // Invalidate session

module.exports = router;
