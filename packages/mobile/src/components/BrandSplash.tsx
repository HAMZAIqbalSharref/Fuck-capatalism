import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { theme } from '../theme';

/** How long the finished splash stays on screen before fading away. */
const HOLD_MS = 1500;

interface BrandSplashProps {
  /** False while fonts/DB are still loading — the splash waits instead of fading. */
  ready: boolean;
  onDone: () => void;
}

/**
 * Full-screen opening card: the ring + raised-finger mark with the wordmark,
 * a slogan and a mono status line. Purely decorative and JS-only, so it ships
 * over the air with everything else.
 */
export function BrandSplash({ ready, onDone }: BrandSplashProps) {
  const fade = useRef(new Animated.Value(1)).current;
  const rise = useRef(new Animated.Value(12)).current;
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    Animated.timing(rise, {
      toValue: 0,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [rise]);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      Animated.timing(fade, {
        toValue: 0,
        duration: 320,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }).start(() => {
        setDismissed(true);
        onDone();
      });
    }, HOLD_MS);
    return () => clearTimeout(timer);
  }, [ready, fade, onDone]);

  if (dismissed) return null;

  return (
    <Animated.View style={[styles.screen, { opacity: fade }]}>
      <Animated.View style={{ transform: [{ translateY: rise }] }}>
        <Image
          source={require('../../assets/splash-logo.png')}
          style={styles.logo}
          contentFit="contain"
          transition={0}
        />
      </Animated.View>

      <View style={styles.copy}>
        <Text style={styles.slogan}>NO ADS · NO SUBSCRIPTIONS · NO MASTERS</Text>
        <Text style={styles.sub}>your music, your files, your rules</Text>
      </View>

      <View style={styles.status}>
        <View style={styles.dot} />
        <Text style={styles.statusText}>OFFLINE LIBRARY · v0.1.0</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: theme.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xxl,
    zIndex: 100,
  },
  logo: { width: 250, height: 250 },
  copy: { alignItems: 'center', gap: theme.spacing.sm },
  slogan: {
    color: theme.colors.textPrimary,
    fontFamily: theme.fonts.monoMedium,
    fontSize: 11,
    letterSpacing: 1.6,
    textAlign: 'center',
  },
  sub: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.body,
    fontSize: 13,
    textAlign: 'center',
  },
  status: { position: 'absolute', bottom: 56, flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: theme.colors.textPrimary },
  statusText: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.mono,
    fontSize: 10,
    letterSpacing: 1.2,
  },
});
