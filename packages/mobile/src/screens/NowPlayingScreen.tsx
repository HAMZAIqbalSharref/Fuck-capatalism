import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { usePlayer } from '../hooks/usePlayer';
import {
  cycleRepeat,
  next,
  previous,
  seekTo,
  togglePlayPause,
  toggleShuffle,
} from '../services/player';
import { SeekBar } from '../components/SeekBar';
import {
  addSongToPlaylist,
  isSongInPlaylist,
  LIKED_PLAYLIST_ID,
  removeSongFromPlaylist,
} from '../db';
import { theme } from '../theme';
import { formatTime } from '../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'NowPlaying'>;

export function NowPlayingScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { currentSong, isPlaying, position, duration, shuffle, repeat } = usePlayer();
  const [liked, setLiked] = useState(false);
  const songId = currentSong?.id;
  // Streamed (Audius) tracks have no library row, so they cannot be liked.
  const likeable = songId !== undefined && !currentSong?.online;

  useEffect(() => {
    if (!likeable || !songId) {
      setLiked(false);
      return;
    }
    let alive = true;
    isSongInPlaylist(LIKED_PLAYLIST_ID, songId)
      .then((value) => {
        if (alive) setLiked(value);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [songId, likeable]);

  const toggleLiked = useCallback(async () => {
    if (!likeable || !songId) return;
    const next = !liked;
    setLiked(next);
    const change = next
      ? addSongToPlaylist(LIKED_PLAYLIST_ID, songId)
      : removeSongFromPlaylist(LIKED_PLAYLIST_ID, songId);
    await change.catch(() => setLiked(!next));
  }, [likeable, songId, liked]);

  const dur = duration || currentSong?.duration || 0;
  const pos = Math.min(position || 0, dur || 0);

  if (!currentSong) {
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

  const hasArt =
    typeof currentSong.albumArt === 'string' && currentSong.albumArt.startsWith('file://');

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.topRow}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close now playing"
        >
          <Ionicons name="chevron-down" size={26} color={theme.colors.textPrimary} />
        </Pressable>
        {likeable ? (
          <Pressable
            onPress={toggleLiked}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityState={{ selected: liked }}
            accessibilityLabel={liked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
          >
            <Ionicons
              name={liked ? 'heart' : 'heart-outline'}
              size={24}
              color={liked ? theme.colors.textPrimary : theme.colors.textMuted}
            />
          </Pressable>
        ) : (
          <View />
        )}
      </View>

      <View style={styles.artWrap}>
        {hasArt ? (
          <Image
            source={currentSong.albumArt as string}
            style={styles.art}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={150}
          />
        ) : (
          <View style={[styles.art, styles.artFallback]}>
            <Ionicons name="musical-notes-outline" size={64} color={theme.colors.textMuted} />
          </View>
        )}
      </View>

      <View style={styles.meta}>
        <Text numberOfLines={2} style={styles.title}>
          {currentSong.title}
        </Text>
        <Text numberOfLines={1} style={styles.artist}>
          {currentSong.artist}
        </Text>
        {currentSong.album ? (
          <Text numberOfLines={1} style={styles.album}>
            {currentSong.album}
          </Text>
        ) : null}
      </View>

      <View style={styles.seekWrap}>
        <SeekBar position={pos} duration={dur} onSeek={seekTo} />
        <View style={styles.timeRow}>
          <Text style={styles.time}>{formatTime(pos)}</Text>
          <Text style={styles.time}>{formatTime(dur)}</Text>
        </View>
      </View>

      <View style={styles.controls}>
        <Pressable
          style={styles.modeBtn}
          hitSlop={8}
          onPress={toggleShuffle}
          accessibilityRole="button"
          accessibilityState={{ selected: shuffle }}
          accessibilityLabel={shuffle ? 'Shuffle on' : 'Shuffle off'}
        >
          <Ionicons
            name="shuffle"
            size={24}
            color={shuffle ? theme.colors.textPrimary : theme.colors.textMuted}
          />
          <View style={[styles.modeDot, !shuffle && styles.modeDotHidden]} />
        </Pressable>
        <Pressable hitSlop={8} onPress={previous}>
          <Ionicons name="play-skip-back" size={34} color={theme.colors.textPrimary} />
        </Pressable>
        <Pressable style={styles.playBtn} onPress={togglePlayPause}>
          <Ionicons name={isPlaying ? 'pause' : 'play'} size={34} color={theme.colors.bg} />
        </Pressable>
        <Pressable hitSlop={8} onPress={next}>
          <Ionicons name="play-skip-forward" size={34} color={theme.colors.textPrimary} />
        </Pressable>
        <Pressable
          style={styles.modeBtn}
          hitSlop={8}
          onPress={cycleRepeat}
          accessibilityRole="button"
          accessibilityState={{ selected: repeat !== 'off' }}
          accessibilityLabel={
            repeat === 'track' ? 'Repeat one' : repeat === 'queue' ? 'Repeat all' : 'Repeat off'
          }
        >
          <Ionicons
            name="repeat"
            size={24}
            color={repeat === 'off' ? theme.colors.textMuted : theme.colors.textPrimary}
          />
          {repeat === 'track' ? <Text style={styles.repeatOne}>1</Text> : null}
          <View style={[styles.modeDot, repeat === 'off' && styles.modeDotHidden]} />
        </Pressable>
      </View>

      <View style={styles.actionsRow}>
        <Pressable style={styles.actionBtn} onPress={() => navigation.navigate('Lyrics')}>
          <Ionicons name="document-text-outline" size={18} color={theme.colors.textSecondary} />
          <Text style={styles.actionText}>Lyrics</Text>
        </Pressable>
        <Pressable style={styles.actionBtn} onPress={() => navigation.navigate('Queue')}>
          <Ionicons name="list" size={18} color={theme.colors.textSecondary} />
          <Text style={styles.actionText}>Up next</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.bg, paddingHorizontal: theme.spacing.xl },
  close: { marginTop: theme.spacing.md, alignSelf: 'flex-start' },
  topRow: {
    marginTop: theme.spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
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
  seekWrap: { gap: 2, marginBottom: theme.spacing.lg },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { color: theme.colors.textMuted, fontFamily: theme.fonts.mono, fontSize: 11 },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xl,
    marginBottom: theme.spacing.xl,
  },
  modeBtn: { alignItems: 'center', paddingHorizontal: 2 },
  modeDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: theme.colors.textPrimary, marginTop: 3 },
  modeDotHidden: { opacity: 0 },
  repeatOne: {
    position: 'absolute',
    top: -2,
    right: -3,
    color: theme.colors.textPrimary,
    fontFamily: theme.fonts.monoMedium,
    fontSize: 9,
  },
  playBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.textPrimary,
  },
  actionsRow: { flexDirection: 'row', gap: theme.spacing.md, marginBottom: theme.spacing.lg },
  // topRow keeps the old close-button spacing; `close` remains for the empty state.
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
  },
  actionText: { color: theme.colors.textSecondary, fontFamily: theme.fonts.bodyMedium, fontSize: 14 },
});
