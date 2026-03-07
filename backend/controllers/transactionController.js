const { query } = require("../config/database");
const { redisClient } = require("../config/redis");
const { randomUUID: uuidv4 } = require("crypto");
const axios = require("axios");

// ─── Create Transaction ───────────────────────────────────────────────────────
const createTransaction = async (req, res) => {
  const {
    user_wallet,
    node_id,
    amount,
    direction = "digital_to_cash",
    escrow_tx_hash,
    escrow_id,
  } = req.body;

  if (!user_wallet || !node_id || !amount) {
    return res.status(400).json({
      success: false,
      error: "user_wallet, node_id, and amount are required",
    });
  }

  if (!["digital_to_cash", "cash_to_digital"].includes(direction)) {
    return res.status(400).json({ success: false, error: "Invalid direction" });
  }

  try {
    // Verify node exists and is active
    const nodeResult = await query(
      "SELECT * FROM nodes WHERE id = $1 AND is_active = true",
      [node_id]
    );
    if (nodeResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Node not found or inactive" });
    }

    const node = nodeResult.rows[0];
    const feeAmount = (parseFloat(amount) * node.fee) / 100;

    const result = await query(
      `INSERT INTO transactions 
       (user_wallet, node_id, amount, fee_amount, direction, escrow_tx_hash, escrow_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        user_wallet.toLowerCase(),
        node_id,
        amount,
        feeAmount,
        direction,
        escrow_tx_hash || null,
        escrow_id || null,
      ]
    );

    const tx = result.rows[0];

    // Cache transaction state in Redis for fast lookups
    await redisClient.set(`tx:${tx.id}`, tx, 3600);

    // Check if we should call the routing engine to find best node (if not already selected)
    return res.status(201).json({
      success: true,
      message: "Transaction created",
      data: tx,
    });
  } catch (err) {
    console.error("createTransaction error:", err);
    return res.status(500).json({ success: false, error: "Failed to create transaction" });
  }
};

// ─── Confirm Transaction ─────────────────────────────────────────────────────
const confirmTransaction = async (req, res) => {
  const { transaction_id, confirmer_type, wallet_address } = req.body;
  // confirmer_type: "user" | "node"

  if (!transaction_id || !confirmer_type || !wallet_address) {
    return res.status(400).json({
      success: false,
      error: "transaction_id, confirmer_type, and wallet_address are required",
    });
  }

  if (!["user", "node"].includes(confirmer_type)) {
    return res.status(400).json({ success: false, error: "confirmer_type must be 'user' or 'node'" });
  }

  try {
    const txResult = await query(
      "SELECT t.*, n.wallet_address as node_wallet FROM transactions t JOIN nodes n ON t.node_id = n.id WHERE t.id = $1",
      [transaction_id]
    );

    if (txResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Transaction not found" });
    }

    const tx = txResult.rows[0];

    // Validate caller is a participant
    if (confirmer_type === "user" && tx.user_wallet !== wallet_address.toLowerCase()) {
      return res.status(403).json({ success: false, error: "Not authorized as user" });
    }
    if (confirmer_type === "node" && tx.node_wallet !== wallet_address.toLowerCase()) {
      return res.status(403).json({ success: false, error: "Not authorized as node" });
    }

    // Check expiry
    if (new Date() > new Date(tx.expires_at)) {
      await query("UPDATE transactions SET status = 'expired' WHERE id = $1", [transaction_id]);
      return res.status(410).json({ success: false, error: "Transaction expired" });
    }

    // Determine new status
    let newStatus = tx.status;
    if (confirmer_type === "user") {
      if (tx.status === "pending") newStatus = "user_confirmed";
      else if (tx.status === "node_confirmed") newStatus = "completed";
    } else if (confirmer_type === "node") {
      if (tx.status === "pending") newStatus = "node_confirmed";
      else if (tx.status === "user_confirmed") newStatus = "completed";
    }

    const updates = ["status = $1", "confirmed_at = NOW()"];
    const values = [newStatus, transaction_id];

    if (newStatus === "completed") {
      updates.push("completed_at = NOW()");
      // Update node liquidity
      await query(
        "UPDATE nodes SET liquidity = liquidity - $1, updated_at = NOW() WHERE id = $2",
        [tx.amount, tx.node_id]
      );
      // Update reputation (+5 for successful trade)
      await query(
        "UPDATE nodes SET reputation = LEAST(100, reputation + 5) WHERE id = $1",
        [tx.node_id]
      );
      // Log reputation
      await query(
        "INSERT INTO reputation_log (node_id, delta, reason, transaction_id) VALUES ($1, $2, $3, $4)",
        [tx.node_id, 5, "Successful transaction", transaction_id]
      );
    }

    const result = await query(
      `UPDATE transactions SET ${updates.join(", ")} WHERE id = $${values.length} RETURNING *`,
      values
    );

    // Update Redis cache
    await redisClient.set(`tx:${transaction_id}`, result.rows[0], 3600);

    return res.json({
      success: true,
      message: `Transaction ${newStatus}`,
      data: result.rows[0],
    });
  } catch (err) {
    console.error("confirmTransaction error:", err);
    return res.status(500).json({ success: false, error: "Failed to confirm transaction" });
  }
};

// ─── Trigger Dispute ─────────────────────────────────────────────────────────
const triggerDispute = async (req, res) => {
  const { transaction_id, wallet_address, reason } = req.body;

  if (!transaction_id || !wallet_address) {
    return res.status(400).json({ success: false, error: "transaction_id and wallet_address required" });
  }

  try {
    const txResult = await query(
      "SELECT t.*, n.wallet_address as node_wallet FROM transactions t JOIN nodes n ON t.node_id = n.id WHERE t.id = $1",
      [transaction_id]
    );

    if (txResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Transaction not found" });
    }

    const tx = txResult.rows[0];
    const isParticipant =
      tx.user_wallet === wallet_address.toLowerCase() ||
      tx.node_wallet === wallet_address.toLowerCase();

    if (!isParticipant) {
      return res.status(403).json({ success: false, error: "Not a transaction participant" });
    }

    if (["completed", "refunded", "disputed"].includes(tx.status)) {
      return res.status(409).json({ success: false, error: `Cannot dispute in status: ${tx.status}` });
    }

    await query(
      "UPDATE transactions SET status = 'disputed' WHERE id = $1",
      [transaction_id]
    );

    // Penalize node's reputation (-10 for dispute)
    await query(
      "UPDATE nodes SET reputation = GREATEST(-100, reputation - 10) WHERE id = $1",
      [tx.node_id]
    );
    await query(
      "INSERT INTO reputation_log (node_id, delta, reason, transaction_id) VALUES ($1, $2, $3, $4)",
      [tx.node_id, -10, reason || "Dispute raised", transaction_id]
    );

    return res.json({
      success: true,
      message: "Dispute triggered. Our team will review within 24 hours.",
      data: { transaction_id, status: "disputed" },
    });
  } catch (err) {
    console.error("triggerDispute error:", err);
    return res.status(500).json({ success: false, error: "Failed to trigger dispute" });
  }
};

// ─── Get Transaction ─────────────────────────────────────────────────────────
const getTransaction = async (req, res) => {
  const { id } = req.params;
  try {
    // Try Redis cache first
    const cached = await redisClient.get(`tx:${id}`);
    if (cached) {
      return res.json({ success: true, data: cached, source: "cache" });
    }

    const result = await query(
      `SELECT t.*, n.name as node_name, n.latitude, n.longitude, n.fee as node_fee
       FROM transactions t
       LEFT JOIN nodes n ON t.node_id = n.id
       WHERE t.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Transaction not found" });
    }

    return res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ success: false, error: "Failed to fetch transaction" });
  }
};

// ─── Get User Transactions ────────────────────────────────────────────────────
const getUserTransactions = async (req, res) => {
  const { wallet } = req.params;
  try {
    const result = await query(
      `SELECT t.*, n.name as node_name, n.latitude, n.longitude
       FROM transactions t
       LEFT JOIN nodes n ON t.node_id = n.id
       WHERE t.user_wallet = $1
       ORDER BY t.created_at DESC
       LIMIT 50`,
      [wallet.toLowerCase()]
    );
    return res.json({ success: true, data: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, error: "Failed to fetch transactions" });
  }
};

module.exports = {
  createTransaction,
  confirmTransaction,
  triggerDispute,
  getTransaction,
  getUserTransactions,
};
