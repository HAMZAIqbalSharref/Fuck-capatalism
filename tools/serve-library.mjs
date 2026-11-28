#!/usr/bin/env node
/**
 * Serves a downloaded library over the local Wi-Fi so the phone can pull it
 * without a USB cable, a cloud drive or a file manager.
 *
 *   node tools/serve-library.mjs                       # serve ./downloads
 *   node tools/serve-library.mjs --dir "liked songs"   # serve another folder
 *   node tools/serve-library.mjs --port 8090
 *
 * Then on the phone: Import → From computer → type the address this prints.
 *
 * Plain HTTP on the LAN, no accounts, no uploads: the phone asks, this answers.
 * Nothing leaves your network and nothing is stored anywhere but on both
 * devices.
 */

import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const argv = process.argv.slice(2);
function arg(name, fallback) {
  const hit = argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  if (hit.includes('=')) return hit.slice(hit.indexOf('=') + 1);
  const next = argv[argv.indexOf(hit) + 1];
  return next && !next.startsWith('--') ? next : true;
}

const DIR = path.resolve(ROOT, String(arg('dir', 'downloads')));
const PORT = Number(arg('port', 8080)) || 8080;
const AUDIO = /\.(mp3|m4a|aac|flac|wav|ogg|opus|wma)$/i;
const MIME = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.wma': 'audio/x-ms-wma',
};

/** Every audio file under DIR, as paths relative to it. */
function listAudio(dir = DIR, depth = 0, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (depth < 4) listAudio(full, depth + 1, out);
    } else if (AUDIO.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const relative = (full) => path.relative(DIR, full).split(path.sep).join('/');

/**
 * Playlists recorded by fetch-tracks.mjs in <DIR>/library.json, with any file
 * that has since been deleted dropped out. Without that index (a hand-made
 * folder) the phone simply gets the flat library, as before.
 */
function playlists() {
  let index;
  try {
    index = JSON.parse(fs.readFileSync(path.join(DIR, 'library.json'), 'utf8'));
  } catch {
    return [];
  }
  return (index.playlists || [])
    .map((entry) => ({
      name: String(entry.name || 'Playlist'),
      source: String(entry.source || ''),
      tracks: (entry.tracks || [])
        .filter((file) => fs.existsSync(path.join(DIR, file)))
        .map((file) => String(file).split(path.sep).join('/')),
    }))
    .filter((entry) => entry.tracks.length > 0);
}

function manifest() {
  const songs = listAudio().map((full) => {
    let size = 0;
    try {
      size = fs.statSync(full).size;
    } catch {
      // vanished mid-scan — skip it
    }
    return { file: relative(full), size };
  });
  return {
    version: 1,
    folder: path.basename(DIR),
    count: songs.length,
    totalBytes: songs.reduce((sum, s) => sum + s.size, 0),
    songs,
    playlists: playlists(),
  };
}

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (url.pathname === '/manifest.json') {
    return send(res, 200, JSON.stringify(manifest()));
  }

  if (url.pathname === '/file') {
    const name = url.searchParams.get('name') || '';
    const full = path.resolve(DIR, name);
    // Never serve anything outside the chosen folder.
    if (!full.startsWith(DIR + path.sep) || !AUDIO.test(full)) {
      return send(res, 403, JSON.stringify({ error: 'not allowed' }));
    }
    let stat;
    try {
      stat = fs.statSync(full);
    } catch {
      return send(res, 404, JSON.stringify({ error: 'missing' }));
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream',
      'Content-Length': String(stat.size),
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(full).on('error', () => res.end()).pipe(res);
    return;
  }

  const m = manifest();
  send(
    res,
    200,
    `<!doctype html><meta charset="utf-8"><title>library</title>
<body style="background:#000;color:#eee;font:14px system-ui;padding:32px;max-width:40em">
<h1 style="font-size:16px;letter-spacing:.1em">FUCK CAPITALISM · library server</h1>
<p>${m.count} songs, ${(m.totalBytes / 1048576).toFixed(1)} MB, from <code>${m.folder}</code></p>
<p>Open the app → <b>Import</b> → <b>From computer</b>, and type the address printed in the
terminal. Both devices must be on the same Wi-Fi.</p>
<p style="opacity:.6">manifest: <a style="color:#9cf" href="/manifest.json">/manifest.json</a></p>`,
    'text/html; charset=utf-8',
  );
});

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) out.push(net.address);
    }
  }
  return out;
}

if (!fs.existsSync(DIR)) {
  console.error(`No such folder: ${DIR}`);
  console.error('Download some songs first (tools/fetch-tracks.mjs) or pass --dir.');
  process.exit(1);
}

server.listen(PORT, '0.0.0.0', () => {
  const count = listAudio().length;
  console.log(`Serving ${count} song(s) from ${DIR}\n`);
  const addresses = lanAddresses();
  if (addresses.length === 0) {
    console.log(`No network address found — is Wi-Fi on? (localhost:${PORT})`);
  }
  for (const ip of addresses) console.log(`  In the app, type:  ${ip}:${PORT}`);
  console.log('\nPhone and computer must be on the same Wi-Fi. Ctrl+C to stop.');
});
