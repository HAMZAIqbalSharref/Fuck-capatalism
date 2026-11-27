import { useCallback, useMemo } from 'react';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { useLibrary, useRecentlyPlayed } from '../hooks/useLibrary';
import { playSongs } from '../services/player';
import { theme } from '../theme';
import type { Song } from '../types';

interface CardItem {
  id: string;
  title: string;
  subtitle: string;
  art: string | null;
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/** Shuffle the whole library: the queue is the shuffled array, so play order is random. */
function shuffledCopy(songs: Song[]): Song[] {
  const copy = [...songs];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const swap = copy[i];
    copy[i] = copy[j];
    copy[j] = swap;
  }
  return copy;
}

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { songs, loaded } = useLibrary();
  const recentlyPlayed = useRecentlyPlayed(10);

  const albums = useMemo<CardItem[]>(() => {
    const seen = new Map<string, CardItem>();
    for (const song of songs) {
      const title = song.album || 'Singles';
      const key = (title + '\u0001' + song.artist).toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, {
          id: key,
          title,
          subtitle: song.artist,
          art: song.albumArt,
        });
      }
    }
    return Array.from(seen.values()).slice(0, 20);
  }, [songs]);

  const artists = useMemo<CardItem[]>(() => {
    const seen = new Map<string, CardItem>();
    for (const song of songs) {
      const key = song.artist.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, {
          id: key,
          title: song.artist,
          subtitle: song.album || '',
          art: song.albumArt,
        });
      }
    }
    return Array.from(seen.values()).slice(0, 20);
  }, [songs]);

  const artistCount = artists.length;
  const albumCount = albums.length;

  const shuffleAll = useCallback(() => {
    if (songs.length === 0) return;
    playSongs(shuffledCopy(songs), 0);
  }, [songs]);

  const playAlbum = useCallback(
    (item: CardItem) => {
      const albumSongs = songs.filter(
        (song) => (song.album || 'Singles').toLowerCase() === item.title.toLowerCase(),
      );
      if (albumSongs.length > 0) playSongs(albumSongs, 0);
    },
    [songs],
  );

  const playArtist = useCallback(
    (item: CardItem) => {
      const artistSongs = songs.filter(
        (song) => song.artist.toLowerCase() === item.title.toLowerCase(),
      );
      if (artistSongs.length > 0) playSongs(artistSongs, 0);
    },
    [songs],
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + theme.spacing.lg }]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.kicker}>{greeting().toUpperCase()}</Text>
      <Text style={styles.title}>Your music</Text>
      <Text style={styles.stats}>
        {songs.length} SONGS · {artistCount} ARTISTS · {albumCount} ALBUMS
      </Text>

      {songs.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons
            name={loaded ? 'musical-notes-outline' : 'hourglass-outline'}
            size={40}
            color={theme.colors.textMuted}
          />
          <Text style={styles.emptyTitle}>{loaded ? 'Nothing here yet' : 'Loading your library…'}</Text>
          {loaded ? (
            <>
              <Text style={styles.emptyBody}>
                Import the folder with your downloaded MP3s once and it plays offline forever.
              </Text>
              <Pressable style={styles.primaryBtn} onPress={() => navigation.navigate('Import')}>
                <Ionicons name="folder-open-outline" size={16} color={theme.colors.bg} />
                <Text style={styles.primaryBtnText}>Import music</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      ) : (
        <>
          <View style={styles.actions}>
            <Pressable style={styles.primaryBtn} onPress={shuffleAll}>
              <Ionicons name="shuffle" size={16} color={theme.colors.bg} />
              <Text style={styles.primaryBtnText}>Shuffle all</Text>
            </Pressable>
            <Pressable style={styles.ghostBtn} onPress={() => navigation.navigate('Queue')}>
              <Ionicons name="list" size={16} color={theme.colors.textPrimary} />
              <Text style={styles.ghostBtnText}>Up next</Text>
            </Pressable>
          </View>

          {recentlyPlayed.length > 0 ? (
            <Section title="Recently played">
              {recentlyPlayed.map((song) => (
                <SongCard key={song.id} item={toCard(song)} onPress={() => playSongs([song], 0)} />
              ))}
            </Section>
          ) : null}

          {albums.length > 0 ? (
            <Section title="Albums">
              {albums.map((album) => (
                <AlbumCard key={album.id} item={album} onPress={() => playAlbum(album)} />
              ))}
            </Section>
          ) : null}

          {artists.length > 0 ? (
            <Section title="Artists">
              {artists.map((artist) => (
                <ArtistCard key={artist.id} item={artist} onPress={() => playArtist(artist)} />
              ))}
            </Section>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

function toCard(song: Song): CardItem {
  return { id: song.id, title: song.title, subtitle: song.artist, art: song.albumArt };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {children}
      </ScrollView>
    </View>
  );
}

function Cover({ art, size, round }: { art: string | null; size: number; round?: boolean }) {
  const style = {
    width: size,
    height: size,
    borderRadius: round ? size / 2 : theme.radius.md,
  };
  if (art) {
    return (
      <Image
        source={art}
        style={[styles.cover, style]}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={0}
      />
    );
  }
  return (
    <View style={[styles.cover, styles.coverFallback, style]}>
      <Ionicons name="musical-note" size={size * 0.3} color={theme.colors.textMuted} />
    </View>
  );
}

function SongCard({ item, onPress }: { item: CardItem; onPress: () => void }) {
  return (
    <Pressable style={styles.card} onPress={onPress}>
      <Cover art={item.art} size={140} />
      <Text numberOfLines={1} style={styles.cardTitle}>
        {item.title}
      </Text>
      <Text numberOfLines={1} style={styles.cardSubtitle}>
        {item.subtitle}
      </Text>
    </Pressable>
  );
}

function AlbumCard({ item, onPress }: { item: CardItem; onPress: () => void }) {
  return (
    <Pressable style={styles.card} onPress={onPress}>
      <Cover art={item.art} size={140} />
      <Text numberOfLines={1} style={styles.cardTitle}>
        {item.title}
      </Text>
      <Text numberOfLines={1} style={styles.cardSubtitle}>
        {item.subtitle}
      </Text>
    </Pressable>
  );
}

function ArtistCard({ item, onPress }: { item: CardItem; onPress: () => void }) {
  return (
    <Pressable style={[styles.card, styles.artistCard]} onPress={onPress}>
      <Cover art={item.art} size={112} round />
      <Text numberOfLines={1} style={[styles.cardTitle, styles.artistName]}>
        {item.title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.bg },
  content: { paddingBottom: theme.spacing.xxl },
  kicker: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.mono,
    fontSize: 11,
    letterSpacing: 1,
    paddingHorizontal: theme.spacing.xl,
  },
  title: {
    color: theme.colors.textPrimary,
    fontFamily: theme.fonts.bodyBold,
    fontSize: 32,
    letterSpacing: -0.6,
    paddingHorizontal: theme.spacing.xl,
    marginTop: 2,
  },
  stats: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.mono,
    fontSize: 10,
    letterSpacing: 0.6,
    paddingHorizontal: theme.spacing.xl,
    marginTop: 6,
  },
  actions: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xl,
    marginTop: theme.spacing.lg,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.textPrimary,
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.full,
  },
  primaryBtnText: { color: theme.colors.bg, fontFamily: theme.fonts.bodySemiBold, fontSize: 14 },
  ghostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.full,
  },
  ghostBtnText: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodyMedium, fontSize: 14 },
  section: { marginTop: theme.spacing.xxl },
  sectionTitle: {
    color: theme.colors.textPrimary,
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: 18,
    letterSpacing: -0.2,
    paddingHorizontal: theme.spacing.xl,
    marginBottom: theme.spacing.md,
  },
  row: { paddingHorizontal: theme.spacing.xl, gap: theme.spacing.md },
  card: { width: 140 },
  artistCard: { width: 112, alignItems: 'center' },
  cover: { backgroundColor: theme.colors.card },
  coverFallback: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.border },
  cardTitle: {
    color: theme.colors.textPrimary,
    fontFamily: theme.fonts.bodyMedium,
    fontSize: 13,
    marginTop: theme.spacing.sm,
  },
  artistName: { textAlign: 'center', width: 112 },
  cardSubtitle: { color: theme.colors.textMuted, fontFamily: theme.fonts.body, fontSize: 12, marginTop: 2 },
  empty: {
    alignItems: 'center',
    paddingHorizontal: theme.spacing.xl,
    paddingTop: theme.spacing.xxl * 2,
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
});
