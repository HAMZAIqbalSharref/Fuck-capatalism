# ♪ Fuck Capitalism — offline music player

A personal Spotify replacement. Bulk-download your liked songs once on a PC, pull
them onto your phone over Wi-Fi, and play them offline forever — with no ads, no
subscription, no account and no API keys.

Built as a monochrome, gesture-first Android app with Expo + React Native. The
library is local files; nothing about playback ever touches the network.

## How it works

```
Spotify link (playlist / album / track)  or  export CSV
        │
        ▼
tools/fetch-tracks.mjs  ── yt-dlp + ffmpeg ──▶  downloads/*.mp3  (tagged + cover art)
        │
        ▼
tools/serve-library.mjs  ── Wi-Fi ──▶  packages/mobile  ── Import ──▶  SQLite library
                                                    └──────────────────▶  playback
```

Both steps are resumable: re-run the downloader after adding songs and it fetches
only the new ones, and a pull from the phone skips anything already in the
library.

## Quick start

```bash
# 1. on the PC — paste any public Spotify link
node tools/fetch-tracks.mjs --playlist "https://open.spotify.com/playlist/…"

# 2. install the app on the phone (see "Install the APK" below)

# 3. serve the folder, then in the app: Import → From computer → type the address
node tools/serve-library.mjs
```

## Install the APK

A ready-built APK is committed to this repo, so nobody needs Node, Android Studio
or an EAS account to try the app:

**[apk/fuck-capitalism-0.1.0.apk](apk/fuck-capitalism-0.1.0.apk)** (~98 MB)

1. Download it on the phone — open the link and tap **Download** (or on a PC use
   **[this direct link](https://github.com/HAMZAIqbalSharref/Fuck-capatalism/raw/master/apk/fuck-capitalism-0.1.0.apk)**
   and send the file over).
2. Tap the file. Android will ask to allow installs from that app (browser or
   files app) — allow it, then tap **Install**.
3. Open **Fuck Capitalism** and import music (section 3).

Package name is `com.fuckcapitalism.mobile`, so this APK installs *over* older
builds of the app and keeps the library. Never uninstall or clear storage unless
you are happy to import everything again.

This build (0.1.0) includes the Wi-Fi pull, offline playback, queue reordering,
lyrics and the Audius search tab. When a newer APK is added here, install it the
same way — over the old one.

## 1. Download your library (PC)

Needs Node 18+, `ffmpeg`, and `yt-dlp`. Full setup and flags in
**[tools/README.md](tools/README.md)**.

```bash
node tools/fetch-tracks.mjs --playlist "<spotify link>"   # playlist, album or track
node tools/fetch-tracks.mjs --playlist "<link>" --limit 3   # try three first
node tools/fetch-tracks.mjs --report                       # show done / missing
```

A public link is read from Spotify's embed page, so there is no CSV export and no
waiting for Spotify to email your data. Use the CSV (`liked songs/liked.csv`, from
Exportify) only for **Liked Songs**, which has no public page. Spotify's embed
pages stop at about 100 tracks, so split longer playlists.

Output lands in `downloads/` (gitignored) as `Artist - Title.mp3`, ~190 kbps, with
ID3 tags and embedded album art. Candidates are kept only when their length
matches the duration Spotify reports, so covers and wrong uploads are rejected
rather than silently downloaded. Progress is tracked in `downloads/manifest.json`,
so an interrupted run picks up where it stopped.

## 2. Run the app (Android)

The app uses native modules — `expo-audio` for background playback and lockscreen
controls, the Android Storage Access Framework for folder picking — so **Expo Go
cannot run it**. It needs a development build or a real APK — for just *using* the
app, install the ready-built one from [Install the APK](#install-the-apk) and skip
this whole section.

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

To hand a build to other people, download it and drop it in `apk/` with the
version in the name, then commit — the download link in
[Install the APK](#install-the-apk) stays the same shape. Keep one APK there at a
time; each one is ~100 MB of repo history.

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

**Over Wi-Fi (easiest).** On the PC, in the project folder:

```bash
node tools/serve-library.mjs               # serves downloads/ on port 8080
node tools/serve-library.mjs --dir "liked songs" --port 8090
```

It prints an address like `192.168.2.109:8080`. On the phone: **Import → From
computer → type that address → Pull**. The phone downloads every file, reads its
tags and cover art, and adds it to the library. The address is remembered, so the
next pull is one tap. Nothing is uploaded, no account is involved, and it only
works on the same Wi-Fi.

Playlists come across too. The downloader records which playlist each file came
from in `downloads/library.json`, the server passes that along, and the app
recreates each playlist under **Library → Playlists** with the Spotify name and
order. Pulling the same playlist again updates it rather than adding a duplicate,
and a CSV run fills **Liked Songs**.

**From a folder on the phone.** Copy the folder over however you like (USB, cloud,
Telegram), then **Import → Choose music folder → select it → Import**.

Either way, songs you already have are skipped by a dedupe key of artist + title,
so importing the same folder again only adds new files, and files without readable
tags fall back to `Artist - Title.mp3` from the filename.

## Features

**Library**
- Bulk import of a whole folder, hundreds of songs in one go, with a progress readout
- Local SQLite library with fast, indexed search inside the Library tab
- **Playlists, the way Spotify does them**: every imported Spotify playlist is its own
  collection in the Library tab, with its own name, order and cover. Liked Songs is a
  built-in collection you add to with the heart on Now Playing. A song shared by two
  playlists is stored once, and removing it from one playlist leaves the file, the
  library and the other playlists alone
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
| `apk/` | Prebuilt, installable APKs — current one is `fuck-capitalism-0.1.0.apk` |
| `packages/mobile` | The Android app (Expo SDK 57, React Native 0.86) |
| `packages/mobile/src/screens` | Home, Search, Library, Playlist, Import, Now Playing, Queue, Lyrics |
| `packages/mobile/src/services` | `player` (expo-audio + queue), `lyrics` (LRCLIB), `online` (Audius), `mediaLibrary` (SAF import), `libraryTransfer` (Wi-Fi pull) |
| `packages/mobile/src/db` | SQLite schema, migrations, queries |
| `packages/mobile/src/store` | Shared library state (one load for the whole app) |
| `tools/fetch-tracks.mjs` | Bulk downloader: Spotify link or CSV → verified MP3s + a playlist index |
| `tools/serve-library.mjs` | Serves `downloads/` on the LAN so the phone can pull it |
| `liked songs/liked.csv` | Optional Spotify export from Exportify, for Liked Songs |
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

On the PC: `node tools/fetch-tracks.mjs --playlist "<link>"` downloads missing
tracks, `--report` prints what's missing, `--limit 5` is a smoke test, and
`node tools/serve-library.mjs` serves the result to the phone over Wi-Fi.

## Known limits

- **Android only.** No iOS build is configured, and the folder import uses Android's picker.
- **Playlists only arrive over the Wi-Fi pull.** A folder import adds songs to the
  library but not to any playlist, because the playlist index (`library.json`) is
  written next to the downloads on the PC and only the server sends it.
- **The Wi-Fi pull needs the app's cleartext-HTTP permission** (it ships enabled) and
  both devices on the same network. A phone on mobile data, or a PC behind client
  isolation, will not reach the server.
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
