// ─── Map Screen ──────────────────────────────────────────────────────────────
// Node discovery map with routing engine integration
import React, { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  TextInput, ActivityIndicator, SafeAreaView, Dimensions,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { nodeApi, routingApi, getUserLocation, fmt } from '../lib/api';
import NodeCard from '../components/NodeCard';
import MapArea from '../components/MapArea';
import { colors, spacing, borderRadius, fontSize, fontWeight } from '../styles/theme';
import { LinearGradient } from 'expo-linear-gradient';

export default function MapScreen({ navigation }) {
  const { wallet, logout } = useAuth();

  const [nodes, setNodes] = useState([]);
  const [userLocation, setUserLocation] = useState({ lat: 22.5726, lng: 88.3639 });
  const [selectedNode, setSelectedNode] = useState(null);
  const [bestNodeId, setBestNodeId] = useState(null);
  const [amount, setAmount] = useState('');
  const [urgency, setUrgency] = useState('normal');
  const [direction, setDirection] = useState('digital_to_cash');
  const [loading, setLoading] = useState(true);
  const [routing, setRouting] = useState(false);
  const [routeResult, setRouteResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadNodes();
  }, []);

  const loadNodes = async () => {
    setLoading(true);
    setError(null);
    try {
      const loc = await getUserLocation();
      setUserLocation(loc);
      const res = await nodeApi.getAll();
      setNodes(res.data || []);
    } catch {
      setError('Could not load nodes. Is the backend running?');
    } finally {
      setLoading(false);
    }
  };

  const findBestRoute = async () => {
    if (!amount || parseFloat(amount) <= 0) return;
    setRouting(true);
    setRouteResult(null);
    try {
      const res = await routingApi.findRoute(
        userLocation.lat,
        userLocation.lng,
        parseFloat(amount) * 100,
        urgency,
        direction,
      );
      setRouteResult(res);
      if (res.best_node) {
        setBestNodeId(res.best_node.node_id);
        const found = nodes.find(n => n.id === res.best_node.node_id);
        if (found) setSelectedNode(found);
      }
    } catch {
      setError('Routing engine unavailable. Showing all nodes.');
    } finally {
      setRouting(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigation.replace('Welcome');
  };

  const handleExchange = (node) => {
    navigation.navigate('Exchange', { nodeId: node.id, type: 'cash' });
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <LinearGradient colors={['#6366F1', '#8B5CF6']} style={styles.logoBox}>
            <Text style={styles.logoText}>S</Text>
          </LinearGradient>
          <Text style={styles.brandText}>SYNTROPY</Text>
        </View>
        <View style={styles.headerRight}>
          <View style={styles.walletBadge}>
            <View style={styles.greenDot} />
            <Text style={styles.walletAddr}>{fmt.shortAddr(wallet)}</Text>
            <Text style={styles.roleBadge}>USER</Text>
          </View>
          <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Map (platform-specific: native uses react-native-maps, web uses fallback) */}
      <MapArea
        nodes={nodes}
        userLocation={userLocation}
        selectedNode={selectedNode}
        onSelectNode={setSelectedNode}
        bestNodeId={bestNodeId}
      />

      {/* Bottom Panel */}
      <View style={styles.panel}>
        {/* Search Controls */}
        <View style={styles.searchSection}>
          <Text style={styles.searchTitle}>🔍 Find Best Node</Text>
          <Text style={styles.searchSubtitle}>Enter amount and urgency for optimal route</Text>

          {/* Direction toggle */}
          <View style={styles.directionRow}>
            {[
              { v: 'digital_to_cash', label: '💵 Need Cash' },
              { v: 'cash_to_digital', label: '📱 Need UPI' },
            ].map(opt => (
              <TouchableOpacity
                key={opt.v}
                style={[
                  styles.directionBtn,
                  direction === opt.v && styles.directionBtnActive,
                ]}
                onPress={() => setDirection(opt.v)}
              >
                <Text style={[
                  styles.directionBtnText,
                  direction === opt.v && styles.directionBtnTextActive,
                ]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Amount + Urgency */}
          <View style={styles.inputRow}>
            <TextInput
              style={styles.amountInput}
              placeholder="Amount (₹)"
              placeholderTextColor={colors.textMuted}
              value={amount}
              onChangeText={setAmount}
              keyboardType="numeric"
            />
            <View style={styles.urgencyContainer}>
              {['low', 'normal', 'high'].map(u => (
                <TouchableOpacity
                  key={u}
                  style={[styles.urgencyBtn, urgency === u && styles.urgencyBtnActive]}
                  onPress={() => setUrgency(u)}
                >
                  <Text style={[
                    styles.urgencyText,
                    urgency === u && styles.urgencyTextActive,
                  ]}>
                    {u === 'high' ? '🚨' : ''}{u.charAt(0).toUpperCase() + u.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Find Route button */}
          <TouchableOpacity
            style={[styles.routeBtn, (routing || !amount) && styles.routeBtnDisabled]}
            onPress={findBestRoute}
            disabled={routing || !amount}
          >
            <LinearGradient colors={['#6366F1', '#8B5CF6']} style={styles.routeBtnGradient}>
              {routing ? (
                <ActivityIndicator color={colors.white} size="small" />
              ) : (
                <Text style={styles.routeBtnText}>🚀 Find Best Route</Text>
              )}
            </LinearGradient>
          </TouchableOpacity>

          {/* Best route result */}
          {routeResult?.best_node && (
            <View style={styles.bestResult}>
              <Text style={styles.bestResultTitle}>✅ Best: {routeResult.best_node.name}</Text>
              <Text style={styles.bestResultDetail}>
                {routeResult.best_node.distance_km}km · Score: {(routeResult.best_node.score * 100).toFixed(0)}
              </Text>
            </View>
          )}
        </View>

        {/* Error */}
        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>⚠️ {error}</Text>
          </View>
        )}

        {/* Node List */}
        <ScrollView style={styles.nodeList} showsVerticalScrollIndicator={false}>
          {loading ? (
            <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 20 }} />
          ) : nodes.length === 0 ? (
            <Text style={styles.emptyText}>No nodes found nearby.</Text>
          ) : (
            nodes.map(node => (
              <NodeCard
                key={node.id}
                node={node}
                isSelected={selectedNode?.id === node.id}
                isBest={node.id === bestNodeId}
                onPress={() => setSelectedNode(node)}
                onExchange={() => handleExchange(node)}
              />
            ))
          )}
        </ScrollView>
      </View>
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
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    backgroundColor: 'rgba(8,12,20,0.95)',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoBox: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    fontSize: 13,
    fontWeight: fontWeight.black,
    color: colors.white,
  },
  brandText: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.accentLight,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  walletBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: colors.accentGlow,
    borderRadius: borderRadius.pill,
    borderWidth: 1,
    borderColor: 'rgba(99,102,241,0.2)',
  },
  greenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.success,
  },
  walletAddr: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  roleBadge: {
    fontSize: 10,
    fontWeight: fontWeight.bold,
    color: colors.accentLight,
  },
  logoutBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    backgroundColor: 'rgba(244,63,94,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(244,63,94,0.2)',
    borderRadius: borderRadius.sm,
  },
  logoutText: {
    color: '#F87171',
    fontSize: 11,
    fontWeight: fontWeight.semibold,
  },
  panel: {
    flex: 1,
    backgroundColor: colors.bgSecondary,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  searchSection: {
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  searchTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  searchSubtitle: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  directionRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: spacing.md,
  },
  directionBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(255,255,255,0.03)',
    alignItems: 'center',
  },
  directionBtnActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentGlow,
  },
  directionBtnText: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    color: colors.textSecondary,
  },
  directionBtnTextActive: {
    color: colors.white,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: spacing.md,
  },
  amountInput: {
    flex: 1,
    backgroundColor: colors.bgInput,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.sm,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: colors.textPrimary,
    fontSize: fontSize.base,
  },
  urgencyContainer: {
    flexDirection: 'row',
    gap: 4,
  },
  urgencyBtn: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  urgencyBtnActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentGlow,
  },
  urgencyText: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: fontWeight.semibold,
  },
  urgencyTextActive: {
    color: colors.accentLight,
  },
  routeBtn: {
    borderRadius: borderRadius.sm,
    overflow: 'hidden',
  },
  routeBtnDisabled: {
    opacity: 0.5,
  },
  routeBtnGradient: {
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeBtnText: {
    color: colors.white,
    fontWeight: fontWeight.bold,
    fontSize: fontSize.base,
  },
  bestResult: {
    marginTop: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.successGlow,
    borderWidth: 1,
    borderColor: colors.borderSuccess,
    borderRadius: borderRadius.md,
  },
  bestResultTitle: {
    color: colors.success,
    fontWeight: fontWeight.bold,
    fontSize: fontSize.md,
    marginBottom: 2,
  },
  bestResultDetail: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
  },
  errorBox: {
    margin: spacing.lg,
    padding: spacing.md,
    backgroundColor: colors.errorGlow,
    borderWidth: 1,
    borderColor: colors.borderError,
    borderRadius: borderRadius.md,
  },
  errorText: {
    color: colors.error,
    fontSize: fontSize.base,
  },
  nodeList: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  emptyText: {
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 20,
  },
});
