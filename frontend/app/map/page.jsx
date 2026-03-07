"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import Link from "next/link";
import { nodeApi, routingApi, getUserLocation, fmt } from "@/lib/api";

const LiquidityMap = dynamic(() => import("@/components/LiquidityMap"), {
  ssr: false,
  loading: () => (
    <div style={{
      height: "100%", background: "var(--bg-card)",
      borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "center",
    }}>
      <div style={{ textAlign: "center", color: "#9CA3AF" }}>
        <div className="spinner" style={{ margin: "0 auto 12px" }} />
        Loading map...
      </div>
    </div>
  ),
});

function MapContent() {
  const searchParams = useSearchParams();
  const type = searchParams.get("type") || "cash";

  const [nodes, setNodes] = useState([]);
  const [userLocation, setUserLocation] = useState({ lat: 22.5726, lng: 88.3639 });
  const [selectedNode, setSelectedNode] = useState(null);
  const [bestNodeId, setBestNodeId] = useState(null);
  const [amount, setAmount] = useState("");
  const [urgency, setUrgency] = useState("normal");
  const [loading, setLoading] = useState(true);
  const [routing, setRouting] = useState(false);
  const [routeResult, setRouteResult] = useState(null);
  const [error, setError] = useState(null);
  const [sortBy, setSortBy] = useState("score");

  useEffect(() => {
    loadNodes();
  }, []);

  const loadNodes = async () => {
    setLoading(true);
    setError(null);
    try {
      const loc = await getUserLocation();
      setUserLocation(loc);
      const res = await nodeApi.getNearby(loc.lat, loc.lng, 15);
      setNodes(res.data || []);
    } catch (err) {
      setError("Could not load nodes. Is the backend running?");
    } finally {
      setLoading(false);
    }
  };

  const findBestRoute = async () => {
    if (!amount || parseFloat(amount) <= 0) return;
    setRouting(true);
    setRouteResult(null);
    try {
      const direction = type === "cash" ? "digital_to_cash" : "cash_to_digital";
      const res = await routingApi.findRoute(
        userLocation.lat, userLocation.lng,
        parseFloat(amount) * 100, // convert to paise
        urgency, direction
      );
      setRouteResult(res);
      if (res.best_node) {
        setBestNodeId(res.best_node.node_id);
        const found = nodes.find((n) => n.id === res.best_node.node_id);
        if (found) setSelectedNode(found);
      }
    } catch (err) {
      setError("Routing engine unavailable. Showing all nodes.");
    } finally {
      setRouting(false);
    }
  };

  const sortedNodes = [...nodes].sort((a, b) => {
    if (sortBy === "distance") return (a.distance_km || 999) - (b.distance_km || 999);
    if (sortBy === "fee") return a.fee - b.fee;
    if (sortBy === "reputation") return b.reputation - a.reputation;
    return b.reputation - a.reputation;
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh", background: "var(--bg-primary)" }}>
      {/* ── Top Bar ───────────────────────────────────────────────────────── */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "14px 24px",
        background: "rgba(8,12,20,0.9)",
        backdropFilter: "blur(20px)",
        borderBottom: "1px solid var(--border)",
        zIndex: 50,
      }}>
        <Link href="/" style={{ display: "flex", alignItems: "center", gap: 8, textDecoration: "none" }}>
          <div style={{
            width: 30, height: 30,
            background: "linear-gradient(135deg, #6366F1, #8B5CF6)",
            borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 14, fontWeight: 900, color: "white",
          }}>S</div>
          <span className="gradient-text font-display" style={{ fontSize: 17, fontWeight: 700 }}>SYNTROPY</span>
        </Link>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            padding: "6px 14px",
            background: type === "cash" ? "rgba(99,102,241,0.15)" : "rgba(16,185,129,0.15)",
            border: `1px solid ${type === "cash" ? "rgba(99,102,241,0.3)" : "rgba(16,185,129,0.3)"}`,
            borderRadius: 999,
            color: type === "cash" ? "#818CF8" : "#10B981",
            fontWeight: 600, fontSize: 13,
          }}>
            {type === "cash" ? "💵 Need Cash" : "📱 Need UPI"}
          </div>
          <button onClick={loadNodes} style={{
            padding: "6px 14px", background: "rgba(255,255,255,0.05)",
            border: "1px solid var(--border)", borderRadius: 8,
            color: "#9CA3AF", cursor: "pointer", fontSize: 13,
          }}>
            ↻ Refresh
          </button>
        </div>
      </div>

      {/* ── Main Content ─────────────────────────────────────────────────── */}
      <div style={{ display: "grid", gridTemplateColumns: "380px 1fr", flex: 1, overflow: "hidden" }}>
        {/* ── Left Panel ────────────────────────────────────────────────── */}
        <div style={{
          display: "flex", flexDirection: "column",
          background: "var(--bg-secondary)",
          borderRight: "1px solid var(--border)",
          overflow: "hidden",
        }}>
          {/* Route Finder */}
          <div style={{ padding: 20, borderBottom: "1px solid var(--border)" }}>
            <h3 style={{ margin: "0 0 14px", fontSize: 15, fontWeight: 700, color: "#F9FAFB" }}>
              🔍 Find Best Node
            </h3>
            <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
              <input
                type="number"
                placeholder="Amount (₹)"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="input"
                style={{ flex: 1, padding: "10px 14px", fontSize: 14 }}
              />
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value)}
                style={{
                  padding: "10px 12px",
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid var(--border)",
                  borderRadius: 8, color: "#F9FAFB", fontSize: 13,
                  cursor: "pointer",
                }}
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">🚨 High</option>
              </select>
            </div>
            <button
              onClick={findBestRoute}
              disabled={routing || !amount}
              className="btn-primary"
              style={{ width: "100%", opacity: routing || !amount ? 0.6 : 1 }}
            >
              {routing ? <><span className="spinner" />Finding...</> : "🚀 Find Best Route"}
            </button>

            {/* Route result summary */}
            {routeResult?.best_node && (
              <div style={{
                marginTop: 12, padding: "10px 14px",
                background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.2)",
                borderRadius: 10, fontSize: 13,
              }}>
                <div style={{ color: "#10B981", fontWeight: 700, marginBottom: 4 }}>
                  ✅ Best: {routeResult.best_node.name}
                </div>
                <div style={{ color: "#9CA3AF" }}>
                  {routeResult.best_node.distance_km}km · {routeResult.best_node.estimated_time_minutes}min · Score: {(routeResult.best_node.score * 100).toFixed(0)}
                </div>
              </div>
            )}
          </div>

          {/* Sort Bar */}
          <div style={{
            display: "flex", gap: 6, padding: "12px 20px",
            borderBottom: "1px solid var(--border)",
          }}>
            <span style={{ fontSize: 12, color: "#6B7280", fontWeight: 600, alignSelf: "center" }}>SORT:</span>
            {["reputation", "distance", "fee"].map((s) => (
              <button
                key={s}
                onClick={() => setSortBy(s)}
                style={{
                  padding: "4px 10px",
                  background: sortBy === s ? "rgba(99,102,241,0.2)" : "transparent",
                  border: `1px solid ${sortBy === s ? "rgba(99,102,241,0.4)" : "var(--border)"}`,
                  borderRadius: 6,
                  color: sortBy === s ? "#818CF8" : "#9CA3AF",
                  fontSize: 12, fontWeight: 600, cursor: "pointer",
                  textTransform: "capitalize",
                }}
              >
                {s}
              </button>
            ))}
          </div>

          {/* Node List */}
          <div style={{ overflow: "auto", flex: 1, padding: "8px 12px" }}>
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 90, marginBottom: 10 }} />
              ))
            ) : error ? (
              <div style={{ padding: 20, color: "#F43F5E", textAlign: "center", fontSize: 14 }}>
                ⚠️ {error}
              </div>
            ) : sortedNodes.length === 0 ? (
              <div style={{ padding: 20, textAlign: "center", color: "#9CA3AF" }}>
                No nodes found nearby. Try a larger radius.
              </div>
            ) : (
              sortedNodes.map((node) => (
                <div
                  key={node.id}
                  onClick={() => setSelectedNode(node)}
                  style={{
                    padding: "14px 16px",
                    marginBottom: 8,
                    background: selectedNode?.id === node.id
                      ? "rgba(99,102,241,0.1)"
                      : "var(--bg-card)",
                    border: `1px solid ${
                      node.id === bestNodeId
                        ? "rgba(16,185,129,0.4)"
                        : selectedNode?.id === node.id
                        ? "rgba(99,102,241,0.4)"
                        : "var(--border)"
                    }`,
                    borderRadius: 12, cursor: "pointer",
                    transition: "all 0.15s",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                        <span style={{ fontWeight: 700, fontSize: 14, color: "#F9FAFB" }}>{node.name}</span>
                        {node.id === bestNodeId && (
                          <span className="badge badge-success" style={{ fontSize: 10 }}>BEST</span>
                        )}
                        {node.is_verified && (
                          <span className="badge badge-accent" style={{ fontSize: 10 }}>✓</span>
                        )}
                      </div>
                      <div style={{ display: "flex", gap: 12, fontSize: 12, color: "#9CA3AF" }}>
                        {node.distance_km !== undefined && (
                          <span>📍 {node.distance_km}km</span>
                        )}
                        <span>💧 ₹{(node.liquidity / 100).toLocaleString()}</span>
                        <span>💸 {node.fee}%</span>
                      </div>
                    </div>
                    <div style={{
                      textAlign: "center",
                      padding: "4px 8px",
                      background: node.reputation >= 70
                        ? "rgba(16,185,129,0.1)"
                        : node.reputation >= 40
                        ? "rgba(245,158,11,0.1)"
                        : "rgba(244,63,94,0.1)",
                      borderRadius: 6,
                    }}>
                      <div style={{
                        fontSize: 14, fontWeight: 800,
                        color: node.reputation >= 70 ? "#10B981" : node.reputation >= 40 ? "#F59E0B" : "#F43F5E",
                      }}>
                        {node.reputation}
                      </div>
                      <div style={{ fontSize: 10, color: "#6B7280" }}>REP</div>
                    </div>
                  </div>

                  {selectedNode?.id === node.id && (
                    <div style={{ marginTop: 12 }}>
                      <Link
                        href={`/exchange?node=${node.id}&type=${type}`}
                        className="btn-primary"
                        style={{ width: "100%", display: "flex", fontSize: 13, padding: "9px 16px" }}
                      >
                        Start Exchange →
                      </Link>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* ── Map ───────────────────────────────────────────────────────── */}
        <div style={{ position: "relative" }}>
          <LiquidityMap
            nodes={sortedNodes}
            userLat={userLocation.lat}
            userLng={userLocation.lng}
            selectedNodeId={selectedNode?.id}
            bestNodeId={bestNodeId}
            onNodeSelect={setSelectedNode}
            height="100%"
          />
        </div>
      </div>
    </div>
  );
}

export default function MapPage() {
  return (
    <Suspense fallback={<div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-primary)", color: "#9CA3AF" }}>Loading map...</div>}>
      <MapContent />
    </Suspense>
  );
}
