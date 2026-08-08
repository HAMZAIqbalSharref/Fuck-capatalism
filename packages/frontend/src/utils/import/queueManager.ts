/**
 * Concurrent queue manager for the import pipeline.
 *
 * Processes items in waves: up to `concurrency` items run simultaneously.
 * Each item is processed through the provided handler independently so a
 * single failure never blocks the queue.
 *
 * Failed items are automatically retried within the queue (up to
 * `maxRetries` times) before being reported as permanent failures.
 * Between retries, items are shuffled to avoid deterministic rate-limit
 * patterns.
 */

import { RateLimiter } from './rateLimiter';
import { ProgressTracker } from './progressTracker';
import { PipelineConfig, PipelineCallbacks } from './types';
import { logger } from '../logger';
import { isTransientFailure } from './retryUtility';

const log = logger.child('QueueManager');

export interface QueueHandler<T, R> {
  (item: T, index: number): Promise<R>;
}

interface FailedItem<T> {
  item: T;
  error: unknown;
}

export class QueueManager {
  private config: PipelineConfig;
  private rateLimiter: RateLimiter;
  private tracker: ProgressTracker;
  private callbacks: PipelineCallbacks;

  constructor(
    config: PipelineConfig,
    tracker: ProgressTracker,
    callbacks: PipelineCallbacks
  ) {
    this.config = config;
    this.rateLimiter = new RateLimiter(config.batchDelayMs);
    this.tracker = tracker;
    this.callbacks = callbacks;
  }

  /**
   * Process all items through the handler with concurrency control
   * and automatic per-item retry.
   *
   * Items are processed in waves of size `concurrency`. Failed items
   * are retried up to `maxRetries` times with exponential backoff.
   * Between retry passes the remaining items are shuffled to avoid
   * deterministic ordering vs rate limits.
   *
   * @returns Arrays of successful and permanently-failed results
   */
  async process<T, R>(
    items: T[],
    handler: (item: T, index: number) => Promise<R>,
    /** Optional per-item label for logging */
    labelFn?: (item: T) => string
  ): Promise<{ successes: R[]; failures: FailedItem<T>[] }> {
    const successes: R[] = [];
    const failures: FailedItem<T>[] = [];
    const total = items.length;

    if (total === 0) return { successes, failures };

    const startTime = Date.now();
    const { concurrency, maxRetries } = this.config;

    log.info(
      `Queue started: ${total} items, concurrency=${concurrency}, ` +
      `maxRetries=${maxRetries}, batchDelay=${this.config.batchDelayMs}ms`
    );

    // Track retry counts per item (by index)
    const retryCount = new Map<number, number>();

    // ── Primary processing ───────────────────────────────────────────────
    // Each item gets one initial attempt, then failed items go through
    // up to `maxRetries` retry passes.
    let remaining = [...items.entries()]; // [originalIndex, item]

    for (let pass = 0; pass <= maxRetries; pass++) {
      if (remaining.length === 0) break;

      // Shuffle remaining items on retry passes to avoid rate-limit patterns
      if (pass > 0) {
        for (let i = remaining.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
        }
        log.info(`Retry pass ${pass}/${maxRetries}: ${remaining.length} items remaining`);
      }

      // Process in waves
      const nextRemaining: typeof remaining = [];
      const waveCount = Math.ceil(remaining.length / concurrency);

      for (let w = 0; w < remaining.length; w += concurrency) {
        const wave = remaining.slice(w, w + concurrency);
        const waveStart = Date.now();

        if (pass === 0) {
          this.callbacks.onLog(
            `Batch ${Math.floor(w / concurrency) + 1}: ` +
            `${wave.length} items (${w + 1}–${Math.min(w + wave.length, total)} of ${total})`
          );
        }

        const results = await Promise.allSettled(
          wave.map(([origIdx, item]) => {
            const label = labelFn ? labelFn(item) : `#${origIdx}`;
            this.tracker.setCurrentSong(
              typeof item === 'object' && item !== null && 'artist' in item
                ? String((item as any).artist)
                : '',
              typeof item === 'object' && item !== null && 'title' in item
                ? String((item as any).title)
                : label
            );
            return handler(item, origIdx);
          })
        );

        // Collect results
        for (let j = 0; j < results.length; j++) {
          const result = results[j];
          const [origIdx, item] = wave[j];
          if (result.status === 'fulfilled') {
            successes.push(result.value);
            // Tell rate limiter things are good
            this.rateLimiter.onSuccess();
          } else {
            const error = result.reason;
            // On pass 0 we don't know if it's transient yet
            if (pass < maxRetries && isTransientFailure(error)) {
              const currentRetries = retryCount.get(origIdx) || 0;
              retryCount.set(origIdx, currentRetries + 1);
              log.warn(
                `${labelFn ? labelFn(item) : `#${origIdx}`}: ` +
                `will retry (${currentRetries + 1}/${maxRetries})`
              );
              nextRemaining.push([origIdx, item]);
              this.rateLimiter.onError();
            } else {
              // Permanent failure — report it
              failures.push({ item, error });
              this.callbacks.onLog(
                `${labelFn ? labelFn(item) : `#${origIdx}`}: failed — ` +
                `${error instanceof Error ? error.message : String(error)}`
              );
            }
          }
        }

        // Rate limiting between waves
        if (w + concurrency < remaining.length) {
          await this.rateLimiter.wait();
        }
      }

      remaining = nextRemaining;

      // Between passes, apply a delay so we're not hammering APIs
      if (remaining.length > 0 && pass < maxRetries) {
        const delay = this.config.retryBaseDelayMs * Math.pow(2, pass);
        log.info(`Waiting ${delay}ms before retry pass ${pass + 2}/${maxRetries}...`);
        await new Promise(r => setTimeout(r, delay));
      }
    }

    const totalElapsed = Date.now() - startTime;
    log.info(
      `Queue finished: ${successes.length} OK, ${failures.length} failed ` +
      `(${totalElapsed}ms)`
    );
    this.callbacks.onLog(
      `Queue finished: ${successes.length} OK, ${failures.length} failed in ${totalElapsed}ms`
    );

    return { successes, failures };
  }
}
