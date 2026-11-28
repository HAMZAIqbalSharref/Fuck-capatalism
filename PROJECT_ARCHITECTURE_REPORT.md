# Project Architecture Report

**Project:** Fuck Capitalism — a personal, offline, ad-free music player
**Repository:** `HAMZAIqbalSharref/Fuck-capitalism`
**Audited version:** `0.1.0`, package `com.fuckcapitalism.mobile`
**Method:** every statement below was read from the source in this repository. Where
something could not be confirmed from code, it says so explicitly.

---

## 1. Project overview

This is not a streaming service. It is a two-part tool for owning your own music:

1. **A PC-side toolchain** (`tools/`) that takes a public Spotify link (or a Spotify
   CSV export), finds the matching audio on YouTube, converts it to a tagged MP3
   with cover art, and stores it in a folder.
2. **An Android app** (`packages/mobile`) that copies those MP3s into its own
   private storage, reads their tags into a small SQLite library, and plays them
   fully offline.

There is **no backend server, no user account, no cloud storage and no API key**.
The only network traffic the app ever makes is three optional, free, key-less
services: LRCLIB (lyrics), Audius (internet search) and — new — a plain HTTP
request to the user's own PC on the same Wi-Fi to pull the downloaded library.

The design goal stated repeatedly in the code comments is: *nothing about playback
touches the network*, and *the user's library is local files*.

---

## 2. Technology stack

### Mobile app (`packages/mobile/package.json`)

| Area | Choice | Version |
|---|---|---|
| Framework | Expo (managed, prebuild via EAS) | SDK `~57.0.34` |
| UI runtime | React Native | `0.86.3` |
| React | React | `19.2.3` |
| Language | TypeScript (`strict: true`) | `~6.0.3` |
| Audio | `expo-audio` (native) | `~57.0.5` |
| Database | `expo-sqlite` | `~57.0.7` |
| Files | `expo-file-system` (legacy API surface) | `~57.0.7` |
| Images | `expo-image` | `~57.0.5` |
| Navigation | `@react-navigation/native` + `native-stack` + `bottom-tabs` | v7 |
| Key-value storage | `@react-native-async-storage/async-storage` | `2.2.0` |
| ID3 parsing | `jsmediatags` | `^3.9.7` |
| Fonts | `@expo-google-fonts/geist`, `@expo-google-fonts/jetbrains-mono` | — |
| Icons | `@expo/vector-icons` (Ionicons) | `^15.0.2` |
| OTA updates | `expo-updates` | `~57.0.29` |
| Native config | `expo-build-properties` | `~57.0.24` |

### PC tools (`tools/`)

Plain Node.js ESM scripts, **zero npm dependencies**. They shell out to:

- **yt-dlp** — search (`ytsearch`) and audio download. Located as `yt-dlp` on
  `PATH`, falling back to `python -m yt_dlp` (`fetch-tracks.mjs`, section
  `const YTDLP = (() => ...)`).
- **ffmpeg** — MP3 encoding and tag/cover writing. Located on `PATH`, falling back
  to a WinGet package directory scan (`findFfmpeg()`).

### Build / release

- `packages/mobile/eas.json` — three EAS Build profiles: `development` (dev client),
  `preview` (installable APK on the `preview` OTA channel), `production`
  (auto-incremented version).
- `.github/workflows/typecheck.yml` — GitHub Actions, Node 22, `npm ci` +
  `npx tsc --noEmit` in `packages/mobile` on every push and PR.
- A prebuilt APK is committed at `apk/fuck-capitalism-0.1.0.apk` and documented in
  `README.md` for testers who don't want the toolchain.

---

## 3. Folder and file structure

```
Fuck capatalism/
├── README.md                        # user-facing guide (install, download, import)
├── AGENTS.md                        # agent instructions (Ponytail skill, verification rules)
├── PROJECT_ARCHITECTURE_REPORT.md   # this document
├── apk/                             # committed, installable APKs
├── tools/
│   ├── fetch-tracks.mjs             # Spotify link/CSV -> verified tagged MP3s
│   ├── serve-library.mjs            # serves the MP3 folder over the LAN
│   └── README.md                    # toolchain setup and flags
├── liked songs/liked.csv            # optional Exportify CSV (Liked Songs)
├── design md/                       # design specs and mockups (Antithesis theme)
├── app screenshots/                 # reference screenshots
└── packages/mobile/
    ├── App.tsx                      # root: fonts, DB init, player init, navigation, splash
    ├── index.ts                     # Expo entry point (registerRootComponent)
    ├── app.json                     # Expo config (permissions, plugins, cleartext HTTP)
    ├── eas.json                     # build profiles
    ├── ANDROID_SETUP.md             # native build instructions
    └── src/
        ├── db/index.ts              # SQLite schema, migrations, all queries
        ├── services/
        │   ├── player.ts            # playback engine + queue (the core)
        │   ├── mediaLibrary.ts      # folder scanning, tag reading, import pipeline
        │   ├── libraryTransfer.ts   # Wi-Fi pull from the PC
        │   ├── lyrics.ts            # LRCLIB lookup, LRC parsing, candidate scoring
        │   └── online.ts            # Audius search + stream URL
        ├── store/library.ts         # shared in-memory library snapshot
        ├── hooks/
        │   ├── useLibrary.ts        # useLibrary(), useRecentlyPlayed()
        │   └── usePlayer.ts         # usePlayer(), useCurrentSongId(), useQueue()
        ├── screens/                 # Home, Search, Library, Import, NowPlaying, Queue, Lyrics
        ├── components/              # SongRow, PlayerBar, SeekBar, DraggableQueueRow, SearchField, BrandSplash
        ├── navigation/RootNavigator.tsx
        ├── utils/                   # id3, filename, search, format, base64, id
        ├── types.ts                 # Song, PendingSong, ImportResult
        └── theme.ts                 # Antithesis design tokens
```

---

## 4. Current architecture

### 4.1 Responsibilities

The project has **no frontend/backend split**. Instead:

| Part | Runs on | Responsibility |
|---|---|---|
| `tools/fetch-tracks.mjs` | PC, on demand | Acquire audio: search → download → transcode → tag |
| `tools/serve-library.mjs` | PC, on demand | Publish the folder over HTTP so the phone can pull it |
| The app | Android device | Own, index and play the files; no server |

They communicate in two ways only:

1. **Files on disk** (the classic path): the user copies the folder to the phone
   with USB/cloud/file manager, then uses Android's Storage Access Framework
   folder picker inside the app.
2. **HTTP over the same Wi-Fi** (the newer path): `serve-library.mjs` exposes
   `GET /manifest.json` and `GET /file?name=<relative path>`; the app fetches a
   manifest, downloads each file, then hands them to the normal import pipeline.

There is no authentication, no database server and no push channel. The phone is
the only holder of a database; the PC only knows about files.

### 4.2 How the mobile app communicates with "the backend"

It doesn't — there is no backend. The three outbound calls in the app are:

| Purpose | Endpoint | Auth |
|---|---|---|
| Wi-Fi pull | `http://<lan-ip>:8080/manifest.json`, `/file?name=` | none (LAN only) |
| Lyrics | `https://lrclib.net/api/*` | none; a descriptive `User-Agent` |
| Internet search | `https://api.audius.co/v1/tracks/search`, `/tracks/{id}/stream` | none; `app_name` param |

`app.json` enables `android.usesCleartextTraffic: true` (through
`expo-build-properties`) because the LAN pull is plain HTTP on purpose — no
certificates, no accounts, nothing leaving the network.

### 4.3 What happens when the user opens the app

`packages/mobile/App.tsx`:

1. `useFonts(...)` loads Geist + JetBrains Mono.
2. `useEffect` runs `initDb()` then `loadLibrary()`, and separately
   `initPlayer()`.
   - `initDb()` → `SQLite.openDatabaseAsync('fuck-capitalism.db')`, creates tables,
     runs `migrate()` (keyed off `PRAGMA user_version`).
   - `loadLibrary()` → `getAllSongs()` populates the shared snapshot in
     `store/library.ts` once for the whole app.
   - `initPlayer()` → loads shuffle/repeat preferences and the saved queue from
     `AsyncStorage`, creates the single `AudioPlayer`, and restores the last
     session **paused** (`restoreSession()`).
3. `NavigationContainer` + `RootNavigator` render the tab bar (Home, Search,
   Library) with `PlayerBar` docked above it.
4. `BrandSplash` overlays everything until fonts are ready, then animates away.

The first screen is Home, which reads the shared library snapshot and
`getRecentlyPlayed()`.

### 4.4 How music playback is implemented

`src/services/player.ts` is the single source of truth. It is a module-level store
(no Redux/Zustand) exposed through `useSyncExternalStore`:

- **One `AudioPlayer` instance** (`createAudioPlayer(null, { updateInterval: 500 })`)
  plays one file at a time. The *queue* is a plain array kept in JS.
- `player.replace(uri)` switches track; `onStatus` (a
  `playbackStatusUpdate` listener) pushes `position`, `duration` and `isPlaying`
  into the snapshot, throttles position saves to every 4 s, and calls
  `handleFinished()` when `didJustFinish` fires.
- `handleFinished()` implements the queue itself — next track, wrap when
  `repeat === 'queue'`, restart when `repeat === 'track'` (also `player.loop`).
- Lock-screen/notification metadata is set with
  `player.setActiveForLockScreen(true, { title, artist, albumTitle, artworkUrl })`.
  Background audio works because of `setAudioModeAsync({ shouldPlayInBackground: true })`,
  the `expo-audio` plugin's `enableBackgroundPlayback: true`, and the
  `FOREGROUND_SERVICE_MEDIA_PLAYBACK` permissions in `app.json`.
- Public functions: `playSongs(songs, startIndex)`, `togglePlayPause()`, `next()`,
  `previous()`, `jumpTo(index)`, `reorderQueue(from, to)`, `seekTo(seconds)`,
  `toggleShuffle()`, `cycleRepeat()`.
- Session persistence: `@fuck-capitalism/player-queue` (debounced 800 ms) and
  `@fuck-capitalism/player-position`; flushed again on `AppState` leaving `active`.
  Online (Audius) queues are deliberately never saved, because stream URLs expire.

### 4.5 How errors are handled

A consistent, deliberate pattern: **playback, history and metadata are never
failure paths**. Nearly every non-critical operation is wrapped in `try/catch`
with a comment saying so:

- Tag parsing failure → fall back to `Artist - Title.mp3` from the filename
  (`parseSongFileName`).
- Cover write failure → `coverUri = null`, row still imported.
- `recordPlay` failure → play history silently skipped.
- Queue save failure → playback continues.
- Per-file import failure → counted in `ImportResult.failed`, import continues.
- The only user-visible errors are in `ImportScreen` (pull failures print the
  reason, e.g. *"Could not reach your computer — …"*) and the lyrics/search
  screens (a plain "nothing found" state).
- Database errors are not retried; `initDb()` caches the promise and resets it on
  failure so a later call can retry.

---

## 5. YouTube audio extraction workflow

Implementation: `tools/fetch-tracks.mjs`. **yt-dlp is the only extractor**; nothing
in the app downloads from YouTube.

### 5.1 Finding the correct song

`queriesFor(track)` builds up to four increasingly loose search strings and puts
them in order:

1. `"<main artist> <title>"`
2. `"<title> <main artist> audio"`
3. `"<title> <album> <main artist>"`
4. `"<title>"`

`search(query)` runs `yt-dlp "ytsearch6:<query>" --flat-playlist --print
"%(id)s\t%(duration)s\t%(title)s\t%(channel)s"` — six candidates, metadata only, no
download.

### 5.2 Identifying the correct audio

`scoreCandidate(candidate, track)` scores each candidate 0–100+:

- **Title similarity** (`similarity`, word-overlap after folding accents,
  punctuation, brackets and noise words like `feat`, `official`, `lyrics`) × 60.
- **Duration proximity** — up to +40, decaying 2 points per second of difference
  from the duration Spotify reports (`--max-diff`, default 20 s).
- **+8** if the channel looks official (`topic|official|vevo`), **+8** if the
  channel contains the artist name.
- **−25** for altered versions (`8d`, `slowed`, `reverb`, `sped up`, `nightcore`,
  `cover`, `remix`, `karaoke`, `instrumental`, `live`) *unless* the Spotify title
  itself asks for that.

`findBest(track)` accepts a candidate when the duration difference is within the
limit **and** the score is ≥ 45. If nothing clears that bar but a candidate scores
≥ 35, it is downloaded and **flagged `review: true`** in the manifest, so `--report`
lists it under "Needs a listen". This is the mechanism that keeps covers and
wrong uploads out, and it is the reason quality varies by track.

### 5.3 Obtaining and converting the audio

For a chosen video id:

```
yt-dlp -f bestaudio/best --no-playlist --retries 3 -o <out>/.work/%(id)s.%(ext)s <url>
ffmpeg -y -i <source> [-i <cover.jpg> -map 0:a -map 1:v -c:v copy -disposition:v attached_pic]
       -c:a libmp3lame -q:a 2 -id3v2_version 3
       -metadata title=... -metadata artist=... [-metadata album=... -metadata track=... -metadata date=YYYY]
       -write_id3v1 1 <out>/Artist - Title.mp3
```

- **Format produced:** MP3, LAME VBR `-q:a 2` (roughly 190 kbps), ID3v2.3 + ID3v1,
  with the Spotify cover JPEG embedded as `attached_pic`.
- **Where files land:** the `--out` directory (default `downloads/`), flat, named
  `Artist - Title.mp3` (sanitised, 120 chars). Scratch files live in
  `<out>/.work/`, which is deleted at the end of a run.
- **Quality handling:** source is `bestaudio/best` (whatever YouTube serves, often
  Opus ~128–160 kbps); ffmpeg re-encodes to MP3 regardless, so the MP3 is never
  better than the source. Cover art is fetched from Spotify's CDN and embedded, not
  re-compressed.
- **Name collisions:** if `Artist - Title.mp3` already exists and it belongs to a
  different track, the new file becomes `Artist - Title (2).mp3`, and so on.

### 5.4 Failure handling and resumability

- Every track's outcome is written to `<out>/manifest.json` under a key
  (`keyFor`: the Spotify track URI, else `artists|title`) with `status` of
  `done`, `failed` or `not-found`, plus `file`, `videoId`, `matchTitle`, `channel`,
  `durationDiff`, `review`, `savedAt`.
- The manifest is re-written after **every** track, so killing the process loses at
  most one track.
- On re-run, a track whose status is `done` **and whose file still exists** is
  skipped. Everything else is retried from scratch (new search, new download).
- A failed download/encode is recorded and the loop continues.
- `--retry-review` re-attempts the ones flagged for review.
- There is no partial-file resume inside a single download; yt-dlp's own `--retries 3`
  covers transient network errors.

### 5.5 Sequential or parallel

**Sequential by default.** `--concurrency` exists (`CONCURRENCY`, default 1) and
spawns N worker loops over the shared queue, but each track additionally
`sleep(1200)` ms "to be polite: avoids YouTube rate limiting". Even at higher
concurrency, every track costs one search spawn + one download spawn + one ffmpeg
spawn — three process launches, each of which pays Python startup.

### 5.6 Current limitations of this stage

- Depends on YouTube's ToS being violated (stated plainly in `README.md`).
- Spotify's embed pages stop at roughly **100 tracks** per playlist; longer
  playlists must be split (the script prints a warning at that boundary).
- Search quality is heuristic; obscure tracks, live versions and non-Latin
  titles will sometimes fail or pick a wrong upload (`--report` surfaces the
  suspicious ones).
- Not resumable at byte level, and a re-run repeats the search cost per missing track.

---

## 6. Spotify playlist import pipeline

There are two ways to describe a track list, and the pipeline differs only at step 1.

### 6.1 From a link (default)

`--playlist <link>` → `loadSpotifyTracks(input)`:

1. `parseSpotifyLink(input)` accepts a `open.spotify.com/playlist|album|track|artist/...`
   URL (with or without `?si=`), an `intl-xx/` path segment, a `spotify:` URI, or a
   bare 22-character id.
2. `readSpotifyEntity(kind, id)` fetches
   `https://open.spotify.com/embed/<kind>/<id>` with a browser user-agent and
   extracts the JSON inside `<script id="__NEXT_DATA__">`, returning
   `props.pageProps.state.data.entity`.
3. If the link kind doesn't resolve (a bare id is tried as playlist → album →
   track), the loop moves on.
4. The entity gives `name`/`title`, `type`, `coverArt.sources[0].url`,
   `subtitle` (artist), `releaseDate`, and `trackList[]` with
   `{ uri, title, subtitle (artists, comma separated), duration (ms) }`.

No login, no Spotify API key, no rate-limited quota — but also no access to
private playlists, and only what the public embed page renders.

### 6.2 From a CSV (`liked songs/liked.csv`, via Exportify)

`--csv <path>` → `loadTracks()` → `parseCsv()` (a hand-written RFC-4180-ish parser
that handles quoted fields and doubled quotes) → expects the columns
`Track URI, Track Name, Artist Name(s), Album Name, Album Image URL,
Album Release Date, Track Number, Track Duration (ms)`.

This exists for **Liked Songs**, which has no public page, and as a general escape
hatch.

### 6.3 The rest of the pipeline, stage by stage

| Stage | What actually happens | Code |
|---|---|---|
| 1. Track list obtained | Link → embed JSON, or CSV → rows | `loadSpotifyTracks` / `loadTracks` |
| 2. Normalised | Every track becomes `{ uri, title, artists[], album, cover, releaseDate, trackNo, durationMs }` | both loaders |
| 3. Audio located | `findBest` → yt-dlp `ytsearch6` + scoring | `queriesFor`, `search`, `scoreCandidate`, `findBest` |
| 4. Audio obtained | yt-dlp download to `.work/`, ffmpeg encode+tag to `<out>/` | `processTrack`, `encodeTrack` |
| 5. Metadata saved | MP3 ID3 tags (title/artist/album/track/date + embedded cover) **and** `manifest.json` | `encodeTrack`, `saveManifest` |
| 6. Into the library | Either Wi-Fi pull (`serve-library.mjs` + `libraryTransfer.ts` + `mediaLibrary.ingestLocalFiles`) or folder import (`pickMusicDirectory` → `scanPending` → `importUris`) | see §7 |
| 7. Indexed | Tags re-read on the phone, rows written to SQLite, cover extracted to a file | `readTags`, `insertSongs`, `writeCover` |

### 6.4 Duplicate handling

Two independent layers:

- **Downloader:** `manifest.json` keyed by Spotify track URI (or `artists|title`).
  A track already `done` with an existing file is skipped. Two different Spotify
  tracks that map to the same file name get `(2)`, `(3)` suffixes rather than
  overwriting.
- **App:** `dedupeKeyOf(title, artist, album)` — lower-cased, whitespace-collapsed,
  apostrophe-normalised, joined with `\u0001` — stored in `songs.dedupe_key` with a
  **unique index** (`idx_songs_dedupe`). `importUris`/`ingestLocalFiles` compute the
  key ***before*** copying the file, so an already-known song is skipped without a
  second copy of the MP3. `dedupeExistingRows()` is a one-time migration that also
  deletes redundant audio files from storage.

### 6.5 Is playlist identity preserved? (baseline, before this change)

**No.** This was the real defect:

- The PC writes every playlist into one flat folder (`downloads/`), and
  `manifest.json` keys tracks by song, not by playlist. Nothing in the folder says
  "these 40 files are *Night Drive*".
- `serve-library.mjs` exposes only a flat file list, with the served folder's own
  name as `folder`.
- On the phone, `songs` is a single table. `ImportResult` is
  `{ imported, skipped, failed }` — no notion of a container.
- Consequently, importing a second playlist simply merges into the one library, and
  there is no way to see or play a playlist as a unit.

Section 15 documents the playlist architecture added in Phase 2 of this task.

---

## 7. Music storage architecture

### 7.1 Where the audio lives

- **PC:** `downloads/` (git-ignored) or whatever `--out` says. Flat files.
- **Phone:** the app's **private** document directory,
  `FileSystem.documentDirectory` →
  `/data/user/0/com.fuckcapitalism.mobile/files/`, flat. Files are **copied**, not
  referenced: after import the original file in the user's chosen folder is no
  longer needed.
  - Folder import: `StorageAccessFramework.copyAsync({ from, to })` into that
    directory with `uniqueDest()` avoiding name clashes.
  - Wi-Fi pull: files first download into `files/incoming/` (wiped at the start of
    each pull), then `moveAsync` into the library root.
- Consequence: importing 1,300 songs uses roughly twice the disk during the copy,
  and the same file can never be shared by two apps.

### 7.2 Where metadata lives

SQLite database `fuck-capitalism.db` in the app's private database directory
(via `expo-sqlite`), plus ID3 tags inside each MP3. The database is a **cache/index**
of what the tags say: `repairLibrary()` can rebuild title/artist/album/cover from
the files at any time.

### 7.3 Album artwork

Extracted from the MP3's ID3 `APIC` frame by `utils/id3.ts`, then written as a
separate file `files/covers/<songId>.<jpg|png|webp|gif>` and referenced by
`songs.cover_uri`. Not stored as a blob in SQLite. Rendered by `expo-image` with
`cachePolicy="memory-disk"`.

Artwork is only read from the **first 512 KB** of a file (`HEAD_BYTES`); if the
image looks truncated (JPEG/PNG end-marker check in `artworkComplete`), the whole
file is read once as a fallback.

### 7.4 Database schema (baseline, v2)

```sql
CREATE TABLE songs (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  album TEXT NOT NULL DEFAULT '',
  duration REAL NOT NULL DEFAULT 0,   -- 0 until first play reports it
  cover_uri TEXT,                     -- file:// path to extracted art
  uri TEXT NOT NULL,                  -- file:// path to the mp3
  file_name TEXT NOT NULL,
  added_at INTEGER NOT NULL,
  dedupe_key TEXT                     -- added by migration, unique index
);
CREATE INDEX idx_songs_artist_title ON songs (lower(artist), lower(title));
CREATE UNIQUE INDEX idx_songs_dedupe ON songs (dedupe_key);

CREATE TABLE plays (                  -- "Recently played", capped at 200 rows
  song_id TEXT NOT NULL,
  played_at INTEGER NOT NULL
);
CREATE INDEX idx_plays_played_at ON plays (played_at DESC);
```

`PRAGMA journal_mode = WAL`. Migrations run against `PRAGMA user_version`
(`SCHEMA_VERSION` constant, currently `2`).

### 7.5 How playlists were represented (baseline)

They weren't. There is no playlist table, no folder table and no tag. "Playlists"
exist only as folders on the PC before import; the phone flattens them.

### 7.6 How songs are associated with users

They aren't. There is a single implicit user: the device owner. No user id, no
auth, no multi-profile support. `plays` rows are global.

### 7.7 Local or remote

Everything is local. Nothing is uploaded anywhere, and there is no sync between
devices. `expo-updates` downloads JavaScript from EAS, but the library never leaves
the device.

### 7.8 How playback retrieves audio

`songs.uri` (`file://…/files/Artist - Title.mp3`) is passed to
`player.replace(uri)`. `expo-audio` reads it from local storage; the file is inside
the app sandbox, so no permission prompt is needed at play time. Audius tracks are
the exception: their "uri" is an HTTPS stream URL (`services/online.ts`) and they
never enter the `songs` table.

---

## 8. Database structure (relationship between files, metadata and library)

```
files/Artist - Title.mp3  ──(uri)──┐
        └── ID3 tags ──(read once)──┤
files/covers/<id>.jpg  ──(cover_uri)──►  songs row  ──(song_id)──►  plays rows
                                          │
                                          └──(id)──►  playback queue (in memory, persisted to AsyncStorage)
```

- One row per **song**, not per file copy (enforced by the unique `dedupe_key`).
- The MP3 is the source of truth for tags; the row is the index.
- The queue is *not* stored in SQLite — it is a JSON array of whole `Song` objects
  in `AsyncStorage` (`@fuck-capitalism/player-queue`), which is why a resumable queue
  survives but a library edit that deletes a song leaves a stale entry until the
  user plays something else.
- Removing a row (`removeSong`) deletes the database row and its playlist
  memberships but **does not delete the audio file** from disk — there is no user
  action that frees storage (the export/repair paths delete only duplicates).

---

## 9. Music playback workflow

1. **Library →** `LibraryScreen` renders `useLibrary().songs`; tapping a row calls
   `playSongs(visible, index)` — the *visible* (filtered) list becomes the queue, so
   search results play as their own queue.
2. **Home →** `shuffleAll()` plays a shuffled copy of the whole library;
   album/artist cards filter the library into a queue; `Recently played` plays a
   single song.
3. **Search →** Audius results are `Song` objects with `online: true` and an HTTPS
   `uri`; `playSongs` treats them identically, but they are never written to the
   database or to the saved session.
4. **Queue →** drag to reorder (`DraggableQueueRow` using `PanResponder`),
   tap to jump (`jumpTo`).
5. **Advance** is manual: `onStatus` sees `didJustFinish` → `handleFinished()` →
   `playAt(index + 1)`.
6. **Resume on next launch:** `restoreSession()` restores queue + track + second,
   **paused**, and seeks once the file has loaded (`pendingSeek`).

---

## 10. Performance analysis

Reported symptom: a ~1,300-track playlist takes several hours. The measurements
below are from reading the code; no profiling was run, and I did not benchmark
anything in this task.

### 10.1 The dominant cost is per-track process work in the downloader (confirmed by construction)

For each track `processTrack` performs, sequentially:

| Step | Cost driver |
|---|---|
| `search()` | spawns yt-dlp/Python (`ytsearch6`) — Python startup ~0.3–1 s + network |
| `yt()` download | yt-dlp again, `bestaudio`, network-bound |
| `fetchCover()` | one HTTPS fetch of the Spotify image |
| `encodeTrack()` | spawns ffmpeg, full re-encode to `libmp3lame` (not a stream copy — it must be, because the input is Opus/M4A) |
| `saveManifest()` | rewrites the whole JSON file, synchronously |

Plus a fixed `sleep(1200)` ms per track. Even optimistically 6–12 s of *fixed
overhead* per track ⇒ 1,300 tracks ≈ 2.2–4.3 h. That matches the reported
"several hours" without anything being wrong. The default `CONCURRENCY = 1` is the
single biggest lever; the second is that the search spawn and the download spawn are
separate processes.

### 10.2 App-side import (phone)

- `walk()` recurses the SAF folder and calls `getInfoAsync` for **every** entry one
  at a time; only the size lookups in `scanPending` are batched 16 at a time
  (`SCAN_CONCURRENCY`). Metadata/native-call latency dominates on 1,000+ files.
- Per file: `readAsStringAsync` of 512 KB **base64-encoded** (≈1.37× the bytes,
  decoded in JS) → parse → `copyAsync` (a full file copy through the document
  provider) → possibly `writeAsStringAsync` for the cover.
- Inserts are batched (`INSERT_BATCH = 25`) inside one `withTransactionAsync`,
  which is correct and fast; the per-file work dominates, not SQLite.
- Progress state updates are throttled to every 4th file, and rows are memoised, so
  re-rendering is not the bottleneck.

### 10.3 Wi-Fi pull (newest path)

- `downloadLibrary` downloads **one file at a time** with
  `createDownloadResumable().downloadAsync()`; no parallelism, no reuse of the
  connection. On a 2.4 GHz link this is latency-bound rather than bandwidth-bound.
- The whole file is then re-read on the phone to parse tags (unavoidable, the PC
  doesn't send metadata), then moved — a cheap rename inside the same filesystem.

### 10.4 MySQLite / query side

- `getAllSongs()` loads the entire library into memory on refresh; every screen
  reads from that snapshot, so queries are rare. At 5,000 songs this is a few MB of
  JS objects — fine.
- `getRecentlyPlayed` does a `GROUP BY song_id` over `plays` (capped at 200 rows).
- `recordPlay` runs two statements per track start (insert + prune). Trivial.

### 10.5 Repeated requests / wasted work

- The downloader re-`search`es a track on every retry, even if it previously found
  the right video id (that id *is* stored in the manifest, but only consulted for
  `done` entries).
- `repairLibrary` re-reads tags for **every** song, including correct ones.
- On the phone, a pull re-downloads nothing that's already in the library only
  because the file is deleted after the key check — but the bytes were fetched
  first. There is no "manifest minus library" negotiation.
- The server's `/manifest.json` calls `listAudio()` on every request (a full
  recursive `stat` of the folder). Once per pull, so it does not matter.

### 10.6 Memory

- Downloader: buffers the whole downloaded audio file only implicitly (yt-dlp →
  disk). Cover buffers are small. `maxBuffer` is 32 MB for yt-dlp stdout.
- Phone: the entire library, all covers (via `expo-image`'s memory-disk cache), and
  the entire queue are held as JS objects. Fine at a few thousand songs.

### 10.7 Retries and restart behaviour

- Interrupted **downloader**: resumes at track granularity (manifest is flushed per
  track). An in-flight track restarts from zero.
- Interrupted **pull**: `incoming/` is wiped at the start of the next pull, so a
  400-song pull that dies at song 390 re-downloads everything. **Confirmed by
  reading `resetIncomingDir()`.**
- Interrupted **import**: `insertSongs` is per-batch; a crash loses only the current
  batch, and re-running skips everything already inserted (by key).

### 10.8 Recommendations (not implemented in this task)

| # | Change | Estimated impact | Risk |
|---|---|---|---|
| 1 | Raise `--concurrency` to 3–4 and drop/lower the 1.2 s sleep | 2.5–3× faster wall clock | YouTube throttling/blocking; higher error rate |
| 2 | Cache the chosen `videoId` and reuse it on retry instead of re-searching | saves ~30–40% of the fixed overhead on re-runs | slightly stale ids (deleted videos) |
| 3 | Fetch search results and download in one yt-dlp invocation (`ytsearch1:query` as the URL) | removes one Python spawn per track (~25–30% of overhead) | loses candidate scoring — would need to keep `ytsearch6` for correctness |
| 4 | Parallelise the pull (3–4 concurrent `downloadAsync`) | 2–4× faster import on Wi-Fi | more memory, harder progress reporting, router hiccups |
| 5 | Make `incoming/` resumable / skip files already in the library *before* downloading | big win on retries and re-pulls | needs a name→key mapping before download |
| 6 | `--c:a copy` when the source is already MP3 | avoids a full re-encode for MP3 sources | most YouTube sources are Opus, so rarely applicable |
| 7 | Batch `getInfoAsync` during `walk()` like `scanPending` does | faster folder scan | low |

I did **not** implement any of these in this task.

---

## 11. Existing limitations

### Critical problems

- **(Fixed in Phase 2)** Playlist identity was destroyed on import: every playlist
  merged into one flat library, with no way to play a playlist as a unit.
- **No way to delete a song and free its storage.** `removeSong()` exists in
  `db/index.ts` but **no screen calls it** (verified by grep). The only deletions
  are duplicate cleanup and the temporary `incoming/` wipe.
- **Uninstalling wipes the library.** Files live in app-private storage; there is
  no export/backup path. Changing the signing key has the same effect. This is
  documented in `README.md` as a hard rule.

### Performance problems

- Sequential downloader with three process spawns and a 1.2 s sleep per track
  (§10.1) — hours for ~1,300 songs.
- Serial SAF `getInfoAsync` walk on import; base64 half-megabyte reads per file.
- Serial Wi-Fi downloads, and no resume of a partial pull.

### User experience problems

- Importing requires the PC to be running a script; the address must be typed
  (remembered afterwards).
- No "remove from library", no "clear storage", no backup/export.
- `repairLibrary()` ("Fix tags & covers") re-reads every file with no way to see
  which ones it fixed.
- The Audius search tab is unranked plain-text search, so mainstream queries
  return covers and sped-up versions (the app labels the tab honestly, but it is
  still confusing).
- Playback of a Spotify-like library has no gapless transition (`player.replace`
  between tracks) and no crossfade.

### Scalability problems

- One SQLite table for all songs, loaded fully into memory on every refresh — fine
  to a few thousand songs, not to tens of thousands.
- The queue is persisted as one JSON blob containing whole `Song` objects.
- `plays` capped at 200 rows, so "recently played" history is coarse.
- Spotify embed pages cap at ~100 tracks, so long playlists cannot be imported
  from a single link at all — a functional ceiling, not a performance one.

### Technical debt

- **No tests of any kind** (no test runner, no test files). CI only typechecks.
- `app.json` lists every Android permission **twice** (duplicated array entries) —
  harmless but a sign of hand-editing.
- `packages/mobile/gitignore` exists without the leading dot, so it is inert; the
  real rules live in the repo-root `.gitignore`.
- `FileSystem` is imported from `expo-file-system/legacy` — a deprecation-adjacent
  path that will need migrating in a future SDK.
- Two dead helpers: `StripExtension`/`nameFromUri` duplication between
  `utils/filename.ts` and `mediaLibrary.ts`, and `updateSongDuration` writes on every
  first play.
- `AGENTS.md`/`.agents/` (Ponytail skills) are committed tooling, not app code —
  worth knowing when reviewing the tree.

### Unconfirmed / needs testing on a device

- Real-world import throughput on a mid-range phone (no measurement taken).
- Whether `usesCleartextTraffic` survives every EAS prebuild configuration
  (introspection showed it applied).
- The user-visible effect of the queue containing a deleted song.
- Whether YouTube blocks the default sequential pattern after a few hundred tracks
  in one run (the sleep exists to avoid exactly that; unverified).

---

## 12. Recommended improvements

Ordered by value per unit of risk. None of these were implemented here except where
stated.

1. **(Done in Phase 2)** Preserve playlist identity end to end and add Liked Songs.
2. **Add "remove song from library" + "delete file"** — the data model supports it;
   it is a UI and one function away.
3. **Backup/export**: write the manifest + files to a user-chosen SAF folder so a
   reinstall doesn't mean re-importing. This is the single biggest data-loss risk in
   the product.
4. **Speed up acquisition** (§10.8 items 1, 2, 3) — the user's own complaint.
5. **Make the pull resumable and incremental** (§10.8 item 5) — cheapest large win
   for repeat imports.
6. **Client-side ranking for the Audius tab**, or relabel/remove it.
7. **A minimal test setup** (even `node:test` for pure utils like `parseId3`'s
   callers, `dedupeKeyOf`, `parseSongFileName`, the downloader's scoring) so CI can
   check behaviour, not just types.

---

## 13. Important files and functions

| File | Function / export | Responsibility |
|---|---|---|
| `App.tsx` | `App` | Fonts, DB init, library load, player init, navigation, splash |
| `src/db/index.ts` | `initDb`, `migrate`, `dedupeKeyOf`, `dedupeExistingRows` | Schema, migrations, dedupe identity |
| | `getAllSongs`, `getSongCount`, `songExists`, `insertSongs`, `removeSong` | Library CRUD |
| | `updateSongDuration`, `getSongsForRepair`, `updateSongMetadata`, `dedupeLibrary` | Repair path |
| | `recordPlay`, `getRecentlyPlayed` | Play history |
| `src/services/player.ts` | `initPlayer`, `playSongs`, `togglePlayPause`, `next`, `previous`, `jumpTo`, `reorderQueue`, `seekTo`, `toggleShuffle`, `cycleRepeat` | The only playback engine |
| | `onStatus`, `handleFinished`, `playAt`, `saveQueue`, `restoreSession` | Internal queue/session machinery |
| `src/services/mediaLibrary.ts` | `pickMusicDirectory`, `listAudioUris`, `scanPending` | SAF folder scanning |
| | `importUris`, `ingestLocalFiles`, `repairLibrary` | Import pipelines (copy vs move) |
| | `readTags`, `metadataFor`, `writeCover`, `uniqueDest` | Tag/cover handling |
| `src/services/libraryTransfer.ts` | `normaliseAddress`, `fetchRemoteManifest`, `downloadLibrary` | Wi-Fi pull |
| `src/store/library.ts` | `subscribeLibrary`, `getLibrarySnapshot`, `loadLibrary`, `refreshLibrary` | Shared library state |
| `src/hooks/useLibrary.ts` | `useLibrary`, `useRecentlyPlayed` | Screen bindings |
| `src/hooks/usePlayer.ts` | `usePlayer`, `useCurrentSongId`, `useQueue` | Re-render-friendly playback bindings |
| `src/screens/*` | `HomeScreen`, `SearchScreen`, `LibraryScreen`, `ImportScreen`, `NowPlayingScreen`, `QueueScreen`, `LyricsScreen` | UI |
| `src/utils/id3.ts` | `parseId3` | ID3v2/v1 parsing + APIC extraction |
| `src/utils/filename.ts` | `isAudioFile`, `parseSongFileName`, `stripExtension` | Filename fallbacks |
| `src/services/lyrics.ts` | `fetchLyrics`, `parseLrc` | LRCLIB lookup + LRC parsing + scoring |
| `src/services/online.ts` | `searchTracks`, `toSong` | Audius search/stream |
| `tools/fetch-tracks.mjs` | `main`, `processTrack`, `findBest`, `search`, `scoreCandidate`, `encodeTrack`, `loadSpotifyTracks`, `loadTracks`, `parseCsv`, `saveManifest` | Acquisition |
| `tools/serve-library.mjs` | `manifest`, `listAudio`, `server` | LAN publishing |

---

## 14. Complete end-to-end explanation

**One-time setup.** Install Node, `yt-dlp` and `ffmpeg` on the PC. Install the APK
on the phone (or build one with EAS). Both devices on the same Wi-Fi.

**Getting music.** You copy a Spotify playlist link and run
`node tools/fetch-tracks.mjs --playlist "<link>"`. The script fetches the embed
page, gets the track list with names, artists and durations, then for each track
searches YouTube for six candidates, scores them on title similarity, duration and
channel, downloads the best one, and asks ffmpeg to write a properly tagged MP3
with the Spotify cover embedded into `downloads/`. Every result is recorded in
`downloads/manifest.json`, so re-running after an interruption picks up where it
left off. Songs it isn't sure about are marked for review.

**Getting it onto the phone.** Run `node tools/serve-library.mjs`; it prints an
address like `192.168.2.109:8080`. In the app, Import → From computer → paste the
address → Pull. The app asks for `/manifest.json`, downloads each file into
`files/incoming/`, then moves each one into the library folder, reads its ID3 tags
and cover, and writes a row into SQLite. Songs already in the library are detected
by their dedupe key and skipped, so pulling twice costs the transfer but never
creates duplicates. The alternative (no Wi-Fi) is to copy the folder by cable and
use Import → Choose music folder, which does the same thing from a SAF URI.

**Playing.** Library lists everything with search; tapping a row makes the visible
list the queue and starts that song. Home offers shuffle-all, recently played,
albums and artists (all derived from the `songs` table, no separate album table).
The player holds one file at a time, advances the queue itself when a track ends,
shows metadata on the lock screen, and keeps playing in the background. Shuffle and
repeat are remembered; the queue, track and second are restored paused on next
launch. Lyrics come from LRCLIB on demand; the Search tab streams free Audius
tracks that never enter the library.

**Where it can break.** Wrong YouTube match → a cover or sped-up version (flagged
in `--report`). Interrupted pull → re-downloads everything. Uninstall → library
gone. And, before Phase 2, importing two playlists → one undifferentiated list.

---

## 15. Phase 2: the playlist architecture (added by this task)

### 15.1 The design

Playlists are modelled as **collections over the same song rows**, so a song exists
exactly once and can belong to many collections. Two new tables (schema v3):

```sql
CREATE TABLE playlists (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  source TEXT,                      -- 'spotify:playlist:<id>', 'csv:liked', 'liked'
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE playlist_songs (
  playlist_id TEXT NOT NULL,
  song_id TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,   -- the playlist's own order
  added_at INTEGER NOT NULL,
  PRIMARY KEY (playlist_id, song_id)     -- a song appears once per playlist
);
```

- **Liked Songs is a built-in playlist** with the reserved id `liked`, guaranteed to
  exist on every database open (`ensureLikedPlaylist()`, `INSERT OR IGNORE`). This
  means liking is the same operation as "add to a playlist", and removing a liked
  song is the same as removing from a playlist — one code path, no duplicated rules.
- **Membership is independent of the library.** A song in three playlists is one row
  in `songs` and three rows in `playlist_songs`. Removing it from a playlist deletes
  only that membership row. Nothing is ever removed from the library implicitly,
  which is why a liked song can be removed from a playlist without affecting
  Liked Songs.
- **Ordering** is `playlist_songs.position`, taken from the order Spotify reports, so
  a playlist plays in its original order rather than library order.

### 15.2 How playlist identity now travels from Spotify to the phone

1. `fetch-tracks.mjs` knows the playlist name and id from the embed entity, and
   records, in a new file `<out>/library.json`:
   `{ "version": 1, "playlists": [{ "name", "source", "tracks": [file names] }] }`.
   Re-running the same playlist (same `source`) replaces its entry instead of adding
   a second one. A CSV run is labelled `Liked Songs` with source `csv:liked`.
2. `serve-library.mjs` reads that index and adds a `playlists` array to
   `/manifest.json`, filtered to files that still exist on disk. Files that are not
   part of any playlist still appear in the flat `songs` list, so nothing is lost.
3. On pull, `mediaLibrary.ingestLocalFiles` reports the id of every file it imports
   **or skips** (a song already in the library still joins the new playlist), and
   `ImportScreen` maps remote file names to those ids and upserts each playlist:
   match by `source` first, then by name, create if neither exists, then replace its
   membership in order.

### 15.3 What the user sees

- **Library tab:** a `Liked Songs` collection row (heart, count) followed by a
  `Playlists` section listing every imported playlist with its track count and a
  cover derived from its first song. The flat `All songs` list with search is
  unchanged below it, so anything imported before this change is still reachable.
- **Tapping a collection** opens `PlaylistScreen`: only that playlist's songs, in
  playlist order, tap to play from there, `×` to remove that one song from the
  playlist (not from the device, not from other playlists).
- **Now Playing** has a heart, which adds/removes the current song from Liked Songs.

### 15.4 Migration safety

`SCHEMA_VERSION` becomes 3. The v2 step (dedupe backfill + unique index) now runs
only when `user_version < 2`, so upgrading does not re-run the expensive cleanup.
The v3 step creates the new tables, ensures the `liked` row, removes orphaned
memberships and bumps `user_version`. No existing table is altered and no song row
is touched, so every previously imported song keeps working and simply starts life
outside any playlist.
