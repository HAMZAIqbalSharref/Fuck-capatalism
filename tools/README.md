# Bulk track fetcher

Turns a Spotify link (or export CSV) into real MP3 files, and serves them to the
app over Wi-Fi. Free, no API keys, no quotas, no server of your own.

## One-time setup

Already done on this machine, but for a fresh PC:

```sh
python -m pip install yt-dlp
winget install Gyan.FFmpeg     # provides ffmpeg + ffprobe
```

## Get the full track list

### From a link (playlist, album or track)

```sh
node tools/fetch-tracks.mjs --playlist "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M"
node tools/fetch-tracks.mjs --playlist "https://open.spotify.com/album/1DFixLWuPkv3KT3TnV35m3"
```

Any public link works — share links with `?si=…` too, and bare ids. The track
list is read from Spotify's embed page, so no login, no API key and no waiting for
an export email. Embed pages stop at about 100 tracks: split longer playlists.

### From a CSV (Liked Songs)

Liked Songs has no public page, so that one still needs an export. Use
**Exportify** (exportify.net): free, log in with a normal Spotify account, export
"Liked Songs" to CSV, and replace `liked songs/liked.csv` with it.

What matters in the CSV: `Track Name`, `Artist Name(s)`, `Album Name`,
`Track Duration (ms)`, `Album Image URL`.

## Download everything

```sh
node tools/fetch-tracks.mjs                  # 279 tracks -> ./downloads
node tools/fetch-tracks.mjs --limit 5        # smoke test
node tools/fetch-tracks.mjs --out "liked songs"
node tools/fetch-tracks.mjs --report         # what's missing / needs a listen
```

- Each track is searched on YouTube, and the candidate is **kept only if its
  length matches Spotify's duration**, so you don't get covers, remixes or the
  wrong song. Questionable matches are marked `review` in the manifest.
- Output is `Artist - Title.mp3`, ~190 kbps VBR, with title/artist/album/year
  tags and the album cover embedded (the app's ID3 reader picks all of it up).
- Progress is saved to `<out>/manifest.json`. **Ctrl-C and re-run is safe** —
  finished tracks are skipped, so a big library can be fetched over several
  sessions.
- Each run also rewrites `<out>/library.json`: which files belong to which
  playlist, in Spotify's order. A CSV run is labelled **Liked Songs**. Fetching
  the same playlist again replaces its entry instead of adding a second one, so
  this is the file that keeps playlists separate on the phone.
- Roughly 3–4 sec per track, so 279 tracks ≈ 15–20 minutes.

## Then

Serve the folder and let the phone pull it:

```sh
node tools/serve-library.mjs                     # prints 192.168.x.x:8080
node tools/serve-library.mjs --dir "Songs downloads" --port 8090
```

Open the app → **Import** → **From computer** → type that address → **Pull**. No
cable, no file manager, no folder picker. Both devices must be on the same Wi-Fi:
the server listens on your LAN only and serves nothing outside `--dir`.

Each playlist in `library.json` arrives on the phone as its own playlist under
**Library → Playlists**, named after the Spotify playlist, with a CSV run landing
in **Liked Songs**. Songs that two playlists share are stored once — only the
membership differs.

Prefer a cable? Copy `downloads/` to the phone and use **Import → Choose music
folder**. Either way re-importing is the resync: the library dedupes on
artist+title, so only new files get added. (A folder import can't know the
playlists, because the index only travels over the Wi-Fi pull.)

## Notes

- Downloading from YouTube is against its terms of service; this is for a
  personal library, not for distribution.
- If YouTube starts refusing (bot check / "sign in to confirm"), run with a
  slower pace — lower `--concurrency` to 1 (default) and retry the next day, or
  pass your own cookies file via yt-dlp's `--cookies`.
