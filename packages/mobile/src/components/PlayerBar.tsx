import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useActiveTrack, useIsPlaying } from 'react-native-track-player';
import { theme } from '../theme';
import { togglePlayPause } from '../services/trackPlayer';

interface PlayerBarProps {
  onOpen: () => void;
}

export function PlayerBar({ onOpen }: PlayerBarProps) {
  const track = useActiveTrack();
  const { playing } = useIsPlaying();
  if (!track) return null;
  const isPlaying = !!playing;

  return (
    <View style={styles.bar}>
      <Pressable style={styles.main} onPress={onOpen}>
        <Text numberOfLines={1} style={styles.title}>
          {track.title}
        </Text>
        <Text numberOfLines={1} style={styles.artist}>
          {track.artist}
        </Text>
      </Pressable>
      <Pressable hitSlop={8} style={styles.ctrl} onPress={() => togglePlayPause(isPlaying)}>
        <Ionicons
          name={isPlaying ? 'pause' : 'play'}
          size={24}
          color={theme.colors.textPrimary}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.panel,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
  },
  main: { flex: 1, paddingRight: theme.spacing.md },
  title: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodyMedium, fontSize: 15 },
  artist: { color: theme.colors.textSecondary, fontFamily: theme.fonts.body, fontSize: 13, marginTop: 1 },
  ctrl: { padding: theme.spacing.xs },
});
