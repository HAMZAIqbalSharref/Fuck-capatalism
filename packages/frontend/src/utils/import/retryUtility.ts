/**
 * Exponential-backoff retry wrapper with jitter.
 *
 * Retries on:
 *   - HTTP 429 (Too Many Requests)
 *   - HTTP 5xx (Server Errors)
 *   - Network errors (ECONNRESET, ETIMEDOUT, etc.)
 *   - Transient failures (null/empty results for retryable reasons)
 *
 * Does NOT retry on 4xx errors other than 429.
 */

import { logger } from '../logger';

const log = logger.child('Retry');

interface RetryOptions {
  /** Maximum number of retry attempts (default 3) */
  maxRetries?: number;
  /** Base delay in ms — doubled each attempt (default 1000) */
  baseDelayMs?: number;
  /** Called before each retry with attempt number and the error */
  onRetry?: (attempt: number, error: unknown) => void;
  /** Called when all retries are exhausted */
  onGiveUp?: (error: unknown) => void;
}

export const DEFAULT_RETRY_OPTS: Required<RetryOptions> = {
  maxRetries: 3,
  baseDelayMs: 1000,
  onRetry: () => {},
  onGiveUp: () => {},
};

function isRetryable(err: unknown): boolean {
  if (err && typeof err === 'object' && 'response' in err) {
    const axiosErr = err as { response?: { status?: number }; code?: string };
    const status = axiosErr.response?.status;
    if (status === 429) return true;
    if (status && status >= 500 && status < 600) return true;
    return false;
  }
  // Network-level errors (no response received)
  if (err && typeof err === 'object' && 'code' in err) {
    const code = (err as { code?: string }).code;
    if (code === 'ECONNRESET' || code === 'ETIMEDOUT' || code === 'ECONNABORTED') {
      return true;
    }
  }
  return false;
}

/**
 * Check if the error represents a transient failure — something that might
 * succeed on a retry even though it wasn't a conventional network error.
 */
export function isTransientFailure(err: unknown): boolean {
  if (isRetryable(err)) return true;
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    // Treat some server-side refusal messages as transient
    if (msg.includes('too many requests')) return true;
    if (msg.includes('rate limit')) return true;
    if (msg.includes('quota')) return true;
    if (msg.includes('timeout')) return true;
    if (msg.includes('try again')) return true;
    if (msg.includes('service unavailable')) return true;
    if (msg.includes('temporarily')) return true;
    // "not found" is NOT transient — don't retry
    if (msg.includes('not found')) return false;
  }
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}

/**
 * Add jitter (±25%) to a delay value so retries don't synchronise across
 * parallel workers hitting the same rate limit.
 */
function jitter(delay: number): number {
  const range = delay * 0.25; // ±25%
  return Math.round(delay + (Math.random() * range * 2 - range));
}

/**
 * Wraps an async function with exponential backoff retry logic.
 *
 * Uses jittered delays to avoid thundering-herd problems.
 *
 * @param fn - The function to retry (must return a Promise)
 * @param label - Human-readable label for log messages
 * @param opts - Retry configuration
 * @returns The result of `fn`
 * @throws The last error if all retries are exhausted
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  label: string,
  opts: RetryOptions = {}
): Promise<T> {
  const { maxRetries, baseDelayMs, onRetry, onGiveUp } = { ...DEFAULT_RETRY_OPTS, ...opts };

  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;

      if (attempt < maxRetries && isRetryable(err)) {
        const rawDelay = baseDelayMs * Math.pow(2, attempt);
        const delay = jitter(rawDelay);
        log.warn(
          `${label}: attempt ${attempt + 1}/${maxRetries + 1} failed, ` +
          `retrying in ${delay}ms`,
          { status: (err as any)?.response?.status || (err as any)?.code || '' }
        );
        onRetry(attempt + 1, err);
        await sleep(delay);
      } else if (attempt >= maxRetries) {
        log.warn(`${label}: all ${maxRetries + 1} attempts exhausted`);
        onGiveUp(err);
      } else {
        // Non-retryable error — throw immediately
        throw err;
      }
    }
  }

  throw lastError;
}
