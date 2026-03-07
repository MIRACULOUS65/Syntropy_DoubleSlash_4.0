"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./AuthContext";

/**
 * AuthGuard — wraps any page that requires authentication + a specific role.
 * Usage: <AuthGuard requiredRole="user">...</AuthGuard>
 */
export default function AuthGuard({ children, requiredRole }) {
    const { isAuthenticated, role, loading } = useAuth();
    const router = useRouter();

    useEffect(() => {
        if (loading) return;
        if (!isAuthenticated) {
            router.replace("/");
            return;
        }
        if (requiredRole && role !== requiredRole) {
            // Wrong role — redirect to their correct dashboard
            router.replace(role === "user" ? "/user/map" : "/node/dashboard");
        }
    }, [loading, isAuthenticated, role, requiredRole, router]);

    if (loading || !isAuthenticated || (requiredRole && role !== requiredRole)) {
        return (
            <div style={{
                minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
                background: "#080C14", flexDirection: "column", gap: 16,
            }}>
                <div style={{ width: 40, height: 40, border: "3px solid #6366F1", borderTop: "3px solid transparent", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
                <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            </div>
        );
    }

    return children;
}
