/**
 * Simple rate limiter that introduces a configurable delay between batches.
 *
 * Also increases delay temporarily when errors are encountered (back-pressure).
 */

export class RateLimiter {
  private baseDelayMs: number;
  private currentDelayMs: number;
  private lastTick: number;

  constructor(baseDelayMs: number = 400) {
    this.baseDelayMs = baseDelayMs;
    this.currentDelayMs = baseDelayMs;
    this.lastTick = 0;
  }

  /**
   * Wait the required delay since the last call.
   * Call this _between_ each batch.
   */
  async wait(): Promise<void> {
    const elapsed = Date.now() - this.lastTick;
    const remaining = this.currentDelayMs - elapsed;
    if (remaining > 0) {
      await new Promise(r => setTimeout(r, remaining));
    }
    this.lastTick = Date.now();
  }

  /**
   * Signal that an error occurred — temporarily increases the delay
   * to apply back-pressure on the source (e.g. API rate limits).
   */
  onError(): void {
    this.currentDelayMs = Math.min(this.currentDelayMs * 2, 5000);
    console.log(`[import] Back-pressure: delay increased to ${this.currentDelayMs}ms`);
  }

  /**
   * Signal that things are running smoothly — gradually reduces delay
   * back toward the base.
   */
  onSuccess(): void {
    this.currentDelayMs = Math.max(this.baseDelayMs, this.currentDelayMs * 0.9);
  }

  /** Reset delay to base value */
  reset(): void {
    this.currentDelayMs = this.baseDelayMs;
  }

  get currentDelay(): number {
    return this.currentDelayMs;
  }
}
