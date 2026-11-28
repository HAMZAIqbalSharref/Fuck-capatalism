import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { getPlaylistCount, getPlaylists, LIKED_PLAYLIST_ID } from '../db';
import { useLibrary } from '../hooks/useLibrary';
import { useCurrentSongId } from '../hooks/usePlayer';
import { SongRow, SONG_ROW_HEIGHT } from '../components/SongRow';
import { SearchField } from '../components/SearchField';
import { playSongs } from '../services/player';
import { theme } from '../theme';
import { filterSongs, queryTerms } from '../utils/search';
import type { Playlist, Song } from '../types';

export function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { songs, loaded } = useLibrary();
  const currentId = useCurrentSongId();
  const [query, setQuery] = useState('');
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [likedCount, setLikedCount] = useState(0);

  // Collections change on import and on every like, so re-read on focus.
  useFocusEffect(
    useCallback(() => {
      getPlaylists()
        .then(setPlaylists)
        .catch(() => undefined);
      getPlaylistCount(LIKED_PLAYLIST_ID)
        .then(setLikedCount)
        .catch(() => undefined);
    }, []),
  );

  const terms = useMemo(() => queryTerms(query), [query]);
  // No query = the whole library, exactly as before.
  const visible = useMemo(
    () => (terms.length === 0 ? songs : filterSongs(songs, terms)),
    [songs, terms],
  );

  const handlePlay = useCallback(
    (song: Song) => {
      const index = visible.findIndex((item) => item.id === song.id);
      playSongs(visible, Math.max(0, index));
    },
    [visible],
  );

  const renderItem = useCallback(
    ({ item }: { item: Song }) => (
      <SongRow song={item} isCurrent={item.id === currentId} onPress={handlePlay} />
    ),
    [currentId, handlePlay],
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top + theme.spacing.lg }]}>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Library</Text>
          <Pressable
            style={styles.importBtn}
            onPress={() => navigation.navigate('Import')}
            accessibilityRole="button"
          >
            <Ionicons name="add" size={16} color={theme.colors.bg} />
            <Text style={styles.importBtnText}>Import</Text>
          </Pressable>
        </View>
        <Text style={styles.subtitle}>
          {terms.length > 0
            ? `${visible.length} OF ${songs.length} MATCHES`
            : `${songs.length} ${songs.length === 1 ? 'SONG' : 'SONGS'} · OFFLINE`}
        </Text>
        {songs.length > 0 ? (
          <>
            <View style={styles.collections}>
              <CollectionRow
                name="Liked Songs"
                count={likedCount}
                coverUri={null}
                icon="heart"
                onPress={() =>
                  navigation.navigate('Playlist', {
                    playlistId: LIKED_PLAYLIST_ID,
                    name: 'Liked Songs',
                  })
                }
              />
              {playlists.length > 0 ? (
                <Text style={styles.sectionLabel}>PLAYLISTS</Text>
              ) : null}
              {playlists.map((playlist) => (
                <CollectionRow
                  key={playlist.id}
                  name={playlist.name}
                  count={playlist.count}
                  coverUri={playlist.coverUri}
                  icon="albums"
                  onPress={() =>
                    navigation.navigate('Playlist', {
                      playlistId: playlist.id,
                      name: playlist.name,
                    })
                  }
                />
              ))}
            </View>
            <Text style={styles.sectionLabel}>ALL SONGS</Text>
            <SearchField value={query} onChangeText={setQuery} placeholder="Find in library" />
          </>
        ) : null}
      </View>

      {songs.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="musical-notes-outline" size={44} color={theme.colors.textMuted} />
          <Text style={styles.emptyTitle}>{loaded ? 'No songs yet' : 'Loading…'}</Text>
          <Text style={styles.emptyBody}>
            Tap Import and pick the folder with your downloaded MP3s. Songs are copied onto your
            device and play fully offline.
          </Text>
          <Pressable style={styles.emptyBtn} onPress={() => navigation.navigate('Import')}>
            <Text style={styles.emptyBtnText}>Import music</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          getItemLayout={(_, index) => ({
            length: SONG_ROW_HEIGHT,
            offset: SONG_ROW_HEIGHT * index,
            index,
          })}
          initialNumToRender={14}
          maxToRenderPerBatch={10}
          windowSize={9}
          removeClippedSubviews={false}
          contentContainerStyle={visible.length === 0 ? styles.listEmpty : styles.list}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No songs match “{query.trim()}”.</Text>
          }
        />
      )}
    </View>
  );
}

function CollectionRow({
  name,
  count,
  coverUri,
  icon,
  onPress,
}: {
  name: string;
  count: number;
  coverUri: string | null;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.collection, pressed && styles.collectionPressed]}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${count} songs`}
    >
      {coverUri ? (
        <Image
          source={coverUri}
          style={styles.collectionArt}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={0}
        />
      ) : (
        <View style={[styles.collectionArt, styles.collectionArtFallback]}>
          <Ionicons name={icon} size={18} color={theme.colors.textSecondary} />
        </View>
      )}
      <View style={styles.collectionMeta}>
        <Text numberOfLines={1} style={styles.collectionName}>
          {name}
        </Text>
        <Text style={styles.collectionCount}>
          {count} {count === 1 ? 'song' : 'songs'}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.bg },
  header: { paddingHorizontal: theme.spacing.xl, paddingBottom: theme.spacing.md, gap: 6 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: {
    color: theme.colors.textPrimary,
    fontFamily: theme.fonts.bodyBold,
    fontSize: 32,
    letterSpacing: -0.6,
  },
  importBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.textPrimary,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 7,
    borderRadius: theme.radius.full,
  },
  importBtnText: { color: theme.colors.bg, fontFamily: theme.fonts.bodySemiBold, fontSize: 14 },
  subtitle: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.mono,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  collections: { marginTop: theme.spacing.md, gap: 2 },
  sectionLabel: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.monoMedium,
    fontSize: 9.5,
    letterSpacing: 0.9,
    marginTop: theme.spacing.md,
    marginBottom: 2,
  },
  collection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingVertical: 6,
  },
  collectionPressed: { opacity: 0.6 },
  collectionArt: {
    width: 44,
    height: 44,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.card,
  },
  collectionArtFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  collectionMeta: { flex: 1 },
  collectionName: {
    color: theme.colors.textPrimary,
    fontFamily: theme.fonts.bodyMedium,
    fontSize: 15,
  },
  collectionCount: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.mono,
    fontSize: 10.5,
    marginTop: 2,
  },
  list: { paddingBottom: theme.spacing.lg },
  listEmpty: { paddingTop: theme.spacing.xxl },
  emptyText: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.body,
    fontSize: 14,
    textAlign: 'center',
    paddingHorizontal: theme.spacing.xxl,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.xxl,
    gap: theme.spacing.md,
  },
  emptyTitle: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodySemiBold, fontSize: 17 },
  emptyBody: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.body,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  emptyBtn: {
    marginTop: theme.spacing.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.lg,
  },
  emptyBtnText: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodyMedium, fontSize: 15 },
});
