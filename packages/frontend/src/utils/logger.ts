/**
 * Structured frontend logger with timestamps.
 *
 * Every log line is prefixed with a `[HH:MM:SS.mmm]` timestamp so
 * correlating events across subsystems is straightforward from the
 * browser DevTools console.
 *
 * Levels: debug → info → warn → error
 */

type LogData = Record<string, unknown> | string | number | boolean | null | undefined;

function fmt(): string {
  return new Date().toISOString().slice(11, 23); // HH:MM:SS.mmm
}

function prefix(level: string): string {
  return `[${fmt()}] [${level}]`;
}

function args(msg: string, data?: LogData): unknown[] {
  return data !== undefined ? [msg, data] : [msg];
}

export const logger = {
  debug(msg: string, data?: LogData): void {
    console.debug(prefix('DEBUG'), ...args(msg, data));
  },

  info(msg: string, data?: LogData): void {
    console.info(prefix('INFO'), ...args(msg, data));
  },

  warn(msg: string, data?: LogData): void {
    console.warn(prefix('WARN'), ...args(msg, data));
  },

  error(msg: string, data?: LogData): void {
    console.error(prefix('ERROR'), ...args(msg, data));
  },

  /**
   * Create a child logger that prefixes every line with a module name.
   * Usage:  const log = logger.child('AudioEngine')
   *         log.info('Song loaded')  →  [HH:MM:SS.mmm] [INFO] [AudioEngine] Song loaded
   */
  child(module: string) {
    const self = this;
    return {
      debug(msg: string, data?: LogData) { console.debug(prefix('DEBUG'), `[${module}]`, ...args(msg, data)); },
      info(msg: string, data?: LogData)  { console.info(prefix('INFO'),  `[${module}]`, ...args(msg, data)); },
      warn(msg: string, data?: LogData)  { console.warn(prefix('WARN'),  `[${module}]`, ...args(msg, data)); },
      error(msg: string, data?: LogData) { console.error(prefix('ERROR'), `[${module}]`, ...args(msg, data)); },
    };
  },
};

export type AppLogger = typeof logger;
