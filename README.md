# ♪ Fuck Capitalism — offline music player

A personal Spotify replacement: bulk-download your liked songs once on a PC, copy
them to your phone, and play them offline forever. No ads, no subscription, no API
keys, no server.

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
packages/mobile  ── Import ──▶  local SQLite library  ──▶  playback
```

The download step runs once on a PC and is resumable: re-running it after a fresh
CSV export fetches only the songs you added since. Playback never touches the
network.

## 1. Download your library (PC)

Needs Node 18+, `ffmpeg`, and `yt-dlp` on the machine. See **[tools/README.md](tools/README.md)**
for the full setup.

```bash
node tools/fetch-tracks.mjs            # download everything missing
node tools/fetch-tracks.mjs --report   # show done / missing / needs-a-listen
```

Output lands in `downloads/` as `Artist - Title.mp3` with ID3 tags and embedded
album art, ~190 kbps. Progress is tracked in `downloads/manifest.json`, so an
interrupted run picks up where it stopped.

## 2. Install the app (Android)

The app uses a native audio engine (`react-native-track-player`), so **Expo Go
cannot run it** — you need a real build:

```bash
cd packages/mobile
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview
```

Download the APK from the printed link and install it.

## 3. Import the music

Copy the `downloads/` folder to the phone (USB → *Internal storage → Download*),
then in the app: **Import → Choose music folder → select the folder → Import**.

Songs are copied into app storage and read for tags + cover art. Re-importing is
safe: songs already in the library are skipped by artist + title, so importing the
same folder again only adds new files.

## Features

- Bulk import of a whole folder (hundreds of songs at once)
- Fully offline playback — no server, no streaming, no ads
- Play/pause, next/previous, seek by tapping the progress bar
- Shuffle, repeat all, repeat one
- Up-next queue, background + lockscreen playback

Not built yet: remembering the playback position after the app is closed.

## Repo layout

| Path | What it is |
|---|---|
| `packages/mobile` | The app (Expo + React Native) |
| `tools/fetch-tracks.mjs` | Bulk downloader: CSV → verified MP3s |
| `liked songs/liked.csv` | Spotify export from Exportify |
| `downloads/` | Finished MP3s (gitignored) |
| `packages/backend`, `packages/frontend` | Old streaming prototype, unused |

## License

MIT
