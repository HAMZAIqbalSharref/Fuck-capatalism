import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import {
  importUris,
  ingestLocalFiles,
  pickMusicDirectory,
  repairLibrary,
  scanPending,
} from '../services/mediaLibrary';
import {
  baseName,
  downloadLibrary,
  fetchRemoteManifest,
  normaliseAddress,
} from '../services/libraryTransfer';
import type { RemotePlaylist } from '../services/libraryTransfer';
import { setPlaylistTracks, upsertPlaylist } from '../db';
import { refreshLibrary } from '../store/library';
import type { ImportResult, PendingSong } from '../types';
import { theme } from '../theme';
import { formatBytes } from '../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'Import'>;

/** The last PC address, so a second pull is one tap instead of retyping. */
const ADDRESS_KEY = 'library-server-address';

/**
 * The PC records which playlist each file came from, so a pull can recreate the
 * playlists here instead of dumping everything into one list. Songs already in
 * the library count too — they are only new to this playlist.
 */
async function saveRemotePlaylists(
  playlists: RemotePlaylist[],
  idsByFileName: Map<string, string>,
): Promise<number> {
  let saved = 0;
  for (const playlist of playlists) {
    const songIds = playlist.tracks
      .map((track) => idsByFileName.get(baseName(track)))
      .filter((id): id is string => Boolean(id));
    if (songIds.length === 0) continue;
    const id = await upsertPlaylist(playlist.name, playlist.source ?? '');
    await setPlaylistTracks(id, songIds);
    saved++;
  }
  return saved;
}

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
  const [address, setAddress] = useState('');
  const [pulling, setPulling] = useState(false);
  const [pullNote, setPullNote] = useState('');
  const [savedPlaylists, setSavedPlaylists] = useState(0);

  useEffect(() => {
    AsyncStorage.getItem(ADDRESS_KEY)
      .then((saved) => {
        if (saved) setAddress(saved);
      })
      .catch(() => undefined);
  }, []);

  const pullFromComputer = useCallback(async () => {
    const base = normaliseAddress(address);
    if (!base) {
      setPullNote('Type the address your computer printed, like 192.168.1.5:8080');
      return;
    }
    setPulling(true);
    setResult(null);
    setSavedPlaylists(0);
    setPullNote('Looking for your computer…');
    try {
      const manifest = await fetchRemoteManifest(base);
      await AsyncStorage.setItem(ADDRESS_KEY, address.trim()).catch(() => undefined);
      if (manifest.songs.length === 0) {
        setPullNote('That folder has no songs in it yet.');
        return;
      }

      setPullNote(`Downloading ${manifest.songs.length} songs…`);
      const { files, failed } = await downloadLibrary(base, manifest, (done, total, fileName) =>
        setPullNote(fileName ? `${done}/${total} · ${fileName}` : `Downloaded ${total}`),
      );
      if (files.length === 0) {
        setPullNote(`Nothing came through${failed ? ` (${failed} failed)` : ''}.`);
        return;
      }

      setPullNote(`Adding ${files.length} songs to the library…`);
      const ids = new Map<string, string>();
      const res = await ingestLocalFiles(
        files,
        (done, total, fileName) =>
          setPullNote(fileName ? `Adding ${done}/${total} · ${fileName}` : 'Adding…'),
        (fileName, songId) => ids.set(fileName, songId),
      );
      setSavedPlaylists(await saveRemotePlaylists(manifest.playlists ?? [], ids));
      await refreshLibrary();
      setResult(res);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'it did not answer';
      setPullNote(`Could not reach your computer — ${reason}. Same Wi-Fi, still running?`);
    } finally {
      setPulling(false);
    }
  }, [address]);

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
          {savedPlaylists > 0 ? (
            <Text style={styles.resultBody}>
              {savedPlaylists} {savedPlaylists === 1 ? 'playlist' : 'playlists'} updated
            </Text>
          ) : null}
        </View>
      ) : (
        <>
          <View style={styles.help}>
            <Text style={styles.helpTitle}>HOW TO GET SONGS IN HERE</Text>
            <Text style={styles.helpLine}>
              <Text style={styles.helpStep}>1 · From a computer, over Wi-Fi  </Text>
              paste a Spotify link into the fetch script on your PC, then run the library server it
              comes with and pull everything here — no cable, no CSV, no folder picker.
            </Text>
            <Text style={styles.helpLine}>
              <Text style={styles.helpStep}>2 · Straight on the phone  </Text>
              download MP3s however you like, drop them in any folder, and point the app at it.
            </Text>
            <Text style={styles.helpLine}>
              <Text style={styles.helpStep}>3 · New music later  </Text>
              same thing again — songs you already have are skipped instantly, so only the new
              files come across.
            </Text>
            <Text style={styles.helpNote}>
              Nothing is uploaded and no account is involved. The PC only answers requests on
              your own Wi-Fi.
            </Text>
          </View>

          <View style={styles.pick}>
            <Text style={styles.blockLabel}>FROM YOUR COMPUTER · SAME WI-FI</Text>
            <View style={styles.addressRow}>
              <TextInput
                style={styles.addressInput}
                value={address}
                onChangeText={setAddress}
                placeholder="192.168.1.5:8080"
                placeholderTextColor={theme.colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="numbers-and-punctuation"
                editable={!pulling && !importing}
                onSubmitEditing={pullFromComputer}
              />
              <Pressable
                style={[styles.pullBtn, (pulling || importing) && styles.importBtnDisabled]}
                onPress={pullFromComputer}
                disabled={pulling || importing}
              >
                {pulling ? (
                  <ActivityIndicator color={theme.colors.bg} />
                ) : (
                  <Text style={styles.pullBtnText}>Pull</Text>
                )}
              </Pressable>
            </View>
            {pullNote ? (
              <Text numberOfLines={2} style={styles.pullNote}>
                {pullNote}
              </Text>
            ) : (
              <Text style={styles.pickHint}>
                On the PC: node tools/serve-library.mjs, then type the address it prints. Songs you
                already have are skipped.
              </Text>
            )}

            <Text style={styles.blockLabel}>OR FROM A FOLDER ON THIS PHONE</Text>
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
  blockLabel: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.monoMedium,
    fontSize: 9.5,
    letterSpacing: 0.9,
    marginTop: theme.spacing.sm,
  },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  addressInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm + 2,
    color: theme.colors.textPrimary,
    fontFamily: theme.fonts.mono,
    fontSize: 13,
  },
  pullBtn: {
    minWidth: 78,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.textPrimary,
    paddingVertical: theme.spacing.sm + 4,
    borderRadius: theme.radius.lg,
  },
  pullBtnText: { color: theme.colors.bg, fontFamily: theme.fonts.bodySemiBold, fontSize: 14 },
  pullNote: {
    color: theme.colors.textSecondary,
    fontFamily: theme.fonts.mono,
    fontSize: 11,
    lineHeight: 15,
  },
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
