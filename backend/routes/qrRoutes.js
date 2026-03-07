const express = require("express");
const { generateQR, verifyQR } = require("../controllers/qrController");

const router = express.Router();

// POST /qr/generate — Node generates QR payload with nonce
router.post("/generate", generateQR);

// POST /qr/verify — User submits signed nonce for presence proof
router.post("/verify", verifyQR);

module.exports = router;
