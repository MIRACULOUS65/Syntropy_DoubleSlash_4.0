// ─── Exchange Screen ─────────────────────────────────────────────────────────
// 5-step flow: Escrow → Voucher → QR Scan → Confirm → Done
import React, { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  TextInput, ActivityIndicator, SafeAreaView, Alert, Linking,
} from 'react-native';
import { ethers } from 'ethers';
import { useAuth } from '../context/AuthContext';
import { transactionApi, voucherApi, qrApi, nodeApi, fmt } from '../lib/api';
import { getEscrowContract, ensureAmoyNetwork, inrToMatic, getGasOverrides } from '../lib/escrowContract';
import { POLYGON_AMOY_RPC } from '../lib/constants';
import StepIndicator from '../components/StepIndicator';
import QRScanner from '../components/QRScanner';
import { colors, spacing, borderRadius, fontSize, fontWeight } from '../styles/theme';
import { LinearGradient } from 'expo-linear-gradient';

export default function ExchangeScreen({ route, navigation }) {
  const { nodeId, type = 'cash' } = route.params || {};
  const { wallet: walletAddress, ethereum } = useAuth();

  const [step, setStep] = useState(0);
  const [node, setNode] = useState(null);
  const [amount, setAmount] = useState('');
  const [transaction, setTransaction] = useState(null);
  const [voucher, setVoucher] = useState(null);
  const [escrowId, setEscrowId] = useState(null);
  const [escrowTxHash, setEscrowTxHash] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showScanner, setShowScanner] = useState(false);
  const [presenceVerified, setPresenceVerified] = useState(false);

  useEffect(() => {
    if (nodeId) loadNode();
  }, [nodeId]);

  const loadNode = async () => {
    try {
      const res = await nodeApi.getById(nodeId);
      setNode(res.data);
    } catch {}
  };

  // ── Step 0: Create Escrow ──────────────────────────────────────────────────
  const createEscrow = async () => {
    if (!walletAddress) { setError('Wallet not connected'); return; }
    if (!amount || parseFloat(amount) <= 0) { setError('Enter a valid amount'); return; }
    if (!node?.wallet_address) { setError('Node wallet address not found'); return; }

    setLoading(true);
    setError(null);
    try {
      // Get the ethereum provider from AuthContext
      const provider = ethereum;
      if (!provider) throw new Error('Wallet not connected. Please reconnect on web.');

      // Ensure Polygon Amoy network
      await ensureAmoyNetwork(provider);

      // Use independent RPC for read-only operations to avoid MM SDK background hang
      const rpcProvider = new ethers.JsonRpcProvider(POLYGON_AMOY_RPC);

      // Ensure Polygon Amoy network
      await ensureAmoyNetwork(provider);

      // Build on-chain tx
      const maticValue = inrToMatic(amount);
      const nodeFeePercent = Math.round((node.fee || 1) * 100);
      const gasOverrides = await getGasOverrides(rpcProvider);
      
      // Get contract interface to encode data
      const escrowContract = getEscrowContract(rpcProvider);
      const data = escrowContract.interface.encodeFunctionData('createEscrow', [
        node.wallet_address,
        nodeFeePercent,
        '',
      ]);

      const txParams = {
        to: escrowContract.target,
        from: walletAddress,
        value: '0x' + maticValue.toString(16),
        data: data,
        gasLimit: '0x' + (600000).toString(16), // hardcoded generous limit
        maxPriorityFeePerGas: '0x' + gasOverrides.maxPriorityFeePerGas.toString(16),
        maxFeePerGas: '0x' + gasOverrides.maxFeePerGas.toString(16),
      };

      // Send tx natively through MetaMask to avoid ethers background RPC polling
      const txHash = await provider.request({
        method: 'eth_sendTransaction',
        params: [txParams],
      });

      setEscrowTxHash(txHash);

      // Wait via independent RPC to bypass MetaMask mobile background socket dropping
      const receipt = await rpcProvider.waitForTransaction(txHash);

      const createdEvent = receipt.logs
        .map(log => { try { return escrowContract.interface.parseLog(log); } catch { return null; } })
        .find(e => e?.name === 'EscrowCreated');

      const onChainEscrowId = createdEvent?.args?.escrowId || null;
      setEscrowId(onChainEscrowId);

      // Record in backend DB
      const amountPaise = Math.round(parseFloat(amount) * 100);
      const res = await transactionApi.create({
        user_wallet: walletAddress,
        node_id: nodeId,
        amount: amountPaise,
        direction: type === 'cash' ? 'digital_to_cash' : 'cash_to_digital',
        escrow_tx_hash: txHash,
        escrow_id: onChainEscrowId,
      });
      setTransaction(res.data);
      setStep(1);
    } catch (e) {
      setError(e?.reason || e?.message || 'Transaction failed');
    } finally {
      setLoading(false);
    }
  };

  // ── Step 1: Create Voucher ─────────────────────────────────────────────────
  const createVoucher = async () => {
    setLoading(true);
    setError(null);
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

  // ── Step 2: QR Scanning ────────────────────────────────────────────────────
  const handleQRScan = async (rawPayload) => {
    setShowScanner(false);
    setLoading(true);
    setError(null);
    try {
      let payload;
      try {
        payload = JSON.parse(atob(rawPayload));
      } catch {
        throw new Error('Invalid QR code format');
      }

      const { n: nonce } = payload;
      if (!nonce) throw new Error('Nonce missing from QR code');

      // Sign nonce with user's wallet
      const provider = ethereum;
      if (!provider) throw new Error('Wallet not connected');

      // Ethers.js verifyMessage on the backend treats the nonce string as UTF-8 text.
      // MetaMask personal_sign requires a hex string payload.
      // To make them match, we must explicitly convert the text nonce into its UTF-8 hex representation.
      const messageHex = ethers.hexlify(ethers.toUtf8Bytes(nonce));

      const signature = await provider.request({
        method: 'personal_sign',
        params: [messageHex, walletAddress],
      });

      // Verify with backend
      const res = await qrApi.verify(nonce, walletAddress, signature, transaction.id);
      if (res.success) {
        setPresenceVerified(true);
        setStep(3);
      }
    } catch (e) {
      setError(`QR verification failed: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const simulateQRScan = () => {
    setPresenceVerified(true);
    setStep(3);
  };

  // ── Step 3: Confirm Exchange ───────────────────────────────────────────────
  const confirmExchange = async () => {
    setLoading(true);
    setError(null);
    try {
      if (escrowId) {
        const provider = ethereum;
        if (!provider) throw new Error('Wallet not connected');

        await ensureAmoyNetwork(provider);
        const rpcProvider = new ethers.JsonRpcProvider(POLYGON_AMOY_RPC);
        const escrowContract = getEscrowContract(rpcProvider);
        const gasOverrides = await getGasOverrides(rpcProvider);
        const data = escrowContract.interface.encodeFunctionData('confirmUser', [escrowId]);

        const txParams = {
          to: escrowContract.target,
          from: walletAddress,
          data: data,
          gasLimit: '0x' + (300000).toString(16),
          maxPriorityFeePerGas: '0x' + gasOverrides.maxPriorityFeePerGas.toString(16),
          maxFeePerGas: '0x' + gasOverrides.maxFeePerGas.toString(16),
        };

        const attemptConfirm = async () => {
          const txHash = await provider.request({
            method: 'eth_sendTransaction',
            params: [txParams],
          });
          await rpcProvider.waitForTransaction(txHash);
        };

        try {
          await attemptConfirm();
        } catch (onChainErr) {
          const reason = onChainErr?.reason || onChainErr?.message || '';
          if (reason.includes('presence not verified') || reason.toLowerCase().includes('reverted')) {
            setError('Waiting for on-chain presence verification... Retrying in 5s.');
            await new Promise(r => setTimeout(r, 5000));
            setError(null);
            await attemptConfirm();
          } else {
            throw onChainErr;
          }
        }
      }

      await transactionApi.confirm(transaction.id, 'user', walletAddress);
      setStep(4);
    } catch (e) {
      setError(e?.reason || e?.message || 'Confirmation failed');
    } finally {
      setLoading(false);
    }
  };

  // ── No node selected ──────────────────────────────────────────────────────
  if (!nodeId) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.emptyState}>
          <Text style={styles.emptyEmoji}>⚠️</Text>
          <Text style={styles.emptyText}>No node selected.</Text>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.backBtnText}>← Find Nodes</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backArrow}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {type === 'cash' ? '💵 Get Cash' : '📱 Get Digital'} Exchange
        </Text>
        {walletAddress && (
          <View style={styles.addrBadge}>
            <Text style={styles.addrBadgeText}>{fmt.shortAddr(walletAddress)}</Text>
          </View>
        )}
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Step Indicator */}
        <StepIndicator currentStep={step} />

        {/* Node Info Card */}
        {node && (
          <View style={styles.nodeCard}>
            <View style={styles.nodeCardRow}>
              <View style={{ flex: 1 }}>
                <View style={styles.nodeNameRow}>
                  <Text style={styles.nodeName}>{node.name}</Text>
                  {node.is_verified && (
                    <View style={styles.verifiedBadge}>
                      <Text style={styles.verifiedText}>✓ Verified</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.nodeDetails}>
                  💧 ₹{(node.liquidity / 100).toLocaleString()} available • Fee: {node.fee}% • Rep: {node.reputation}/100
                </Text>
              </View>
              <Text style={{ fontSize: 24 }}>
                {node.reputation >= 70 ? '🟢' : '🟡'}
              </Text>
            </View>
          </View>
        )}

        {/* Error Display */}
        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>⚠️ {error}</Text>
          </View>
        )}

        {/* Step Content */}
        <View style={styles.stepCard}>
          {/* ── Step 0: Create Escrow ─────────────────────────────────────── */}
          {step === 0 && (
            <View>
              <Text style={styles.stepTitle}>🔐 Lock Funds in Escrow</Text>
              <Text style={styles.stepDesc}>
                Your funds will be locked in a smart contract on Polygon. Released only after physical exchange is confirmed.
              </Text>

              <Text style={styles.inputLabel}>Amount (₹)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 2000"
                placeholderTextColor={colors.textMuted}
                value={amount}
                onChangeText={setAmount}
                keyboardType="numeric"
              />

              {amount && node && (
                <Text style={styles.feeInfo}>
                  Fee ({node.fee}%): ₹{((parseFloat(amount) || 0) * node.fee / 100).toFixed(2)}
                  {' • '}You receive: ₹{((parseFloat(amount) || 0) * (1 - node.fee / 100)).toFixed(2)}
                </Text>
              )}

              <TouchableOpacity
                style={[styles.actionBtn, (loading || !amount) && styles.actionBtnDisabled]}
                onPress={createEscrow}
                disabled={loading || !amount || !walletAddress}
              >
                <LinearGradient colors={['#6366F1', '#8B5CF6']} style={styles.actionBtnGradient}>
                  {loading ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <Text style={styles.actionBtnText}>✅ Create Escrow</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          )}

          {/* ── Step 1: Get Voucher ──────────────────────────────────────── */}
          {step === 1 && (
            <View>
              <Text style={styles.stepTitle}>🎫 Get Your Voucher</Text>
              <Text style={styles.stepDesc}>
                Save this voucher. If you lose connectivity, show it at the node to prove your escrow.
              </Text>

              <View style={styles.infoCard}>
                <Text style={styles.infoLabel}>Transaction ID</Text>
                <Text style={styles.infoValue}>{transaction?.id}</Text>

                {escrowTxHash && (
                  <View style={{ marginTop: spacing.sm }}>
                    <Text style={styles.infoLabel}>On-Chain Tx</Text>
                    <TouchableOpacity
                      onPress={() => Linking.openURL(`https://amoy.polygonscan.com/tx/${escrowTxHash}`)}
                    >
                      <Text style={[styles.infoValue, { textDecorationLine: 'underline' }]}>
                        {fmt.shortAddr(escrowTxHash)} ↗
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                <Text style={[styles.infoLabel, { marginTop: spacing.md }]}>Amount</Text>
                <Text style={styles.infoValueBold}>
                  ₹{transaction ? (transaction.amount / 100).toLocaleString() : '—'} • Expires in 1 hour
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.actionBtn, loading && styles.actionBtnDisabled]}
                onPress={createVoucher}
                disabled={loading}
              >
                <LinearGradient colors={['#6366F1', '#8B5CF6']} style={styles.actionBtnGradient}>
                  {loading ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <Text style={styles.actionBtnText}>🎫 Generate Voucher</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          )}

          {/* ── Step 2: QR Scan ──────────────────────────────────────────── */}
          {step === 2 && (
            <View>
              <Text style={styles.stepTitle}>📲 Scan Node QR Code</Text>
              <Text style={styles.stepDesc}>
                Travel to <Text style={{ fontWeight: fontWeight.bold, color: colors.textPrimary }}>{node?.name}</Text>. Ask them to display the QR code and scan it.
              </Text>

              {voucher && (
                <View style={styles.voucherCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.voucherIdText}>{voucher.voucher_id}</Text>
                    <Text style={styles.voucherExpiry}>
                      Valid until {new Date(voucher.expiry_time).toLocaleTimeString()}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 24 }}>🎫</Text>
                </View>
              )}

              {showScanner ? (
                <QRScanner
                  onScan={handleQRScan}
                  onClose={() => setShowScanner(false)}
                />
              ) : (
                <View style={styles.scanActions}>
                  <TouchableOpacity
                    style={[styles.actionBtn, loading && styles.actionBtnDisabled]}
                    onPress={() => setShowScanner(true)}
                    disabled={loading}
                  >
                    <LinearGradient colors={['#6366F1', '#8B5CF6']} style={styles.actionBtnGradient}>
                      <Text style={styles.actionBtnText}>📷 Open Camera & Scan QR</Text>
                    </LinearGradient>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.demoBtn} onPress={simulateQRScan}>
                    <Text style={styles.demoBtnText}>🎭 Demo (Simulate Scan)</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          {/* ── Step 3: Confirm ──────────────────────────────────────────── */}
          {step === 3 && (
            <View style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: 48, marginBottom: spacing.md }}>✅</Text>
              <Text style={[styles.stepTitle, { color: colors.success, textAlign: 'center' }]}>
                Presence Verified!
              </Text>
              <Text style={[styles.stepDesc, { textAlign: 'center' }]}>
                Your physical presence has been cryptographically verified. Confirm that cash has been handed to you.
              </Text>

              <View style={[styles.infoCard, { width: '100%', marginVertical: spacing.xl }]}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Amount</Text>
                  <Text style={[styles.summaryValue, { color: colors.success }]}>
                    ₹{transaction ? (transaction.amount / 100).toLocaleString() : '—'}
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Node</Text>
                  <Text style={styles.summaryValue}>{node?.name}</Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.actionBtn, loading && styles.actionBtnDisabled, { width: '100%' }]}
                onPress={confirmExchange}
                disabled={loading}
              >
                <LinearGradient colors={['#10B981', '#059669']} style={styles.actionBtnGradient}>
                  {loading ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <Text style={styles.actionBtnText}>✅ I Received the Cash</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          )}

          {/* ── Step 4: Done ─────────────────────────────────────────────── */}
          {step === 4 && (
            <View style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: 64, marginBottom: spacing.lg }}>🎉</Text>
              <Text style={[styles.stepTitle, { textAlign: 'center', fontSize: 24 }]}>
                Exchange Complete!
              </Text>
              <Text style={[styles.stepDesc, { textAlign: 'center' }]}>
                Funds have been released to {node?.name}. Reputation updated on-chain.
              </Text>

              <View style={[styles.summaryCard, { width: '100%' }]}>
                <Text style={styles.summaryCardTitle}>Transaction Summary</Text>
                {[
                  ['Status', '✅ Completed'],
                  ['Amount', `₹${transaction ? (transaction.amount / 100).toLocaleString() : '—'}`],
                  ['Node', node?.name],
                  ['Tx ID', fmt.shortAddr(transaction?.id)],
                  ...(escrowTxHash ? [['On-Chain Tx', fmt.shortAddr(escrowTxHash)]] : []),
                ].map(([k, v]) => (
                  <View key={k} style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>{k}</Text>
                    <Text style={styles.summaryValue}>{v}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.doneActions}>
                <TouchableOpacity
                  style={[styles.secondaryBtn, { flex: 1 }]}
                  onPress={() => navigation.replace('Map')}
                >
                  <Text style={styles.secondaryBtnText}>🗺️ Find More Nodes</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgPrimary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    backgroundColor: 'rgba(8,12,20,0.9)',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backArrow: {
    color: colors.textSecondary,
    fontSize: 22,
  },
  headerTitle: {
    flex: 1,
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
    color: colors.textPrimary,
  },
  addrBadge: {
    backgroundColor: colors.accentGlow,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: borderRadius.pill,
    borderWidth: 1,
    borderColor: 'rgba(99,102,241,0.2)',
  },
  addrBadgeText: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: colors.accentLight,
  },
  content: {
    flex: 1,
    padding: spacing.xxl,
  },
  nodeCard: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    marginBottom: spacing.xxl,
  },
  nodeCardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  nodeNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
    flexWrap: 'wrap',
  },
  nodeName: {
    fontWeight: fontWeight.bold,
    fontSize: fontSize.lg,
    color: colors.textPrimary,
  },
  verifiedBadge: {
    backgroundColor: colors.successGlow,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: borderRadius.pill,
  },
  verifiedText: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.bold,
    color: colors.success,
  },
  nodeDetails: {
    color: colors.textSecondary,
    fontSize: fontSize.md,
    lineHeight: 18,
  },
  errorBox: {
    padding: spacing.md,
    marginBottom: spacing.lg,
    backgroundColor: colors.errorGlow,
    borderWidth: 1,
    borderColor: colors.borderError,
    borderRadius: borderRadius.md,
  },
  errorText: {
    color: colors.error,
    fontSize: fontSize.base,
  },
  stepCard: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.xxl,
  },
  stepTitle: {
    fontSize: fontSize.xxl,
    fontWeight: fontWeight.extrabold,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  stepDesc: {
    color: colors.textSecondary,
    fontSize: fontSize.base,
    lineHeight: 20,
    marginBottom: spacing.xl,
  },
  inputLabel: {
    fontSize: fontSize.base,
    fontWeight: fontWeight.semibold,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  input: {
    backgroundColor: colors.bgInput,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    color: colors.textPrimary,
    fontSize: fontSize.lg,
    marginBottom: spacing.sm,
  },
  feeInfo: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    marginBottom: spacing.xl,
  },
  actionBtn: {
    borderRadius: borderRadius.md,
    overflow: 'hidden',
  },
  actionBtnDisabled: {
    opacity: 0.6,
  },
  actionBtnGradient: {
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  actionBtnText: {
    color: colors.white,
    fontWeight: fontWeight.bold,
    fontSize: fontSize.lg,
  },
  infoCard: {
    padding: spacing.xl,
    backgroundColor: colors.accentGlow,
    borderWidth: 1,
    borderColor: 'rgba(99,102,241,0.2)',
    borderRadius: borderRadius.md,
    marginBottom: spacing.xl,
  },
  infoLabel: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    marginBottom: 4,
  },
  infoValue: {
    fontFamily: 'monospace',
    fontSize: fontSize.md,
    color: colors.accentLight,
  },
  infoValueBold: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
    color: colors.textPrimary,
  },
  voucherCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    backgroundColor: colors.successGlow,
    borderWidth: 1,
    borderColor: colors.borderSuccess,
    borderRadius: borderRadius.md,
    marginBottom: spacing.xl,
  },
  voucherIdText: {
    fontWeight: fontWeight.bold,
    color: colors.success,
    fontSize: fontSize.base,
    marginBottom: 2,
  },
  voucherExpiry: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
  scanActions: {
    gap: spacing.md,
  },
  demoBtn: {
    paddingVertical: 12,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(255,255,255,0.03)',
    alignItems: 'center',
  },
  demoBtnText: {
    color: colors.textSecondary,
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  summaryLabel: {
    color: colors.textSecondary,
    fontSize: fontSize.md,
  },
  summaryValue: {
    fontWeight: fontWeight.bold,
    fontSize: fontSize.md,
    color: colors.textPrimary,
  },
  summaryCard: {
    padding: spacing.xl,
    backgroundColor: 'rgba(16,185,129,0.06)',
    borderWidth: 1,
    borderColor: colors.borderSuccess,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.xxl,
    marginTop: spacing.lg,
  },
  summaryCardTitle: {
    fontWeight: fontWeight.bold,
    fontSize: fontSize.lg,
    color: colors.success,
    marginBottom: spacing.md,
  },
  doneActions: {
    flexDirection: 'row',
    gap: spacing.md,
    width: '100%',
  },
  secondaryBtn: {
    paddingVertical: 14,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: colors.textPrimary,
    fontWeight: fontWeight.bold,
    fontSize: fontSize.base,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: spacing.lg,
  },
  emptyText: {
    color: colors.textSecondary,
    fontSize: fontSize.lg,
    marginBottom: spacing.xl,
  },
  backBtn: {
    backgroundColor: colors.accent,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: borderRadius.md,
  },
  backBtnText: {
    color: colors.white,
    fontWeight: fontWeight.bold,
    fontSize: fontSize.base,
  },
});
