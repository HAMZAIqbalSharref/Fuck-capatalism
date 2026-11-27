# ♪ Fuck Capitalism — offline music player

A personal Spotify replacement. Bulk-download your liked songs once on a PC, copy
them to your phone, and play them offline forever — with no ads, no subscription,
no account, no API keys and no server of your own.

Built as a monochrome, gesture-first Android app with Expo + React Native. The
library is local files; nothing about playback ever touches the network.

## How it works

```
Exportify (CSV of your Spotify library)
        │
        ▼
tools/fetch-tracks.mjs  ── yt-dlp + ffmpeg ──▶  downloads/*.mp3  (tagged + cover art)
        │
        ▼
copy the folder to the phone
        │
        ▼
packages/mobile  ── Import ──▶  SQLite library + copied files  ──▶  playback
```

The download step runs once on a PC and is resumable: re-run it after a fresh CSV
export and it fetches only the songs you added since.

## Quick start

```bash
# 1. on the PC — turn your Spotify export into MP3s
node tools/fetch-tracks.mjs

# 2. install the app on the phone (see "Running the app" below)

# 3. copy downloads/ to the phone, then in the app: Import → pick the folder
```

## 1. Download your library (PC)

Needs Node 18+, `ffmpeg`, and `yt-dlp`. Full setup and flags in
**[tools/README.md](tools/README.md)**.

```bash
node tools/fetch-tracks.mjs            # download everything missing
node tools/fetch-tracks.mjs --report   # show done / missing / needs-a-listen
```

Output lands in `downloads/` (gitignored) as `Artist - Title.mp3`, ~190 kbps, with
ID3 tags and embedded album art. Candidates are kept only when their length
matches the duration in the CSV, so covers and wrong uploads are rejected rather
than silently downloaded. Progress is tracked in `downloads/manifest.json`, so an
interrupted run picks up where it stopped.

## 2. Run the app (Android)

The app uses native modules — `expo-audio` for background playback and lockscreen
controls, the Android Storage Access Framework for folder picking — so **Expo Go
cannot run it**. It needs a development build or a real APK.

### The fast loop: install once, then scan a QR code

Install the development build APK **once** (it replaces the preview app but keeps
its data — same package name and signing key), then iterate over Wi-Fi:

```bash
cd packages/mobile
npm run dev            # expo start --dev-client
```

Scan the QR code from the dev build's launcher. Edit a file, save, and the app
reloads instantly — no APK download, no re-import. Use `npm run dev:tunnel` if
your router blocks the LAN.

Your library survives every step because the app is never reinstalled. App data
is only lost if you *uninstall*, *clear storage*, or install an APK signed with a
different key. So: install over, never uninstall.

### Build an APK

```bash
cd packages/mobile
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview
```

Download the APK from the printed link and install it. Profiles: `development`
(dev client for the QR loop), `preview` (installable APK, used by the `preview`
OTA channel), `production` (same, with auto-incremented version).

### Shipping JS changes without a new APK

The preview build has `expo-updates`:

```bash
cd packages/mobile
npm run push           # eas update --branch preview --environment preview
```

Close and reopen the app twice — the first launch downloads the update, the
second runs it. Rebuild an APK only when something *native* changes: a new Expo
module, a permission, the icon, or `app.json`.

Full details, including a local Android Studio build, are in
**[packages/mobile/ANDROID_SETUP.md](packages/mobile/ANDROID_SETUP.md)**.

## 3. Import the music

Copy the `downloads/` folder to the phone (USB → *Internal storage → Download*),
then in the app: **Import → Choose music folder → select the folder → Import**.

Songs are copied into app storage and read for tags and cover art; files without
readable tags fall back to `Artist - Title.mp3` from the filename. Re-importing is
safe and fast: songs already in the library are skipped by a dedupe key of artist
+ title, so importing the same folder again only adds new files.

## Features

**Library**
- Bulk import of a whole folder, hundreds of songs in one go, with a progress readout
- Local SQLite library with fast, indexed search inside the Library tab
- Artwork cached with `expo-image`; fixed-height rows so long lists scroll smoothly

**Playback**
- Fully offline — no streaming, no ads, no telemetry
- Play/pause, next/previous, tap-to-seek progress bar
- Shuffle, repeat all, repeat one — persisted across launches
- Resumes the last queue, track and position on launch (paused, never auto-playing)
- Home tab with recently played, albums and a shuffle-everything button
- Up-next queue with drag-to-reorder (hold the handle, drag, release)
- Background playback + lockscreen/notification controls

**Search & lyrics**
- **Search tab**: free internet search through [Audius](https://audius.co) — no
  account, no API key. These stream over the network and are not added to the
  offline library; your own files are searched from the Library tab.
- **Lyrics screen**: free, key-less lookup through [LRCLIB](https://lrclib.net).
  Synced lyrics auto-scroll and highlight the current line; untimed lyrics are
  shown plainly. The lookup searches and scores candidates rather than trusting a
  single record, which keeps Hindi/Urdu tracks and duration-mismatched uploads
  working.

**Design**
- Monochrome "Antithesis" theme, Geist + JetBrains Mono, no colour accents
- Brand splash screen; every screen designed from the specs in `design md/`

## Repo layout

| Path | What it is |
|---|---|
| `packages/mobile` | The Android app (Expo SDK 57, React Native 0.86) |
| `packages/mobile/src/screens` | Home, Search, Library, Import, Now Playing, Queue, Lyrics |
| `packages/mobile/src/services` | `player` (expo-audio + queue), `lyrics` (LRCLIB), `online` (Audius), `mediaLibrary` (SAF import) |
| `packages/mobile/src/db` | SQLite schema, migrations, queries |
| `packages/mobile/src/store` | Shared library state (one load for the whole app) |
| `tools/fetch-tracks.mjs` | Bulk downloader: CSV → verified MP3s |
| `liked songs/liked.csv` | Spotify export from Exportify |
| `design md/` | Design specs, HTML mockups and screenshots for each screen |
| `app screenshots/` | Reference screenshots from the phone |
| `downloads/`, `Songs downloads/` | Finished MP3s (gitignored) |

## Commands

Run inside `packages/mobile`.

| Command | What it does |
|---|---|
| `npm run dev` | Start Metro for the installed dev build — scan the QR |
| `npm run dev:tunnel` | Same, tunnelled through ngrok when LAN is blocked |
| `npm run push` | Publish the current JS to the `preview` OTA channel |
| `npx tsc --noEmit` | Typecheck |
| `npx eas-cli@latest build -p android --profile preview` | Build a new APK |

On the PC: `node tools/fetch-tracks.mjs` downloads missing tracks,
`--report` prints what's missing, `--limit 5` is a smoke test.

## Known limits

- **Android only.** No iOS build is configured, and the import flow uses Android's folder picker.
- **The Audius catalogue is not Spotify.** Most mainstream hits there are covers,
  remixes or independent uploads; internet search is a bonus, not a replacement.
- **Downloading from YouTube violates its terms of service.** This is for a
  personal library, not for distribution.
- **Resume is paused, not playing.** The last queue, track and second are restored on
  launch and shown in the player bar, but nothing starts automatically — press play.
  Only local songs are restored; a queue containing streamed tracks is not saved.
- Reordering is drag-only on the queue screen; there are no keyboard/button alternatives.

## License

MIT
