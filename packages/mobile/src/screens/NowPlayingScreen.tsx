import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import TrackPlayer, { useActiveTrack, useIsPlaying, useProgress } from 'react-native-track-player';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { theme } from '../theme';
import { formatTime } from '../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'NowPlaying'>;

export function NowPlayingScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const track = useActiveTrack();
  const { playing } = useIsPlaying();
  const { position, duration } = useProgress(500);
  const [barWidth, setBarWidth] = useState(0);

  const dur = duration || track?.duration || 0;
  const pos = Math.min(position || 0, dur || 0);
  const ratio = dur > 0 ? Math.min(1, Math.max(0, pos / dur)) : 0;

  const onSeek = (e: GestureResponderEvent) => {
    if (barWidth <= 0 || dur <= 0) return;
    const x = e.nativeEvent.locationX;
    TrackPlayer.seekTo(Math.max(0, Math.min(1, x / barWidth)) * dur);
  };

  if (!track) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <Pressable onPress={() => navigation.goBack()} style={styles.close} hitSlop={12}>
          <Ionicons name="chevron-down" size={26} color={theme.colors.textPrimary} />
        </Pressable>
        <View style={styles.empty}>
          <Text style={styles.emptyText}>Nothing playing</Text>
        </View>
      </View>
    );
  }

  const isPlaying = !!playing;
  const hasArt = typeof track.artwork === 'string' && track.artwork.startsWith('file://');

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Pressable onPress={() => navigation.goBack()} style={styles.close} hitSlop={12}>
        <Ionicons name="chevron-down" size={26} color={theme.colors.textPrimary} />
      </Pressable>

      <View style={styles.artWrap}>
        {hasArt ? (
          <Image source={{ uri: track.artwork }} style={styles.art} />
        ) : (
          <View style={[styles.art, styles.artFallback]}>
            <Ionicons name="musical-notes-outline" size={64} color={theme.colors.textMuted} />
          </View>
        )}
      </View>

      <View style={styles.meta}>
        <Text numberOfLines={2} style={styles.title}>
          {track.title}
        </Text>
        <Text numberOfLines={1} style={styles.artist}>
          {track.artist}
        </Text>
        {track.album ? (
          <Text numberOfLines={1} style={styles.album}>
            {track.album}
          </Text>
        ) : null}
      </View>

      <View
        style={styles.seekWrap}
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      >
        <Pressable style={styles.seekBar} onPress={onSeek}>
          <View style={[styles.seekFill, { width: `${ratio * 100}%` }]} />
        </Pressable>
        <View style={styles.timeRow}>
          <Text style={styles.time}>{formatTime(pos)}</Text>
          <Text style={styles.time}>{formatTime(dur)}</Text>
        </View>
      </View>

      <View style={styles.controls}>
        <Pressable hitSlop={8} onPress={() => TrackPlayer.skipToPrevious()}>
          <Ionicons name="play-skip-back" size={34} color={theme.colors.textPrimary} />
        </Pressable>
        <Pressable
          style={styles.playBtn}
          onPress={() => (isPlaying ? TrackPlayer.pause() : TrackPlayer.play())}
        >
          <Ionicons name={isPlaying ? 'pause' : 'play'} size={34} color={theme.colors.bg} />
        </Pressable>
        <Pressable hitSlop={8} onPress={() => TrackPlayer.skipToNext()}>
          <Ionicons name="play-skip-forward" size={34} color={theme.colors.textPrimary} />
        </Pressable>
      </View>

      <Pressable style={styles.queueBtn} onPress={() => navigation.navigate('Queue')}>
        <Ionicons name="list" size={20} color={theme.colors.textSecondary} />
        <Text style={styles.queueText}>Up next</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.bg, paddingHorizontal: theme.spacing.xl },
  close: { marginTop: theme.spacing.md, alignSelf: 'flex-start' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: theme.colors.textMuted, fontFamily: theme.fonts.body, fontSize: 15 },
  artWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  art: {
    width: '100%',
    aspectRatio: 1,
    maxWidth: 380,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.card,
  },
  artFallback: { alignItems: 'center', justifyContent: 'center' },
  meta: { gap: 4, marginBottom: theme.spacing.xl },
  title: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodyBold, fontSize: 22, lineHeight: 28 },
  artist: { color: theme.colors.textSecondary, fontFamily: theme.fonts.bodyMedium, fontSize: 16 },
  album: { color: theme.colors.textMuted, fontFamily: theme.fonts.body, fontSize: 14 },
  seekWrap: { gap: 6, marginBottom: theme.spacing.lg },
  seekBar: { height: 24, justifyContent: 'center' },
  seekFill: { height: 4, borderRadius: 2, backgroundColor: theme.colors.textPrimary },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { color: theme.colors.textMuted, fontFamily: theme.fonts.mono, fontSize: 11 },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xxl,
    marginBottom: theme.spacing.xl,
  },
  playBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.textPrimary,
  },
  queueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: theme.spacing.md,
    marginBottom: theme.spacing.lg,
  },
  queueText: { color: theme.colors.textSecondary, fontFamily: theme.fonts.bodyMedium, fontSize: 14 },
});
