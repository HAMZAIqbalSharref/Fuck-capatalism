#!/usr/bin/env node
/**
 * Bulk track fetcher: a Spotify link (or export CSV) -> real, tagged MP3s.
 *
 *   node tools/fetch-tracks.mjs --playlist <link>       # straight from a link
 *   node tools/fetch-tracks.mjs                        # download everything
 *   node tools/fetch-tracks.mjs --limit 5              # try 5 first
 *   node tools/fetch-tracks.mjs --out "liked songs"    # write into a folder
 *   node tools/fetch-tracks.mjs --report               # just show what's missing
 *
 * No API keys, no quota. A public Spotify playlist/album/track link is read
 * from its embed page, so no CSV export is needed — the CSV is still supported
 * for Liked Songs, which has no public page.
 *
 * Search goes through yt-dlp's `ytsearch`, matching is verified against the
 * duration Spotify reports so wrong uploads get flagged.
 *
 * Requirements: python + yt-dlp (pip install yt-dlp), ffmpeg on PATH.
 * Re-running resumes: finished tracks are recorded in <out>/manifest.json.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------- args

const argv = process.argv.slice(2);
function arg(name, fallback) {
  const hit = argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  if (hit.includes('=')) return hit.slice(hit.indexOf('=') + 1);
  const next = argv[argv.indexOf(hit) + 1];
  return next && !next.startsWith('--') ? next : true;
}
const flag = (name) => Boolean(arg(name, false));

const CSV_PATH = path.resolve(ROOT, String(arg('csv', 'liked songs/liked.csv')));
const PLAYLIST = String(arg('playlist', '') || '');
const OUT_DIR = path.resolve(ROOT, String(arg('out', 'downloads')));
const LIMIT = Number(arg('limit', 0)) || 0;
const CONCURRENCY = Math.max(1, Number(arg('concurrency', 1)) || 1);
const ONLY_REPORT = flag('report');
const RETRY_REVIEW = flag('retry-review');
const ONLY = String(arg('only', '') || '').toLowerCase();
const MAX_DURATION_DIFF = Number(arg('max-diff', 20)); // seconds

// ---------------------------------------------------------------- ffmpeg

function findFfmpeg() {
  const onPath = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  if (onPath.status === 0) return 'ffmpeg';

  const base = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Packages');
  if (fs.existsSync(base)) {
    for (const dir of fs.readdirSync(base)) {
      if (!dir.toLowerCase().includes('ffmpeg')) continue;
      const pkg = path.join(base, dir);
      for (const sub of fs.readdirSync(pkg)) {
        const exe = path.join(pkg, sub, 'bin', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
        if (fs.existsSync(exe)) return exe;
      }
    }
  }
  return null;
}

const FFMPEG = findFfmpeg();
if (!FFMPEG) {
  console.error('ffmpeg not found. Install it (winget install Gyan.FFmpeg) and retry.');
  process.exit(1);
}

// ---------------------------------------------------------------- yt-dlp

const YTDLP = (() => {
  const direct = spawnSync('yt-dlp', ['--version'], { encoding: 'utf8' });
  if (direct.status === 0) return ['yt-dlp'];
  const mod = spawnSync('python', ['-m', 'yt_dlp', '--version'], { encoding: 'utf8' });
  if (mod.status === 0) return ['python', '-m', 'yt_dlp'];
  console.error('yt-dlp not found. Install it (python -m pip install yt-dlp) and retry.');
  process.exit(1);
})();

function yt(args, timeoutMs = 120000) {
  const res = spawnSync(YTDLP[0], [...YTDLP.slice(1), ...args], {
    encoding: 'utf8',
    timeout: timeoutMs,
    env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    maxBuffer: 32 * 1024 * 1024,
  });
  return { ok: res.status === 0, out: res.stdout || '', err: res.stderr || '' };
}

// ---------------------------------------------------------------- csv

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }

  const header = rows.shift().map((h) => h.trim());
  return rows
    .filter((r) => r.length >= header.length - 1 && r.some((v) => v.trim()))
    .map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
}

// ---------------------------------------------------------------- spotify link

/**
 * Public playlist/album/track pages carry their full track list in the embed
 * page as JSON, with no login and no API key. That is how a link replaces the
 * CSV export: one thing to copy, instead of requesting your data from Spotify
 * and waiting for the download email.
 */
function parseSpotifyLink(input) {
  const raw = String(input).trim();
  const url = raw.match(/spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album|track|artist)\/([A-Za-z0-9]+)/i);
  if (url) return { kind: url[1].toLowerCase(), id: url[2] };
  const uri = raw.match(/^spotify:(playlist|album|track|artist):([A-Za-z0-9]+)$/i);
  if (uri) return { kind: uri[1].toLowerCase(), id: uri[2] };
  if (/^[A-Za-z0-9]{22}$/.test(raw)) return { kind: 'playlist', id: raw };
  return null;
}

/** One embed page -> its entity, or null when Spotify has nothing there. */
async function readSpotifyEntity(kind, id) {
  const res = await fetch(`https://open.spotify.com/embed/${kind}/${id}`, {
    headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) return null;

  const html = await res.text();
  const block = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!block) return null;
  try {
    return JSON.parse(block[1])?.props?.pageProps?.state?.data?.entity ?? null;
  } catch {
    return null;
  }
}

async function loadSpotifyTracks(input) {
  const link = parseSpotifyLink(input);
  if (!link) throw new Error(`Not a Spotify link or id: ${input}`);

  // A bare id could be any of these, and a wrong kind just returns an empty
  // page, so try the likely ones in order.
  const kinds = [link.kind, ...['playlist', 'album', 'track'].filter((k) => k !== link.kind)];
  let entity = null;
  for (const kind of kinds) {
    entity = await readSpotifyEntity(kind, link.id);
    if (entity) break;
  }
  if (!entity) throw new Error('Spotify returned nothing for that link — is it public?');

  const entityCover = entity.coverArt?.sources?.[0]?.url || '';
  const album = entity.type === 'album' ? entity.title || '' : '';
  const items = entity.trackList?.length ? entity.trackList : [entity];

  const tracks = items
    .filter((t) => (t.entityType ? t.entityType === 'track' : true))
    .map((t, i) => ({
      uri: String(t.uri || '').startsWith('spotify:track:') ? t.uri : '',
      title: t.title || '',
      artists: String(t.subtitle || entity.subtitle || '')
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean),
      album,
      cover: t.coverArt?.sources?.[0]?.url || entityCover,
      releaseDate: entity.releaseDate || '',
      trackNo: String(i + 1),
      durationMs: Number(t.duration) || 0,
    }))
    .filter((t) => t.title);

  if (!tracks.length) throw new Error('That link has no playable tracks');
  const label = `${entity.type || link.kind} “${entity.name || entity.title || link.id}”`;
  const capped = items.length >= 100 ? ' (Spotify pages cap out around 100 — split long playlists)' : '';
  console.log(`Read ${tracks.length} track(s) from ${label}${capped}`);
  return {
    tracks,
    // The name and id travel with the files, so the phone can rebuild the
    // playlist instead of showing one undifferentiated library.
    playlist: {
      name: String(entity.name || entity.title || link.id),
      source: `spotify:${entity.type || link.kind}:${link.id}`,
    },
  };
}

function loadTracks() {
  if (!fs.existsSync(CSV_PATH)) throw new Error(`CSV not found: ${CSV_PATH}`);
  const rows = parseCsv(fs.readFileSync(CSV_PATH, 'utf8'));
  return rows.map((r) => ({
    uri: r['Track URI'] || '',
    title: r['Track Name'] || '',
    artists: (r['Artist Name(s)'] || '').split(',').map((a) => a.trim()).filter(Boolean),
    album: r['Album Name'] || '',
    cover: r['Album Image URL'] || '',
    releaseDate: r['Album Release Date'] || '',
    trackNo: r['Track Number'] || '',
    durationMs: Number(r['Track Duration (ms)'] || 0),
  })).filter((t) => t.title);
}

// ---------------------------------------------------------------- matching

const fold = (s) => s
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
  .replace(/\b(feat|ft|featuring|remaster(ed)?|official|video|lyrics?|audio|song)\b/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

function similarity(a, b) {
  const x = fold(a);
  const y = fold(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const aWords = new Set(x.split(' ').filter(Boolean));
  const bWords = new Set(y.split(' ').filter(Boolean));
  let shared = 0;
  for (const w of aWords) if (bWords.has(w)) shared++;
  return shared / Math.max(aWords.size, bWords.size);
}

/** Best search queries first: precise, then looser fallbacks. */
function queriesFor(track) {
  const main = track.artists[0] || '';
  const qs = [
    `${main} ${track.title}`,
    `${track.title} ${main} audio`,
    `${track.title} ${track.album ? track.album + ' ' : ''}${main}`,
    track.title,
  ];
  return [...new Set(qs.map((q) => q.replace(/\s+/g, ' ').trim()).filter(Boolean))];
}

function search(query) {
  const res = yt([
    `ytsearch6:${query}`,
    '--flat-playlist',
    '--no-warnings',
    '--socket-timeout', '20',
    '--print', '%(id)s\t%(duration)s\t%(title)s\t%(channel)s',
  ], 90000);
  if (!res.ok) return [];
  return res.out.split('\n').filter(Boolean).map((line) => {
    const [id, duration, title, channel] = line.split('\t');
    return {
      id: id?.trim(),
      seconds: Number(duration) || 0,
      title: title || '',
      channel: channel || '',
    };
  }).filter((c) => c.id && c.id.length === 11);
}

function scoreCandidate(c, track) {
  const want = track.durationMs / 1000;
  const diff = want > 0 && c.seconds > 0 ? Math.abs(c.seconds - want) : null;
  let score = similarity(c.title, `${track.artists[0] || ''} ${track.title}`) * 60;
  if (diff !== null) score += Math.max(0, 40 - diff * 2);
  const ch = c.channel.toLowerCase();
  if (/topic|official|vevo/.test(ch)) score += 8;
  if (track.artists.some((a) => ch.includes(fold(a)))) score += 8;
  // Penalise altered versions (slowed, 8d, cover, karaoke...) unless the
  // Spotify title asks for exactly that.
  const modifiers = /\b(8d|slowed|reverb|sped up|nightcore|cover|remix|karaoke|instrumental|live)\b/i;
  const wanted = (c.title.match(modifiers) || []).every((m) =>
    track.title.toLowerCase().includes(m.toLowerCase()),
  );
  if (modifiers.test(c.title) && !wanted) score -= 25;
  return { score, diff };
}

function findBest(track) {
  for (const query of queriesFor(track)) {
    const candidates = search(query);
    if (!candidates.length) continue;

    const ranked = candidates
      .map((c) => ({ ...c, ...scoreCandidate(c, track) }))
      .sort((a, b) => b.score - a.score);

    const good = ranked.find((c) => (c.diff === null || c.diff <= MAX_DURATION_DIFF) && c.score >= 45);
    if (good) return { pick: good, review: false };
    if (ranked[0] && ranked[0].score >= 35) return { pick: ranked[0], review: true };
  }
  return null;
}

// ---------------------------------------------------------------- download

const sanitize = (s) => s
  .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
  .replace(/\s+/g, ' ')
  .replace(/^[.\s]+|[.\s]+$/g, '')
  .slice(0, 120)
  .trim();

function fileNameFor(track) {
  const artist = sanitize(track.artists.join(', ') || 'Unknown Artist');
  const base = `${artist} - ${sanitize(track.title)}`;
  return `${base}.mp3`;
}

async function fetchCover(url, dest) {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1000) return null;
    fs.writeFileSync(dest, buf);
    return dest;
  } catch {
    return null;
  }
}

function encodeTrack(track, source, coverFile, target) {
  const meta = [
    '-metadata', `title=${track.title}`,
    '-metadata', `artist=${track.artists.join(', ')}`,
  ];
  if (track.album) meta.push('-metadata', `album=${track.album}`);
  if (track.trackNo) meta.push('-metadata', `track=${track.trackNo}`);
  if (track.releaseDate) meta.push('-metadata', `date=${track.releaseDate.slice(0, 4)}`);

  const input = ['-y', '-i', source];
  const maps = ['-map', '0:a'];
  if (coverFile) {
    input.push('-i', coverFile);
    maps.push('-map', '1:v', '-c:v', 'copy', '-disposition:v', 'attached_pic');
  }

  const res = spawnSync(FFMPEG, [
    ...input, ...maps,
    '-c:a', 'libmp3lame', '-q:a', '2',
    '-id3v2_version', '3',
    ...meta,
    ...(coverFile ? ['-metadata:s:v', 'title=Album cover', '-metadata:s:v', 'comment=Cover (front)'] : []),
    '-write_id3v1', '1',
    target,
  ], { encoding: 'utf8', timeout: 180000 });

  return res.status === 0 && fs.existsSync(target) && fs.statSync(target).size > 20000;
}

// ---------------------------------------------------------------- main

const MANIFEST_PATH = path.join(OUT_DIR, 'manifest.json');
const WORK_DIR = path.join(OUT_DIR, '.work');

function loadManifest() {
  try {
    return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch {
    return { tracks: {} };
  }
}

function saveManifest(manifest) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function processTrack(track, manifest, index, total) {
  const key = keyFor(track);
  const existing = manifest.tracks[key];
  const tag = `[${index}/${total}]`;

  const forceReview = RETRY_REVIEW && existing?.review;
  if (existing?.status === 'done' && existing.file && fs.existsSync(path.join(OUT_DIR, existing.file)) && !forceReview) {
    console.log(`${tag} skip  ${track.title}`);
    return 'skipped';
  }

  const best = findBest(track);
  if (!best) {
    manifest.tracks[key] = { ...existing, status: 'not-found', title: track.title, artists: track.artists };
    saveManifest(manifest);
    console.log(`${tag} MISS  ${track.artists[0] || '?'} - ${track.title}  (no usable result)`);
    return 'not-found';
  }

  const { pick, review } = best;
  const url = `https://www.youtube.com/watch?v=${pick.id}`;
  fs.mkdirSync(WORK_DIR, { recursive: true });

  const dl = yt([
    '-f', 'bestaudio/best',
    '--no-playlist',
    '--no-warnings',
    '--no-progress',
    '--socket-timeout', '30',
    '--retries', '3',
    '-o', path.join(WORK_DIR, '%(id)s.%(ext)s'),
    url,
  ], 600000);

  if (!dl.ok) {
    manifest.tracks[key] = { ...existing, status: 'failed', title: track.title, artists: track.artists, videoId: pick.id };
    saveManifest(manifest);
    console.log(`${tag} FAIL  ${track.title}  ${dl.err.split('\n').filter(Boolean).slice(-1)[0] || ''}`);
    return 'failed';
  }

  const source = fs.readdirSync(WORK_DIR).find((f) => f.startsWith(pick.id));
  if (!source) {
    manifest.tracks[key] = { ...existing, status: 'failed', title: track.title, artists: track.artists, videoId: pick.id };
    saveManifest(manifest);
    console.log(`${tag} FAIL  ${track.title}  (no output file)`);
    return 'failed';
  }

  const coverFile = await fetchCover(track.cover, path.join(WORK_DIR, `${pick.id}.jpg`));
  let targetName = fileNameFor(track);
  // Two different tracks can collapse to the same "Artist - Title" file name;
  // never let the second one overwrite the first.
  if (fs.existsSync(path.join(OUT_DIR, targetName)) && manifest.tracks[key]?.file !== targetName) {
    const stray = manifest.tracks[key]?.file;
    const alreadyOurs = stray && stray === targetName;
    if (!alreadyOurs) {
      const stem = targetName.replace(/\.mp3$/, '');
      let n = 2;
      while (fs.existsSync(path.join(OUT_DIR, `${stem} (${n}).mp3`))) n++;
      targetName = `${stem} (${n}).mp3`;
    }
  }
  const target = path.join(OUT_DIR, targetName);
  const ok = encodeTrack(track, path.join(WORK_DIR, source), coverFile, target);

  fs.rmSync(path.join(WORK_DIR, source), { force: true });
  if (coverFile) fs.rmSync(coverFile, { force: true });

  if (!ok) {
    manifest.tracks[key] = { ...existing, status: 'failed', title: track.title, artists: track.artists, videoId: pick.id };
    saveManifest(manifest);
    console.log(`${tag} FAIL  ${track.title}  (encode)`);
    return 'failed';
  }

  manifest.tracks[key] = {
    status: 'done',
    file: targetName,
    title: track.title,
    artists: track.artists,
    album: track.album,
    durationMs: track.durationMs,
    videoId: pick.id,
    matchTitle: pick.title,
    channel: pick.channel,
    durationDiff: pick.diff,
    review,
    savedAt: new Date().toISOString(),
  };
  saveManifest(manifest);
  console.log(`${tag} ${review ? 'ok?  ' : 'ok   '}${track.artists[0] || '?'} - ${track.title}${review ? `  (diff ${pick.diff}s)` : ''}`);
  return 'done';
}

/** Manifest key for a track, shared by the downloader and the report. */
const keyFor = (track) => track.uri || `${track.artists.join(',')}|${track.title}`;

/**
 * Writes <out>/library.json: which files belong to which playlist, in order.
 * tools/serve-library.mjs hands this to the phone, which is what keeps playlists
 * separate instead of merging every import into one list. One entry per
 * playlist, replaced when the same playlist is fetched again.
 */
function savePlaylistIndex(playlist, tracks, manifest) {
  const indexPath = path.join(OUT_DIR, 'library.json');
  let index = null;
  try {
    index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  } catch {
    // first playlist in this folder
  }

  const files = tracks
    .map((track) => manifest.tracks[keyFor(track)])
    .filter((entry) => entry?.status === 'done' && entry.file && fs.existsSync(path.join(OUT_DIR, entry.file)))
    .map((entry) => entry.file);

  const playlists = (index?.playlists || []).filter((entry) => entry.source !== playlist.source);
  playlists.push({ name: playlist.name, source: playlist.source, tracks: [...new Set(files)] });
  fs.writeFileSync(indexPath, JSON.stringify({ version: 1, playlists }, null, 2));
  console.log(`Index: “${playlist.name}” with ${files.length} song(s) in ${path.basename(indexPath)}`);
}

async function main() {
  const loaded = PLAYLIST
    ? await loadSpotifyTracks(PLAYLIST)
    : { tracks: loadTracks(), playlist: { name: 'Liked Songs', source: 'csv:liked' } };
  const tracks = loaded.tracks;
  const manifest = loadManifest();
  fs.mkdirSync(OUT_DIR, { recursive: true });

  if (ONLY_REPORT) {
    const missing = tracks.filter((t) => {
      const e = manifest.tracks[keyFor(t)];
      return !e || e.status !== 'done' || !fs.existsSync(path.join(OUT_DIR, e.file));
    });
    const review = Object.values(manifest.tracks).filter((t) => t.status === 'done' && t.review);
    console.log(`Tracks:          ${tracks.length}`);
    console.log(`Downloaded:      ${tracks.length - missing.length}`);
    console.log(`Missing:         ${missing.length}`);
    console.log(`Needs a listen:  ${review.length}`);
    for (const t of missing.slice(0, 40)) console.log(`  missing  ${t.artists[0] || '?'} - ${t.title}`);
    for (const t of review.slice(0, 40)) console.log(`  check    ${t.artists[0] || '?'} - ${t.title}  ->  ${t.matchTitle}`);
    return;
  }

  const filtered = ONLY
    ? tracks.filter((t) =>
        `${t.title} ${t.artists.join(' ')}`.toLowerCase().includes(ONLY))
    : tracks;
  const queue = (LIMIT ? filtered.slice(0, LIMIT) : filtered);
  const counts = { done: 0, skipped: 0, failed: 0, 'not-found': 0 };
  const started = Date.now();

  console.log(`Fetching ${queue.length} track(s) -> ${OUT_DIR}\n`);

  let cursor = 0;
  const workers = Array.from({ length: CONCURRENCY }, async () => {
    while (cursor < queue.length) {
      const i = cursor++;
      const track = queue[i];
      try {
        const result = await processTrack(track, manifest, i + 1, queue.length);
        counts[result] = (counts[result] || 0) + 1;
      } catch (err) {
        counts.failed++;
        console.log(`[${i + 1}/${queue.length}] FAIL  ${track.title}  ${err.message}`);
      }
      await sleep(1200); // be polite: avoids YouTube rate limiting
    }
  });
  await Promise.all(workers);

  fs.rmSync(WORK_DIR, { recursive: true, force: true });
  savePlaylistIndex(loaded.playlist, tracks, manifest);

  const mins = ((Date.now() - started) / 60000).toFixed(1);
  console.log(`\nDone in ${mins} min — ok: ${counts.done}, skipped: ${counts.skipped}, failed: ${counts.failed}, not found: ${counts['not-found']}`);
  console.log(`Files in ${OUT_DIR}; re-run the same command to retry anything missing.`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
