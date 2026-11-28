import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { getPlaylistSongs, removeSongFromPlaylist } from '../db';
import { SongRow, SONG_ROW_HEIGHT } from '../components/SongRow';
import { useCurrentSongId } from '../hooks/usePlayer';
import { playSongs } from '../services/player';
import { theme } from '../theme';
import type { Song } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Playlist'>;

/**
 * One collection — a playlist, or Liked Songs, which is a playlist with a
 * reserved id. Shows only its own songs, in its own order.
 */
export function PlaylistScreen({ route }: Props) {
  const { playlistId } = route.params;
  const [songs, setSongs] = useState<Song[]>([]);
  const currentId = useCurrentSongId();

  const load = useCallback(() => {
    getPlaylistSongs(playlistId)
      .then(setSongs)
      .catch(() => undefined);
  }, [playlistId]);

  useFocusEffect(load);

  const handlePlay = useCallback(
    (song: Song) => {
      const index = songs.findIndex((item) => item.id === song.id);
      playSongs(songs, Math.max(0, index));
    },
    [songs],
  );

  // Removes the song from this collection only: the file and its other
  // playlists are untouched.
  const handleRemove = useCallback(
    async (song: Song) => {
      setSongs((prev) => prev.filter((item) => item.id !== song.id));
      await removeSongFromPlaylist(playlistId, song.id).catch(() => undefined);
    },
    [playlistId],
  );

  if (songs.length === 0) {
    return (
      <View style={styles.empty}>
        <Ionicons name="albums-outline" size={40} color={theme.colors.textMuted} />
        <Text style={styles.emptyText}>Nothing in here yet.</Text>
        <Text style={styles.emptyHint}>
          Pull a playlist from your computer, or add songs with the heart on Now Playing.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.hint}>
        {songs.length} {songs.length === 1 ? 'SONG' : 'SONGS'} · TAP × TO REMOVE FROM THIS PLAYLIST
      </Text>
      <FlatList
        data={songs}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        getItemLayout={(_, index) => ({
          length: SONG_ROW_HEIGHT,
          offset: SONG_ROW_HEIGHT * index,
          index,
        })}
        initialNumToRender={14}
        maxToRenderPerBatch={10}
        windowSize={9}
        removeClippedSubviews={false}
        renderItem={({ item }) => (
          <SongRow
            song={item}
            isCurrent={item.id === currentId}
            onPress={handlePlay}
            right={
              <Pressable
                hitSlop={12}
                onPress={() => handleRemove(item)}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${item.title} from this playlist`}
              >
                <Ionicons name="close" size={18} color={theme.colors.textMuted} />
              </Pressable>
            }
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
    gap: theme.spacing.sm,
  },
  emptyText: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodySemiBold, fontSize: 16 },
  emptyHint: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.body,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
});
