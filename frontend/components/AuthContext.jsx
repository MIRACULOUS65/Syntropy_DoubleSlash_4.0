"use client";

import { createContext, useContext, useState, useEffect, useCallback } from "react";

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [wallet, setWallet] = useState(null);   // "0x..."
    const [role, setRole] = useState(null);   // "user" | "node"
    const [token, setToken] = useState(null);   // JWT
    const [profile, setProfile] = useState(null);   // user/node DB row
    const [loading, setLoading] = useState(true);   // hydrating from localStorage

    // ── Hydrate session on mount ───────────────────────────────────────────────
    useEffect(() => {
        const stored = localStorage.getItem("syntropy_token");
        if (stored) {
            try {
                const payload = JSON.parse(atob(stored.split(".")[1]));
                if (payload.exp * 1000 > Date.now()) {
                    setToken(stored);
                    setWallet(payload.wallet_address);
                    setRole(payload.role);
                    // Fetch fresh profile
                    fetch(`${BACKEND}/auth/me`, {
                        headers: { Authorization: `Bearer ${stored}` },
                    })
                        .then((r) => r.json())
                        .then((d) => { if (d.success) setProfile(d.profile); })
                        .catch(() => { });
                } else {
                    localStorage.removeItem("syntropy_token");
                }
            } catch {
                localStorage.removeItem("syntropy_token");
            }
        }
        setLoading(false);
    }, []);

    // ── Connect MetaMask ───────────────────────────────────────────────────────
    const connectWallet = useCallback(async () => {
        if (typeof window.ethereum === "undefined") {
            throw new Error("MetaMask not installed. Please install MetaMask to continue.");
        }
        const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
        return accounts[0]; // returns connected address
    }, []);

    // ── Full login flow: connect → nonce → sign → verify ──────────────────────
    const login = useCallback(async (selectedRole) => {
        // 1. Connect MetaMask
        const address = await connectWallet();

        // 2. Get nonce from backend
        const nonceRes = await fetch(`${BACKEND}/auth/nonce`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ wallet_address: address }),
        });
        const nonceData = await nonceRes.json();
        if (!nonceData.success) throw new Error(nonceData.error || "Nonce fetch failed");

        // 3. Sign message with MetaMask
        const signature = await window.ethereum.request({
            method: "personal_sign",
            params: [nonceData.message, address],
        });

        // 4. Verify signature + get JWT
        const verifyRes = await fetch(`${BACKEND}/auth/verify`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ wallet_address: address, signature, role: selectedRole }),
        });
        const verifyData = await verifyRes.json();
        if (!verifyData.success) throw new Error(verifyData.error || "Auth failed");

        // 5. Store token + update state
        localStorage.setItem("syntropy_token", verifyData.token);
        setToken(verifyData.token);
        setWallet(verifyData.wallet_address);
        setRole(verifyData.role);
        setProfile(verifyData.profile);

        return verifyData;
    }, [connectWallet]);

    // ── Logout ─────────────────────────────────────────────────────────────────
    const logout = useCallback(async () => {
        if (token) {
            try {
                await fetch(`${BACKEND}/auth/logout`, {
                    method: "POST",
                    headers: { Authorization: `Bearer ${token}` },
                });
            } catch { }
        }
        localStorage.removeItem("syntropy_token");
        setToken(null);
        setWallet(null);
        setRole(null);
        setProfile(null);
    }, [token]);

    // ── Auth header helper ─────────────────────────────────────────────────────
    const authHeader = token ? { Authorization: `Bearer ${token}` } : {};

    return (
        <AuthContext.Provider value={{
            wallet, role, token, profile,
            isAuthenticated: !!token,
            isUser: role === "user",
            isNode: role === "node",
            loading,
            login, logout, connectWallet, authHeader,
        }}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
    return ctx;
};
