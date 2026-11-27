import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { theme } from '../theme';
import { usePlayer } from '../hooks/usePlayer';
import { togglePlayPause } from '../services/player';
import type { RootStackParamList } from '../navigation/RootNavigator';

export function PlayerBar() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { currentSong, isPlaying, position, duration } = usePlayer();
  if (!currentSong) return null;

  const total = duration || currentSong.duration || 0;
  const ratio = total > 0 ? Math.min(1, Math.max(0, position / total)) : 0;

  return (
    <View style={styles.wrap}>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${ratio * 100}%` }]} />
      </View>
      <View style={styles.bar}>
        <Pressable
          style={styles.main}
          onPress={() => navigation.navigate('NowPlaying')}
          accessibilityRole="button"
          accessibilityLabel="Open now playing"
        >
          {currentSong.albumArt ? (
            <Image
              source={currentSong.albumArt}
              style={styles.art}
              contentFit="cover"
              cachePolicy="memory-disk"
              recyclingKey={currentSong.id}
              transition={0}
            />
          ) : (
            <View style={[styles.art, styles.artFallback]}>
              <Ionicons name="musical-note" size={18} color={theme.colors.textMuted} />
            </View>
          )}
          <View style={styles.meta}>
            <Text numberOfLines={1} style={styles.title}>
              {currentSong.title}
            </Text>
            <Text numberOfLines={1} style={styles.artist}>
              {currentSong.artist}
            </Text>
          </View>
        </Pressable>
        <Pressable
          hitSlop={10}
          style={styles.ctrl}
          onPress={togglePlayPause}
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
        >
          <Ionicons
            name={isPlaying ? 'pause' : 'play'}
            size={24}
            color={theme.colors.textPrimary}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: theme.colors.panel, borderTopWidth: 1, borderTopColor: theme.colors.border },
  progressTrack: { height: 2, backgroundColor: theme.colors.border },
  progressFill: { height: 2, backgroundColor: theme.colors.textPrimary },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
    gap: theme.spacing.md,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  art: { width: 40, height: 40, borderRadius: theme.radius.sm, backgroundColor: theme.colors.card },
  artFallback: { alignItems: 'center', justifyContent: 'center' },
  meta: { flex: 1 },
  title: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodyMedium, fontSize: 14 },
  artist: {
    color: theme.colors.textSecondary,
    fontFamily: theme.fonts.body,
    fontSize: 12,
    marginTop: 1,
  },
  ctrl: { padding: theme.spacing.xs },
});
