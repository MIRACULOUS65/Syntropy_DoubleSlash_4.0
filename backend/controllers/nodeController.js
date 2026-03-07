const { query } = require("../config/database");
const { redisClient } = require("../config/redis");
const { randomUUID: uuidv4 } = require("crypto");

// ─── Mock seed nodes (used as fallback when DB is unreachable) ────────────────
const MOCK_NODES = [
  { id: "mock-1", wallet_address: "0x1111111111111111111111111111111111111111", name: "Kalighat ATM Shop", latitude: 22.5200, longitude: 88.3430, liquidity: 5000000, fee: 1.0, reputation: 85, is_verified: true, is_active: true, node_type: "shop", stake_amount: 100000, created_at: new Date().toISOString() },
  { id: "mock-2", wallet_address: "0x2222222222222222222222222222222222222222", name: "Park Street Kiosk", latitude: 22.5518, longitude: 88.3513, liquidity: 3000000, fee: 1.5, reputation: 78, is_verified: true, is_active: true, node_type: "kiosk", stake_amount: 70000, created_at: new Date().toISOString() },
  { id: "mock-3", wallet_address: "0x3333333333333333333333333333333333333333", name: "Esplanade Vendor", latitude: 22.5654, longitude: 88.3506, liquidity: 1500000, fee: 2.0, reputation: 65, is_verified: false, is_active: true, node_type: "vendor", stake_amount: 30000, created_at: new Date().toISOString() },
  { id: "mock-4", wallet_address: "0x4444444444444444444444444444444444444444", name: "Howrah Station Point", latitude: 22.5833, longitude: 88.3417, liquidity: 8000000, fee: 0.8, reputation: 92, is_verified: true, is_active: true, node_type: "shop", stake_amount: 200000, created_at: new Date().toISOString() },
  { id: "mock-5", wallet_address: "0x5555555555555555555555555555555555555555", name: "Salt Lake Shop", latitude: 22.5741, longitude: 88.4147, liquidity: 2000000, fee: 1.2, reputation: 70, is_verified: false, is_active: true, node_type: "shop", stake_amount: 50000, created_at: new Date().toISOString() },
];

// ─── Haversine distance calculation ─────────────────────────────────────────
function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ─── Register Node ───────────────────────────────────────────────────────────
const registerNode = async (req, res) => {
  const {
    wallet_address,
    name,
    latitude,
    longitude,
    liquidity = 0,
    fee = 1.0,
    node_type = "shop",
    stake_amount = 0,
  } = req.body;

  if (!wallet_address || !name || latitude === undefined || longitude === undefined) {
    return res.status(400).json({
      success: false,
      error: "wallet_address, name, latitude, and longitude are required",
    });
  }

  if (!/^0x[a-fA-F0-9]{40}$/.test(wallet_address)) {
    return res.status(400).json({ success: false, error: "Invalid wallet address" });
  }

  try {
    // Check if already registered
    const existing = await query(
      "SELECT id FROM nodes WHERE wallet_address = $1",
      [wallet_address.toLowerCase()]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ success: false, error: "Node already registered" });
    }

    const result = await query(
      `INSERT INTO nodes 
       (wallet_address, name, latitude, longitude, liquidity, fee, node_type, stake_amount)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [wallet_address.toLowerCase(), name, latitude, longitude, liquidity, fee, node_type, stake_amount]
    );

    const node = result.rows[0];

    // Invalidate nearby nodes cache
    await redisClient.del("nodes:all");

    return res.status(201).json({
      success: true,
      message: "Node registered successfully",
      data: node,
    });
  } catch (err) {
    console.error("registerNode error:", err);
    return res.status(500).json({ success: false, error: "Failed to register node" });
  }
};

// ─── Update Liquidity ────────────────────────────────────────────────────────
const updateLiquidity = async (req, res) => {
  const { wallet_address, liquidity, fee } = req.body;

  if (!wallet_address || liquidity === undefined) {
    return res.status(400).json({ success: false, error: "wallet_address and liquidity required" });
  }

  try {
    const updates = [];
    const values = [];
    let idx = 1;

    updates.push(`liquidity = $${idx++}`);
    values.push(liquidity);

    if (fee !== undefined) {
      updates.push(`fee = $${idx++}`);
      values.push(fee);
    }

    updates.push(`updated_at = NOW()`);
    values.push(wallet_address.toLowerCase());

    const result = await query(
      `UPDATE nodes SET ${updates.join(", ")} WHERE wallet_address = $${idx} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Node not found" });
    }

    // Invalidate cache
    await redisClient.del("nodes:all");

    return res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error("updateLiquidity error:", err);
    return res.status(500).json({ success: false, error: "Failed to update liquidity" });
  }
};

// ─── Get Nearby Nodes ────────────────────────────────────────────────────────
const getNearbyNodes = async (req, res) => {
  const { lat, lng, radius = 10, limit = 20, min_liquidity = 0 } = req.query;

  if (!lat || !lng) {
    return res.status(400).json({ success: false, error: "lat and lng are required" });
  }

  const userLat = parseFloat(lat);
  const userLng = parseFloat(lng);
  const radiusKm = parseFloat(radius);

  try {
    // Try cache first
    const cacheKey = `nodes:nearby:${userLat.toFixed(3)}:${userLng.toFixed(3)}:${radiusKm}`;
    try {
      const cached = await redisClient.get(cacheKey);
      if (cached) return res.json({ success: true, data: cached, source: "cache" });
    } catch (_) {} // Redis optional

    // Rough bounding box filter (1 degree ≈ 111km)
    const latDelta = radiusKm / 111;
    const lngDelta = radiusKm / (111 * Math.cos((userLat * Math.PI) / 180));

    const result = await query(
      `SELECT * FROM nodes
       WHERE is_active = true
         AND latitude BETWEEN $1 AND $2
         AND longitude BETWEEN $3 AND $4
         AND liquidity >= $5
       ORDER BY reputation DESC
       LIMIT $6`,
      [
        userLat - latDelta,
        userLat + latDelta,
        userLng - lngDelta,
        userLng + lngDelta,
        parseInt(min_liquidity),
        parseInt(limit),
      ]
    );

    // Calculate exact distances and sort
    const nodesWithDistance = result.rows
      .map((node) => ({
        ...node,
        distance_km: haversineDistance(userLat, userLng, node.latitude, node.longitude),
      }))
      .filter((node) => node.distance_km <= radiusKm)
      .sort((a, b) => {
        // Fixed: was using undefined `node` — use a and b
        const scoreA = (100 - a.reputation) / 100 + a.distance_km / radiusKm;
        const scoreB = (100 - b.reputation) / 100 + b.distance_km / radiusKm;
        return scoreA - scoreB;
      })
      .map((node) => ({
        ...node,
        distance_km: Math.round(node.distance_km * 100) / 100,
      }));

    try { await redisClient.set(cacheKey, nodesWithDistance, 60); } catch (_) {}

    return res.json({ success: true, data: nodesWithDistance, source: "db" });
  } catch (err) {
    console.error("getNearbyNodes error:", err.message);
    // ── Fallback: serve mock nodes filtered by distance ──
    console.log("⚠️  DB unavailable — serving mock demo nodes");
    const fallback = MOCK_NODES
      .map((n) => ({ ...n, distance_km: Math.round(haversineDistance(userLat, userLng, n.latitude, n.longitude) * 100) / 100 }))
      .filter((n) => n.distance_km <= parseFloat(radius) * 5) // wider radius for demo
      .sort((a, b) => a.distance_km - b.distance_km);
    return res.json({ success: true, data: fallback, source: "mock" });
  }
};

// ─── Get Single Node ─────────────────────────────────────────────────────────
const getNode = async (req, res) => {
  const { id } = req.params;
  try {
    const result = await query("SELECT * FROM nodes WHERE id = $1", [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Node not found" });
    }
    return res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ success: false, error: "Failed to fetch node" });
  }
};

// ─── Get Node By Wallet ──────────────────────────────────────────────────────
const getNodeByWallet = async (req, res) => {
  const { wallet } = req.params;
  try {
    const result = await query("SELECT * FROM nodes WHERE wallet_address = $1", [wallet.toLowerCase()]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Node not found for this wallet" });
    }
    return res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ success: false, error: "Failed to fetch node" });
  }
};

// ─── Get All Nodes ────────────────────────────────────────────────────────────
const getAllNodes = async (req, res) => {
  try {
    const result = await query(
      "SELECT * FROM nodes WHERE is_active = true ORDER BY reputation DESC"
    );
    return res.json({ success: true, data: result.rows });
  } catch (err) {
    console.log("⚠️  DB unavailable — serving mock demo nodes");
    return res.json({ success: true, data: MOCK_NODES, source: "mock" });
  }
};

// ─── Verify Node (Admin) ─────────────────────────────────────────────────────
const verifyNode = async (req, res) => {
  const { id } = req.params;
  try {
    const result = await query(
      "UPDATE nodes SET is_verified = true WHERE id = $1 RETURNING *",
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Node not found" });
    }
    return res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ success: false, error: "Failed to verify node" });
  }
};

module.exports = {
  registerNode,
  updateLiquidity,
  getNearbyNodes,
  getNode,
  getNodeByWallet,
  getAllNodes,
  verifyNode,
};
