// ─── Node Info Card Component ────────────────────────────────────────────────
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, borderRadius, spacing, fontSize, fontWeight } from '../styles/theme';

export default function NodeCard({ node, isSelected, isBest, onPress, onExchange }) {
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      style={[
        styles.card,
        isSelected && styles.cardSelected,
        isBest && styles.cardBest,
      ]}
    >
      <View style={styles.row}>
        <View style={styles.info}>
          <View style={styles.nameRow}>
            <Text style={styles.name}>{node.name}</Text>
            {isBest && (
              <View style={styles.bestBadge}>
                <Text style={styles.bestBadgeText}>BEST</Text>
              </View>
            )}
            {node.is_verified && (
              <View style={styles.verifiedBadge}>
                <Text style={styles.verifiedBadgeText}>✓</Text>
              </View>
            )}
          </View>
          <View style={styles.detailsRow}>
            {node.distance_km !== undefined && (
              <Text style={styles.detail}>📍 {node.distance_km}km</Text>
            )}
            <Text style={styles.detail}>💧 ₹{(node.liquidity / 100).toLocaleString()}</Text>
            <Text style={styles.detail}>💸 {node.fee}%</Text>
          </View>
        </View>

        <View style={[
          styles.repBox,
          {
            backgroundColor: node.reputation >= 70
              ? 'rgba(16,185,129,0.1)'
              : node.reputation >= 40
                ? 'rgba(245,158,11,0.1)'
                : 'rgba(244,63,94,0.1)',
          },
        ]}>
          <Text style={[
            styles.repScore,
            {
              color: node.reputation >= 70
                ? colors.success
                : node.reputation >= 40
                  ? colors.warning
                  : colors.error,
            },
          ]}>
            {node.reputation}
          </Text>
          <Text style={styles.repLabel}>REP</Text>
        </View>
      </View>

      {isSelected && onExchange && (
        <TouchableOpacity style={styles.exchangeBtn} onPress={onExchange} activeOpacity={0.8}>
          <Text style={styles.exchangeBtnText}>Start Exchange →</Text>
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.lg,
    marginBottom: spacing.sm,
  },
  cardSelected: {
    borderColor: 'rgba(99,102,241,0.4)',
    backgroundColor: 'rgba(99,102,241,0.08)',
  },
  cardBest: {
    borderColor: 'rgba(16,185,129,0.4)',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  info: { flex: 1 },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
    flexWrap: 'wrap',
  },
  name: {
    fontWeight: fontWeight.bold,
    fontSize: fontSize.base,
    color: colors.textPrimary,
  },
  bestBadge: {
    backgroundColor: colors.successGlow,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: borderRadius.pill,
  },
  bestBadgeText: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.bold,
    color: colors.success,
  },
  verifiedBadge: {
    backgroundColor: colors.accentGlow,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: borderRadius.pill,
  },
  verifiedBadgeText: {
    fontSize: fontSize.xs,
    color: colors.accentLight,
  },
  detailsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  detail: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
  repBox: {
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: borderRadius.sm,
    marginLeft: 12,
  },
  repScore: {
    fontSize: fontSize.base,
    fontWeight: fontWeight.extrabold,
  },
  repLabel: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  exchangeBtn: {
    marginTop: 12,
    backgroundColor: colors.accent,
    paddingVertical: 10,
    borderRadius: borderRadius.sm,
    alignItems: 'center',
  },
  exchangeBtnText: {
    color: colors.white,
    fontWeight: fontWeight.bold,
    fontSize: fontSize.md,
  },
});
