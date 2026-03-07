"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { adminApi } from "@/lib/api";

export default function AdminLoginPage() {
    const router = useRouter();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(false);

    const handleLogin = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        try {
            const res = await adminApi.login(email, password);
            if (res.success && res.token) {
                localStorage.setItem("admin_token", res.token);
                router.push("/admin/dashboard");
            }
        } catch (err) {
            setError(err.message || "Invalid credentials");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{
            minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
            background: "#080C14", fontFamily: "Inter, system-ui, sans-serif",
        }}>
            {/* Ambient glow */}
            <div style={{ position: "fixed", top: "-20%", left: "-10%", width: "60vw", height: "60vw", background: "radial-gradient(circle, rgba(244,63,94,0.08) 0%, transparent 60%)", pointerEvents: "none" }} />

            <div style={{
                width: "100%", maxWidth: 420, padding: 40,
                background: "rgba(15,20,30,0.95)", border: "1px solid rgba(244,63,94,0.2)",
                borderRadius: 24, backdropFilter: "blur(20px)",
                boxShadow: "0 25px 50px rgba(0,0,0,0.5)",
            }}>
                {/* Header */}
                <div style={{ textAlign: "center", marginBottom: 36 }}>
                    <div style={{
                        width: 56, height: 56, margin: "0 auto 16px",
                        background: "linear-gradient(135deg, #F43F5E, #E11D48)",
                        borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 28, boxShadow: "0 8px 24px rgba(244,63,94,0.4)",
                    }}>🛡️</div>
                    <h1 style={{ margin: "0 0 8px", fontSize: 28, fontWeight: 800, color: "#F9FAFB" }}>Admin Login</h1>
                    <p style={{ margin: 0, fontSize: 14, color: "#6B7280" }}>SYNTROPY Network Administration</p>
                </div>

                {/* Error */}
                {error && (
                    <div style={{
                        padding: "12px 16px", marginBottom: 20,
                        background: "rgba(244,63,94,0.1)", border: "1px solid rgba(244,63,94,0.3)",
                        borderRadius: 10, color: "#F43F5E", fontSize: 14,
                    }}>
                        ⚠️ {error}
                    </div>
                )}

                {/* Form */}
                <form onSubmit={handleLogin}>
                    <div style={{ marginBottom: 20 }}>
                        <label style={{ display: "block", marginBottom: 8, fontWeight: 600, fontSize: 14, color: "#9CA3AF" }}>
                            Email Address
                        </label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="admin@syntropy.io"
                            required
                            style={{
                                width: "100%", padding: "14px 16px", fontSize: 15,
                                background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
                                borderRadius: 12, color: "#F9FAFB", outline: "none",
                                transition: "border-color 0.2s",
                                boxSizing: "border-box",
                            }}
                            onFocus={(e) => e.target.style.borderColor = "rgba(244,63,94,0.5)"}
                            onBlur={(e) => e.target.style.borderColor = "rgba(255,255,255,0.1)"}
                        />
                    </div>

                    <div style={{ marginBottom: 28 }}>
                        <label style={{ display: "block", marginBottom: 8, fontWeight: 600, fontSize: 14, color: "#9CA3AF" }}>
                            Password
                        </label>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••••"
                            required
                            style={{
                                width: "100%", padding: "14px 16px", fontSize: 15,
                                background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
                                borderRadius: 12, color: "#F9FAFB", outline: "none",
                                transition: "border-color 0.2s",
                                boxSizing: "border-box",
                            }}
                            onFocus={(e) => e.target.style.borderColor = "rgba(244,63,94,0.5)"}
                            onBlur={(e) => e.target.style.borderColor = "rgba(255,255,255,0.1)"}
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={loading || !email || !password}
                        style={{
                            width: "100%", padding: "16px", fontSize: 16, fontWeight: 700,
                            background: loading ? "rgba(244,63,94,0.5)" : "linear-gradient(135deg, #F43F5E, #E11D48)",
                            color: "white", border: "none", borderRadius: 12, cursor: loading ? "wait" : "pointer",
                            boxShadow: "0 4px 15px rgba(244,63,94,0.4)",
                            transition: "transform 0.2s, box-shadow 0.2s",
                        }}
                    >
                        {loading ? "Authenticating..." : "🔐 Login to Admin Panel"}
                    </button>
                </form>

                {/* Back link */}
                <div style={{ textAlign: "center", marginTop: 24 }}>
                    <a href="/" style={{ color: "#6B7280", fontSize: 13, textDecoration: "none" }}>
                        ← Back to SYNTROPY
                    </a>
                </div>
            </div>
        </div>
    );
}
