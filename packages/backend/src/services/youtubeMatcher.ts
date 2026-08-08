/**
 * YouTube fuzzy-matching engine.
 *
 * Strategy:
 *   1. Generate multiple query variations and search YouTube (cached)
 *   2. Merge + deduplicate results across queries
 *   3. Normalize strings (lowercase, strip filler words, punctuation, brackets)
 *   4. Score each candidate on title + artist similarity
 *   5. Pick the best result that exceeds a confidence threshold
 *
 * This maximizes successful matches without introducing incorrect ones.
 */

import { searchYouTube } from './youtubeSearch';
import { YoutubeSearchResult } from '../types';
import logger from '../utils/logger';

// ── Normalisation ──────────────────────────────────────────────────────────

/** Words stripped from titles before scoring — they add noise, not signal. */
const FILLER = new Set([
  'official', 'audio', 'lyrics', 'lyric', 'hd', '4k', 'visualizer', 'topic',
  'vevo', 'remastered', 'remaster', 'explicit', 'video', 'music',
  'full', 'song', 'version', 'album', 'track', 'feat', 'ft',
  'vevo', 'hq', 'new', 'single', 'mix', 'extended', 'edit', 'radio',
]);

function normalize(raw: string): string {
  return raw
    .toLowerCase()
    // Remove content inside parentheses, brackets, and the brackets themselves
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    // Replace all punctuation with spaces
    .replace(/[^\w\s']/g, ' ')
    // Collapse whitespace
    .replace(/\s+/g, ' ')
    .trim();
}

/** Extract significant tokens (remove filler words, short words). */
function significantTokens(raw: string): string[] {
  return normalize(raw)
    .split(' ')
    .filter(t => t.length > 1 && !FILLER.has(t));
}

// ── Query generation ───────────────────────────────────────────────────────

interface SearchQuery {
  q: string;
  /** Priority: lower = tried first */
  priority: number;
}

function generateQueries(artist: string, title: string): SearchQuery[] {
  const queries: SearchQuery[] = [];
  let p = 0;

  // 1. Artist + Title (most specific)
  queries.push({ q: `${artist} - ${title}`, priority: p++ });
  queries.push({ q: `${artist} ${title} official audio`, priority: p++ });

  // 2. Title only (broader — catches renamed/mislabelled videos)
  queries.push({ q: title, priority: p++ });

  // 3. Title + Artist (reverse order — some uploads put title first)
  queries.push({ q: `${title} ${artist}`, priority: p++ });

  // 4. Artist + Title + Topic (catches auto-generated Topic videos)
  queries.push({ q: `${artist} - ${title} topic`, priority: p++ });

  // 5. Artist + Title + lyric (catch lyric videos when audio wasn't found)
  queries.push({ q: `${artist} - ${title} lyric`, priority: p++ });

  return queries;
}

// ── Scoring ────────────────────────────────────────────────────────────────

interface ScoredCandidate {
  videoId: string;
  videoTitle: string;
  channelTitle: string;
  score: number;
  /** Human-readable breakdown */
  details: {
    titleScore: number;
    artistScore: number;
    exactTitleBonus: number;
    channelBonus: number;
  };
}

/**
 * Score how well a YouTube result matches the target song.
 * Returns a value in [0, 1] where >0.4 is a reasonable match.
 */
function scoreCandidate(
  artist: string,
  title: string,
  candidate: YoutubeSearchResult
): ScoredCandidate {
  const nArtist = normalize(artist);
  const nTitle = normalize(title);
  const nVideo = normalize(candidate.title);
  const nChannel = normalize(candidate.channelTitle);

  // Significant tokens (filler words removed)
  const titleTokens = significantTokens(title);
  const artistTokens = significantTokens(artist);
  const videoTokens = significantTokens(candidate.title);

  // ── Title score: fraction of title tokens present in video title ──
  let titleHits = 0;
  for (const t of titleTokens) {
    // A token counts as present if it appears as a substring in any video token
    const found = videoTokens.some(vt => vt.includes(t) || t.includes(vt));
    if (found) titleHits++;
  }
  const titleScore = titleTokens.length > 0 ? titleHits / titleTokens.length : 0;

  // ── Artist score: artist presence in video title OR channel name ──
  const videoAll = nVideo.split(' ').filter(t => t.length > 1);
  const channelAll = nChannel.split(' ').filter(t => t.length > 1);

  let artistInTitle = 0;
  let artistInChannel = 0;
  for (const a of artistTokens) {
    if (videoAll.some(v => v.includes(a) || a.includes(v))) artistInTitle++;
    if (channelAll.some(c => c.includes(a) || a.includes(c))) artistInChannel++;
  }
  const artistScore =
    artistTokens.length > 0
      ? Math.max(artistInTitle, artistInChannel) / artistTokens.length
      : 0;

  // ── Bonuses ──
  const exactTitleBonus = nVideo.includes(nTitle) ? 0.12 : 0;

  // Channel bonus: artist name appears as a COMPLETE token in channel
  const channelBonus =
    artistTokens.length > 0 && artistTokens.some(a => channelAll.includes(a))
      ? 0.1
      : 0;

  // Penalty: if the video title contains obvious non-music indicators without the artist
  const hasCover = /\b(cover|karaoke|instrumental|remix|tribute|reaction|parody)\b/i.test(candidate.title);
  const coverPenalty =
    hasCover && artistInTitle / Math.max(artistTokens.length, 1) < 0.5 ? -0.15 : 0;

  // Composite score (weighted)
  const score = Math.max(
    0,
    Math.min(1, titleScore * 0.45 + artistScore * 0.35 + exactTitleBonus + channelBonus + coverPenalty)
  );

  return {
    videoId: candidate.videoId,
    videoTitle: candidate.title,
    channelTitle: candidate.channelTitle,
    score,
    details: {
      titleScore,
      artistScore,
      exactTitleBonus,
      channelBonus,
    },
  };
}

// ── Main resolver ──────────────────────────────────────────────────────────

const CONFIDENCE_THRESHOLD = 0.35;

export interface MatchResult {
  videoId: string;
  videoTitle: string;
  channelTitle: string;
  score: number;
  queryUsed: string;
  /** How many total candidates were considered across all queries */
  candidatesConsidered: number;
  /** Detailed log lines for debugging */
  log: string[];
}

/**
 * Find the best YouTube match for a given artist + title.
 *
 * Tries multiple query variations, scores each result, and returns the
 * highest-scoring candidate that exceeds the confidence threshold.
 *
 * @returns The best match, or `null` if nothing exceeds the threshold.
 * @param title     Song title
 * @param maxResults Max results per query (default 10)
 */
export async function findBestMatch(
  artist: string,
  title: string,
  maxResults: number = 10
): Promise<MatchResult | null> {
  const log: string[] = [];
  const push = (msg: string) => {
    log.push(msg);
    logger.debug(msg);
  };

  push(`═══ Resolving: "${artist}" - "${title}" ═══`);

  const queries = generateQueries(artist, title);
  const seen = new Set<string>(); // dedup by videoId
  const allCandidates: { result: YoutubeSearchResult; query: string }[] = [];

  // Try queries in priority order. Stop early if we find a high-confidence match.
  let bestSoFar: ScoredCandidate | null = null;
  let bestQuery = '';

  for (const query of queries) {
    push(`Query: "${query.q}" (priority ${query.priority})`);

    let results: YoutubeSearchResult[];
    try {
      // Request up to 10 results
      // Note: searchYouTube's maxResults is hardcoded at 5. We need to modify it to accept maxResults param.
      // For now, we call the existing function. It returns up to 5 results.
      // We'll handle this by also calling with the raw title query to maximize coverage.
      results = await searchYouTube(query.q, maxResults);
    } catch (err: any) {
      push(`  ⚠ Search failed: ${err.message}`);
      continue;
    }

    if (results.length === 0) {
      push(`  ∅ No results`);
      continue;
    }

    push(`  Returned ${results.length} results:`);
    for (const r of results) {
      push(`    • ${r.title} (${r.channelTitle}) [${r.videoId}]`);
    }

    // Score each new result
    for (const result of results) {
      if (seen.has(result.videoId)) {
        push(`  ↺ Skipping duplicate: ${result.videoId}`);
        continue;
      }
      seen.add(result.videoId);
      allCandidates.push({ result, query: query.q });

      const scored = scoreCandidate(artist, title, result);
      push(
        `  Score ${scored.score.toFixed(3)} for "${result.title}" ` +
        `(title=${scored.details.titleScore.toFixed(2)}, ` +
        `artist=${scored.details.artistScore.toFixed(2)}, ` +
        `exact=${scored.details.exactTitleBonus.toFixed(2)}, ` +
        `channel=${scored.details.channelBonus.toFixed(2)})`
      );

      if (scored.score > (bestSoFar?.score ?? -1)) {
        bestSoFar = scored;
        bestQuery = query.q;
      }
    }

    // If we found a strong match in an early query, stop searching
    if (bestSoFar && bestSoFar.score >= 0.6) {
      push(`→ High-confidence match (${bestSoFar.score.toFixed(3)}), stopping early`);
      break;
    }
  }

  // ── Final decision ──────────────────────────────────────────────────
  if (!bestSoFar) {
    push(`✗ FAILED: No candidates found`);
    push(`═══════════════════════════════════════`);
    return {
      videoId: '',
      videoTitle: '',
      channelTitle: '',
      score: 0,
      queryUsed: '',
      candidatesConsidered: seen.size,
      log,
    };
  }

  const passed = bestSoFar.score >= CONFIDENCE_THRESHOLD;

  if (passed) {
    push(`✓ CHOSEN: "${bestSoFar.videoTitle}" (${bestSoFar.videoId})`);
    push(`  Score: ${bestSoFar.score.toFixed(3)} (threshold: ${CONFIDENCE_THRESHOLD})`);
    push(`  Query: "${bestQuery}"`);
    push(`  Channel: ${bestSoFar.channelTitle}`);
    push(`  Details: title=${bestSoFar.details.titleScore.toFixed(2)}, ` +
          `artist=${bestSoFar.details.artistScore.toFixed(2)}`);
  } else {
    push(`✗ FAILED: Best candidate "${bestSoFar.videoTitle}" ` +
          `scores ${bestSoFar.score.toFixed(3)} (threshold: ${CONFIDENCE_THRESHOLD})`);
    push(`  Query used: "${bestQuery}"`);
    push(`  Candidates considered: ${seen.size}`);
  }

  push(`═══════════════════════════════════════`);

  return {
    videoId: passed ? bestSoFar.videoId : '',
    videoTitle: bestSoFar.videoTitle,
    channelTitle: bestSoFar.channelTitle,
    score: bestSoFar.score,
    queryUsed: bestQuery,
    candidatesConsidered: seen.size,
    log,
  };
}
