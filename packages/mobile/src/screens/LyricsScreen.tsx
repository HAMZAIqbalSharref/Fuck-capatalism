import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../hooks/usePlayer';
import { fetchLyrics } from '../services/lyrics';
import type { LyricsLine, LyricsResult } from '../services/lyrics';
import { theme } from '../theme';

type Status = 'loading' | 'ready' | 'empty' | 'error';

/** One lyric line; memoised so a whole page isn't redrawn twice a second. */
const Line = memo(function Line({ text, active }: { text: string; active: boolean }) {
  return (
    <Text style={[styles.line, active && styles.lineActive]}>
      {text || ' '}
    </Text>
  );
});

export function LyricsScreen() {
  const { currentSong, position } = usePlayer();
  const [status, setStatus] = useState<Status>('loading');
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const offsets = useRef<Record<number, number>>({});

  const songId = currentSong?.id ?? null;

  useEffect(() => {
    let cancelled = false;
    if (!currentSong) {
      setStatus('empty');
      return;
    }
    setStatus('loading');
    setLyrics(null);
    offsets.current = {};

    fetchLyrics(currentSong)
      .then((result) => {
        if (cancelled) return;
        if (!result) {
          setStatus('empty');
          return;
        }
        setLyrics(result);
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
    };
    // Re-fetch only when the track changes, not on every position tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songId]);

  const activeIndex = useMemo(() => {
    const lines = lyrics?.synced;
    if (!lines) return -1;
    let index = -1;
    for (let i = 0; i < lines.length; i += 1) {
      if (lines[i].time <= position + 0.15) index = i;
      else break;
    }
    return index;
  }, [lyrics, position]);

  useEffect(() => {
    if (activeIndex < 0) return;
    const y = offsets.current[activeIndex];
    if (y === undefined) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, y - 140), animated: true });
  }, [activeIndex]);

  if (!currentSong) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Nothing playing.</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text numberOfLines={1} style={styles.title}>
          {currentSong.title}
        </Text>
        <Text numberOfLines={1} style={styles.artist}>
          {currentSong.artist}
        </Text>
        <Text style={styles.source}>LYRICS · LRCLIB.NET</Text>
      </View>

      {status === 'loading' ? (
        <View style={styles.center}>
          <ActivityIndicator color={theme.colors.textMuted} />
        </View>
      ) : null}

      {status === 'empty' ? (
        <View style={styles.center}>
          <Ionicons name="document-text-outline" size={38} color={theme.colors.textMuted} />
          <Text style={styles.muted}>
            No lyrics found for this track. LRCLIB is community-filled, so newer or rare tracks can
            be missing.
          </Text>
        </View>
      ) : null}

      {status === 'error' ? (
        <View style={styles.center}>
          <Ionicons name="cloud-offline-outline" size={38} color={theme.colors.textMuted} />
          <Text style={styles.muted}>Couldn’t reach the lyrics service. Check your connection.</Text>
        </View>
      ) : null}

      {status === 'ready' && lyrics?.synced ? (
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.lines}
          showsVerticalScrollIndicator={false}
        >
          {lyrics.synced.map((line: LyricsLine, index: number) => (
            <View
              key={`${line.time}-${index}`}
              onLayout={(event) => {
                offsets.current[index] = event.nativeEvent.layout.y;
              }}
            >
              <Line text={line.text} active={index === activeIndex} />
            </View>
          ))}
          <View style={styles.spacer} />
        </ScrollView>
      ) : null}

      {status === 'ready' && !lyrics?.synced && lyrics?.plain ? (
        <ScrollView contentContainerStyle={styles.lines} showsVerticalScrollIndicator={false}>
          <Text style={styles.plainNote}>NOT TIMED — NO SYNC AVAILABLE</Text>
          <Text style={styles.plain}>{lyrics.plain}</Text>
          <View style={styles.spacer} />
        </ScrollView>
      ) : null}

      {status === 'ready' && lyrics?.instrumental ? (
        <Text style={styles.plainNote}>MARKED AS INSTRUMENTAL</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.bg },
  header: {
    paddingHorizontal: theme.spacing.xl,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.lg,
    gap: 2,
  },
  title: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodyBold, fontSize: 18 },
  artist: { color: theme.colors.textSecondary, fontFamily: theme.fonts.body, fontSize: 14 },
  source: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.mono,
    fontSize: 9,
    letterSpacing: 0.8,
    marginTop: theme.spacing.sm,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.xxl,
  },
  muted: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.body,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  lines: { paddingHorizontal: theme.spacing.xl, paddingBottom: 120 },
  line: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.bodyMedium,
    fontSize: 20,
    lineHeight: 30,
    paddingVertical: 6,
  },
  lineActive: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodyBold },
  spacer: { height: 240 },
  plainNote: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.mono,
    fontSize: 9,
    letterSpacing: 0.8,
    marginBottom: theme.spacing.md,
  },
  plain: {
    color: theme.colors.textSecondary,
    fontFamily: theme.fonts.body,
    fontSize: 16,
    lineHeight: 26,
  },
});
