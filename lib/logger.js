
const LOG_LEVELS = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

class Logger {
  /**
   * @param {string} context - Logger context name (e.g. class or module name)
   * @param {string} level - Minimum log level to output
   */
  constructor(context = 'app', level = 'info') {
    this._context = context;
    this._level = level;
  }

  /**
   * Set the minimum log level.
   * @param {string} level
   */
  setLevel(level) {
    if (LOG_LEVELS[level] === undefined) {
      throw new Error(`Invalid log level: ${level}. Valid levels: ${Object.keys(LOG_LEVELS).join(', ')}`);
    }
    this._level = level;
  }

  /**
   * Create a child logger with a sub-context.
   * @param {string} subContext
   * @returns {Logger}
   */
  child(subContext) {
    const child = new Logger(`${this._context}:${subContext}`, this._level);
    return child;
  }

  /**
   * @param {string} severity
   * @returns {boolean}
   */
  _shouldLog(severity) {
    return LOG_LEVELS[severity] >= LOG_LEVELS[this._level];
  }

  /**
   * Format and emit a log line.
   * @param {string} severity
   * @param {string} message
   * @param {object} [data]
   */
  _emit(severity, message, data) {
    if (!this._shouldLog(severity)) return;

    const timestamp = new Date().toISOString();
    const prefix = `${timestamp} [${severity.toUpperCase().padEnd(5)}] [${this._context}]`;

    if (data !== undefined) {
      let dataStr;
      try {
        dataStr = typeof data === 'string' ? data : JSON.stringify(data, null, 0);
      } catch {
        dataStr = String(data);
      }
      const line = `${prefix} ${message} | ${dataStr}`;
      this._write(severity, line);
    } else {
      this._write(severity, `${prefix} ${message}`);
    }
  }

  /**
   * Write to the appropriate stream.
   * @param {string} severity
   * @param {string} line
   */
  _write(severity, line) {
    if (severity === 'error' || severity === 'warn') {
      process.stderr.write(line + '\n');
    } else {
      process.stdout.write(line + '\n');
    }
  }

  debug(message, data) { this._emit('debug', message, data); }
  info(message, data) { this._emit('info', message, data); }
  warn(message, data) { this._emit('warn', message, data); }
  error(message, data) { this._emit('error', message, data); }
}

// Root logger singleton — level is set after config loads
const logger = new Logger('stenograf', 'info');

export { Logger, logger };
