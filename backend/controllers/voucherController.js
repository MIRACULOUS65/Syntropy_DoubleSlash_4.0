const crypto = require("crypto");
const uuidv4 = () => crypto.randomUUID();
const { redisClient } = require("../config/redis");
const { query } = require("../config/database");

// Voucher TTL: 2 hours
const VOUCHER_TTL = 7200;

// ─── Create Voucher ───────────────────────────────────────────────────────────
const createVoucher = async (req, res) => {
  const { transaction_id, node_id, amount, user_wallet } = req.body;

  if (!transaction_id || !node_id || !amount || !user_wallet) {
    return res.status(400).json({
      success: false,
      error: "transaction_id, node_id, amount, and user_wallet are required",
    });
  }

  try {
    // Verify transaction exists and is in valid state
    const txResult = await query(
      "SELECT * FROM transactions WHERE id = $1 AND user_wallet = $2",
      [transaction_id, user_wallet.toLowerCase()]
    );

    if (txResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Transaction not found" });
    }

    const tx = txResult.rows[0];
    if (!["pending", "user_confirmed"].includes(tx.status)) {
      return res.status(409).json({
        success: false,
        error: `Cannot create voucher for transaction in status: ${tx.status}`,
      });
    }

    const voucherId = `VOC-${uuidv4().slice(0, 8).toUpperCase()}`;
    const expiryTime = Date.now() + VOUCHER_TTL * 1000;

    // Create signature: HMAC of voucherId + transactionId + amount + expiry
    const sigPayload = `${voucherId}:${transaction_id}:${amount}:${expiryTime}`;
    const signature = crypto
      .createHmac("sha256", process.env.JWT_SECRET || "syntropy_secret")
      .update(sigPayload)
      .digest("hex");

    const voucher = {
      voucher_id: voucherId,
      transaction_id,
      node_id,
      amount: parseFloat(amount),
      user_wallet: user_wallet.toLowerCase(),
      expiry_time: expiryTime,
      signature,
      created_at: new Date().toISOString(),
      status: "active",
    };

    // Store in Redis with TTL
    await redisClient.set(`voucher:${voucherId}`, voucher, VOUCHER_TTL);

    // Update transaction with voucher ID
    await query(
      "UPDATE transactions SET voucher_id = $1 WHERE id = $2",
      [voucherId, transaction_id]
    );

    return res.status(201).json({
      success: true,
      message: "Voucher created",
      data: {
        voucher_id: voucherId,
        transaction_id,
        amount: parseFloat(amount),
        expiry_time: expiryTime,
        expiry_iso: new Date(expiryTime).toISOString(),
        signature,
        // QR-ready payload
        qr_payload: Buffer.from(JSON.stringify({ voucherId, signature, transactionId: transaction_id })).toString("base64"),
      },
    });
  } catch (err) {
    console.error("createVoucher error:", err);
    return res.status(500).json({ success: false, error: "Failed to create voucher" });
  }
};

// ─── Verify Voucher ───────────────────────────────────────────────────────────
const verifyVoucher = async (req, res) => {
  const { id } = req.params;

  if (!id) {
    return res.status(400).json({ success: false, error: "Voucher ID required" });
  }

  try {
    const voucher = await redisClient.get(`voucher:${id}`);

    if (!voucher) {
      return res.status(404).json({ success: false, error: "Voucher not found or expired" });
    }

    // Check expiry
    if (Date.now() > voucher.expiry_time) {
      await redisClient.del(`voucher:${id}`);
      return res.status(410).json({ success: false, error: "Voucher expired" });
    }

    // Verify signature
    const sigPayload = `${voucher.voucher_id}:${voucher.transaction_id}:${voucher.amount}:${voucher.expiry_time}`;
    const expectedSig = crypto
      .createHmac("sha256", process.env.JWT_SECRET || "syntropy_secret")
      .update(sigPayload)
      .digest("hex");

    if (expectedSig !== voucher.signature) {
      return res.status(400).json({ success: false, error: "Invalid voucher signature" });
    }

    if (voucher.status === "redeemed") {
      return res.status(409).json({ success: false, error: "Voucher already redeemed" });
    }

    return res.json({
      success: true,
      valid: true,
      data: {
        voucher_id: voucher.voucher_id,
        transaction_id: voucher.transaction_id,
        amount: voucher.amount,
        node_id: voucher.node_id,
        expiry_time: voucher.expiry_time,
        status: voucher.status,
      },
    });
  } catch (err) {
    console.error("verifyVoucher error:", err);
    return res.status(500).json({ success: false, error: "Failed to verify voucher" });
  }
};

// ─── Redeem Voucher ───────────────────────────────────────────────────────────
const redeemVoucher = async (req, res) => {
  const { voucher_id, node_wallet } = req.body;

  if (!voucher_id || !node_wallet) {
    return res.status(400).json({ success: false, error: "voucher_id and node_wallet required" });
  }

  try {
    const voucher = await redisClient.get(`voucher:${voucher_id}`);

    if (!voucher) {
      return res.status(404).json({ success: false, error: "Voucher not found or expired" });
    }

    if (Date.now() > voucher.expiry_time) {
      return res.status(410).json({ success: false, error: "Voucher expired" });
    }

    if (voucher.status === "redeemed") {
      return res.status(409).json({ success: false, error: "Already redeemed" });
    }

    // Verify node matches
    const nodeResult = await query(
      "SELECT * FROM nodes WHERE id = $1 AND wallet_address = $2",
      [voucher.node_id, node_wallet.toLowerCase()]
    );

    if (nodeResult.rows.length === 0) {
      return res.status(403).json({ success: false, error: "Node not authorized for this voucher" });
    }

    // Mark as redeemed
    voucher.status = "redeemed";
    voucher.redeemed_at = new Date().toISOString();
    await redisClient.set(`voucher:${voucher_id}`, voucher, VOUCHER_TTL);

    return res.json({
      success: true,
      message: "Voucher redeemed successfully",
      data: { voucher_id, transaction_id: voucher.transaction_id },
    });
  } catch (err) {
    console.error("redeemVoucher error:", err);
    return res.status(500).json({ success: false, error: "Failed to redeem voucher" });
  }
};

module.exports = { createVoucher, verifyVoucher, redeemVoucher };
