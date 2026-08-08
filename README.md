# ♪ Free Music Player

Import your Spotify liked songs and play them for free — no ads, no premium subscription.

## How it works

1. **Connect Spotify** — You authorize the app to read your liked songs
2. **Import** — We fetch all your liked songs and find matching YouTube videos
3. **Play** — Audio streams from YouTube via `yt-dlp`, completely free

## Prerequisites

- **Node.js 18+**
- **yt-dlp** — YouTube audio extractor
  - Windows: `winget install yt-dlp`
  - macOS: `brew install yt-dlp`
  - Linux: `sudo apt install yt-dlp` or `pip install yt-dlp`
- **Spotify Developer App** (free) — [https://developer.spotify.com/dashboard](https://developer.spotify.com/dashboard)
- **YouTube Data API key** (free) — [Google Cloud Console](https://console.cloud.google.com/apis/library/youtube.googleapis.com)

## Setup

### 1. Spotify Developer App

1. Go to [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)
2. Create a new app (name it whatever you want)
3. Click **Settings** → **Edit Settings**
4. Add `http://localhost:3001/api/auth/spotify/callback` as a **Redirect URI**
5. Save, then copy your **Client ID** and **Client Secret**

### 2. YouTube Data API

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a project (or select existing)
3. Enable **YouTube Data API v3**
4. Go to **Credentials** → **Create Credentials** → **API Key**
5. Copy the API key

### 3. Configure the app

```bash
# Copy the environment template
cp .env.example .env

# Edit .env with your credentials
# Fill in SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, and YOUTUBE_API_KEY
```

### 4. Install and run

```bash
# Install dependencies
npm install

# Run both frontend and backend
npm run dev
```

The app will be available at **http://localhost:5173**

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, TypeScript, Dexie.js (IndexedDB) |
| Backend | Node.js, Express, TypeScript |
| Audio Source | YouTube via yt-dlp |
| Auth | Spotify OAuth 2.0 |

## Features

- ✅ Import all Spotify liked songs
- ✅ Play songs for free (YouTube audio)
- ✅ Playlists — create, manage, reorder
- ✅ Shuffle, repeat (all/one/none)
- ✅ Queue management
- ✅ Seek, volume, mute
- ✅ Search your library
- ✅ Mobile responsive
- ✅ Zero ads, zero premium

## License

MIT