/**
 * Progress tracker for the import pipeline.
 *
 * Collects stats and periodically fires an onProgress callback so the UI stays
 * in sync without excessive re-renders.
 */

import { PipelineProgress, PipelineStage } from './types';

export interface ProgressOptions {
  onProgress: (progress: PipelineProgress) => void;
}

export class ProgressTracker {
  private stage: PipelineStage = 'idle';
  private total = 0;
  private completed = 0;
  private failed = 0;
  private skipped = 0;
  private currentSong = '';
  private startTime = 0;
  private onProgress: (progress: PipelineProgress) => void;

  constructor(opts: ProgressOptions) {
    this.onProgress = opts.onProgress;
  }

  /** Begin timing and set initial stage */
  start(total: number): void {
    this.startTime = Date.now();
    this.total = total;
    this.completed = 0;
    this.failed = 0;
    this.skipped = 0;
    this.currentSong = '';
    this.emit();
  }

  setStage(stage: PipelineStage): void {
    this.stage = stage;
    this.emit();
  }

  setTotal(total: number): void {
    this.total = total;
    this.emit();
  }

  incrementCompleted(): void {
    this.completed++;
    this.emit();
  }

  incrementFailed(): void {
    this.failed++;
    this.emit();
  }

  setSkipped(count: number): void {
    this.skipped = count;
    this.emit();
  }

  setCurrentSong(artist: string, title: string): void {
    this.currentSong = artist ? `${artist} - ${title}` : title;
    this.emit();
  }

  get elapsed(): number {
    if (!this.startTime) return 0;
    return Date.now() - this.startTime;
  }

  snapshot(): PipelineProgress {
    return {
      stage: this.stage,
      total: this.total,
      completed: this.completed,
      failed: this.failed,
      skipped: this.skipped,
      currentSong: this.currentSong,
      elapsed: this.elapsed,
    };
  }

  private emit(): void {
    this.onProgress(this.snapshot());
  }
}
