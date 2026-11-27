# Bulk track fetcher

Turns a Spotify-export CSV into real MP3 files you can drop into the app's
**Import** screen. Free, no API keys, no quotas, no server.

## One-time setup

Already done on this machine, but for a fresh PC:

```sh
python -m pip install yt-dlp
winget install Gyan.FFmpeg     # provides ffmpeg + ffprobe
```

## Get the full track list

Your `liked songs/liked.csv` is a Spotify export. To refresh it (or export a
normal playlist), use **Exportify** (exportify.net): free, log in with a normal
Spotify account, export "Liked Songs" or any playlist as CSV, and replace
`liked songs/liked.csv` with it.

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
- Roughly 3–4 sec per track, so 279 tracks ≈ 15–20 minutes.

## Then

Copy `downloads/` to the phone (USB, Drive, or Syncthing), open the app →
**Import** → pick the folder. Re-importing later is the resync: the library
dedupes on artist+title, so only new files get added.

## Notes

- Downloading from YouTube is against its terms of service; this is for a
  personal library, not for distribution.
- If YouTube starts refusing (bot check / "sign in to confirm"), run with a
  slower pace — lower `--concurrency` to 1 (default) and retry the next day, or
  pass your own cookies file via yt-dlp's `--cookies`.
