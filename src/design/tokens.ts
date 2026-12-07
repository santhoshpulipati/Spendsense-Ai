/**
 * SpendSense AI Unified Design System Tokens
 *
 * Visual identity inspired by Apple, Linear, Stripe, Revolut, and Framer:
 * Deep midnight navy canvas, refined charcoal surfaces, electric violet accents,
 * high-contrast legible typography, and subtle compositor-only motion curves.
 */

export const colors = {
  dark: {
    background: '#0B1020',
    backgroundSecondary: '#111827',
    cardSurface: '#151C2E',
    elevatedSurface: '#1B243B',
    inputSurface: '#0D1324',
    accentPrimary: '#8B5CF6',
    accentSecondary: '#A78BFA',
    success: '#22C55E',
    warning: '#F59E0B',
    danger: '#F87171',
    info: '#38BDF8',
    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8',
    textMuted: '#64748B',
    borderSubtle: 'rgba(255, 255, 255, 0.075)',
    borderHover: 'rgba(255, 255, 255, 0.15)',
  },
  light: {
    background: '#F6F8FC',
    backgroundSecondary: '#FFFFFF',
    cardSurface: '#FFFFFF',
    elevatedSurface: '#F8FAFC',
    inputSurface: '#F8FAFC',
    accentPrimary: '#7C3AED',
    accentSecondary: '#8B5CF6',
    success: '#16A34A',
    warning: '#D97706',
    danger: '#E11D48',
    info: '#0284C7',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    borderSubtle: 'rgba(15, 23, 42, 0.08)',
    borderHover: 'rgba(15, 23, 42, 0.16)',
  },
} as const;

export const typography = {
  fontSans: '"Manrope", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  fontMono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
} as const;

export const radii = {
  sm: '8px',
  md: '12px',
  lg: '16px',
  xl: '20px',
  full: '9999px',
} as const;

export const shadows = {
  cardLight: '0 1px 2px rgba(15, 23, 42, 0.04), 0 1px 1px rgba(15, 23, 42, 0.02)',
  cardDark:
    'inset 0 1px 0 0 rgba(255, 255, 255, 0.045), 0 1px 2px rgba(0, 0, 0, 0.28)',
  elevatedDark:
    'inset 0 1px 0 0 rgba(255, 255, 255, 0.07), 0 24px 60px -16px rgba(0, 0, 0, 0.72)',
  accentButton:
    'inset 0 1px 0 0 rgba(255, 255, 255, 0.2), 0 2px 10px -2px rgba(139, 92, 246, 0.42)',
} as const;

export const motionTokens = {
  easeOutExpo: [0.16, 1, 0.3, 1] as const,
  easeInOutSmooth: [0.4, 0, 0.2, 1] as const,
  durationFast: 0.15,
  durationBase: 0.22,
  durationSlow: 0.36,
  springSnappy: {
    type: 'spring' as const,
    stiffness: 420,
    damping: 34,
    mass: 0.85,
  },
  springGentle: {
    type: 'spring' as const,
    stiffness: 300,
    damping: 30,
    mass: 0.9,
  },
} as const;
