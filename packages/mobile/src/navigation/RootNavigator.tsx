import { View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { BottomTabBar, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { HomeScreen } from '../screens/HomeScreen';
import { SearchScreen } from '../screens/SearchScreen';
import { LibraryScreen } from '../screens/LibraryScreen';
import { ImportScreen } from '../screens/ImportScreen';
import { NowPlayingScreen } from '../screens/NowPlayingScreen';
import { QueueScreen } from '../screens/QueueScreen';
import { LyricsScreen } from '../screens/LyricsScreen';
import { PlaylistScreen } from '../screens/PlaylistScreen';
import { PlayerBar } from '../components/PlayerBar';
import { theme } from '../theme';

export type RootStackParamList = {
  Tabs: undefined;
  Import: undefined;
  NowPlaying: undefined;
  Queue: undefined;
  Lyrics: undefined;
  Playlist: { playlistId: string; name: string };
};

export type TabParamList = {
  Home: undefined;
  Search: undefined;
  Library: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

const TAB_ICONS: Record<keyof TabParamList, keyof typeof Ionicons.glyphMap> = {
  Home: 'home',
  Search: 'search',
  Library: 'albums',
};

function TabsNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: theme.colors.textPrimary,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarStyle: {
          backgroundColor: theme.colors.panel,
          borderTopColor: theme.colors.border,
          height: 58,
          paddingTop: 4,
        },
        tabBarLabelStyle: {
          fontFamily: theme.fonts.mono,
          fontSize: 10,
          letterSpacing: 0.5,
        },
        tabBarIcon: ({ color, size }) => (
          <Ionicons name={TAB_ICONS[route.name]} size={size - 2} color={color} />
        ),
      })}
      tabBar={(props) => (
        <View>
          <PlayerBar />
          <BottomTabBar {...props} />
        </View>
      )}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Search" component={SearchScreen} />
      <Tab.Screen name="Library" component={LibraryScreen} />
    </Tab.Navigator>
  );
}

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
      <Stack.Screen name="Tabs" component={TabsNavigator} options={{ headerShown: false }} />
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
      <Stack.Screen
        name="Lyrics"
        component={LyricsScreen}
        options={{ title: 'Lyrics', animation: 'slide_from_bottom' }}
      />
      <Stack.Screen
        name="Playlist"
        component={PlaylistScreen}
        options={({ route }) => ({ title: route.params.name })}
      />
    </Stack.Navigator>
  );
}
