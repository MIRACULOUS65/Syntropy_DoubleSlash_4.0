// ─── App-wide constants ──────────────────────────────────────────────────────
// Uses .env values if available, otherwise falls back to LAN IP

export const BACKEND_URL = process.env.BACKEND_URL || 'http://10.152.194.163:5000';
export const ROUTING_ENGINE_URL = process.env.ROUTING_ENGINE_URL || 'http://10.152.194.163:8000';

export const ESCROW_ADDRESS = process.env.ESCROW_ADDRESS || '0xE9F565A92aeA4043EeB3fe9Cd1531C59E9c0b1e3';
export const POLYGON_AMOY_CHAIN_ID = parseInt(process.env.CHAIN_ID || '80002', 10);
export const POLYGON_AMOY_RPC = process.env.POLYGON_AMOY_RPC || 'https://polygon-amoy.g.alchemy.com/v2/w3swWadkNg26uztAHnCFS';

// Demo conversion rate: 1 INR ≈ 0.000045 MATIC (hackathon demo)
export const INR_TO_MATIC = 0.000045;

// Default location fallback (Kolkata)
export const DEFAULT_LOCATION = { lat: 22.5726, lng: 88.3639 };
