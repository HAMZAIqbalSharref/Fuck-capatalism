import { memo, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { SONG_ROW_HEIGHT } from './SongRow';
import { theme } from '../theme';
import type { Song } from '../types';

interface DraggableQueueRowProps {
  song: Song;
  index: number;
  total: number;
  isCurrent: boolean;
  onPress: (song: Song) => void;
  /** Called once on release with the row's original and new position. */
  onDrop: (from: number, to: number) => void;
  /** Lets the screen freeze list scrolling while a row is in the air. */
  onDragChange: (dragging: boolean) => void;
}

/**
 * A queue row you can pick up by the handle and drop somewhere else.
 *
 * Done with PanResponder + Animated on purpose: no gesture-handler, no
 * reanimated, so this needed no new native build. While dragging, the row
 * floats over the list and shows where it will land; the actual move happens
 * once, on release, so the list never re-lays-out mid-gesture.
 */
function DraggableQueueRowInner({
  song,
  index,
  total,
  isCurrent,
  onPress,
  onDrop,
  onDragChange,
}: DraggableQueueRowProps) {
  const translateY = useRef(new Animated.Value(0)).current;
  const stepsRef = useRef(0);
  const [steps, setSteps] = useState(0);
  const [active, setActive] = useState(false);

  // PanResponder is created once, so it reads the newest props through a ref.
  const latest = useRef({ index, total, onDrop, onDragChange });
  latest.current = { index, total, onDrop, onDragChange };

  /**
   * The touch must be claimed on touch-down, not on the first move.
   *
   * If we wait for movement (`onMoveShouldSetPanResponder`), the enclosing
   * FlatList/ScrollView has already grabbed the gesture natively on Android and
   * the handle never receives a single move event — the row just sits there.
   * Claiming at touch-down (and refusing to hand the responder back) means the
   * list is disabled before any scrolling can start, so the drag always wins.
   */
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          stepsRef.current = 0;
          latest.current.onDragChange(true);
          setActive(true);
        },
        onPanResponderMove: (_event, gesture) => {
          translateY.setValue(gesture.dy);
          const next = Math.round(gesture.dy / SONG_ROW_HEIGHT);
          if (next !== stepsRef.current) {
            stepsRef.current = next;
            setSteps(next);
          }
        },
        onPanResponderRelease: () => finish(),
        onPanResponderTerminate: () => finish(),
      }),
    // translateY is a stable ref value
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  function finish(): void {
    const { index: from, total: count, onDrop: drop, onDragChange: setDragging } = latest.current;
    const to = Math.max(0, Math.min(count - 1, from + stepsRef.current));
    stepsRef.current = 0;
    setSteps(0);
    setActive(false);
    translateY.setValue(0);
    setDragging(false);
    if (to !== from) drop(from, to);
  }

  const target = Math.max(0, Math.min(total - 1, index + steps));

  return (
    <Animated.View
      style={[styles.wrap, active && styles.wrapActive, { transform: [{ translateY }] }]}
    >
      <Pressable
        onPress={() => onPress(song)}
        disabled={active}
        style={({ pressed }) => [styles.row, pressed && !active && styles.rowPressed]}
      >
        <View style={styles.handle} hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }} {...pan.panHandlers}>
          <Ionicons name="reorder-three" size={20} color={active ? theme.colors.textPrimary : theme.colors.textMuted} />
        </View>

        {song.albumArt ? (
          <Image
            source={song.albumArt}
            style={styles.art}
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={song.id}
            transition={0}
          />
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

        {active ? (
          <Text style={styles.target}>→ {String(target + 1).padStart(2, '0')}</Text>
        ) : (
          <Text style={[styles.idx, isCurrent && styles.idxCurrent]}>
            {String(index + 1).padStart(2, '0')}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

export const DraggableQueueRow = memo(DraggableQueueRowInner);

const styles = StyleSheet.create({
  wrap: { height: SONG_ROW_HEIGHT },
  wrapActive: {
    zIndex: 20,
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.6,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  row: {
    height: SONG_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: theme.spacing.lg,
    gap: theme.spacing.md,
    backgroundColor: 'transparent',
  },
  rowPressed: { backgroundColor: theme.colors.cardPressed },
  handle: { width: 44, height: SONG_ROW_HEIGHT, alignItems: 'center', justifyContent: 'center' },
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
  idx: { color: theme.colors.textMuted, fontFamily: theme.fonts.mono, fontSize: 11 },
  idxCurrent: { color: theme.colors.textPrimary },
  target: { color: theme.colors.textPrimary, fontFamily: theme.fonts.monoMedium, fontSize: 12 },
});
