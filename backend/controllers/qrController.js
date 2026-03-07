const crypto = require("crypto");
const { ethers } = require("ethers");
const { redisClient } = require("../config/redis");
const { query } = require("../config/database");

const QR_NONCE_TTL = 600; // 10 minutes

// ─── On-chain Setup: Backend calls recordPresence() as contract owner ─────────
const ESCROW_ADDRESS = process.env.ESCROW_ADDRESS || "0xE9F565A92aeA4043EeB3fe9Cd1531C59E9c0b1e3";
const ESCROW_ABI = [
  "function recordPresence(bytes32 _escrowId, bytes32 _nonce) external",
];

function getEscrowWriter() {
  const rpcUrl = process.env.POLYGON_RPC_URL;
  const privateKey = process.env.PRIVATE_KEY;
  if (!rpcUrl || !privateKey) return null;

  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const wallet = new ethers.Wallet(privateKey, provider);
  return new ethers.Contract(ESCROW_ADDRESS, ESCROW_ABI, wallet);
}

// ─── Generate QR Payload (Node calls this) ────────────────────────────────────
const generateQR = async (req, res) => {
  const { node_id, transaction_id } = req.body;

  if (!node_id || !transaction_id) {
    return res.status(400).json({ success: false, error: "node_id and transaction_id required" });
  }

  try {
    // Verify node exists
    const nodeResult = await query("SELECT * FROM nodes WHERE id = $1", [node_id]);
    if (nodeResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Node not found" });
    }

    // Verify transaction exists and is pending
    const txResult = await query(
      "SELECT * FROM transactions WHERE id = $1 AND node_id = $2",
      [transaction_id, node_id]
    );
    if (txResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Transaction not found for this node" });
    }

    const tx = txResult.rows[0];
    if (!["pending", "user_confirmed"].includes(tx.status)) {
      return res.status(409).json({
        success: false,
        error: `Transaction not in verifiable state: ${tx.status}`,
      });
    }

    // Generate nonce
    const nonce = crypto.randomBytes(32).toString("hex");
    const timestamp = Date.now();
    const expiresAt = timestamp + QR_NONCE_TTL * 1000;

    // Sign nonce with backend key (proof that server generated it)
    const serverSignature = crypto
      .createHmac("sha256", process.env.JWT_SECRET || "syntropy_secret")
      .update(`${nonce}:${node_id}:${transaction_id}:${timestamp}`)
      .digest("hex");

    const qrData = {
      nonce,
      node_id,
      transaction_id,
      timestamp,
      expires_at: expiresAt,
      server_signature: serverSignature,
    };

    // Store nonce in Redis (to validate later)
    await redisClient.setString(`qrnonce:${nonce}`, JSON.stringify(qrData), QR_NONCE_TTL);

    // Also store in DB for audit
    await query(
      `INSERT INTO qr_nonces (nonce, node_id, transaction_id, expires_at)
       VALUES ($1, $2, $3, to_timestamp($4 / 1000.0))
       ON CONFLICT (nonce) DO NOTHING`,
      [nonce, node_id, transaction_id, expiresAt]
    );

    // QR payload is base64-encoded JSON that the user's app will scan
    const qrPayload = Buffer.from(JSON.stringify({
      n: nonce,
      nd: node_id,
      tx: transaction_id,
      ts: timestamp,
      sig: serverSignature,
    })).toString("base64");

    return res.status(201).json({
      success: true,
      data: {
        nonce,
        qr_payload: qrPayload,
        expires_at: expiresAt,
        expires_in_seconds: QR_NONCE_TTL,
      },
    });
  } catch (err) {
    console.error("generateQR error:", err);
    return res.status(500).json({ success: false, error: "Failed to generate QR" });
  }
};

// ─── Verify QR Presence (User scans and submits signed nonce) ─────────────────
const verifyQR = async (req, res) => {
  const { nonce, user_wallet, user_signature, transaction_id } = req.body;

  if (!nonce || !user_wallet || !user_signature || !transaction_id) {
    return res.status(400).json({
      success: false,
      error: "nonce, user_wallet, user_signature, and transaction_id are required",
    });
  }

  try {
    // Get nonce from Redis
    const nonceDataStr = await redisClient.getString(`qrnonce:${nonce}`);
    if (!nonceDataStr) {
      return res.status(410).json({ success: false, error: "QR code expired or invalid" });
    }

    const nonceData = JSON.parse(nonceDataStr);

    // Check expiry
    if (Date.now() > nonceData.expires_at) {
      await redisClient.del(`qrnonce:${nonce}`);
      return res.status(410).json({ success: false, error: "QR code expired" });
    }

    // Verify transaction matches
    if (nonceData.transaction_id !== transaction_id) {
      return res.status(400).json({ success: false, error: "QR/transaction mismatch" });
    }

    // Verify server signature integrity
    const expectedServerSig = crypto
      .createHmac("sha256", process.env.JWT_SECRET || "syntropy_secret")
      .update(`${nonce}:${nonceData.node_id}:${transaction_id}:${nonceData.timestamp}`)
      .digest("hex");

    if (expectedServerSig !== nonceData.server_signature) {
      return res.status(400).json({ success: false, error: "QR payload tampered" });
    }

    // Verify user's wallet signature on the nonce
    // The user's wallet should sign: keccak256("\x19Ethereum Signed Message:\n" + nonce)
    try {
      const recoveredAddress = ethers.verifyMessage(nonce, user_signature);
      if (recoveredAddress.toLowerCase() !== user_wallet.toLowerCase()) {
        return res.status(401).json({ success: false, error: "Invalid wallet signature" });
      }
    } catch (sigErr) {
      return res.status(400).json({ success: false, error: "Could not verify signature" });
    }

    // Check nonce hasn't been used already in DB
    const nonceCheck = await query(
      "SELECT is_used FROM qr_nonces WHERE nonce = $1",
      [nonce]
    );
    if (nonceCheck.rows.length > 0 && nonceCheck.rows[0].is_used) {
      return res.status(409).json({ success: false, error: "Nonce already used" });
    }

    // Mark nonce as used (prevents replay)
    await query("UPDATE qr_nonces SET is_used = true WHERE nonce = $1", [nonce]);
    await redisClient.del(`qrnonce:${nonce}`);

    // Update transaction with presence verification
    await query(
      "UPDATE transactions SET presence_nonce = $1, status = CASE WHEN status = 'pending' THEN 'user_confirmed' ELSE status END WHERE id = $2",
      [nonce, transaction_id]
    );

    // ── On-chain: call recordPresence() as contract owner ──────────────
    // This is required so that confirmUser() works on-chain later.
    const txRow = await query("SELECT escrow_id FROM transactions WHERE id = $1", [transaction_id]);
    const escrowIdHex = txRow.rows[0]?.escrow_id;

    if (escrowIdHex) {
      try {
        const escrowContract = getEscrowWriter();
        if (escrowContract) {
          // Convert nonce hex string to bytes32
          const nonceBytes32 = ethers.zeroPadBytes(ethers.toBeArray("0x" + nonce.slice(0, 64)), 32);
          // Use higher gas tip for Amoy
          const gasOverrides = {
            maxPriorityFeePerGas: ethers.parseUnits("30", "gwei"),
            maxFeePerGas: ethers.parseUnits("60", "gwei"),
          };
          const presenceTx = await escrowContract.recordPresence(escrowIdHex, nonceBytes32, gasOverrides);
          console.log(`📝 recordPresence tx sent: ${presenceTx.hash}`);
          // Don't await mining — let it confirm in background so we don't block the response
          presenceTx.wait().then(() => {
            console.log(`✅ recordPresence confirmed for escrow ${escrowIdHex}`);
          }).catch((err) => {
            console.error(`⚠️ recordPresence failed for escrow ${escrowIdHex}:`, err.reason || err.message);
          });
        } else {
          console.warn("⚠️ recordPresence skipped: POLYGON_RPC_URL or PRIVATE_KEY not configured");
        }
      } catch (chainErr) {
        // Log but don't fail the verification — on-chain is best-effort
        console.error("⚠️ recordPresence on-chain error:", chainErr.reason || chainErr.message);
      }
    } else {
      console.warn("⚠️ recordPresence skipped: no escrow_id found for transaction", transaction_id);
    }

    return res.json({
      success: true,
      message: "Presence verified successfully",
      data: {
        transaction_id,
        user_wallet,
        verified_at: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error("verifyQR error:", err);
    return res.status(500).json({ success: false, error: "Failed to verify QR" });
  }
};

module.exports = { generateQR, verifyQR };
