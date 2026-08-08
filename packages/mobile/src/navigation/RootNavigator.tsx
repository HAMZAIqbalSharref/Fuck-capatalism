import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { LibraryScreen } from '../screens/LibraryScreen';
import { ImportScreen } from '../screens/ImportScreen';
import { NowPlayingScreen } from '../screens/NowPlayingScreen';
import { QueueScreen } from '../screens/QueueScreen';
import { theme } from '../theme';

export type RootStackParamList = {
  Library: undefined;
  Import: undefined;
  NowPlaying: undefined;
  Queue: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.bg },
        headerTintColor: theme.colors.textPrimary,
        headerTitleStyle: { fontFamily: theme.fonts.bodySemiBold, fontSize: 17 },
        contentStyle: { backgroundColor: theme.colors.bg },
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="Library" component={LibraryScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Import" component={ImportScreen} options={{ title: 'Import' }} />
      <Stack.Screen
        name="NowPlaying"
        component={NowPlayingScreen}
        options={{ headerShown: false, animation: 'slide_from_bottom' }}
      />
      <Stack.Screen
        name="Queue"
        component={QueueScreen}
        options={{ title: 'Up next', animation: 'slide_from_bottom' }}
      />
    </Stack.Navigator>
  );
}
