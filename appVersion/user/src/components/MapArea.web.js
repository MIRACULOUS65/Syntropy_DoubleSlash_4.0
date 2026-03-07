// ─── Web Map Fallback ────────────────────────────────────────────────────────
// react-native-maps doesn't support web, so we show a styled node list
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, spacing, borderRadius, fontSize, fontWeight } from '../styles/theme';

export default function WebMap({ nodes, userLocation, selectedNode, onSelectNode, bestNodeId }) {
  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>🗺️ Node Map</Text>
        <Text style={styles.sub}>
          Your location: {userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)}
        </Text>
        <Text style={styles.sub}>
          {nodes.length} nodes available • Open on mobile for interactive map
        </Text>
        <View style={styles.nodeList}>
          {nodes.slice(0, 6).map(node => (
            <TouchableOpacity
              key={node.id}
              style={[
                styles.node,
                selectedNode?.id === node.id && styles.nodeSelected,
                node.id === bestNodeId && styles.nodeBest,
              ]}
              onPress={() => onSelectNode(node)}
            >
              <Text style={styles.nodeIcon}>
                {node.id === bestNodeId ? '⭐' : node.is_verified ? '✅' : '📍'}
              </Text>
              <Text style={styles.nodeName}>{node.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 200,
    padding: spacing.lg,
  },
  card: {
    flex: 1,
    backgroundColor: colors.bgCard,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  sub: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginBottom: 4,
  },
  nodeList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: spacing.md,
    justifyContent: 'center',
  },
  node: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: borderRadius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  nodeSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentGlow,
  },
  nodeBest: {
    borderColor: colors.success,
  },
  nodeIcon: { fontSize: 12 },
  nodeName: { fontSize: 11, color: colors.textSecondary },
});
