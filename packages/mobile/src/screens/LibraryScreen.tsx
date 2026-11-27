import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { useLibrary } from '../hooks/useLibrary';
import { useCurrentSongId } from '../hooks/usePlayer';
import { SongRow, SONG_ROW_HEIGHT } from '../components/SongRow';
import { SearchField } from '../components/SearchField';
import { playSongs } from '../services/player';
import { theme } from '../theme';
import { filterSongs, queryTerms } from '../utils/search';
import type { Song } from '../types';

export function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { songs, loaded } = useLibrary();
  const currentId = useCurrentSongId();
  const [query, setQuery] = useState('');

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
          <View style={styles.searchWrap}>
            <SearchField value={query} onChangeText={setQuery} placeholder="Find in library" />
          </View>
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
  searchWrap: { marginTop: theme.spacing.md },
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
