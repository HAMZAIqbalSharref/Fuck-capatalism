import type { Song } from '../types';

/** Split a raw query into lowercase terms, so "kanye  stronger" matches too. */
export function queryTerms(query: string): string[] {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

/** Every term must appear somewhere in title, artist or album. */
export function filterSongs(songs: Song[], terms: string[]): Song[] {
  if (terms.length === 0) return [];
  return songs.filter((song) => {
    const haystack = `${song.title} ${song.artist} ${song.album}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
