import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ReactNode } from 'react';
import { theme } from '../theme';
import type { Song } from '../types';

interface SongRowProps {
  song: Song;
  isCurrent?: boolean;
  onPress: () => void;
  right?: ReactNode;
}

export function SongRow({ song, isCurrent = false, onPress, right }: SongRowProps) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      {song.albumArt ? (
        <Image source={{ uri: song.albumArt }} style={styles.art} />
      ) : (
        <View style={[styles.art, styles.artFallback]}>
          <Text style={styles.artLetter}>{song.title.slice(0, 1).toUpperCase()}</Text>
        </View>
      )}
      <View style={styles.meta}>
        <Text numberOfLines={1} style={[styles.title, isCurrent && styles.titleCurrent]}>
          {song.title}
        </Text>
        <Text numberOfLines={1} style={styles.artist}>
          {song.artist}
        </Text>
      </View>
      {right}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
    gap: theme.spacing.md,
  },
  rowPressed: { backgroundColor: theme.colors.cardPressed },
  art: { width: 48, height: 48, borderRadius: theme.radius.sm, backgroundColor: theme.colors.card },
  artFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  artLetter: { color: theme.colors.textSecondary, fontFamily: theme.fonts.bodyBold, fontSize: 18 },
  meta: { flex: 1, gap: 2 },
  title: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodyMedium, fontSize: 15 },
  titleCurrent: { color: theme.colors.accent },
  artist: { color: theme.colors.textSecondary, fontFamily: theme.fonts.body, fontSize: 13 },
});
