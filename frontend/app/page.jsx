"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../components/AuthContext";
import WalletAuthButton from "../components/WalletAuthButton";

export default function LandingPage() {
  const { isAuthenticated, role, loading } = useAuth();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  // Already logged in — redirect to the right place
  useEffect(() => {
    if (!loading && isAuthenticated) {
      router.push(role === "user" ? "/user/map" : "/node/dashboard");
    }
  }, [loading, isAuthenticated, role, router]);

  if (!mounted || loading) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#080C14" }}>
        <div style={{ width: 40, height: 40, border: "3px solid #6366F1", borderTop: "3px solid transparent", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
      </div>
    );
  }

  return (
    <main style={{ minHeight: "100vh", background: "#080C14", color: "#F9FAFB", fontFamily: "Inter, system-ui, sans-serif", overflow: "hidden", position: "relative" }}>

      {/* Ambient glow blobs */}
      <div style={{ position: "fixed", top: "-20%", left: "-10%", width: "60vw", height: "60vw", background: "radial-gradient(circle, rgba(99,102,241,0.12) 0%, transparent 60%)", pointerEvents: "none", zIndex: 0 }} />
      <div style={{ position: "fixed", bottom: "-20%", right: "-10%", width: "60vw", height: "60vw", background: "radial-gradient(circle, rgba(16,185,129,0.08) 0%, transparent 60%)", pointerEvents: "none", zIndex: 0 }} />

      {/* ── Navbar ─────────────────────────────────────────────────────── */}
      <nav style={{ position: "sticky", top: 0, zIndex: 100, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 40px", borderBottom: "1px solid rgba(255,255,255,0.06)", background: "rgba(8,12,20,0.85)", backdropFilter: "blur(20px)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 36, height: 36, background: "linear-gradient(135deg, #6366F1, #8B5CF6)", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, fontWeight: 900, color: "white", boxShadow: "0 4px 15px rgba(99,102,241,0.5)" }}>S</div>
          <span style={{ fontSize: 22, fontWeight: 800, background: "linear-gradient(135deg, #818CF8, #A78BFA)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", letterSpacing: -0.5 }}>SYNTROPY</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#4B5563" }}>
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#10B981", boxShadow: "0 0 8px #10B981", display: "inline-block" }} />
          Polygon Amoy Testnet
        </div>
      </nav>

      {/* ── Hero ───────────────────────────────────────────────────────── */}
      <section style={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column", alignItems: "center", padding: "80px 24px 48px", textAlign: "center" }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 18px", background: "rgba(99,102,241,0.1)", border: "1px solid rgba(99,102,241,0.25)", borderRadius: 999, fontSize: 12, color: "#818CF8", fontWeight: 600, letterSpacing: 1, marginBottom: 32, textTransform: "uppercase" }}>
          ⚡ Decentralized Liquidity Protocol
        </div>
        <h1 style={{ fontSize: "clamp(44px, 8vw, 96px)", fontWeight: 900, lineHeight: 1.05, letterSpacing: -3, margin: "0 0 24px", background: "linear-gradient(135deg, #F9FAFB 0%, #818CF8 50%, #A78BFA 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
          Liquidity,<br />Wherever You Are.
        </h1>
        <p style={{ fontSize: "clamp(16px, 2vw, 20px)", color: "#9CA3AF", maxWidth: 560, margin: "0 0 16px", lineHeight: 1.7 }}>
          Convert digital money to cash through a decentralized network of verified local nodes. <strong style={{ color: "#F9FAFB" }}>Trustless. Instant. Everywhere.</strong>
        </p>
        <p style={{ fontSize: 15, color: "#6B7280", marginBottom: 60 }}>
          Connect your MetaMask wallet to get started — choose your role below.
        </p>

        {/* ── Role Cards ─────────────────────────────────────────────── */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 24, maxWidth: 1080, width: "100%", margin: "0 auto" }}>

          {/* USER CARD */}
          <div style={{ background: "rgba(99,102,241,0.05)", border: "1px solid rgba(99,102,241,0.2)", borderRadius: 20, padding: "36px 32px", display: "flex", flexDirection: "column", gap: 20, position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", top: 0, right: 0, width: 120, height: 120, background: "radial-gradient(circle, rgba(99,102,241,0.15) 0%, transparent 70%)", pointerEvents: "none" }} />
            <div style={{ fontSize: 48, lineHeight: 1 }}>💸</div>
            <div>
              <h2 style={{ margin: "0 0 8px", fontSize: 24, fontWeight: 800, color: "#F9FAFB" }}>I Need Cash</h2>
              <p style={{ margin: 0, fontSize: 14, color: "#9CA3AF", lineHeight: 1.6 }}>
                Find nearby liquidity nodes, lock funds in escrow, and exchange digital money for cash instantly.
              </p>
            </div>
            <ul style={{ margin: 0, padding: "0 0 0 16px", fontSize: 13, color: "#6B7280", lineHeight: 2, listStyle: "none", paddingLeft: 0 }}>
              {["🗺️ Map-based node discovery", "🔐 Smart contract escrow", "📲 QR proof-of-presence", "📋 Transaction history"].map(f => (
                <li key={f} style={{ display: "flex", gap: 8 }}>{f}</li>
              ))}
            </ul>
            <WalletAuthButton role="user" label="Connect as User" icon="🦊" accent="#6366F1" />
          </div>

          {/* NODE CARD */}
          <div style={{ background: "rgba(16,185,129,0.05)", border: "1px solid rgba(16,185,129,0.2)", borderRadius: 20, padding: "36px 32px", display: "flex", flexDirection: "column", gap: 20, position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", top: 0, right: 0, width: 120, height: 120, background: "radial-gradient(circle, rgba(16,185,129,0.12) 0%, transparent 70%)", pointerEvents: "none" }} />
            <div style={{ fontSize: 48, lineHeight: 1 }}>🏪</div>
            <div>
              <h2 style={{ margin: "0 0 8px", fontSize: 24, fontWeight: 800, color: "#F9FAFB" }}>I Provide Liquidity</h2>
              <p style={{ margin: 0, fontSize: 14, color: "#9CA3AF", lineHeight: 1.6 }}>
                Register as a node, declare your cash availability, generate QR codes, and earn fees for every exchange.
              </p>
            </div>
            <ul style={{ margin: 0, padding: 0, fontSize: 13, color: "#6B7280", lineHeight: 2, listStyle: "none" }}>
              {["📍 List your location", "💧 Declare liquidity", "📲 Generate QR for users", "📈 Build reputation & earn"].map(f => (
                <li key={f} style={{ display: "flex", gap: 8 }}>{f}</li>
              ))}
            </ul>
            <WalletAuthButton role="node" label="Connect as Node" icon="🦊" accent="#10B981" />
          </div>

          {/* ADMIN CARD */}
          <div style={{ background: "rgba(244,63,94,0.05)", border: "1px solid rgba(244,63,94,0.2)", borderRadius: 20, padding: "36px 32px", display: "flex", flexDirection: "column", gap: 20, position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", top: 0, right: 0, width: 120, height: 120, background: "radial-gradient(circle, rgba(244,63,94,0.12) 0%, transparent 70%)", pointerEvents: "none" }} />
            <div style={{ fontSize: 48, lineHeight: 1 }}>🛡️</div>
            <div>
              <h2 style={{ margin: "0 0 8px", fontSize: 24, fontWeight: 800, color: "#F9FAFB" }}>Admin Panel</h2>
              <p style={{ margin: 0, fontSize: 14, color: "#9CA3AF", lineHeight: 1.6 }}>
                Manage the network — verify nodes, monitor transactions, resolve disputes, and oversee the ecosystem.
              </p>
            </div>
            <ul style={{ margin: 0, padding: 0, fontSize: 13, color: "#6B7280", lineHeight: 2, listStyle: "none" }}>
              {["✅ Verify node operators", "📊 Monitor all transactions", "👥 Manage user accounts", "⚙️ System oversight"].map(f => (
                <li key={f} style={{ display: "flex", gap: 8 }}>{f}</li>
              ))}
            </ul>
            <a href="/admin/login" style={{
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              padding: "14px 20px", borderRadius: 12, fontWeight: 700, fontSize: 15,
              background: "linear-gradient(135deg, #F43F5E, #E11D48)",
              color: "white", textDecoration: "none", border: "none", cursor: "pointer",
              boxShadow: "0 4px 15px rgba(244,63,94,0.4)",
              transition: "transform 0.2s, box-shadow 0.2s",
            }}>
              🔒 Admin Login
            </a>
          </div>
        </div>

        {/* Stats row */}
        <div style={{ display: "flex", gap: 40, marginTop: 64, flexWrap: "wrap", justifyContent: "center" }}>
          {[
            { label: "Deployed Contracts", value: "4", sub: "Polygon Amoy" },
            { label: "Settlement", value: "Trustless", sub: "Multi-sig escrow" },
            { label: "Identity", value: "Wallet", sub: "No KYC needed" },
          ].map(s => (
            <div key={s.label} style={{ textAlign: "center" }}>
              <div style={{ fontSize: 28, fontWeight: 800, color: "#818CF8" }}>{s.value}</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#9CA3AF" }}>{s.label}</div>
              <div style={{ fontSize: 11, color: "#4B5563" }}>{s.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Footer ─────────────────────────────────────────────────────── */}
      <footer style={{ position: "relative", zIndex: 1, borderTop: "1px solid rgba(255,255,255,0.06)", padding: "20px 40px", display: "flex", justifyContent: "space-between", alignItems: "center", color: "#374151", fontSize: 12 }}>
        <span>© 2026 SYNTROPY</span>
        <span>"We keep money usable when systems fail."</span>
      </footer>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </main>
  );
}
