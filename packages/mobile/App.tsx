import { useCallback, useEffect, useState } from 'react';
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
import { loadLibrary } from './src/store/library';
import { initPlayer } from './src/services/player';
import { BrandSplash } from './src/components/BrandSplash';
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
  const [showSplash, setShowSplash] = useState(true);
  const hideSplash = useCallback(() => setShowSplash(false), []);

  const [fontsLoaded] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
  });

  useEffect(() => {
    // Opens the DB (running any one-time migration) before the first query.
    initDb()
      .then(loadLibrary)
      .catch(() => undefined);
    // creates the audio player and restores shuffle/repeat preferences
    initPlayer().catch(() => undefined);
  }, []);

  return (
    <SafeAreaProvider>
      <NavigationContainer theme={navTheme}>
        <RootNavigator />
        <StatusBar style="light" />
      </NavigationContainer>
      {showSplash ? (
        <BrandSplash ready={fontsLoaded} onDone={hideSplash} />
      ) : null}
    </SafeAreaProvider>
  );
}
