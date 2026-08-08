import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import {
  Geist_400Regular,
  Geist_500Medium,
  Geist_600SemiBold,
  Geist_700Bold,
} from '@expo-google-fonts/geist';
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_500Medium,
} from '@expo-google-fonts/jetbrains-mono';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RootNavigator } from './src/navigation/RootNavigator';
import { initDb } from './src/db';
import { setupPlayer } from './src/services/trackPlayer';
import { theme } from './src/theme';

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: theme.colors.bg,
    card: theme.colors.bg,
    text: theme.colors.textPrimary,
    primary: theme.colors.accent,
    border: theme.colors.border,
    notification: theme.colors.accent,
  },
};

export default function App() {
  const [fontsLoaded] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
  });

  useEffect(() => {
    initDb();
    setupPlayer();
  }, []);

  if (!fontsLoaded) {
    return <SplashScreen />;
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer theme={navTheme}>
        <RootNavigator />
        <StatusBar style="light" />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

/** Shown while fonts load — the app's "anti-rebellion" fade-in splash. */
function SplashScreen() {
  return (
    <View style={styles.splash}>
      <Text style={styles.splashLogo}>FUCK CAPITALISM</Text>
      <Text style={styles.splashTag}>your music · no subscriptions · fully offline</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: theme.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.md,
  },
  splashLogo: {
    color: theme.colors.textPrimary,
    fontFamily: theme.fonts.bodyBold,
    fontSize: 24,
    letterSpacing: 1,
  },
  splashTag: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.mono,
    fontSize: 12,
  },
});
