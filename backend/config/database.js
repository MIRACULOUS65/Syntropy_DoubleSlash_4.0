const { Pool } = require("pg");
const dns = require("dns");

// Force Node.js to prefer IPv4 over IPv6 — fixes ENETUNREACH on Supabase
dns.setDefaultResultOrder("ipv4first");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  // Force IPv4 — Supabase hostname resolves IPv6-only on many networks
  options: "-c client_encoding=UTF8",
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 8000,
});

pool.on("connect", () => {
  if (process.env.NODE_ENV !== "test") {
    console.log("📦 PostgreSQL connected (Supabase)");
  }
});

pool.on("error", (err) => {
  console.error("PostgreSQL pool error:", err.message);
});

/**
 * Execute a query with automatic connection management.
 */
const query = async (text, params) => {
  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;
  if (process.env.NODE_ENV === "development") {
    console.log(`🔍 Query (${duration}ms):`, text.slice(0, 80));
  }
  return res;
};

module.exports = { pool, query };
