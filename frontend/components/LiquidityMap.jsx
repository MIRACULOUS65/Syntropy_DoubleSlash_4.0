"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";

// ─── Dynamically import Leaflet (no SSR) ─────────────────────────────────────
const MapContainer = dynamic(
  () => import("react-leaflet").then((m) => m.MapContainer),
  { ssr: false }
);
const TileLayer = dynamic(
  () => import("react-leaflet").then((m) => m.TileLayer),
  { ssr: false }
);
const Marker = dynamic(
  () => import("react-leaflet").then((m) => m.Marker),
  { ssr: false }
);
const Popup = dynamic(
  () => import("react-leaflet").then((m) => m.Popup),
  { ssr: false }
);
const Circle = dynamic(
  () => import("react-leaflet").then((m) => m.Circle),
  { ssr: false }
);
const useMap = dynamic(
  () => import("react-leaflet").then((m) => m.useMap),
  { ssr: false }
);

// ─── Node Marker Icon Factory ─────────────────────────────────────────────────
function getNodeIcon(node) {
  if (typeof window === "undefined") return null;
  const L = require("leaflet");

  const color = node.is_verified
    ? node.reputation >= 70 ? "#10B981" : "#6366F1"
    : "#F59E0B";

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40">
      <defs>
        <radialGradient id="g${node.id}" cx="50%" cy="30%" r="60%">
          <stop offset="0%" stop-color="${color}" stop-opacity="1"/>
          <stop offset="100%" stop-color="${color}" stop-opacity="0.7"/>
        </radialGradient>
        <filter id="shadow">
          <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="${color}" flood-opacity="0.5"/>
        </filter>
      </defs>
      <path d="M16 0C7.16 0 0 7.16 0 16c0 10.67 16 24 16 24s16-13.33 16-24C32 7.16 24.84 0 16 0z" 
            fill="url(#g${node.id})" filter="url(#shadow)"/>
      <circle cx="16" cy="15" r="6" fill="white" opacity="0.9"/>
    </svg>
  `;

  return L.divIcon({
    className: "",
    html: svg,
    iconSize: [32, 40],
    iconAnchor: [16, 40],
    popupAnchor: [0, -40],
  });
}

// ─── User Location Icon ────────────────────────────────────────────────────────
function getUserIcon() {
  if (typeof window === "undefined") return null;
  const L = require("leaflet");

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="8" fill="#6366F1" opacity="0.3"/>
      <circle cx="12" cy="12" r="5" fill="#6366F1"/>
      <circle cx="12" cy="12" r="2.5" fill="white"/>
    </svg>
  `;

  return L.divIcon({
    className: "",
    html: svg,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

// ─── Map Recenter Component ───────────────────────────────────────────────────
function RecenterMap({ lat, lng }) {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
  }, []);
  return null;
}

// ─── Main LiquidityMap Component ─────────────────────────────────────────────
export default function LiquidityMap({
  nodes = [],
  userLat = 22.5726,
  userLng = 88.3639,
  selectedNodeId = null,
  onNodeSelect = () => { },
  bestNodeId = null,
  height = "100%",
}) {
  return (
    <div style={{ height, width: "100%", borderRadius: "16px", overflow: "hidden" }}>
      <MapContainer
        center={[userLat, userLng]}
        zoom={11}
        style={{ height: "100%", width: "100%" }}
        zoomControl={true}
        attributionControl={false}
      >
        {/* Dark OpenStreetMap tiles — no API key required */}
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* User location */}
        {typeof window !== "undefined" && (
          <Marker
            position={[userLat, userLng]}
            icon={getUserIcon()}
          >
            <Popup>
              <div style={{ color: "#F9FAFB", fontFamily: "Inter, sans-serif", minWidth: 130 }}>
                <strong style={{ color: "#818CF8" }}>Your Location</strong>
              </div>
            </Popup>
          </Marker>
        )}

        {/* Search radius circle */}
        <Circle
          center={[userLat, userLng]}
          radius={5000}
          pathOptions={{
            color: "rgba(99, 102, 241, 0.4)",
            fillColor: "rgba(99, 102, 241, 0.04)",
            weight: 1,
            dashArray: "6 6",
          }}
        />

        {/* Node markers */}
        {nodes.map((node) => {
          const isSelected = node.id === selectedNodeId;
          const isBest = node.id === bestNodeId;

          return typeof window !== "undefined" ? (
            <Marker
              key={node.id}
              position={[node.latitude, node.longitude]}
              icon={getNodeIcon(node)}
              eventHandlers={{ click: () => onNodeSelect(node) }}
            >
              <Popup>
                <div style={{
                  color: "#F9FAFB",
                  fontFamily: "Inter, sans-serif",
                  minWidth: 180,
                  fontSize: "13px",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <strong style={{ color: "#818CF8", fontSize: 15 }}>{node.name}</strong>
                    {isBest && <span style={{
                      background: "rgba(16,185,129,0.2)", color: "#10B981",
                      padding: "2px 8px", borderRadius: 999, fontSize: 11, fontWeight: 700
                    }}>BEST</span>}
                    {node.is_verified && <span style={{
                      background: "rgba(99,102,241,0.2)", color: "#818CF8",
                      padding: "2px 8px", borderRadius: 999, fontSize: 11
                    }}>✓ Verified</span>}
                  </div>

                  <div style={{ display: "grid", gap: 4 }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#9CA3AF" }}>Liquidity</span>
                      <strong>₹{(node.liquidity / 100).toLocaleString()}</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#9CA3AF" }}>Fee</span>
                      <strong>{node.fee}%</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#9CA3AF" }}>Reputation</span>
                      <strong style={{ color: node.reputation >= 70 ? "#10B981" : "#F59E0B" }}>
                        {node.reputation}/100
                      </strong>
                    </div>
                    {node.distance_km !== undefined && (
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#9CA3AF" }}>Distance</span>
                        <strong>{node.distance_km} km</strong>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => onNodeSelect(node)}
                    style={{
                      marginTop: 12,
                      width: "100%",
                      padding: "8px",
                      background: "linear-gradient(135deg, #6366F1, #8B5CF6)",
                      border: "none",
                      borderRadius: 8,
                      color: "white",
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: "pointer",
                    }}
                  >
                    Select Node →
                  </button>
                </div>
              </Popup>
            </Marker>
          ) : null;
        })}
      </MapContainer>
    </div>
  );
}
