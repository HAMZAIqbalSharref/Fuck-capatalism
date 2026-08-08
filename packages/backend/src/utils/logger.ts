/**
 * Structured backend logger with timestamps and module-scoped children.
 *
 * debug() calls are only emitted when NODE_ENV !== 'production'.
 */

function fmt(): string {
  return new Date().toISOString().slice(11, 23); // HH:MM:SS.mmm
}

function args(msg: string, extra?: unknown): unknown[] {
  return extra !== undefined ? [msg, extra] : [msg];
}

const logger = {
  info(msg: string, extra?: unknown) {
    console.log(`[${fmt()}] [INFO]`, msg, extra ?? '');
  },
  warn(msg: string, extra?: unknown) {
    console.warn(`[${fmt()}] [WARN]`, msg, extra ?? '');
  },
  error(msg: string, extra?: unknown) {
    console.error(`[${fmt()}] [ERROR]`, msg, extra ?? '');
  },
  debug(msg: string, extra?: unknown) {
    if (process.env.NODE_ENV === 'production') return;
    console.debug(`[${fmt()}] [DEBUG]`, msg, extra ?? '');
  },

  /**
   * Create a child logger scoped to a module.
   *
   * Usage:
   *   const log = logger.child('AudioRoute');
   *   log.info('Request received');   // → [HH:MM:SS.mmm] [INFO] [AudioRoute] Request received
   */
  child(module: string) {
    const self = this;
    return {
      info(msg: string, extra?: unknown)  { console.log(`[${fmt()}] [INFO] [${module}]`, msg, extra ?? ''); },
      warn(msg: string, extra?: unknown)  { console.warn(`[${fmt()}] [WARN] [${module}]`, msg, extra ?? ''); },
      error(msg: string, extra?: unknown) { console.error(`[${fmt()}] [ERROR] [${module}]`, msg, extra ?? ''); },
      debug(msg: string, extra?: unknown) {
        if (process.env.NODE_ENV === 'production') return;
        console.debug(`[${fmt()}] [DEBUG] [${module}]`, msg, extra ?? '');
      },
    };
  },
};

export default logger;
