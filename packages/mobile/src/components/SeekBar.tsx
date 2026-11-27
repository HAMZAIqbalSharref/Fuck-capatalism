import { useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { theme } from '../theme';

interface SeekBarProps {
  position: number;
  duration: number;
  onSeek: (seconds: number) => void;
}

const THUMB = 12;
const THUMB_ACTIVE = 18;

/**
 * Draggable progress bar. The dot follows your finger while dragging and only
 * jumps the audio on release, so scrubbing feels immediate without hammering
 * the player with seeks.
 */
export function SeekBar({ position, duration, onSeek }: SeekBarProps) {
  const [width, setWidth] = useState(0);
  const [dragX, setDragX] = useState<number | null>(null);

  const widthRef = useRef(0);
  const durationRef = useRef(duration);
  const seekRef = useRef(onSeek);
  const dragRef = useRef<number | null>(null);

  durationRef.current = duration;
  seekRef.current = onSeek;

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        const x = Math.max(0, Math.min(widthRef.current, e.nativeEvent.locationX));
        dragRef.current = x;
        setDragX(x);
      },
      onPanResponderMove: (e) => {
        const x = Math.max(0, Math.min(widthRef.current, e.nativeEvent.locationX));
        dragRef.current = x;
        setDragX(x);
      },
      onPanResponderRelease: () => {
        const x = dragRef.current;
        dragRef.current = null;
        setDragX(null);
        if (x !== null && widthRef.current > 0 && durationRef.current > 0) {
          seekRef.current((x / widthRef.current) * durationRef.current);
        }
      },
      onPanResponderTerminate: () => {
        dragRef.current = null;
        setDragX(null);
      },
    }),
  ).current;

  const dragging = dragX !== null;
  const ratio = duration > 0 ? Math.min(1, Math.max(0, position / duration)) : 0;
  const thumbX = dragging ? dragX : ratio * width;
  const thumbSize = dragging ? THUMB_ACTIVE : THUMB;

  return (
    <View
      style={styles.wrap}
      onLayout={(e) => {
        widthRef.current = e.nativeEvent.layout.width;
        setWidth(e.nativeEvent.layout.width);
      }}
      {...responder.panHandlers}
    >
      <View style={styles.track}>
        <View style={[styles.fill, { width: dragging ? thumbX : ratio * width }]} />
      </View>
      <View
        style={[
          styles.thumb,
          dragging && styles.thumbActive,
          {
            width: thumbSize,
            height: thumbSize,
            borderRadius: thumbSize / 2,
            top: (32 - thumbSize) / 2,
            left: Math.max(0, Math.min(width - thumbSize, thumbX - thumbSize / 2)),
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: 32, justifyContent: 'center' },
  track: { height: 3, borderRadius: 2, backgroundColor: theme.colors.border, overflow: 'hidden' },
  fill: { height: 3, backgroundColor: theme.colors.textPrimary },
  thumb: {
    position: 'absolute',
    backgroundColor: theme.colors.textPrimary,
    borderWidth: 2,
    borderColor: theme.colors.bg,
  },
  thumbActive: { backgroundColor: theme.colors.textPrimary },
});
