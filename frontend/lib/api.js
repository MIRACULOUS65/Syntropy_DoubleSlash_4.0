const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";
const ROUTING = process.env.NEXT_PUBLIC_ROUTING_ENGINE_URL || "http://localhost:8000";

// Issue 4 fix: warn if env vars missing in production
if (typeof window !== "undefined" && window.location.hostname !== "localhost") {
  if (!process.env.NEXT_PUBLIC_BACKEND_URL) console.warn("⚠️ NEXT_PUBLIC_BACKEND_URL not set — API calls will fail in production");
  if (!process.env.NEXT_PUBLIC_ROUTING_ENGINE_URL) console.warn("⚠️ NEXT_PUBLIC_ROUTING_ENGINE_URL not set — routing calls will fail in production");
}

async function fetchJSON(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

// ─── Node APIs ────────────────────────────────────────────────────────────────
export const nodeApi = {
  getNearby: (lat, lng, radius = 10) =>
    fetchJSON(`${BACKEND}/nodes/nearby?lat=${lat}&lng=${lng}&radius=${radius}`),

  getAll: () => fetchJSON(`${BACKEND}/nodes`),

  getById: (id) => fetchJSON(`${BACKEND}/node/${id}`),

  getByWallet: (wallet) => fetchJSON(`${BACKEND}/node/wallet/${wallet}`),

  register: (nodeData) =>
    fetchJSON(`${BACKEND}/node/register`, {
      method: "POST",
      body: JSON.stringify(nodeData),
    }),

  updateLiquidity: (walletAddress, liquidity, fee) =>
    fetchJSON(`${BACKEND}/node/update-liquidity`, {
      method: "POST",
      body: JSON.stringify({ wallet_address: walletAddress, liquidity, fee }),
    }),
};

// ─── Transaction APIs ─────────────────────────────────────────────────────────
export const transactionApi = {
  create: (data) =>
    fetchJSON(`${BACKEND}/transaction/create`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  confirm: (transactionId, confirmerType, walletAddress) =>
    fetchJSON(`${BACKEND}/transaction/confirm`, {
      method: "POST",
      body: JSON.stringify({
        transaction_id: transactionId,
        confirmer_type: confirmerType,
        wallet_address: walletAddress,
      }),
    }),

  dispute: (transactionId, walletAddress, reason) =>
    fetchJSON(`${BACKEND}/transaction/dispute`, {
      method: "POST",
      body: JSON.stringify({ transaction_id: transactionId, wallet_address: walletAddress, reason }),
    }),

  getById: (id) => fetchJSON(`${BACKEND}/transaction/${id}`),

  getByUser: (wallet) => fetchJSON(`${BACKEND}/transaction/user/${wallet}`),
};

// ─── Voucher APIs ─────────────────────────────────────────────────────────────
export const voucherApi = {
  create: (data) =>
    fetchJSON(`${BACKEND}/voucher/create`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  verify: (id) => fetchJSON(`${BACKEND}/voucher/verify/${id}`),

  redeem: (voucherId, nodeWallet) =>
    fetchJSON(`${BACKEND}/voucher/redeem`, {
      method: "POST",
      body: JSON.stringify({ voucher_id: voucherId, node_wallet: nodeWallet }),
    }),
};

// ─── QR APIs ──────────────────────────────────────────────────────────────────
export const qrApi = {
  generate: (nodeId, transactionId) =>
    fetchJSON(`${BACKEND}/qr/generate`, {
      method: "POST",
      body: JSON.stringify({ node_id: nodeId, transaction_id: transactionId }),
    }),

  verify: (nonce, userWallet, userSignature, transactionId) =>
    fetchJSON(`${BACKEND}/qr/verify`, {
      method: "POST",
      body: JSON.stringify({
        nonce,
        user_wallet: userWallet,
        user_signature: userSignature,
        transaction_id: transactionId,
      }),
    }),
};

// ─── Routing Engine API ───────────────────────────────────────────────────────
export const routingApi = {
  findRoute: (lat, lng, amount, urgency = "normal", direction = "digital_to_cash") =>
    fetchJSON(`${ROUTING}/route/find`, {
      method: "POST",
      body: JSON.stringify({ lat, lng, amount, urgency, direction }),
    }),
};

// ─── Admin APIs ───────────────────────────────────────────────────────────────
export const adminApi = {
  login: (email, password) =>
    fetchJSON(`${BACKEND}/auth/admin-login`, {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  getStats: (token) =>
    fetchJSON(`${BACKEND}/admin/stats`, {
      headers: { Authorization: `Bearer ${token}` },
    }),

  getUsers: (token) =>
    fetchJSON(`${BACKEND}/admin/users`, {
      headers: { Authorization: `Bearer ${token}` },
    }),

  getNodes: (token) =>
    fetchJSON(`${BACKEND}/admin/nodes`, {
      headers: { Authorization: `Bearer ${token}` },
    }),

  getTransactions: (token, status) => {
    const url = status
      ? `${BACKEND}/admin/transactions?status=${status}`
      : `${BACKEND}/admin/transactions`;
    return fetchJSON(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  verifyNode: (nodeId, token) =>
    fetchJSON(`${BACKEND}/node/${nodeId}/verify`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}` },
    }),
};

// ─── User Geolocation ─────────────────────────────────────────────────────────
export function getUserLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      // Fallback to Kolkata
      resolve({ lat: 22.5726, lng: 88.3639 });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve({ lat: 22.5726, lng: 88.3639 }), // Fallback
      { enableHighAccuracy: true, timeout: 5000 }
    );
  });
}

// ─── Format helpers ───────────────────────────────────────────────────────────
export const fmt = {
  inr: (paise) => `₹${(paise / 100).toLocaleString("en-IN")}`,
  shortAddr: (addr) => addr ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : "",
  timeAgo: (dateStr) => {
    const seconds = Math.floor((Date.now() - new Date(dateStr)) / 1000);
    if (seconds < 60) return "just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  },
  status: (s) => ({
    pending: "⏳ Pending",
    user_confirmed: "✓ You Confirmed",
    node_confirmed: "✓ Node Confirmed",
    completed: "✅ Completed",
    disputed: "⚠️ Disputed",
    refunded: "↩️ Refunded",
    expired: "⌛ Expired",
  }[s] || s),
};
