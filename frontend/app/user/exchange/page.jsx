"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { transactionApi, voucherApi, qrApi, nodeApi, getUserLocation, fmt } from "@/lib/api";
import { ethers } from "ethers";
import AuthGuard from "../../../components/AuthGuard";
import { useAuth } from "../../../components/AuthContext";
import { getEscrowContract, ensureAmoyNetwork, inrToMatic, getGasOverrides } from "@/lib/escrowContract";

const STEPS = ["Create Escrow", "Get Voucher", "Travel & Scan QR", "Confirm Exchange", "Done"];

function ExchangeContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const nodeId = searchParams.get("node");
  const type = searchParams.get("type") || "cash";

  const [step, setStep] = useState(0);
  const [node, setNode] = useState(null);
  const [amount, setAmount] = useState("");
  const [transaction, setTransaction] = useState(null);
  const [voucher, setVoucher] = useState(null);
  const [escrowId, setEscrowId] = useState(null);
  const [escrowTxHash, setEscrowTxHash] = useState(null);
  const { wallet: walletAddress } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [qrValue, setQrValue] = useState("");
  const [qrScanning, setQrScanning] = useState(false);
  const [presenceVerified, setPresenceVerified] = useState(false);
  const [userConfirmed, setUserConfirmed] = useState(false);
  const qrRef = useRef(null);
  const scannerRef = useRef(null);

  useEffect(() => {
    if (nodeId) loadNode();
  }, [nodeId]);

  const loadNode = async () => {
    try {
      const res = await nodeApi.getById(nodeId);
      setNode(res.data);
    } catch { }
  };

  // ── Step 1: Create Transaction (On-Chain + DB) ──────────────────────────
  const createEscrow = async () => {
    if (!walletAddress) { setError("Wallet not connected"); return; }
    if (!amount || parseFloat(amount) <= 0) { setError("Enter a valid amount"); return; }
    if (!node?.wallet_address) { setError("Node wallet address not found"); return; }

    setLoading(true); setError(null);
    try {
      // 1. Connect to MetaMask and ensure we're on Polygon Amoy
      const provider = new ethers.BrowserProvider(window.ethereum);
      await ensureAmoyNetwork(provider);
      const signer = await provider.getSigner();

      // 2. Build on-chain tx: lock funds in Escrow contract
      const escrowContract = getEscrowContract(signer);
      const maticValue = inrToMatic(amount);
      const nodeFeePercent = Math.round((node.fee || 1) * 100); // fee% → basis points
      const gasOverrides = await getGasOverrides(provider);

      const tx = await escrowContract.createEscrow(
        node.wallet_address,  // _nodeWallet
        nodeFeePercent,       // _nodeFeePercent (basis points)
        "",                   // _voucherId (filled later)
        { value: maticValue, ...gasOverrides }
      );

      // 3. Wait for mining and extract escrowId from event logs
      const receipt = await tx.wait();
      const createdEvent = receipt.logs
        .map(log => { try { return escrowContract.interface.parseLog(log); } catch { return null; } })
        .find(e => e?.name === "EscrowCreated");

      const onChainEscrowId = createdEvent?.args?.escrowId || null;
      setEscrowId(onChainEscrowId);
      setEscrowTxHash(tx.hash);

      // 4. Record in backend DB (with on-chain references)
      const amountPaise = Math.round(parseFloat(amount) * 100);
      const res = await transactionApi.create({
        user_wallet: walletAddress,
        node_id: nodeId,
        amount: amountPaise,
        direction: type === "cash" ? "digital_to_cash" : "cash_to_digital",
        escrow_tx_hash: tx.hash,
        escrow_id: onChainEscrowId,
      });
      setTransaction(res.data);
      setStep(1);
    } catch (e) {
      const msg = e?.reason || e?.message || "Transaction failed";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  // ── Step 2: Create Voucher ──────────────────────────────────────────────
  const createVoucher = async () => {
    setLoading(true); setError(null);
    try {
      const res = await voucherApi.create({
        transaction_id: transaction.id,
        node_id: nodeId,
        amount: transaction.amount,
        user_wallet: walletAddress,
      });
      setVoucher(res.data);
      setStep(2);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  // ── Step 3: QR Scanning ─────────────────────────────────────────────────
  const fileInputRef = useRef(null);

  const startScanning = async () => {
    setQrScanning(true); setError(null);
    if (typeof window === "undefined") return;

    const { Html5Qrcode } = await import("html5-qrcode");
    const html5QrCode = new Html5Qrcode("qr-reader");
    scannerRef.current = html5QrCode;

    try {
      await html5QrCode.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        async (decodedText) => {
          await html5QrCode.stop();
          scannerRef.current = null;
          setQrScanning(false);
          await handleQRScan(decodedText);
        },
        () => { }
      );
    } catch (e) {
      setError("Camera access denied. Try uploading a photo instead.");
      setQrScanning(false);
    }
  };

  const stopScanning = async () => {
    try {
      if (scannerRef.current) {
        await scannerRef.current.stop();
        scannerRef.current = null;
      }
    } catch { }
    setQrScanning(false);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null); setLoading(true);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const html5QrCode = new Html5Qrcode("qr-file-reader");
      const decodedText = await html5QrCode.scanFile(file, true);
      await handleQRScan(decodedText);
    } catch (err) {
      setError("Could not read QR code from image. Make sure the QR code is clearly visible.");
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleQRScan = async (rawPayload) => {
    setLoading(true); setError(null);
    try {
      // Decode base64 QR payload
      let payload;
      try {
        payload = JSON.parse(atob(rawPayload));
      } catch {
        throw new Error("Invalid QR code format");
      }

      const { n: nonce } = payload;
      if (!nonce) throw new Error("Nonce missing from QR code");

      // Sign nonce with user's wallet
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const signature = await signer.signMessage(nonce);

      // Verify with backend
      const res = await qrApi.verify(nonce, walletAddress, signature, transaction.id);
      if (res.success) {
        setPresenceVerified(true);
        setQrValue(nonce);
        setStep(3);
      }
    } catch (e) {
      setError(`QR verification failed: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Demo: simulate QR scan (for hackathon demo)
  const simulateQRScan = () => {
    setPresenceVerified(true);
    setStep(3);
  };

  // ── Step 4: Confirm Exchange (On-Chain + DB) ───────────────────────────
  const confirmExchange = async () => {
    setLoading(true); setError(null);
    try {
      // 1. On-chain: call confirmUser on the Escrow contract
      if (escrowId) {
        const provider = new ethers.BrowserProvider(window.ethereum);
        await ensureAmoyNetwork(provider);
        const signer = await provider.getSigner();
        const escrowContract = getEscrowContract(signer);
        const gasOverrides = await getGasOverrides(provider);

        try {
          const tx = await escrowContract.confirmUser(escrowId, gasOverrides);
          await tx.wait();
        } catch (onChainErr) {
          const reason = onChainErr?.reason || onChainErr?.message || "";
          if (reason.includes("presence not verified")) {
            // Backend's recordPresence tx may not have mined yet — wait and retry once
            setError("Waiting for on-chain presence verification to confirm... Retrying in 5s.");
            await new Promise(r => setTimeout(r, 5000));
            setError(null);
            const retryTx = await escrowContract.confirmUser(escrowId, gasOverrides);
            await retryTx.wait();
          } else {
            throw onChainErr;
          }
        }
      }

      // 2. Update backend DB
      await transactionApi.confirm(transaction.id, "user", walletAddress);
      setUserConfirmed(true);
      setStep(4);
    } catch (e) {
      const msg = e?.reason || e?.message || "Confirmation failed";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  if (!nodeId) return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-primary)" }}>
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>⚠️</div>
        <p style={{ color: "#9CA3AF" }}>No node selected.</p>
        <Link href="/user/map" className="btn-primary" style={{ marginTop: 16, display: "inline-flex" }}>← Find Nodes</Link>
      </div>
    </div>
  );

  return (
    <div className="hero-bg" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div style={{
        display: "flex", alignItems: "center", gap: 16,
        padding: "16px 24px",
        background: "rgba(8,12,20,0.9)", backdropFilter: "blur(20px)",
        borderBottom: "1px solid var(--border)",
      }}>
        <Link href="/user/map" style={{ color: "#9CA3AF", textDecoration: "none", fontSize: 20 }}>←</Link>
        <h1 className="font-display" style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
          {type === "cash" ? "💵 Get Cash" : "📱 Get Digital"} Exchange
        </h1>
        {walletAddress && (
          <div className="badge badge-accent" style={{ marginLeft: "auto" }}>
            {fmt.shortAddr(walletAddress)}
          </div>
        )}
      </div>

      <div style={{ maxWidth: 680, margin: "0 auto", padding: "32px 24px", width: "100%" }}>
        {/* ── Progress Steps ─────────────────────────────────────────────── */}
        <div style={{ display: "flex", marginBottom: 36, position: "relative" }}>
          {/* Progress line */}
          <div style={{
            position: "absolute", top: 14, left: 14, right: 14, height: 2,
            background: "var(--border)", zIndex: 0,
          }} />
          <div style={{
            position: "absolute", top: 14, left: 14, height: 2,
            background: "linear-gradient(135deg, #6366F1, #8B5CF6)",
            width: `${(step / (STEPS.length - 1)) * 100}%`,
            transition: "width 0.5s ease",
            zIndex: 1,
          }} />
          {STEPS.map((s, i) => (
            <div key={s} style={{
              flex: 1, display: "flex", flexDirection: "column", alignItems: "center",
              position: "relative", zIndex: 2,
            }}>
              <div style={{
                width: 28, height: 28, borderRadius: "50%",
                background: i <= step
                  ? "linear-gradient(135deg, #6366F1, #8B5CF6)"
                  : "var(--bg-card)",
                border: `2px solid ${i <= step ? "#6366F1" : "var(--border)"}`,
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 12, fontWeight: 700, color: "white",
                transition: "all 0.3s",
              }}>
                {i < step ? "✓" : i + 1}
              </div>
              <span style={{
                fontSize: 10, color: i <= step ? "#818CF8" : "#6B7280",
                marginTop: 6, textAlign: "center", fontWeight: i === step ? 700 : 400,
                whiteSpace: "nowrap",
              }}>
                {s}
              </span>
            </div>
          ))}
        </div>

        {/* ── Node Info Card ─────────────────────────────────────────────── */}
        {node && (
          <div className="glass" style={{ padding: 20, marginBottom: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <span style={{ fontWeight: 700, fontSize: 16 }}>{node.name}</span>
                  {node.is_verified && <span className="badge badge-success">✓ Verified</span>}
                </div>
                <div style={{ color: "#9CA3AF", fontSize: 13 }}>
                  💧 ₹{(node.liquidity / 100).toLocaleString()} available
                  &nbsp;•&nbsp; Fee: {node.fee}%
                  &nbsp;•&nbsp; Rep: {node.reputation}/100
                </div>
              </div>
              <div style={{
                fontSize: 28, fontWeight: 900,
                color: node.reputation >= 70 ? "#10B981" : "#F59E0B",
              }}>
                {node.reputation >= 70 ? "🟢" : "🟡"}
              </div>
            </div>
          </div>
        )}

        {/* ── Error Display ──────────────────────────────────────────────── */}
        {error && (
          <div style={{
            padding: "12px 16px", marginBottom: 16,
            background: "rgba(244,63,94,0.1)", border: "1px solid rgba(244,63,94,0.3)",
            borderRadius: 10, color: "#F43F5E", fontSize: 14,
          }}>
            ⚠️ {error}
          </div>
        )}

        {/* ── Step Content ────────────────────────────────────────────────── */}
        <div className="glass" style={{ padding: 28 }}>
          {/* Step 0: Create Escrow */}
          {step === 0 && (
            <div>
              <h2 style={{ margin: "0 0 8px", fontSize: 22, fontWeight: 800 }}>
                🔐 Lock Funds in Escrow
              </h2>
              <p style={{ color: "#9CA3AF", marginBottom: 24, fontSize: 14 }}>
                Your funds will be locked in a smart contract on Polygon. Released only after physical exchange is confirmed.
              </p>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: "block", marginBottom: 8, fontWeight: 600, fontSize: 14 }}>
                  Amount (₹)
                </label>
                <input
                  type="number"
                  placeholder="e.g. 2000"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="input"
                  min="100"
                />
                {amount && node && (
                  <div style={{ marginTop: 8, fontSize: 13, color: "#9CA3AF" }}>
                    Fee ({node.fee}%): ₹{((parseFloat(amount) || 0) * node.fee / 100).toFixed(2)}
                    &nbsp;•&nbsp; You receive: ₹{((parseFloat(amount) || 0) * (1 - node.fee / 100)).toFixed(2)}
                  </div>
                )}
              </div>
              <button
                onClick={createEscrow}
                disabled={loading || !amount || !walletAddress}
                className="btn-primary"
                style={{ width: "100%", opacity: loading || !walletAddress ? 0.7 : 1 }}
              >
                {loading ? <><span className="spinner" />Creating Escrow...</> : "✅ Create Escrow"}
              </button>
            </div>
          )}

          {/* Step 1: Get Voucher */}
          {step === 1 && (
            <div>
              <h2 style={{ margin: "0 0 8px", fontSize: 22, fontWeight: 800 }}>
                🎫 Get Your Voucher
              </h2>
              <p style={{ color: "#9CA3AF", marginBottom: 20, fontSize: 14 }}>
                Save this voucher. If you lose internet connectivity, show it at the node to prove your escrow.
              </p>
              <div style={{
                padding: "16px 20px", marginBottom: 24,
                background: "rgba(99,102,241,0.1)", border: "1px solid rgba(99,102,241,0.2)",
                borderRadius: 10,
              }}>
                <div style={{ fontSize: 13, color: "#9CA3AF", marginBottom: 4 }}>Transaction ID</div>
                <div style={{ fontFamily: "monospace", fontSize: 13, wordBreak: "break-all", color: "#818CF8" }}>
                  {transaction?.id}
                </div>
                {escrowTxHash && (
                  <div style={{ marginTop: 8 }}>
                    <div style={{ fontSize: 12, color: "#9CA3AF", marginBottom: 2 }}>On-Chain Tx</div>
                    <a href={`https://amoy.polygonscan.com/tx/${escrowTxHash}`} target="_blank" rel="noopener noreferrer" style={{ fontFamily: "monospace", fontSize: 12, color: "#818CF8", wordBreak: "break-all" }}>
                      {escrowTxHash.slice(0, 16)}...{escrowTxHash.slice(-8)} ↗
                    </a>
                  </div>
                )}
                <div style={{ marginTop: 10, fontSize: 13, color: "#9CA3AF" }}>
                  Amount: <strong style={{ color: "#F9FAFB" }}>₹{(transaction?.amount / 100).toLocaleString()}</strong>
                  &nbsp;•&nbsp; Expires in 1 hour
                </div>
              </div>
              <button
                onClick={createVoucher}
                disabled={loading}
                className="btn-primary"
                style={{ width: "100%", opacity: loading ? 0.7 : 1 }}
              >
                {loading ? <><span className="spinner" />Creating...</> : "🎫 Generate Voucher"}
              </button>
            </div>
          )}

          {/* Step 2: Travel & QR */}
          {step === 2 && (
            <div>
              <h2 style={{ margin: "0 0 8px", fontSize: 22, fontWeight: 800 }}>
                📲 Scan Node QR Code
              </h2>
              <p style={{ color: "#9CA3AF", marginBottom: 16, fontSize: 14 }}>
                Travel to <strong>{node?.name}</strong>. Ask them to display the QR code and scan it.
              </p>

              {voucher && (
                <div style={{
                  padding: "12px 16px", marginBottom: 20,
                  background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.2)",
                  borderRadius: 10, display: "flex", justifyContent: "space-between", alignItems: "center",
                }}>
                  <div>
                    <div style={{ fontWeight: 700, color: "#10B981", marginBottom: 2 }}>
                      {voucher.voucher_id}
                    </div>
                    <div style={{ fontSize: 12, color: "#9CA3AF" }}>
                      Valid until {new Date(voucher.expiry_time).toLocaleTimeString()}
                    </div>
                  </div>
                  <span style={{ fontSize: 24 }}>🎫</span>
                </div>
              )}

              {/* QR Reader div — live camera */}
              <div id="qr-reader" ref={qrRef} style={{
                width: "100%", borderRadius: 12,
                overflow: "hidden", marginBottom: 16,
                display: qrScanning ? "block" : "none",
              }} />
              {/* Hidden div for file scanning */}
              <div id="qr-file-reader" style={{ display: "none" }} />

              {/* Hidden file input for upload */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileUpload}
                style={{ display: "none" }}
                id="qr-upload-input"
              />

              {/* Scanning status */}
              {qrScanning && (
                <div style={{
                  padding: "12px 16px", marginBottom: 12,
                  background: "rgba(99,102,241,0.1)", border: "1px solid rgba(99,102,241,0.2)",
                  borderRadius: 10, textAlign: "center", fontSize: 14, color: "#818CF8",
                }}>
                  📷 Camera active — point at the QR code. It will auto-detect.
                </div>
              )}

              {/* Action buttons */}
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {!qrScanning ? (
                  <button
                    onClick={startScanning}
                    disabled={loading}
                    className="btn-primary"
                    style={{ width: "100%", opacity: loading ? 0.7 : 1 }}
                  >
                    📷 Open Camera & Live Scan
                  </button>
                ) : (
                  <button
                    onClick={stopScanning}
                    className="btn-secondary"
                    style={{ width: "100%", background: "rgba(244,63,94,0.15)", border: "1px solid rgba(244,63,94,0.3)", color: "#F43F5E" }}
                  >
                    ⏹ Stop Scanning
                  </button>
                )}

                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    onClick={() => {
                      if (fileInputRef.current) {
                        fileInputRef.current.removeAttribute("capture");
                        fileInputRef.current.click();
                      }
                    }}
                    disabled={loading || qrScanning}
                    className="btn-secondary"
                    style={{ flex: 1, opacity: loading || qrScanning ? 0.6 : 1 }}
                  >
                    📤 Upload QR Photo
                  </button>
                  <button
                    onClick={() => {
                      if (fileInputRef.current) {
                        fileInputRef.current.setAttribute("capture", "environment");
                        fileInputRef.current.click();
                      }
                    }}
                    disabled={loading || qrScanning}
                    className="btn-secondary"
                    style={{ flex: 1, opacity: loading || qrScanning ? 0.6 : 1 }}
                  >
                    📸 Capture Photo
                  </button>
                </div>

                <button
                  onClick={simulateQRScan}
                  className="btn-secondary"
                  style={{ width: "100%", fontSize: 13, opacity: 0.7 }}
                >
                  🎭 Demo (Simulate Scan)
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Confirm */}
          {step === 3 && (
            <div>
              <div style={{ textAlign: "center", marginBottom: 24 }}>
                <div style={{ fontSize: 56, marginBottom: 12 }}>✅</div>
                <h2 style={{ margin: "0 0 8px", fontSize: 22, fontWeight: 800, color: "#10B981" }}>
                  Presence Verified!
                </h2>
                <p style={{ color: "#9CA3AF", fontSize: 14, margin: 0 }}>
                  Your physical presence has been cryptographically verified.
                  Confirm that cash has been handed to you.
                </p>
              </div>
              <div style={{
                padding: "16px 20px", marginBottom: 24,
                background: "rgba(16,185,129,0.05)", border: "1px solid rgba(16,185,129,0.2)",
                borderRadius: 10,
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                  <span style={{ color: "#9CA3AF" }}>Amount</span>
                  <strong style={{ color: "#10B981" }}>₹{transaction ? (transaction.amount / 100).toLocaleString() : "—"}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#9CA3AF" }}>Node</span>
                  <strong>{node?.name}</strong>
                </div>
              </div>
              <button
                onClick={confirmExchange}
                disabled={loading}
                className="btn-primary"
                style={{ width: "100%", opacity: loading ? 0.7 : 1, background: "linear-gradient(135deg, #10B981, #059669)" }}
              >
                {loading ? <><span className="spinner" />Confirming...</> : "✅ I Received the Cash"}
              </button>
            </div>
          )}

          {/* Step 4: Done */}
          {step === 4 && (
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 72, marginBottom: 16 }}>🎉</div>
              <h2 style={{ fontSize: 26, fontWeight: 800, marginBottom: 8 }}>
                Exchange Complete!
              </h2>
              <p style={{ color: "#9CA3AF", marginBottom: 28, fontSize: 15 }}>
                Funds have been released to {node?.name}. Reputation updated on-chain.
              </p>
              <div style={{
                padding: "16px 20px", marginBottom: 28,
                background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.2)",
                borderRadius: 12, textAlign: "left",
              }}>
                <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10, color: "#10B981" }}>
                  Transaction Summary
                </div>
                {[
                  ["Status", "✅ Completed"],
                  ["Amount", `₹${transaction ? (transaction.amount / 100).toLocaleString() : "—"}`],
                  ["Node", node?.name],
                  ["Tx ID", fmt.shortAddr(transaction?.id)],
                  ...(escrowTxHash ? [["On-Chain Tx", fmt.shortAddr(escrowTxHash)]] : []),
                ].map(([k, v]) => (
                  <div key={k} style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                    <span style={{ color: "#9CA3AF", fontSize: 13 }}>{k}</span>
                    <strong style={{ fontSize: 13 }}>{v}</strong>
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", gap: 12 }}>
                <Link href="/" className="btn-secondary" style={{ flex: 1 }}>🏠 Home</Link>
                <Link href="/user/map" className="btn-primary" style={{ flex: 1 }}>🗺️ Find More Nodes</Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ExchangePage() {
  return (
    <AuthGuard requiredRole="user">
      <Suspense fallback={<div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-primary)", color: "#9CA3AF" }}>Loading...</div>}>
        <ExchangeContent />
      </Suspense>
    </AuthGuard>
  );
}
