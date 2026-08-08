/**
 * Minimal base64 encode/decode. Hermes ships `atob`/`btoa`, but this avoids
 * any dependency on that and is identical either way. Used for reading audio
 * files for tag parsing and for writing embedded album art to disk.
 */
const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const B64_LOOKUP: Record<number, number> = {};
for (let i = 0; i < B64_CHARS.length; i++) {
  B64_LOOKUP[B64_CHARS.charCodeAt(i)] = i;
}

export function base64ToBytes(b64: string): Uint8Array {
  let s = b64.replace(/\s+/g, '');
  const len = s.length;
  if (len % 4 === 1) return new Uint8Array(0);
  const pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((len >> 2) * 3 - pad);
  let o = 0;
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < len; i++) {
    const v = B64_LOOKUP[s.charCodeAt(i)];
    if (v === undefined) continue;
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      if (o < out.length) out[o++] = (buffer >> bits) & 0xff;
    }
  }
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    out += B64_CHARS[b0 >> 2];
    out += B64_CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    out += B64_CHARS[((b1 & 15) << 2) | (b2 >> 6)];
    out += B64_CHARS[b2 & 63];
  }
  const rem = bytes.length - i;
  if (rem === 1) {
    const b0 = bytes[i];
    out += B64_CHARS[b0 >> 2];
    out += B64_CHARS[(b0 & 3) << 4];
    out += '==';
  } else if (rem === 2) {
    const b0 = bytes[i];
    const b1 = bytes[i + 1];
    out += B64_CHARS[b0 >> 2];
    out += B64_CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    out += B64_CHARS[(b1 & 15) << 2];
    out += '=';
  }
  return out;
}
