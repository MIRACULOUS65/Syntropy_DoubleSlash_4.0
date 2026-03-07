// ─── Welcome Screen ─────────────────────────────────────────────────────────
// Platform-agnostic — uses MetaMask SDK for real web3 connection
import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, StatusBar,
  ActivityIndicator, SafeAreaView,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { colors, gradients, spacing, borderRadius, fontSize, fontWeight, shadows } from '../styles/theme';
import { LinearGradient } from 'expo-linear-gradient';

export default function WelcomeScreen({ navigation }) {
  const { login, isAuthenticated } = useAuth();
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);

  React.useEffect(() => {
    if (isAuthenticated) {
      navigation.replace('Map');
    }
  }, [isAuthenticated]);

  const handleLogin = async () => {
    setError(null);
    setStatus('connecting');
    try {
      await login('user');
      setStatus('done');
      navigation.replace('Map');
    } catch (err) {
      setStatus('error');
      setError(err.message || 'Connection failed');
      setTimeout(() => setStatus('idle'), 3000);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bgPrimary} />

      {/* Ambient glow */}
      <View style={styles.glowTop} />
      <View style={styles.glowBottom} />

      {/* Navbar */}
      <View style={styles.navbar}>
        <View style={styles.navLeft}>
          <LinearGradient colors={gradients.accent} style={styles.logoBox}>
            <Text style={styles.logoText}>S</Text>
          </LinearGradient>
          <Text style={styles.brandName}>SYNTROPY</Text>
        </View>
        <View style={styles.networkBadge}>
          <View style={styles.greenDot} />
          <Text style={styles.networkText}>Polygon Amoy</Text>
        </View>
      </View>

      {/* Hero */}
      <View style={styles.hero}>
        <View style={styles.protocolBadge}>
          <Text style={styles.protocolText}>⚡ DECENTRALIZED LIQUIDITY PROTOCOL</Text>
        </View>

        <Text style={styles.heroTitle}>
          Liquidity,{'\n'}Wherever{'\n'}You Are.
        </Text>

        <Text style={styles.heroSubtitle}>
          Convert digital money to cash through a decentralized network of verified local nodes.{' '}
          <Text style={styles.heroHighlight}>Trustless. Instant. Everywhere.</Text>
        </Text>

        <Text style={styles.connectHint}>
          Connect your MetaMask wallet to get started.
        </Text>
      </View>

      {/* User Card */}
      <View style={styles.cardContainer}>
        <View style={styles.card}>
          <View style={styles.cardGlow} />
          <Text style={styles.cardEmoji}>💸</Text>
          <Text style={styles.cardTitle}>I Need Cash</Text>
          <Text style={styles.cardDesc}>
            Find nearby liquidity nodes, lock funds in escrow, and exchange digital money for cash.
          </Text>

          <View style={styles.featureList}>
            {['🗺️ Map-based discovery', '🔐 Smart contract escrow', '📲 QR proof-of-presence', '📋 Transaction history'].map(f => (
              <Text key={f} style={styles.featureItem}>{f}</Text>
            ))}
          </View>

          <TouchableOpacity
            style={[styles.connectBtn, status !== 'idle' && status !== 'error' && styles.connectBtnDisabled]}
            onPress={handleLogin}
            disabled={status !== 'idle' && status !== 'error'}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={status !== 'idle' && status !== 'error' ? ['#4F46E5AA', '#7C3AEDAA'] : gradients.accent}
              style={styles.connectBtnGradient}
            >
              {status === 'connecting' ? (
                <ActivityIndicator color={colors.white} size="small" />
              ) : (
                <Text style={styles.connectBtnIcon}>🦊</Text>
              )}
              <Text style={styles.connectBtnText}>
                {status === 'idle' ? 'Connect as User' :
                  status === 'connecting' ? 'Connecting...' :
                    status === 'done' ? '✅ Authenticated!' :
                      `❌ ${error || 'Error'}`}
              </Text>
            </LinearGradient>
          </TouchableOpacity>

          {error && status === 'error' && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}
        </View>
      </View>

      {/* Stats */}
      <View style={styles.statsRow}>
        {[
          { label: 'Deployed Contracts', value: '4', sub: 'Polygon Amoy' },
          { label: 'Settlement', value: 'Trustless', sub: 'Multi-sig escrow' },
          { label: 'Identity', value: 'Wallet', sub: 'No KYC needed' },
        ].map(s => (
          <View key={s.label} style={styles.statItem}>
            <Text style={styles.statValue}>{s.value}</Text>
            <Text style={styles.statLabel}>{s.label}</Text>
            <Text style={styles.statSub}>{s.sub}</Text>
          </View>
        ))}
      </View>

      {/* Footer */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>© 2026 SYNTROPY</Text>
        <Text style={styles.footerQuote}>"We keep money usable when systems fail."</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPrimary },
  glowTop: {
    position: 'absolute', top: -100, left: -50, width: 300, height: 300,
    borderRadius: 150, backgroundColor: 'rgba(99,102,241,0.08)',
  },
  glowBottom: {
    position: 'absolute', bottom: -100, right: -50, width: 300, height: 300,
    borderRadius: 150, backgroundColor: 'rgba(16,185,129,0.05)',
  },
  navbar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.xl, paddingVertical: spacing.lg,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  navLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoBox: {
    width: 32, height: 32, borderRadius: 8,
    alignItems: 'center', justifyContent: 'center',
  },
  logoText: { fontSize: 16, fontWeight: fontWeight.black, color: colors.white },
  brandName: {
    fontSize: fontSize.xl, fontWeight: fontWeight.extrabold,
    color: colors.accentLight, letterSpacing: -0.5,
  },
  networkBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  greenDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success },
  networkText: { fontSize: fontSize.sm, color: colors.textDark },
  hero: {
    alignItems: 'center', paddingHorizontal: spacing.xxl,
    paddingTop: spacing.xxxl, paddingBottom: spacing.xl,
  },
  protocolBadge: {
    paddingHorizontal: 16, paddingVertical: 6,
    backgroundColor: colors.accentGlow, borderWidth: 1,
    borderColor: 'rgba(99,102,241,0.25)', borderRadius: borderRadius.pill,
    marginBottom: spacing.xl,
  },
  protocolText: {
    fontSize: 10, fontWeight: fontWeight.semibold,
    color: colors.accentLight, letterSpacing: 1,
  },
  heroTitle: {
    fontSize: 38, fontWeight: fontWeight.black, color: colors.textPrimary,
    textAlign: 'center', lineHeight: 42, letterSpacing: -2, marginBottom: spacing.lg,
  },
  heroSubtitle: {
    fontSize: fontSize.base, color: colors.textSecondary, textAlign: 'center',
    lineHeight: 22, maxWidth: 320, marginBottom: spacing.sm,
  },
  heroHighlight: { color: colors.textPrimary, fontWeight: fontWeight.bold },
  connectHint: { fontSize: fontSize.md, color: colors.textMuted, marginBottom: spacing.lg },
  cardContainer: { paddingHorizontal: spacing.xl, marginBottom: spacing.xxl },
  card: {
    backgroundColor: 'rgba(99,102,241,0.05)', borderWidth: 1,
    borderColor: 'rgba(99,102,241,0.2)', borderRadius: borderRadius.xl,
    padding: spacing.xxl, position: 'relative', overflow: 'hidden',
  },
  cardGlow: {
    position: 'absolute', top: -20, right: -20, width: 100, height: 100,
    borderRadius: 50, backgroundColor: 'rgba(99,102,241,0.12)',
  },
  cardEmoji: { fontSize: 40, marginBottom: spacing.md },
  cardTitle: {
    fontSize: fontSize.xxl, fontWeight: fontWeight.extrabold,
    color: colors.textPrimary, marginBottom: spacing.sm,
  },
  cardDesc: {
    fontSize: fontSize.base, color: colors.textSecondary,
    lineHeight: 20, marginBottom: spacing.lg,
  },
  featureList: { marginBottom: spacing.xl },
  featureItem: { fontSize: fontSize.md, color: colors.textMuted, lineHeight: 26 },
  connectBtn: { borderRadius: borderRadius.md, overflow: 'hidden' },
  connectBtnDisabled: { opacity: 0.6 },
  connectBtnGradient: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 10, paddingVertical: 14, paddingHorizontal: 24,
  },
  connectBtnIcon: { fontSize: 20 },
  connectBtnText: { color: colors.white, fontWeight: fontWeight.bold, fontSize: fontSize.lg },
  errorBox: {
    marginTop: spacing.md, padding: spacing.md,
    backgroundColor: 'rgba(248,113,113,0.08)', borderRadius: borderRadius.sm,
  },
  errorText: { color: '#F87171', fontSize: fontSize.md, textAlign: 'center' },
  statsRow: {
    flexDirection: 'row', justifyContent: 'center', gap: 32,
    paddingHorizontal: spacing.xl, marginBottom: spacing.xxl,
  },
  statItem: { alignItems: 'center' },
  statValue: { fontSize: fontSize.xxl, fontWeight: fontWeight.extrabold, color: colors.accentLight },
  statLabel: { fontSize: fontSize.sm, fontWeight: fontWeight.semibold, color: colors.textSecondary },
  statSub: { fontSize: fontSize.xs, color: colors.textDark },
  footer: {
    borderTopWidth: 1, borderTopColor: colors.border,
    paddingVertical: spacing.lg, paddingHorizontal: spacing.xl,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  footerText: { color: colors.textDark, fontSize: fontSize.sm },
  footerQuote: { color: colors.textDark, fontSize: fontSize.sm, fontStyle: 'italic' },
});
