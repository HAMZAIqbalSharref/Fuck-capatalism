import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { importUris, pickMusicDirectory, scanPending } from '../services/mediaLibrary';
import type { ImportResult, PendingSong } from '../types';
import { theme } from '../theme';
import { formatBytes } from '../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'Import'>;

export function ImportScreen({ navigation }: Props) {
  const [pending, setPending] = useState<PendingSong[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [scanning, setScanning] = useState(false);
  const [importing, setImporting] = useState(false);
  const [done, setDone] = useState(0);
  const [result, setResult] = useState<ImportResult | null>(null);

  const chooseFolder = useCallback(async () => {
    setScanning(true);
    setResult(null);
    try {
      const dir = await pickMusicDirectory();
      if (dir) {
        const songs = await scanPending(dir);
        setPending(songs);
        setSelected(new Set(songs.map((_, i) => i)));
      }
    } finally {
      setScanning(false);
    }
  }, []);

  const toggle = useCallback((index: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }, []);

  const runImport = useCallback(async () => {
    if (!pending) return;
    const chosen = pending.filter((_, i) => selected.has(i));
    if (chosen.length === 0) return;
    setImporting(true);
    setDone(0);
    setResult(null);
    try {
      const res = await importUris(chosen, (d) => setDone(d));
      setResult(res);
      if (res.imported > 0) {
        setTimeout(() => navigation.goBack(), 1400);
      }
    } finally {
      setImporting(false);
    }
  }, [pending, selected, navigation]);

  const total = pending?.length ?? 0;
  const chosenCount = selected.size;
  const ratio = total > 0 ? done / total : 0;

  return (
    <View style={styles.screen}>
      {result ? (
        <View style={styles.resultBlock}>
          <Ionicons name="checkmark-circle-outline" size={40} color={theme.colors.textPrimary} />
          <Text style={styles.resultTitle}>Import complete</Text>
          <Text style={styles.resultBody}>
            {result.imported} imported · {result.skipped} already in library · {result.failed} failed
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.pick}>
            <Pressable style={styles.pickBtn} onPress={chooseFolder} disabled={scanning || importing}>
              {scanning ? (
                <ActivityIndicator color={theme.colors.bg} />
              ) : (
                <Ionicons name="folder-open-outline" size={18} color={theme.colors.bg} />
              )}
              <Text style={styles.pickBtnText}>{scanning ? 'Scanning…' : 'Choose music folder'}</Text>
            </Pressable>
            <Text style={styles.pickHint}>
              Android will ask permission for a folder — pick the one with your downloaded MP3s.
              Subfolders are included.
            </Text>
          </View>

          {pending && pending.length > 0 && (
            <View style={styles.listWrap}>
              <View style={styles.listHeader}>
                <Text style={styles.listHeaderText}>
                  {total} {total === 1 ? 'file' : 'files'} found
                </Text>
                <Pressable
                  onPress={() =>
                    setSelected(new Set(pending.map((_, i) => i)))
                  }
                >
                  <Text style={styles.selectAll}>Select all</Text>
                </Pressable>
              </View>
              <FlatList
                data={pending}
                keyExtractor={(item) => item.uri}
                contentContainerStyle={styles.list}
                renderItem={({ item, index }) => {
                  const on = selected.has(index);
                  return (
                    <Pressable style={styles.item} onPress={() => toggle(index)}>
                      <Ionicons
                        name={on ? 'checkbox' : 'square-outline'}
                        size={20}
                        color={on ? theme.colors.textPrimary : theme.colors.textMuted}
                      />
                      <View style={styles.itemMeta}>
                        <Text numberOfLines={1} style={styles.itemName}>
                          {item.fileName}
                        </Text>
                        <Text style={styles.itemSize}>{formatBytes(item.size)}</Text>
                      </View>
                    </Pressable>
                  );
                }}
              />
              <Pressable
                style={[styles.importBtn, (chosenCount === 0 || importing) && styles.importBtnDisabled]}
                onPress={runImport}
                disabled={chosenCount === 0 || importing}
              >
                {importing ? (
                  <ActivityIndicator color={theme.colors.bg} />
                ) : (
                  <Text style={styles.importBtnText}>
                    Import {chosenCount} {chosenCount === 1 ? 'song' : 'songs'}
                  </Text>
                )}
              </Pressable>
              {importing && (
                <View style={styles.progressWrap}>
                  <View style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: `${ratio * 100}%` }]} />
                  </View>
                  <Text style={styles.progressText}>
                    {done} / {total}
                  </Text>
                </View>
              )}
            </View>
          )}

          {pending && pending.length === 0 && !scanning && (
            <Text style={styles.noFiles}>No audio files found in that folder.</Text>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.bg, padding: theme.spacing.lg },
  pick: { gap: theme.spacing.sm, marginBottom: theme.spacing.lg },
  pickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.colors.textPrimary,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.lg,
  },
  pickBtnText: { color: theme.colors.bg, fontFamily: theme.fonts.bodySemiBold, fontSize: 15 },
  pickHint: { color: theme.colors.textMuted, fontFamily: theme.fonts.body, fontSize: 13, lineHeight: 18 },
  noFiles: { color: theme.colors.textSecondary, fontFamily: theme.fonts.body, fontSize: 14, textAlign: 'center', marginTop: theme.spacing.xl },
  listWrap: { flex: 1 },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: theme.spacing.sm,
  },
  listHeaderText: { color: theme.colors.textSecondary, fontFamily: theme.fonts.mono, fontSize: 12 },
  selectAll: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodyMedium, fontSize: 13 },
  list: { paddingBottom: theme.spacing.md },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  itemMeta: { flex: 1 },
  itemName: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodyMedium, fontSize: 14 },
  itemSize: { color: theme.colors.textMuted, fontFamily: theme.fonts.mono, fontSize: 11, marginTop: 2 },
  importBtn: {
    alignItems: 'center',
    backgroundColor: theme.colors.textPrimary,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.lg,
    marginTop: theme.spacing.sm,
  },
  importBtnDisabled: { opacity: 0.4 },
  importBtnText: { color: theme.colors.bg, fontFamily: theme.fonts.bodySemiBold, fontSize: 15 },
  progressWrap: { marginTop: theme.spacing.md, gap: 6 },
  progressTrack: { height: 4, borderRadius: 2, backgroundColor: theme.colors.card, overflow: 'hidden' },
  progressFill: { height: 4, backgroundColor: theme.colors.textPrimary },
  progressText: { color: theme.colors.textMuted, fontFamily: theme.fonts.mono, fontSize: 11, textAlign: 'right' },
  resultBlock: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm },
  resultTitle: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodySemiBold, fontSize: 18 },
  resultBody: { color: theme.colors.textSecondary, fontFamily: theme.fonts.body, fontSize: 14, textAlign: 'center' },
});
