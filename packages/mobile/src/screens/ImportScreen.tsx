import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { importUris, pickMusicDirectory, repairLibrary, scanPending } from '../services/mediaLibrary';
import { refreshLibrary } from '../store/library';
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
  const [currentFile, setCurrentFile] = useState('');
  const [repairing, setRepairing] = useState(false);
  const [repairSummary, setRepairSummary] = useState('');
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
    setCurrentFile('');
    setResult(null);
    try {
      const res = await importUris(chosen, (d, _total, fileName) => {
        setDone(d);
        setCurrentFile(fileName);
      });
      await refreshLibrary();
      setResult(res);
      if (res.imported > 0) {
        setTimeout(() => navigation.goBack(), 1400);
      }
    } finally {
      setImporting(false);
    }
  }, [pending, selected, navigation]);

  const runRepair = useCallback(async () => {
    setRepairing(true);
    setRepairSummary('');
    setCurrentFile('');
    try {
      const res = await repairLibrary((d, _t, fileName) => {
        setDone(d);
        setCurrentFile(fileName);
      });
      await refreshLibrary();
      setRepairSummary(
        `${res.fixed} songs re-tagged · ${res.duplicates} duplicates removed`,
      );
    } catch {
      setRepairSummary('Could not read the stored files.');
    } finally {
      setRepairing(false);
    }
  }, []);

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
          <View style={styles.help}>
            <Text style={styles.helpTitle}>HOW TO GET SONGS IN HERE</Text>
            <Text style={styles.helpLine}>
              <Text style={styles.helpStep}>1 · From a computer  </Text>
              export your playlist as CSV, run the fetch script in the project, copy the folder to
              the phone, then tap Choose music folder below.
            </Text>
            <Text style={styles.helpLine}>
              <Text style={styles.helpStep}>2 · Straight on the phone  </Text>
              download MP3s however you like, drop them in any folder, and point the app at it.
            </Text>
            <Text style={styles.helpLine}>
              <Text style={styles.helpStep}>3 · New music later  </Text>
              same thing again — songs you already have are skipped instantly, so only the new
              files are copied.
            </Text>
            <Text style={styles.helpNote}>
              Nothing is uploaded. The app keeps its own copy, so the originals can be deleted
              afterwards.
            </Text>
          </View>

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

            <Pressable
              style={styles.repairBtn}
              onPress={runRepair}
              disabled={repairing || importing}
            >
              {repairing ? (
                <ActivityIndicator color={theme.colors.textPrimary} />
              ) : (
                <Ionicons name="color-wand-outline" size={16} color={theme.colors.textPrimary} />
              )}
              <Text style={styles.repairBtnText}>
                {repairing ? `Re-tagging ${done}…` : 'Fix tags & covers'}
              </Text>
            </Pressable>
            <Text style={styles.pickHint}>
              Run this once if covers are missing: it re-reads the tags of songs already on your
              phone (no copying) and removes duplicates.
            </Text>
            {repairSummary ? <Text style={styles.repairSummary}>{repairSummary}</Text> : null}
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
                  <Text numberOfLines={1} style={styles.progressFile}>
                    {currentFile || 'Finishing…'}
                  </Text>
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
  help: {
    gap: 6,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.lg,
  },
  helpTitle: {
    color: theme.colors.textPrimary,
    fontFamily: theme.fonts.monoMedium,
    fontSize: 10,
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  helpLine: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.body,
    fontSize: 12.5,
    lineHeight: 17,
  },
  helpStep: { color: theme.colors.textSecondary, fontFamily: theme.fonts.bodySemiBold },
  helpNote: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.mono,
    fontSize: 9.5,
    lineHeight: 14,
    marginTop: 2,
  },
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
  repairBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.lg,
    marginTop: theme.spacing.sm,
  },
  repairBtnText: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodyMedium, fontSize: 14 },
  repairSummary: { color: theme.colors.textSecondary, fontFamily: theme.fonts.mono, fontSize: 11 },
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
  progressFile: { color: theme.colors.textSecondary, fontFamily: theme.fonts.body, fontSize: 12 },
  resultBlock: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm },
  resultTitle: { color: theme.colors.textPrimary, fontFamily: theme.fonts.bodySemiBold, fontSize: 18 },
  resultBody: { color: theme.colors.textSecondary, fontFamily: theme.fonts.body, fontSize: 14, textAlign: 'center' },
});
