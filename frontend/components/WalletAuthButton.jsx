"use client";

import { useState } from "react";
import { useAuth } from "./AuthContext";
import { useRouter } from "next/navigation";

export default function WalletAuthButton({ role, label, icon, accent = "#6366F1" }) {
    const { login } = useAuth();
    const router = useRouter();
    const [status, setStatus] = useState("idle"); // idle | connecting | signing | done | error
    const [error, setError] = useState(null);

    const handleLogin = async () => {
        setError(null);
        try {
            setStatus("connecting");
            const data = await login(role);
            setStatus("done");
            // Redirect based on role
            if (data.role === "user") {
                router.push("/user/map");
            } else {
                router.push("/node/dashboard");
            }
        } catch (err) {
            setStatus("error");
            setError(err.message || "Something went wrong");
            setTimeout(() => setStatus("idle"), 3000);
        }
    };

    const statusLabel = {
        idle: label,
        connecting: "🦊 Connecting MetaMask...",
        signing: "✍️ Sign message in MetaMask...",
        done: "✅ Authenticated!",
        error: "❌ " + (error || "Error"),
    };

    const isDisabled = status !== "idle" && status !== "error";

    return (
        <div>
            <button
                onClick={handleLogin}
                disabled={isDisabled}
                style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 10,
                    width: "100%",
                    padding: "14px 24px",
                    background: isDisabled
                        ? "rgba(99,102,241,0.3)"
                        : `linear-gradient(135deg, ${accent} 0%, ${accent}CC 100%)`,
                    border: `1px solid ${accent}44`,
                    borderRadius: 12,
                    color: "white",
                    fontWeight: 700,
                    fontSize: 15,
                    cursor: isDisabled ? "not-allowed" : "pointer",
                    transition: "all 0.2s",
                    boxShadow: isDisabled ? "none" : `0 8px 24px ${accent}44`,
                }}
            >
                <span style={{ fontSize: 20 }}>{icon}</span>
                {statusLabel[status]}
            </button>
            {error && status === "error" && (
                <p style={{
                    marginTop: 8, fontSize: 13, color: "#F87171",
                    textAlign: "center", background: "rgba(248,113,113,0.08)",
                    borderRadius: 8, padding: "6px 12px",
                }}>
                    {error}
                </p>
            )}
        </div>
    );
}
