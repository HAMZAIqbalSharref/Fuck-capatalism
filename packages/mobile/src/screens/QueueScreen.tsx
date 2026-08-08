import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import TrackPlayer, { Event } from 'react-native-track-player';
import type { Track } from 'react-native-track-player';
import { theme } from '../theme';

export function QueueScreen() {
  const [queue, setQueue] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number | undefined>(undefined);

  const refresh = useCallback(async () => {
    try {
      const [q, idx] = await Promise.all([
        TrackPlayer.getQueue(),
        TrackPlayer.getActiveTrackIndex(),
      ]);
      setQueue(q);
      setCurrentIndex(idx);
    } catch {
      setQueue([]);
      setCurrentIndex(undefined);
    }
  }, []);

  useEffect(() => {
    refresh();
    const sub = TrackPlayer.addEventListener(Event.PlaybackActiveTrackChanged, () => {
      refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  if (queue.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>The queue is empty — play something first.</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={queue}
      keyExtractor={(item, index) => item.id ?? String(index)}
      contentContainerStyle={styles.list}
      renderItem={({ item, index }) => {
        const isCurrent = index === currentIndex;
        return (
          <Pressable
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            onPress={() => TrackPlayer.skip(index)}
          >
            <Text style={[styles.idx, isCurrent && styles.idxCurrent]}>{index + 1}</Text>
            <View style={styles.meta}>
              <Text numberOfLines={1} style={[styles.title, isCurrent && styles.titleCurrent]}>
                {item.title ?? 'Untitled'}
              </Text>
              <Text numberOfLines={1} style={styles.artist}>
                {item.artist ?? 'Unknown'}
              </Text>
            </View>
            {isCurrent ? (
              <View style={styles.currentDot} />
            ) : (
              <View style={styles.chevron}>
                <Text style={styles.chevronText}>›</Text>
              </View>
            )}
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: theme.spacing.xl },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
  },
  rowPressed: { backgroundColor: theme.colors.cardPressed },
  idx: {
    width: 24,
    textAlign: 'center',
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.mono,
    fontSize: 13,
  },
  idxCurrent: { color: theme.colors.textPrimary },
  meta: { flex: 1 },
  title: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodyMedium, fontSize: 15 },
  titleCurrent: { color: theme.colors.accent },
  artist: { color: theme.colors.textSecondary, fontFamily: theme.fonts.body, fontSize: 13, marginTop: 1 },
  chevron: { width: 24, alignItems: 'center' },
  chevronText: { color: theme.colors.textMuted, fontSize: 18, lineHeight: 20 },
  currentDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.textPrimary },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.spacing.xxl },
  emptyText: { color: theme.colors.textMuted, fontFamily: theme.fonts.body, fontSize: 14, textAlign: 'center' },
});
