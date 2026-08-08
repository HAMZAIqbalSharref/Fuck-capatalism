import { useCallback } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { useLibrary } from '../hooks/useLibrary';
import { SongRow } from '../components/SongRow';
import { PlayerBar } from '../components/PlayerBar';
import { playLibrary } from '../services/trackPlayer';
import { theme } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Library'>;

export function LibraryScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { songs, loaded, refresh } = useLibrary();

  // Re-read the library whenever this screen regains focus (e.g. after import).
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const handlePlay = (index: number) => {
    playLibrary(songs, index);
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Text style={styles.logo}>FUCK CAPITALISM</Text>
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
          {songs.length} {songs.length === 1 ? 'song' : 'songs'} · offline
        </Text>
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
          data={songs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item, index }) => (
            <SongRow song={item} onPress={() => handlePlay(index)} />
          )}
        />
      )}

      <PlayerBar onOpen={() => navigation.navigate('NowPlaying')} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.bg },
  header: { paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.md, gap: 6 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodyBold, fontSize: 20, letterSpacing: 0.5 },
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
  subtitle: { color: theme.colors.textMuted, fontFamily: theme.fonts.mono, fontSize: 12 },
  list: { paddingBottom: theme.spacing.xl },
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
