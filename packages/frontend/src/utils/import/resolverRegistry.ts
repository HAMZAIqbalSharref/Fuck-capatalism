/**
 * Central registry for media resolvers (provider-agnostic).
 *
 * Resolvers are tried in registration order; the first registered resolver
 * is the preferred one (currently YouTube).
 *
 * Usage:
 *   const registry = new ResolverRegistry();
 *   registry.register(youtubeResolver);
 *   const src = await registry.resolvePreferred('Daft Punk', 'Get Lucky');
 */

import { ResolvedSource } from '../types';
import { MediaResolver } from './types';

export class ResolverRegistry {
  private resolvers: MediaResolver[] = [];

  /** Register a resolver. First registered = preferred. */
  register(resolver: MediaResolver): void {
    this.resolvers.push(resolver);
  }

  /** All registered resolvers. */
  getAll(): MediaResolver[] {
    return [...this.resolvers];
  }

  /** Get a resolver by name, or null. */
  get(name: string): MediaResolver | null {
    return this.resolvers.find(r => r.name === name) ?? null;
  }

  /** Try all resolvers in parallel and return every successful result. */
  async resolveAll(artist: string, title: string): Promise<ResolvedSource[]> {
    const results = await Promise.allSettled(
      this.resolvers.map(r => r.resolve(artist, title))
    );
    return results
      .filter(
        (r): r is PromiseFulfilledResult<ResolvedSource> =>
          r.status === 'fulfilled' && r.value !== null
      )
      .map(r => r.value);
  }

  /**
   * Try resolvers in registration order and return the first successful result.
   * This is the normal path — preferred resolver first, fallbacks after.
   */
  async resolvePreferred(artist: string, title: string): Promise<ResolvedSource | null> {
    for (const resolver of this.resolvers) {
      try {
        const result = await resolver.resolve(artist, title);
        if (result) return result;
      } catch {
        // resolver failed — try the next one
      }
    }
    return null;
  }

  /**
   * Get a stream URL from a specific resolver.
   */
  async getStreamUrl(provider: string, sourceId: string, refresh = false): Promise<string | null> {
    const resolver = this.get(provider);
    if (!resolver?.getStreamUrl) return null;
    try {
      return await resolver.getStreamUrl(sourceId, refresh);
    } catch {
      return null;
    }
  }
}
