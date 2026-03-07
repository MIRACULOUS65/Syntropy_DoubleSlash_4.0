// ─── Step Progress Indicator ─────────────────────────────────────────────────
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, spacing, fontSize, fontWeight, borderRadius } from '../styles/theme';

const STEPS = ['Create Escrow', 'Get Voucher', 'Travel & Scan QR', 'Confirm Exchange', 'Done'];

export default function StepIndicator({ currentStep = 0 }) {
  return (
    <View style={styles.container}>
      {/* Progress line background */}
      <View style={styles.lineBackground} />
      {/* Progress line filled */}
      <View
        style={[
          styles.lineFilled,
          { width: `${(currentStep / (STEPS.length - 1)) * 100}%` },
        ]}
      />

      {STEPS.map((label, i) => (
        <View key={label} style={styles.stepItem}>
          <View
            style={[
              styles.circle,
              i <= currentStep ? styles.circleActive : styles.circleInactive,
            ]}
          >
            <Text style={styles.circleText}>
              {i < currentStep ? '✓' : i + 1}
            </Text>
          </View>
          <Text
            style={[
              styles.label,
              {
                color: i <= currentStep ? colors.accentLight : colors.textMuted,
                fontWeight: i === currentStep ? fontWeight.bold : fontWeight.normal,
              },
            ]}
            numberOfLines={1}
          >
            {label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: spacing.xxxl,
    position: 'relative',
    paddingHorizontal: spacing.sm,
  },
  lineBackground: {
    position: 'absolute',
    top: 14,
    left: 24,
    right: 24,
    height: 2,
    backgroundColor: colors.border,
  },
  lineFilled: {
    position: 'absolute',
    top: 14,
    left: 24,
    height: 2,
    backgroundColor: colors.accent,
  },
  stepItem: {
    alignItems: 'center',
    flex: 1,
    zIndex: 2,
  },
  circle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  circleActive: {
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.accent,
  },
  circleInactive: {
    backgroundColor: colors.bgCard,
    borderWidth: 2,
    borderColor: colors.border,
  },
  circleText: {
    color: colors.white,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
  },
  label: {
    fontSize: 9,
    textAlign: 'center',
  },
});
