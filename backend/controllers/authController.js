const { ethers } = require("ethers");
const jwt = require("jsonwebtoken");
const { randomUUID } = require("crypto");
const { query } = require("../config/database");

const JWT_SECRET = process.env.JWT_SECRET || "syntropy_super_secret_jwt_key";
const JWT_EXPIRES = process.env.JWT_EXPIRES || "7d";

// ─── GET NONCE ────────────────────────────────────────────────────────────────
// Called before signing. Returns a nonce message for the wallet to sign.
const getNonce = async (req, res) => {
    const { wallet_address } = req.body;

    if (!wallet_address || !/^0x[a-fA-F0-9]{40}$/.test(wallet_address)) {
        return res.status(400).json({ success: false, error: "Valid wallet_address required" });
    }

    const addr = wallet_address.toLowerCase();
    const nonce = randomUUID();
    const message = `Welcome to SYNTROPY!\n\nSign this message to authenticate.\n\nWallet: ${addr}\nNonce: ${nonce}\n\nThis request will not trigger a blockchain transaction or cost any gas.`;

    try {
        // Upsert nonce into wallet_sessions
        await query(
            `INSERT INTO wallet_sessions (wallet_address, role, nonce, last_seen)
       VALUES ($1, 'pending', $2, NOW())
       ON CONFLICT (wallet_address) DO UPDATE
       SET nonce = $2, last_seen = NOW()`,
            [addr, nonce]
        );

        return res.json({ success: true, message, nonce });
    } catch (err) {
        console.error("getNonce error:", err.message);
        return res.status(500).json({ success: false, error: "Failed to generate nonce" });
    }
};

// ─── VERIFY SIGNATURE + LOGIN ─────────────────────────────────────────────────
const verifySignature = async (req, res) => {
    const { wallet_address, signature, role } = req.body;

    if (!wallet_address || !signature || !role) {
        return res.status(400).json({ success: false, error: "wallet_address, signature, and role are required" });
    }

    if (!["user", "node"].includes(role)) {
        return res.status(400).json({ success: false, error: "role must be 'user' or 'node'" });
    }

    const addr = wallet_address.toLowerCase();

    try {
        // Fetch stored nonce
        const sessionResult = await query(
            "SELECT * FROM wallet_sessions WHERE wallet_address = $1",
            [addr]
        );

        if (sessionResult.rows.length === 0) {
            return res.status(401).json({ success: false, error: "No pending auth session. Call /auth/nonce first." });
        }

        const session = sessionResult.rows[0];
        const message = `Welcome to SYNTROPY!\n\nSign this message to authenticate.\n\nWallet: ${addr}\nNonce: ${session.nonce}\n\nThis request will not trigger a blockchain transaction or cost any gas.`;

        // Recover signer address from signature
        let recoveredAddress;
        try {
            recoveredAddress = ethers.verifyMessage(message, signature).toLowerCase();
        } catch {
            return res.status(401).json({ success: false, error: "Invalid signature format" });
        }

        if (recoveredAddress !== addr) {
            return res.status(401).json({ success: false, error: "Signature does not match wallet address" });
        }

        // Update session role + clear nonce (one-time use)
        await query(
            `UPDATE wallet_sessions SET role = $1, nonce = NULL, last_seen = NOW() WHERE wallet_address = $2`,
            [role, addr]
        );

        // Ensure user/node profile row exists
        if (role === "user") {
            await query(
                `INSERT INTO users (wallet_address) VALUES ($1) ON CONFLICT (wallet_address) DO NOTHING`,
                [addr]
            );
        } else if (role === "node") {
            // Node profile already managed by nodeController — just ensure session exists
        }

        // Issue JWT
        const token = jwt.sign(
            { wallet_address: addr, role },
            JWT_SECRET,
            { expiresIn: JWT_EXPIRES }
        );

        // Fetch profile data to return
        let profile = null;
        if (role === "user") {
            const userResult = await query("SELECT * FROM users WHERE wallet_address = $1", [addr]);
            profile = userResult.rows[0] || null;
        } else {
            const nodeResult = await query("SELECT * FROM nodes WHERE wallet_address = $1", [addr]);
            profile = nodeResult.rows[0] || null;
        }

        return res.json({
            success: true,
            token,
            role,
            wallet_address: addr,
            profile,
        });
    } catch (err) {
        console.error("verifySignature error:", err.message);
        return res.status(500).json({ success: false, error: "Auth failed" });
    }
};

// ─── GET CURRENT SESSION ──────────────────────────────────────────────────────
const getMe = async (req, res) => {
    // req.user is set by authMiddleware
    const { wallet_address, role } = req.user;

    try {
        let profile = null;
        if (role === "user") {
            const r = await query("SELECT * FROM users WHERE wallet_address = $1", [wallet_address]);
            profile = r.rows[0] || null;
        } else if (role === "node") {
            const r = await query("SELECT * FROM nodes WHERE wallet_address = $1", [wallet_address]);
            profile = r.rows[0] || null;
        }

        // Update last_seen
        await query(
            "UPDATE wallet_sessions SET last_seen = NOW() WHERE wallet_address = $1",
            [wallet_address]
        );

        return res.json({ success: true, wallet_address, role, profile });
    } catch (err) {
        console.error("getMe error:", err.message);
        return res.status(500).json({ success: false, error: "Failed to fetch session" });
    }
};

// ─── LOGOUT ──────────────────────────────────────────────────────────────────
const logout = async (req, res) => {
    const { wallet_address } = req.user;
    try {
        await query(
            "UPDATE wallet_sessions SET nonce = NULL WHERE wallet_address = $1",
            [wallet_address]
        );
        return res.json({ success: true, message: "Logged out" });
    } catch (err) {
        return res.status(500).json({ success: false, error: "Logout failed" });
    }
};

// ─── ADMIN LOGIN (Email/Password) ─────────────────────────────────────────────
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "sushovan1908@gmail.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "SUSHOVAN_GHOSH_1908";

const adminLogin = async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ success: false, error: "Email and password are required" });
    }

    if (email !== ADMIN_EMAIL || password !== ADMIN_PASSWORD) {
        return res.status(401).json({ success: false, error: "Invalid admin credentials" });
    }

    const token = jwt.sign(
        { email, role: "admin" },
        JWT_SECRET,
        { expiresIn: JWT_EXPIRES }
    );

    return res.json({
        success: true,
        token,
        role: "admin",
        email,
    });
};

module.exports = { getNonce, verifySignature, getMe, logout, adminLogin };
