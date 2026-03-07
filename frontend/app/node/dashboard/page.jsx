"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AuthGuard from "../../../components/AuthGuard";
import { useAuth } from "../../../components/AuthContext";
import { nodeApi, qrApi } from "@/lib/api";
import { QRCodeSVG } from "qrcode.react";

function NodeDashboardContent() {
    const { wallet, logout } = useAuth();
    const router = useRouter();
    const [activeTab, setActiveTab] = useState("register");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);

    // Register form — wallet pre-filled from auth
    const [form, setForm] = useState({ wallet_address: wallet || "", name: "", latitude: "", longitude: "", liquidity: "", fee: "1.0", node_type: "shop" });
    const [qrNodeId, setQrNodeId] = useState("");
    const [qrTxId, setQrTxId] = useState("");
    const [qrData, setQrData] = useState(null);
    const [newLiquidity, setNewLiquidity] = useState("");
    const [newFee, setNewFee] = useState("");

    // Auto-fetch node ID from wallet
    useEffect(() => {
        if (wallet) {
            nodeApi.getByWallet(wallet)
                .then(res => setQrNodeId(res.data.id))
                .catch(() => setQrNodeId("")); // Wallet not registered as node yet
        }
    }, [wallet]);

    const handleRegister = async (e) => {
        e.preventDefault(); setLoading(true); setError(null); setSuccess(null);
        try {
            const res = await nodeApi.register({ ...form, latitude: parseFloat(form.latitude), longitude: parseFloat(form.longitude), liquidity: Math.round(parseFloat(form.liquidity) * 100), fee: parseFloat(form.fee) });
            setSuccess(`✅ Node registered! ID: ${res.data.id}`);
        } catch (e) { setError(e.message); } finally { setLoading(false); }
    };

    const handleGenerateQR = async (e) => {
        e.preventDefault(); setLoading(true); setError(null); setQrData(null);
        try { const res = await qrApi.generate(qrNodeId, qrTxId); setQrData(res.data); }
        catch (e) { setError(e.message); } finally { setLoading(false); }
    };

    const handleUpdateLiquidity = async (e) => {
        e.preventDefault(); setLoading(true); setError(null); setSuccess(null);
        try {
            await nodeApi.updateLiquidity(wallet, Math.round(parseFloat(newLiquidity) * 100), parseFloat(newFee) || undefined);
            setSuccess("✅ Liquidity updated successfully");
        } catch (e) { setError(e.message); } finally { setLoading(false); }
    };

    const useMyLocation = () => {
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(pos => {
                setForm(f => ({ ...f, latitude: pos.coords.latitude.toFixed(6), longitude: pos.coords.longitude.toFixed(6) }));
            });
        }
    };

    const handleLogout = async () => { await logout(); router.push("/"); };

    const tabs = [
        { id: "register", label: "Register Node", icon: "🏪" },
        { id: "liquidity", label: "Update Liquidity", icon: "💧" },
        { id: "qr", label: "Generate QR", icon: "📲" },
    ];

    return (
        <div className="hero-bg" style={{ minHeight: "100vh" }}>
            {/* Auth-aware header */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 24px", background: "rgba(8,12,20,0.95)", backdropFilter: "blur(20px)", borderBottom: "1px solid var(--border)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ width: 30, height: 30, background: "linear-gradient(135deg, #6366F1, #8B5CF6)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 900, color: "white" }}>S</div>
                    <span style={{ fontSize: 17, fontWeight: 700, background: "linear-gradient(135deg, #818CF8,#A78BFA)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>SYNTROPY</span>
                </div>
                <h1 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#F9FAFB" }}>🏪 Node Dashboard</h1>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", background: "rgba(16,185,129,0.1)", borderRadius: 999, border: "1px solid rgba(16,185,129,0.2)" }}>
                        <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#10B981", display: "inline-block" }} />
                        <span style={{ fontSize: 12, color: "#9CA3AF", fontFamily: "monospace" }}>{wallet?.slice(0, 6)}...{wallet?.slice(-4)}</span>
                        <span style={{ fontSize: 11, color: "#10B981", fontWeight: 700 }}>NODE</span>
                    </div>
                    <button onClick={handleLogout} style={{ padding: "6px 14px", background: "rgba(244,63,94,0.1)", border: "1px solid rgba(244,63,94,0.2)", borderRadius: 8, color: "#F87171", fontSize: 12, cursor: "pointer", fontWeight: 600 }}>
                        Logout
                    </button>
                </div>
            </div>

            <div style={{ maxWidth: 680, margin: "0 auto", padding: "32px 24px" }}>
                {/* Tab Nav */}
                <div style={{ display: "flex", gap: 8, marginBottom: 24, background: "rgba(255,255,255,0.03)", padding: 6, borderRadius: 12, border: "1px solid var(--border)" }}>
                    {tabs.map(tab => (
                        <button key={tab.id} onClick={() => { setActiveTab(tab.id); setError(null); setSuccess(null); }} style={{ flex: 1, padding: "10px 16px", background: activeTab === tab.id ? "linear-gradient(135deg, #6366F1, #8B5CF6)" : "transparent", border: "none", borderRadius: 8, color: activeTab === tab.id ? "white" : "#9CA3AF", fontWeight: 600, fontSize: 13, cursor: "pointer", transition: "all 0.2s" }}>
                            {tab.icon} {tab.label}
                        </button>
                    ))}
                </div>

                {/* Feedback */}
                {error && <div style={{ padding: "12px 16px", marginBottom: 16, background: "rgba(244,63,94,0.1)", border: "1px solid rgba(244,63,94,0.3)", borderRadius: 10, color: "#F43F5E", fontSize: 14 }}>⚠️ {error}</div>}
                {success && <div style={{ padding: "12px 16px", marginBottom: 16, background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.3)", borderRadius: 10, color: "#10B981", fontSize: 14 }}>{success}</div>}

                {/* Register Tab */}
                {activeTab === "register" && (
                    <div className="glass" style={{ padding: 28 }}>
                        <h2 style={{ margin: "0 0 6px", fontSize: 20, fontWeight: 800 }}>Register as Liquidity Node</h2>
                        <p style={{ margin: "0 0 20px", fontSize: 13, color: "#6B7280" }}>Your wallet address is pre-filled from your session.</p>
                        <form onSubmit={handleRegister}>
                            <div style={{ marginBottom: 16 }}>
                                <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 13, color: "#D1D5DB" }}>Wallet Address</label>
                                <input className="input" value={form.wallet_address} readOnly style={{ opacity: 0.7, cursor: "not-allowed" }} />
                            </div>
                            <div style={{ marginBottom: 16 }}>
                                <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 13, color: "#D1D5DB" }}>Node Name</label>
                                <input className="input" placeholder="My Shop / Kiosk Name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 8 }}>
                                <div>
                                    <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 13, color: "#D1D5DB" }}>Latitude</label>
                                    <input className="input" placeholder="22.5726" value={form.latitude} onChange={e => setForm(f => ({ ...f, latitude: e.target.value }))} required />
                                </div>
                                <div>
                                    <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 13, color: "#D1D5DB" }}>Longitude</label>
                                    <input className="input" placeholder="88.3639" value={form.longitude} onChange={e => setForm(f => ({ ...f, longitude: e.target.value }))} required />
                                </div>
                            </div>
                            <button type="button" onClick={useMyLocation} className="btn-secondary" style={{ width: "100%", marginBottom: 16, fontSize: 13 }}>
                                📍 Use My Current Location
                            </button>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 24 }}>
                                <div>
                                    <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 13, color: "#D1D5DB" }}>Liquidity (₹)</label>
                                    <input className="input" type="number" placeholder="50000" value={form.liquidity} onChange={e => setForm(f => ({ ...f, liquidity: e.target.value }))} required />
                                </div>
                                <div>
                                    <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 13, color: "#D1D5DB" }}>Fee (%)</label>
                                    <input className="input" type="number" placeholder="1.0" step="0.1" value={form.fee} onChange={e => setForm(f => ({ ...f, fee: e.target.value }))} />
                                </div>
                                <div>
                                    <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 13, color: "#D1D5DB" }}>Type</label>
                                    <select value={form.node_type} onChange={e => setForm(f => ({ ...f, node_type: e.target.value }))} style={{ width: "100%", padding: "12px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border)", borderRadius: 8, color: "#F9FAFB", fontSize: 14 }}>
                                        <option value="shop">🏪 Shop</option>
                                        <option value="kiosk">🏧 Kiosk</option>
                                        <option value="vendor">🛒 Vendor</option>
                                    </select>
                                </div>
                            </div>
                            <button type="submit" disabled={loading} className="btn-primary" style={{ width: "100%", opacity: loading ? 0.7 : 1 }}>
                                {loading ? "Registering..." : "🏪 Register Node"}
                            </button>
                        </form>
                    </div>
                )}

                {/* Update Liquidity Tab */}
                {activeTab === "liquidity" && (
                    <div className="glass" style={{ padding: 28 }}>
                        <h2 style={{ margin: "0 0 6px", fontSize: 20, fontWeight: 800 }}>Update Liquidity</h2>
                        <p style={{ margin: "0 0 20px", fontSize: 13, color: "#6B7280" }}>Updates for your connected wallet: <span style={{ color: "#818CF8", fontFamily: "monospace" }}>{wallet}</span></p>
                        <form onSubmit={handleUpdateLiquidity}>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 24 }}>
                                <div>
                                    <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 13, color: "#D1D5DB" }}>New Liquidity (₹)</label>
                                    <input className="input" type="number" placeholder="75000" value={newLiquidity} onChange={e => setNewLiquidity(e.target.value)} required />
                                </div>
                                <div>
                                    <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 13, color: "#D1D5DB" }}>New Fee % (optional)</label>
                                    <input className="input" type="number" placeholder="1.5" step="0.1" value={newFee} onChange={e => setNewFee(e.target.value)} />
                                </div>
                            </div>
                            <button type="submit" disabled={loading} className="btn-primary" style={{ width: "100%", opacity: loading ? 0.7 : 1 }}>
                                {loading ? "Updating..." : "💧 Update Liquidity"}
                            </button>
                        </form>
                    </div>
                )}

                {/* QR Tab */}
                {activeTab === "qr" && (
                    <div className="glass" style={{ padding: 28 }}>
                        <h2 style={{ margin: "0 0 8px", fontSize: 20, fontWeight: 800 }}>Generate QR Code</h2>
                        <p style={{ color: "#9CA3AF", fontSize: 14, marginBottom: 20 }}>When a user arrives, generate a QR code for them to scan to verify physical presence.</p>
                        <form onSubmit={handleGenerateQR}>
                            <div style={{ marginBottom: 16 }}>
                                <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 13, color: "#D1D5DB" }}>Node ID</label>
                                <input className="input" placeholder="Fetching automatically..." value={qrNodeId} readOnly style={{ opacity: 0.7, cursor: "not-allowed" }} />
                                {!qrNodeId && wallet && <p style={{ fontSize: 12, color: '#F87171', marginTop: 4 }}>You must register this wallet as a Node first.</p>}
                            </div>
                            <div style={{ marginBottom: 24 }}>
                                <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 13, color: "#D1D5DB" }}>Transaction ID</label>
                                <input className="input" placeholder="Transaction UUID from user" value={qrTxId} onChange={e => setQrTxId(e.target.value)} required />
                            </div>
                            <button type="submit" disabled={loading} className="btn-primary" style={{ width: "100%", opacity: loading ? 0.7 : 1 }}>
                                {loading ? "Generating..." : "📲 Generate QR Payload"}
                            </button>
                        </form>
                        {qrData && (
                            <div style={{ marginTop: 24, padding: 24, background: "rgba(99,102,241,0.05)", border: "1px solid rgba(99,102,241,0.2)", borderRadius: 12, textAlign: "center" }}>
                                <div style={{ fontWeight: 700, color: "#818CF8", marginBottom: 16, fontSize: 16 }}>✅ QR Code Ready — Show to User</div>
                                <div style={{ display: "inline-block", padding: 16, background: "white", borderRadius: 12, marginBottom: 16 }}>
                                    <QRCodeSVG value={qrData.qr_payload} size={240} level="H" />
                                </div>
                                <div style={{ fontSize: 13, color: "#9CA3AF", marginBottom: 8 }}>⏱ Expires in {qrData.expires_in_seconds}s — user scans this to verify presence</div>
                                <div style={{ fontFamily: "monospace", fontSize: 10, wordBreak: "break-all", color: "#6B7280", background: "rgba(0,0,0,0.3)", padding: 10, borderRadius: 8, textAlign: "left" }}>{qrData.qr_payload}</div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

export default function NodeDashboardPage() {
    return (
        <AuthGuard requiredRole="node">
            <NodeDashboardContent />
        </AuthGuard>
    );
}
