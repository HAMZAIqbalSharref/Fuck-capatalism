/**
 * Antithesis design tokens — dark monochrome glassmorphism.
 * Ported from the web app: pure black canvas, near-black panels,
 * white text, no color. Geist for body, JetBrains Mono for data.
 */
export const theme = {
  colors: {
    bg: '#000000',
    panel: '#121212',
    elevated: '#1e1e1e',
    card: '#1c1b1b',
    cardPressed: '#262626',
    textPrimary: '#ffffff',
    textSecondary: '#a1a1aa',
    textMuted: '#727272',
    accent: '#ffffff',
    danger: '#ffb4ab',
    border: '#27272a',
    borderFaint: 'rgba(255, 255, 255, 0.08)',
    overlay: 'rgba(0, 0, 0, 0.6)',
  },
  fonts: {
    body: 'Geist_400Regular',
    bodyMedium: 'Geist_500Medium',
    bodySemiBold: 'Geist_600SemiBold',
    bodyBold: 'Geist_700Bold',
    mono: 'JetBrainsMono_400Regular',
    monoMedium: 'JetBrainsMono_500Medium',
  },
  radius: { sm: 6, md: 8, lg: 12, xl: 16, full: 999 },
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 },
} as const;

export type Theme = typeof theme;
