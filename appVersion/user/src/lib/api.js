// ─── SYNTROPY API Layer (React Native port) ──────────────────────────────────
// Mirrors frontend/lib/api.js — same endpoints, same response format

import { BACKEND_URL, ROUTING_ENGINE_URL, DEFAULT_LOCATION } from './constants';
import * as Location from 'expo-location';

// ─── Fetch Helper ─────────────────────────────────────────────────────────────
async function fetchJSON(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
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
    fetchJSON(`${BACKEND_URL}/nodes/nearby?lat=${lat}&lng=${lng}&radius=${radius}`),

  getAll: () => fetchJSON(`${BACKEND_URL}/nodes`),

  getById: (id) => fetchJSON(`${BACKEND_URL}/node/${id}`),
};

// ─── Transaction APIs ─────────────────────────────────────────────────────────
export const transactionApi = {
  create: (data) =>
    fetchJSON(`${BACKEND_URL}/transaction/create`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  confirm: (transactionId, confirmerType, walletAddress) =>
    fetchJSON(`${BACKEND_URL}/transaction/confirm`, {
      method: 'POST',
      body: JSON.stringify({
        transaction_id: transactionId,
        confirmer_type: confirmerType,
        wallet_address: walletAddress,
      }),
    }),

  getById: (id) => fetchJSON(`${BACKEND_URL}/transaction/${id}`),

  getByUser: (wallet) => fetchJSON(`${BACKEND_URL}/transaction/user/${wallet}`),
};

// ─── Voucher APIs ─────────────────────────────────────────────────────────────
export const voucherApi = {
  create: (data) =>
    fetchJSON(`${BACKEND_URL}/voucher/create`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  verify: (id) => fetchJSON(`${BACKEND_URL}/voucher/verify/${id}`),
};

// ─── QR APIs ──────────────────────────────────────────────────────────────────
export const qrApi = {
  verify: (nonce, userWallet, userSignature, transactionId) =>
    fetchJSON(`${BACKEND_URL}/qr/verify`, {
      method: 'POST',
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
  findRoute: (lat, lng, amount, urgency = 'normal', direction = 'digital_to_cash') =>
    fetchJSON(`${ROUTING_ENGINE_URL}/route/find`, {
      method: 'POST',
      body: JSON.stringify({ lat, lng, amount, urgency, direction }),
    }),
};

// ─── User Geolocation (Expo) ──────────────────────────────────────────────────
export async function getUserLocation() {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      return DEFAULT_LOCATION;
    }
    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });
    return {
      lat: location.coords.latitude,
      lng: location.coords.longitude,
    };
  } catch {
    return DEFAULT_LOCATION;
  }
}

// ─── Format Helpers ───────────────────────────────────────────────────────────
export const fmt = {
  inr: (paise) => `₹${(paise / 100).toLocaleString('en-IN')}`,
  shortAddr: (addr) => (addr ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : ''),
  timeAgo: (dateStr) => {
    const seconds = Math.floor((Date.now() - new Date(dateStr)) / 1000);
    if (seconds < 60) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  },
  status: (s) =>
    ({
      pending: '⏳ Pending',
      user_confirmed: '✓ You Confirmed',
      node_confirmed: '✓ Node Confirmed',
      completed: '✅ Completed',
      disputed: '⚠️ Disputed',
      refunded: '↩️ Refunded',
      expired: '⌛ Expired',
    }[s] || s),
};
