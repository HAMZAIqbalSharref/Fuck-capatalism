import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useQueue } from '../hooks/usePlayer';
import { jumpTo, reorderQueue } from '../services/player';
import { DraggableQueueRow } from '../components/DraggableQueueRow';
import { SONG_ROW_HEIGHT } from '../components/SongRow';
import { theme } from '../theme';
import type { Song } from '../types';

export function QueueScreen() {
  const { queue, index } = useQueue();
  const [dragging, setDragging] = useState(false);

  const handleJump = useCallback(
    (song: Song) => {
      const target = queue.findIndex((item) => item.id === song.id);
      if (target >= 0) jumpTo(target);
    },
    [queue],
  );

  if (queue.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>The queue is empty — play something first.</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.hint}>HOLD THE ≡ HANDLE AND DRAG TO REORDER</Text>
      <FlatList
        data={queue}
        keyExtractor={(item, i) => item.id ?? String(i)}
        contentContainerStyle={styles.list}
        getItemLayout={(_, i) => ({ length: SONG_ROW_HEIGHT, offset: SONG_ROW_HEIGHT * i, index: i })}
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={9}
        removeClippedSubviews={false}
        // Dragging a row must not also scroll the list underneath it.
        scrollEnabled={!dragging}
        renderItem={({ item, index: rowIndex }) => (
          <DraggableQueueRow
            song={item}
            index={rowIndex}
            total={queue.length}
            isCurrent={rowIndex === index}
            onPress={handleJump}
            onDrop={reorderQueue}
            onDragChange={setDragging}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.bg },
  hint: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.mono,
    fontSize: 10,
    letterSpacing: 0.6,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
  },
  list: { paddingBottom: theme.spacing.xl },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.xxl,
    backgroundColor: theme.colors.bg,
  },
  emptyText: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.body,
    fontSize: 14,
    textAlign: 'center',
  },
});
