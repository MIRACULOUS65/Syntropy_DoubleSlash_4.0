// ─── SYNTROPY Dark Theme — matches website aesthetic ──────────────────────────

export const colors = {
  // Backgrounds
  bgPrimary: '#080C14',
  bgSecondary: '#0F1420',
  bgCard: '#151A28',
  bgInput: 'rgba(255,255,255,0.05)',

  // Accent
  accent: '#6366F1',
  accentLight: '#818CF8',
  accentDark: '#4F46E5',
  accentGlow: 'rgba(99,102,241,0.15)',

  // Success / Green
  success: '#10B981',
  successGlow: 'rgba(16,185,129,0.15)',

  // Warning / Amber
  warning: '#F59E0B',
  warningGlow: 'rgba(245,158,11,0.15)',

  // Error / Red
  error: '#F43F5E',
  errorGlow: 'rgba(244,63,94,0.15)',

  // Text
  textPrimary: '#F9FAFB',
  textSecondary: '#9CA3AF',
  textMuted: '#6B7280',
  textDark: '#4B5563',

  // Borders
  border: 'rgba(255,255,255,0.08)',
  borderAccent: 'rgba(99,102,241,0.3)',
  borderSuccess: 'rgba(16,185,129,0.3)',
  borderError: 'rgba(244,63,94,0.3)',

  // Misc
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0,0,0,0.6)',
};

export const gradients = {
  accent: ['#6366F1', '#8B5CF6'],
  success: ['#10B981', '#059669'],
  error: ['#F43F5E', '#E11D48'],
  card: ['rgba(99,102,241,0.08)', 'rgba(99,102,241,0.02)'],
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  xxxxl: 48,
};

export const borderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
};

export const fontSize = {
  xs: 10,
  sm: 12,
  md: 13,
  base: 14,
  lg: 16,
  xl: 18,
  xxl: 22,
  xxxl: 28,
  display: 36,
};

export const fontWeight = {
  normal: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
  black: '900',
};

export const shadows = {
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  glow: (color = colors.accent) => ({
    shadowColor: color,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 15,
    elevation: 8,
  }),
};

export default {
  colors,
  gradients,
  spacing,
  borderRadius,
  fontSize,
  fontWeight,
  shadows,
};
