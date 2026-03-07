const express = require("express");
const { createVoucher, verifyVoucher, redeemVoucher } = require("../controllers/voucherController");

const router = express.Router();

// POST /voucher/create — Create a signed voucher
router.post("/create", createVoucher);

// GET /voucher/verify/:id — Verify a voucher by ID
router.get("/verify/:id", verifyVoucher);

// POST /voucher/redeem — Redeem a voucher (node calls this)
router.post("/redeem", redeemVoucher);

module.exports = router;
