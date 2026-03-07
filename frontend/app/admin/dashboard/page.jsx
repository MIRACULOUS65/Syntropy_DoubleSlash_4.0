"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { adminApi, fmt } from "@/lib/api";

const TABS = ["overview", "nodes", "users", "transactions"];

export default function AdminDashboard() {
    const router = useRouter();
    const [token, setToken] = useState(null);
    const [tab, setTab] = useState("overview");
    const [stats, setStats] = useState(null);
    const [nodes, setNodes] = useState([]);
    const [users, setUsers] = useState([]);
    const [transactions, setTransactions] = useState([]);
    const [txFilter, setTxFilter] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [verifying, setVerifying] = useState(null); // node_id being verified

    // Auth check
    useEffect(() => {
        const t = localStorage.getItem("admin_token");
        if (!t) { router.push("/admin/login"); return; }
        setToken(t);
    }, [router]);

    // Load data when token is available
    const loadData = useCallback(async () => {
        if (!token) return;
        setLoading(true); setError(null);
        try {
            const [s, n, u, t] = await Promise.all([
                adminApi.getStats(token),
                adminApi.getNodes(token),
                adminApi.getUsers(token),
                adminApi.getTransactions(token, txFilter || undefined),
            ]);
            setStats(s.data);
            setNodes(n.data || []);
            setUsers(u.data || []);
            setTransactions(t.data || []);
        } catch (err) {
            if (err.message?.includes("401") || err.message?.includes("expired")) {
                localStorage.removeItem("admin_token");
                router.push("/admin/login");
                return;
            }
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [token, txFilter, router]);

    useEffect(() => { loadData(); }, [loadData]);

    // Verify node handler
    const handleVerify = async (nodeId) => {
        setVerifying(nodeId);
        try {
            await adminApi.verifyNode(nodeId, token);
            // Refresh nodes
            const res = await adminApi.getNodes(token);
            setNodes(res.data || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setVerifying(null);
        }
    };

    // Logout
    const handleLogout = () => {
        localStorage.removeItem("admin_token");
        router.push("/");
    };

    if (!token) return null;

    const statCards = stats ? [
        { label: "Total Users", value: stats.total_users, icon: "👥", color: "#6366F1" },
        { label: "Active Nodes", value: stats.total_nodes, icon: "🏪", color: "#10B981" },
        { label: "Transactions", value: stats.total_transactions, icon: "📊", color: "#F59E0B" },
        { label: "Pending", value: stats.pending_transactions, icon: "⏳", color: "#8B5CF6" },
        { label: "Completed", value: stats.completed_transactions, icon: "✅", color: "#10B981" },
        { label: "Disputed", value: stats.disputed_transactions, icon: "⚠️", color: "#F43F5E" },
    ] : [];

    // ── Shared styles ──────────────────────────────────────────────────────────
    const thStyle = {
        padding: "12px 16px", textAlign: "left", fontSize: 12, fontWeight: 700,
        color: "#6B7280", textTransform: "uppercase", letterSpacing: 0.5,
        borderBottom: "1px solid rgba(255,255,255,0.06)",
    };
    const tdStyle = {
        padding: "14px 16px", fontSize: 14, color: "#D1D5DB",
        borderBottom: "1px solid rgba(255,255,255,0.04)",
    };
    const badgeStyle = (color) => ({
        display: "inline-block", padding: "4px 10px", borderRadius: 8,
        fontSize: 12, fontWeight: 600, color,
        background: `${color}15`, border: `1px solid ${color}30`,
    });

    return (
        <div style={{ minHeight: "100vh", background: "#080C14", color: "#F9FAFB", fontFamily: "Inter, system-ui, sans-serif" }}>
            {/* ── Navbar ────────────────────────────────────────────────────────── */}
            <nav style={{
                position: "sticky", top: 0, zIndex: 100,
                display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "14px 32px",
                background: "rgba(8,12,20,0.92)", backdropFilter: "blur(20px)",
                borderBottom: "1px solid rgba(244,63,94,0.15)",
            }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{
                        width: 36, height: 36, background: "linear-gradient(135deg, #F43F5E, #E11D48)",
                        borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 18, fontWeight: 900, color: "white",
                    }}>S</div>
                    <span style={{ fontSize: 20, fontWeight: 800, color: "#F9FAFB" }}>SYNTROPY</span>
                    <span style={{
                        padding: "4px 10px", borderRadius: 8, fontSize: 11, fontWeight: 700,
                        background: "rgba(244,63,94,0.15)", color: "#F43F5E", border: "1px solid rgba(244,63,94,0.3)",
                    }}>ADMIN</span>
                </div>
                <button onClick={handleLogout} style={{
                    padding: "8px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600,
                    background: "rgba(244,63,94,0.1)", color: "#F43F5E", border: "1px solid rgba(244,63,94,0.3)",
                    cursor: "pointer",
                }}>Logout</button>
            </nav>

            <div style={{ maxWidth: 1280, margin: "0 auto", padding: "24px 32px" }}>
                {/* ── Tab Navigation ──────────────────────────────────────────────── */}
                <div style={{ display: "flex", gap: 4, marginBottom: 28, background: "rgba(255,255,255,0.03)", borderRadius: 12, padding: 4 }}>
                    {TABS.map(t => (
                        <button key={t} onClick={() => setTab(t)} style={{
                            flex: 1, padding: "12px 16px", borderRadius: 10, fontSize: 14, fontWeight: 600,
                            background: tab === t ? "rgba(244,63,94,0.15)" : "transparent",
                            color: tab === t ? "#F43F5E" : "#6B7280",
                            border: tab === t ? "1px solid rgba(244,63,94,0.3)" : "1px solid transparent",
                            cursor: "pointer", textTransform: "capitalize", transition: "all 0.2s",
                        }}>{t === "overview" ? "📊 Overview" : t === "nodes" ? "🏪 Nodes" : t === "users" ? "👥 Users" : "💸 Transactions"}</button>
                    ))}
                </div>

                {/* ── Error ───────────────────────────────────────────────────────── */}
                {error && (
                    <div style={{ padding: "12px 16px", marginBottom: 20, background: "rgba(244,63,94,0.1)", border: "1px solid rgba(244,63,94,0.3)", borderRadius: 10, color: "#F43F5E", fontSize: 14 }}>
                        ⚠️ {error}
                    </div>
                )}

                {/* ── Loading ─────────────────────────────────────────────────────── */}
                {loading && (
                    <div style={{ textAlign: "center", padding: 60, color: "#6B7280" }}>
                        <div style={{ width: 36, height: 36, border: "3px solid #F43F5E", borderTop: "3px solid transparent", borderRadius: "50%", animation: "spin 0.8s linear infinite", margin: "0 auto 16px" }} />
                        Loading data...
                    </div>
                )}

                {!loading && (
                    <>
                        {/* ════════ OVERVIEW TAB ════════ */}
                        {tab === "overview" && stats && (
                            <div>
                                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16, marginBottom: 32 }}>
                                    {statCards.map(s => (
                                        <div key={s.label} style={{
                                            padding: "24px 20px",
                                            background: "rgba(15,20,30,0.8)", border: `1px solid ${s.color}25`,
                                            borderRadius: 16, textAlign: "center",
                                        }}>
                                            <div style={{ fontSize: 32, marginBottom: 8 }}>{s.icon}</div>
                                            <div style={{ fontSize: 32, fontWeight: 900, color: s.color, marginBottom: 4 }}>{s.value}</div>
                                            <div style={{ fontSize: 13, color: "#6B7280", fontWeight: 600 }}>{s.label}</div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* ════════ NODES TAB ════════ */}
                        {tab === "nodes" && (
                            <div style={{
                                background: "rgba(15,20,30,0.8)", border: "1px solid rgba(255,255,255,0.06)",
                                borderRadius: 16, overflow: "hidden",
                            }}>
                                <div style={{ padding: "20px 24px", borderBottom: "1px solid rgba(255,255,255,0.06)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                    <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>🏪 All Nodes ({nodes.length})</h2>
                                </div>
                                <div style={{ overflowX: "auto" }}>
                                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                                        <thead>
                                            <tr>
                                                {["Name", "Wallet", "Location", "Liquidity", "Fee", "Rep", "Status", "Action"].map(h => (
                                                    <th key={h} style={thStyle}>{h}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {nodes.map(n => (
                                                <tr key={n.id} style={{ transition: "background 0.2s" }}
                                                    onMouseEnter={e => e.currentTarget.style.background = "rgba(255,255,255,0.02)"}
                                                    onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                                                    <td style={tdStyle}>
                                                        <span style={{ fontWeight: 700 }}>{n.name}</span>
                                                    </td>
                                                    <td style={{ ...tdStyle, fontFamily: "monospace", fontSize: 12 }}>
                                                        {fmt.shortAddr(n.wallet_address)}
                                                    </td>
                                                    <td style={{ ...tdStyle, fontSize: 12, color: "#9CA3AF" }}>
                                                        {n.latitude?.toFixed(4)}, {n.longitude?.toFixed(4)}
                                                    </td>
                                                    <td style={tdStyle}>₹{((n.liquidity || 0) / 100).toLocaleString()}</td>
                                                    <td style={tdStyle}>{n.fee}%</td>
                                                    <td style={tdStyle}>
                                                        <span style={badgeStyle(n.reputation >= 70 ? "#10B981" : n.reputation >= 40 ? "#F59E0B" : "#F43F5E")}>
                                                            {n.reputation}/100
                                                        </span>
                                                    </td>
                                                    <td style={tdStyle}>
                                                        {n.is_verified
                                                            ? <span style={badgeStyle("#10B981")}>✓ Verified</span>
                                                            : <span style={badgeStyle("#F59E0B")}>Unverified</span>
                                                        }
                                                    </td>
                                                    <td style={tdStyle}>
                                                        {!n.is_verified ? (
                                                            <button
                                                                onClick={() => handleVerify(n.id)}
                                                                disabled={verifying === n.id}
                                                                style={{
                                                                    padding: "8px 16px", borderRadius: 8, fontSize: 13, fontWeight: 700,
                                                                    background: verifying === n.id ? "rgba(16,185,129,0.3)" : "linear-gradient(135deg, #10B981, #059669)",
                                                                    color: "white", border: "none", cursor: verifying === n.id ? "wait" : "pointer",
                                                                    transition: "transform 0.2s",
                                                                }}>
                                                                {verifying === n.id ? "Verifying..." : "✅ Verify"}
                                                            </button>
                                                        ) : (
                                                            <span style={{ fontSize: 12, color: "#6B7280" }}>—</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                            {nodes.length === 0 && (
                                                <tr><td colSpan={8} style={{ ...tdStyle, textAlign: "center", color: "#6B7280", padding: 40 }}>No nodes registered yet</td></tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* ════════ USERS TAB ════════ */}
                        {tab === "users" && (
                            <div style={{
                                background: "rgba(15,20,30,0.8)", border: "1px solid rgba(255,255,255,0.06)",
                                borderRadius: 16, overflow: "hidden",
                            }}>
                                <div style={{ padding: "20px 24px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                                    <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>👥 All Users ({users.length})</h2>
                                </div>
                                <div style={{ overflowX: "auto" }}>
                                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                                        <thead>
                                            <tr>
                                                {["Wallet Address", "Role", "Last Seen", "Created"].map(h => (
                                                    <th key={h} style={thStyle}>{h}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {users.map(u => (
                                                <tr key={u.wallet_address}
                                                    onMouseEnter={e => e.currentTarget.style.background = "rgba(255,255,255,0.02)"}
                                                    onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                                                    <td style={{ ...tdStyle, fontFamily: "monospace", fontSize: 13 }}>{u.wallet_address}</td>
                                                    <td style={tdStyle}>
                                                        <span style={badgeStyle(u.role === "user" ? "#6366F1" : "#10B981")}>
                                                            {u.role || "user"}
                                                        </span>
                                                    </td>
                                                    <td style={{ ...tdStyle, fontSize: 13, color: "#9CA3AF" }}>
                                                        {u.last_seen ? fmt.timeAgo(u.last_seen) : "—"}
                                                    </td>
                                                    <td style={{ ...tdStyle, fontSize: 13, color: "#9CA3AF" }}>
                                                        {u.created_at ? new Date(u.created_at).toLocaleDateString() : "—"}
                                                    </td>
                                                </tr>
                                            ))}
                                            {users.length === 0 && (
                                                <tr><td colSpan={4} style={{ ...tdStyle, textAlign: "center", color: "#6B7280", padding: 40 }}>No users yet</td></tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* ════════ TRANSACTIONS TAB ════════ */}
                        {tab === "transactions" && (
                            <div style={{
                                background: "rgba(15,20,30,0.8)", border: "1px solid rgba(255,255,255,0.06)",
                                borderRadius: 16, overflow: "hidden",
                            }}>
                                <div style={{ padding: "20px 24px", borderBottom: "1px solid rgba(255,255,255,0.06)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
                                    <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>💸 Transactions ({transactions.length})</h2>
                                    <div style={{ display: "flex", gap: 6 }}>
                                        {["", "pending", "completed", "disputed", "refunded"].map(s => (
                                            <button key={s} onClick={() => setTxFilter(s)} style={{
                                                padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600,
                                                background: txFilter === s ? "rgba(244,63,94,0.15)" : "rgba(255,255,255,0.03)",
                                                color: txFilter === s ? "#F43F5E" : "#6B7280",
                                                border: txFilter === s ? "1px solid rgba(244,63,94,0.3)" : "1px solid rgba(255,255,255,0.06)",
                                                cursor: "pointer", textTransform: "capitalize",
                                            }}>{s || "All"}</button>
                                        ))}
                                    </div>
                                </div>
                                <div style={{ overflowX: "auto" }}>
                                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                                        <thead>
                                            <tr>
                                                {["Tx ID", "User", "Node", "Amount", "Direction", "Status", "Created"].map(h => (
                                                    <th key={h} style={thStyle}>{h}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {transactions.map(t => (
                                                <tr key={t.id}
                                                    onMouseEnter={e => e.currentTarget.style.background = "rgba(255,255,255,0.02)"}
                                                    onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                                                    <td style={{ ...tdStyle, fontFamily: "monospace", fontSize: 12 }}>{fmt.shortAddr(t.id)}</td>
                                                    <td style={{ ...tdStyle, fontFamily: "monospace", fontSize: 12 }}>{fmt.shortAddr(t.user_wallet)}</td>
                                                    <td style={tdStyle}>{t.node_name || fmt.shortAddr(t.node_id)}</td>
                                                    <td style={{ ...tdStyle, fontWeight: 700 }}>₹{((t.amount || 0) / 100).toLocaleString()}</td>
                                                    <td style={tdStyle}>
                                                        <span style={badgeStyle(t.direction === "digital_to_cash" ? "#6366F1" : "#10B981")}>
                                                            {t.direction === "digital_to_cash" ? "💵 → Cash" : "📱 → Digital"}
                                                        </span>
                                                    </td>
                                                    <td style={tdStyle}>
                                                        <span style={badgeStyle(
                                                            t.status === "completed" ? "#10B981" :
                                                                t.status === "disputed" ? "#F43F5E" :
                                                                    t.status === "pending" ? "#F59E0B" : "#6B7280"
                                                        )}>
                                                            {fmt.status(t.status)}
                                                        </span>
                                                    </td>
                                                    <td style={{ ...tdStyle, fontSize: 12, color: "#9CA3AF" }}>
                                                        {t.created_at ? fmt.timeAgo(t.created_at) : "—"}
                                                    </td>
                                                </tr>
                                            ))}
                                            {transactions.length === 0 && (
                                                <tr><td colSpan={7} style={{ ...tdStyle, textAlign: "center", color: "#6B7280", padding: 40 }}>No transactions found</td></tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>

            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
    );
}
