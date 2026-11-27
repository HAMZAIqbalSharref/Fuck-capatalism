/**
 * Compact ID3v2.2 / v2.3 / v2.4 (+ ID3v1 fallback) parser.
 *
 * We deliberately don't use `jsmediatags`: its React Native entry pulls in
 * `react-native-fs` (a peer dep that isn't installed) and its browser dist
 * throws on RN, so there was no clean way to use it. This parser covers the
 * frames that matter for a downloaded-MP3 library — title, artist, album and
 * the embedded cover — across the tag versions real files actually carry.
 *
 * Input is the raw bytes of the whole file. Output is undefined when the file
 * has no recognizable tag (caller falls back to filename parsing).
 */

export interface Id3Artwork {
  mime: string;
  bytes: Uint8Array;
}

export interface Id3Tags {
  title?: string;
  artist?: string;
  album?: string;
  artwork?: Id3Artwork;
}

/** 'ID3' — the 4th byte of the header is the tag version, not part of the id. */
function hasId3Header(b: Uint8Array): boolean {
  return b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33;
}

function readUInt32BE(b: Uint8Array, o: number): number {
  return (((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0);
}

/** ID3 sizes are "syncsafe": only 7 bits per byte are used. */
function readSyncsafe(b: Uint8Array, o: number): number {
  return (
    ((b[o] & 0x7f) << 21) |
    ((b[o + 1] & 0x7f) << 14) |
    ((b[o + 2] & 0x7f) << 7) |
    (b[o + 3] & 0x7f)
  );
}

function latin1ToString(bytes: Uint8Array, start: number, end: number): string {
  let out = '';
  for (let i = start; i < end; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

function utf8ToString(bytes: Uint8Array, start: number, end: number): string {
  let out = '';
  let i = start;
  while (i < end) {
    const b0 = bytes[i];
    let cp: number;
    let extra: number;
    if (b0 < 0x80) {
      cp = b0;
      extra = 0;
    } else if ((b0 & 0xe0) === 0xc0) {
      cp = b0 & 0x1f;
      extra = 1;
    } else if ((b0 & 0xf0) === 0xe0) {
      cp = b0 & 0x0f;
      extra = 2;
    } else if ((b0 & 0xf8) === 0xf0) {
      cp = b0 & 0x07;
      extra = 3;
    } else {
      out += '?';
      i++;
      continue;
    }
    if (i + extra >= end) break;
    let valid = true;
    for (let j = 1; j <= extra; j++) {
      const bj = bytes[i + j];
      if ((bj & 0xc0) !== 0x80) {
        valid = false;
        break;
      }
      cp = (cp << 6) | (bj & 0x3f);
    }
    if (!valid) {
      out += '?';
      i++;
      continue;
    }
    out += String.fromCodePoint(cp);
    i += extra + 1;
  }
  return out;
}

/**
 * Decode UTF-16 (optionally with BOM detection). Encodings 1 (v2.3/v2.4) carry
 * a BOM; encoding 2 (v2.4) is UTF-16BE without BOM. Encoding 1 without a BOM
 * defaults to little-endian per the spec's common practice.
 */
function utf16ToString(bytes: Uint8Array, start: number, end: number, expectBom: boolean): string {
  let littleEndian = true;
  let i = start;
  if (expectBom && end - start >= 2) {
    if (bytes[start] === 0xfe && bytes[start + 1] === 0xff) {
      littleEndian = false;
      i = start + 2;
    } else if (bytes[start] === 0xff && bytes[start + 1] === 0xfe) {
      littleEndian = true;
      i = start + 2;
    }
  }
  let out = '';
  for (; i + 1 < end; i += 2) {
    let unit: number;
    if (littleEndian) unit = bytes[i] | (bytes[i + 1] << 8);
    else unit = (bytes[i] << 8) | bytes[i + 1];
    if (unit === 0) break; // null terminator
    // Surrogate pair
    if (unit >= 0xd800 && unit <= 0xdbff && i + 3 < end) {
      const unit2 = littleEndian
        ? bytes[i + 2] | (bytes[i + 3] << 8)
        : (bytes[i + 2] << 8) | bytes[i + 3];
      if (unit2 >= 0xdc00 && unit2 <= 0xdfff) {
        out += String.fromCodePoint(((unit - 0xd800) << 10) + (unit2 - 0xdc00) + 0x10000);
        i += 2;
        continue;
      }
    }
    out += String.fromCharCode(unit);
  }
  return out;
}

/**
 * Plenty of files label UTF-8 text as Latin-1, which shows up as mojibake
 * ("27hâ¹$ "). If those high bytes decode cleanly as UTF-8, trust that instead.
 */
function utf8IfValid(bytes: Uint8Array, start: number, end: number): string | null {
  let hasHighBit = false;
  for (let i = start; i < end; i++) {
    if (bytes[i] >= 0x80) {
      hasHighBit = true;
      break;
    }
  }
  if (!hasHighBit) return null;
  const text = utf8ToString(bytes, start, end);
  return text.includes('?') ? null : text;
}

function decodeText(bytes: Uint8Array, start: number, end: number, encoding: number, version: number): string {
  switch (encoding) {
    case 0:
      return utf8IfValid(bytes, start, end) ?? latin1ToString(bytes, start, end);
    case 1:
      return utf16ToString(bytes, start, end, true);
    case 2:
      return version === 4 ? utf16ToString(bytes, start, end, false) : latin1ToString(bytes, start, end);
    case 3:
      return version === 4 ? utf8ToString(bytes, start, end) : latin1ToString(bytes, start, end);
    default:
      return latin1ToString(bytes, start, end);
  }
}

/** Strip trailing NULs then surrounding whitespace (avoid a NUL regex literal). */
function trimNulls(s: string): string {
  let end = s.length;
  while (end > 0 && s.charCodeAt(end - 1) === 0) end--;
  return s.slice(0, end).trim();
}

/** Undo ID3 unsynchronisation: `0xFF 0x00` was written so the MPEG sync isn't
 * falsely flagged, so a literal 0x00 after 0xFF must be dropped. */
function deUnsynchronise(data: Uint8Array): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < data.length; i++) {
    out.push(data[i]);
    if (data[i] === 0xff && i + 1 < data.length && data[i + 1] === 0x00) i++;
  }
  return Uint8Array.from(out);
}

export function parseId3(bytes: Uint8Array): Id3Tags | undefined {
  if (bytes.length >= 10 && hasId3Header(bytes)) {
    const tags = parseId3v2(bytes);
    // An ID3v2 block can exist even when it carries nothing we use, in which
    // case the ID3v1 block at the end of the file may still have the basics.
    if (tags.title || tags.artist) return tags;
    const legacy = parseId3v1(bytes);
    return legacy ? { ...legacy, ...tags } : tags;
  }
  return parseId3v1(bytes);
}

function parseId3v1(bytes: Uint8Array): Id3Tags | undefined {
  // ID3v1 lives in the last 128 bytes.
  if (bytes.length >= 128) {
    const o = bytes.length - 128;
    if (latin1ToString(bytes, o, o + 3) === 'TAG') {
      const tags: Id3Tags = {};
      const title = trimNulls(latin1ToString(bytes, o + 3, o + 33));
      const artist = trimNulls(latin1ToString(bytes, o + 33, o + 63));
      const album = trimNulls(latin1ToString(bytes, o + 63, o + 93));
      if (title) tags.title = title;
      if (artist) tags.artist = artist;
      if (album) tags.album = album;
      return tags;
    }
  }
  return undefined;
}

function parseId3v2(bytes: Uint8Array): Id3Tags {
  const version = bytes[3];
  const flags = bytes[5];
  const size = readSyncsafe(bytes, 6);
  const tagEnd = Math.min(10 + size, bytes.length);

  const tags: Id3Tags = {};
  let offset = 10;

  // Extended header
  if (version >= 3 && (flags & 0x40)) {
    if (version === 4) {
      // v2.4: syncsafe size, includes the size field itself
      const extSize = readSyncsafe(bytes, offset);
      offset += 4 + (extSize - 4);
    } else {
      // v2.3: plain size, excludes the size field
      const extSize = readUInt32BE(bytes, offset);
      offset += 4 + extSize;
    }
  }

  const frameIdLen = version === 2 ? 3 : 4;
  const sizeLen = version === 2 ? 3 : 4;

  while (offset + frameIdLen + sizeLen <= tagEnd) {
    const id = latin1ToString(bytes, offset, offset + frameIdLen);
    if (!/^[A-Z0-9]{3,4}$/.test(id)) break; // padding / garbage

    let frameSize: number;
    if (version === 2) {
      frameSize = (bytes[offset + 3] << 16) | (bytes[offset + 4] << 8) | bytes[offset + 5];
    } else if (version === 4) {
      frameSize = readSyncsafe(bytes, offset + 4);
    } else {
      frameSize = readUInt32BE(bytes, offset + 4);
    }

    // v2.3/v2.4 frames carry 2 flag bytes between the header and data.
    const dataOffset = offset + frameIdLen + sizeLen + (version === 2 ? 0 : 2);
    if (frameSize <= 0) break;
    if (dataOffset + frameSize > tagEnd) break;

    let data = bytes.subarray(dataOffset, dataOffset + frameSize);
    if ((flags & 0x80) && version >= 3) data = deUnsynchronise(data);

    const isText =
      version === 2 ? /^(TT2|TP1|TAL)$/.test(id) : /^(TIT2|TPE1|TALB)$/.test(id);
    const isArt = version === 2 ? id === 'PIC' : id === 'APIC';

    if (isText && data.length >= 1) {
      const enc = data[0];
      const text = trimNulls(decodeText(data, 1, data.length, enc, version));
      if (version === 2) {
        if (id === 'TT2') tags.title = text;
        else if (id === 'TP1') tags.artist = text;
        else if (id === 'TAL') tags.album = text;
      } else {
        if (id === 'TIT2') tags.title = text;
        else if (id === 'TPE1') tags.artist = text;
        else if (id === 'TALB') tags.album = text;
      }
    } else if (isArt && data.length > 1) {
      const enc = data[0];
      let mimeEnd = 1;
      while (mimeEnd < data.length && data[mimeEnd] !== 0) mimeEnd++;
      const mime = latin1ToString(data, 1, mimeEnd);
      // picture type byte, then a null-terminated description whose terminator
      // is 1 or 2 bytes wide depending on encoding
      let descEnd = mimeEnd + 2; // skip mime terminator + picture type
      const nullWidth = enc === 1 || enc === 2 ? 2 : 1;
      while (descEnd < data.length) {
        if (data[descEnd] === 0 && (nullWidth === 1 || data[descEnd + 1] === 0)) {
          descEnd += nullWidth;
          break;
        }
        descEnd++;
      }
      const artStart = descEnd;
      if (artStart < data.length && mime) {
        tags.artwork = { mime, bytes: data.slice(artStart) };
      }
    }

    offset = dataOffset + frameSize;
  }

  return tags;
}
