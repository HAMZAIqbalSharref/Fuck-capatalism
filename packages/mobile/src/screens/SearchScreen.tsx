import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLibrary } from '../hooks/useLibrary';
import { useCurrentSongId } from '../hooks/usePlayer';
import { playSongs } from '../services/player';
import { searchOnline } from '../services/online';
import { SongRow, SONG_ROW_HEIGHT } from '../components/SongRow';
import { SearchField } from '../components/SearchField';
import { theme } from '../theme';
import { formatTime } from '../utils/format';
import type { Song } from '../types';

const DEBOUNCE_MS = 450;

type Status = 'idle' | 'loading' | 'ready' | 'error';

/**
 * Internet search — Audius, free and key-less, so this works with no account and
 * no subscription. Results stream; they are not added to the offline library.
 * The user's own files are searched from the Library tab.
 */
export function SearchScreen() {
  const insets = useSafeAreaInsets();
  const { songs } = useLibrary();
  const currentId = useCurrentSongId();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Song[]>([]);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState('');

  // Bumped on every new query so a slow response can't overwrite newer results.
  const requestRef = useRef(0);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      requestRef.current += 1;
      setResults([]);
      setStatus('idle');
      setError('');
      return;
    }

    const ticket = (requestRef.current += 1);
    setStatus('loading');
    const timer = setTimeout(() => {
      searchOnline(trimmed)
        .then((found) => {
          if (requestRef.current !== ticket) return;
          setResults(found);
          setStatus('ready');
        })
        .catch((err: unknown) => {
          if (requestRef.current !== ticket) return;
          setResults([]);
          setStatus('error');
          setError(err instanceof Error ? err.message : 'Search failed');
        });
    }, DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [query]);

  const handlePlay = useCallback(
    (song: Song) => {
      const index = results.findIndex((item) => item.id === song.id);
      playSongs(results, Math.max(0, index));
    },
    [results],
  );

  const renderItem = useCallback(
    ({ item }: { item: Song }) => (
      <SongRow
        song={item}
        isCurrent={item.id === currentId}
        onPress={handlePlay}
        right={<Text style={styles.duration}>{formatTime(item.duration)}</Text>}
      />
    ),
    [currentId, handlePlay],
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top + theme.spacing.lg }]}>
      <Text style={styles.title}>Search</Text>
      <Text style={styles.subtitle}>THE INTERNET · {songs.length} FILES IN YOUR LIBRARY</Text>

      <View style={styles.fieldWrap}>
        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder="Search any song or artist online"
        />
      </View>

      <View style={styles.statusRow}>
        {status === 'loading' ? <ActivityIndicator size="small" color={theme.colors.textMuted} /> : null}
        <Text style={styles.statusText}>
          {status === 'loading'
            ? 'SEARCHING AUDIUS…'
            : status === 'ready'
              ? `${results.length} ${results.length === 1 ? 'RESULT' : 'RESULTS'} · STREAMS ONLINE`
              : status === 'error'
                ? error.toUpperCase()
                : 'FREE · NO ACCOUNT · NO ADS'}
        </Text>
        {status === 'ready' && results.length > 1 ? (
          <Pressable style={styles.playAll} onPress={() => playSongs(results, 0)} hitSlop={8}>
            <Ionicons name="play" size={11} color={theme.colors.bg} />
            <Text style={styles.playAllText}>Play all</Text>
          </Pressable>
        ) : null}
      </View>

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        getItemLayout={(_, index) => ({
          length: SONG_ROW_HEIGHT,
          offset: SONG_ROW_HEIGHT * index,
          index,
        })}
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={9}
        removeClippedSubviews={false}
        contentContainerStyle={results.length === 0 ? styles.listEmptyWrap : styles.list}
        ListEmptyComponent={
          status === 'loading' ? null : (
            <View style={styles.emptyWrap}>
              <Ionicons name="globe-outline" size={40} color={theme.colors.textMuted} />
              <Text style={styles.empty}>
                {status === 'error'
                  ? 'Could not reach Audius. Check your internet connection and try again.'
                  : 'Find new music from the open, artist-run Audius catalogue. Tap a result to stream it — your own offline files stay in Library.'}
              </Text>
            </View>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.bg },
  title: {
    color: theme.colors.textPrimary,
    fontFamily: theme.fonts.bodyBold,
    fontSize: 32,
    letterSpacing: -0.6,
    paddingHorizontal: theme.spacing.xl,
  },
  subtitle: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.mono,
    fontSize: 10,
    letterSpacing: 0.6,
    paddingHorizontal: theme.spacing.xl,
    marginTop: 4,
  },
  fieldWrap: { marginHorizontal: theme.spacing.xl, marginTop: theme.spacing.lg },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xl,
    marginTop: theme.spacing.md,
    minHeight: 22,
  },
  statusText: {
    flex: 1,
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.mono,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  playAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.textPrimary,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 5,
    borderRadius: theme.radius.full,
  },
  playAllText: { color: theme.colors.bg, fontFamily: theme.fonts.bodySemiBold, fontSize: 12 },
  list: { paddingTop: theme.spacing.sm, paddingBottom: theme.spacing.xl },
  listEmptyWrap: { flexGrow: 1, justifyContent: 'center' },
  emptyWrap: {
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.xxl,
  },
  empty: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.body,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  duration: { color: theme.colors.textMuted, fontFamily: theme.fonts.mono, fontSize: 11 },
});
