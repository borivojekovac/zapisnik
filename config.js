import fs from 'fs';
import path from 'path';

const CONFIG_FILE_NAME = 'zapisnik.config.json';

/**
 * Maps config keys to environment variable names.
 * Convention: ZAPISNIK_<UPPER_SNAKE_CASE>
 */
function configKeyToEnvVar(key) {
  return 'ZAPISNIK_' + key.replace(/([A-Z])/g, '_$1').toUpperCase();
}

/**
 * Coerce a string value to match the type of the default value.
 */
function coerceValue(value, defaultValue) {
  if (defaultValue === undefined || defaultValue === null) {
    return value;
  }
  const type = typeof defaultValue;
  if (type === 'number') {
    const num = Number(value);
    if (isNaN(num)) {
      return defaultValue;
    }
    return num;
  }
  if (type === 'boolean') {
    if (value === 'true' || value === '1') return true;
    if (value === 'false' || value === '0') return false;
    return defaultValue;
  }
  if (Array.isArray(defaultValue)) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : defaultValue;
    } catch {
      return value.split(',').map(s => s.trim());
    }
  }
  if (type === 'object') {
    try {
      return JSON.parse(value);
    } catch {
      return defaultValue;
    }
  }
  return value;
}

class Config {
  constructor() {
    this._values = {};
    this._defaults = {};
    this._cliOverrides = {};
  }

  /**
   * Load configuration in order: defaults from file, then env vars, then CLI args.
   * @param {object} cliArgs - Parsed CLI arguments (key-value pairs)
   */
  load(cliArgs = {}) {
    // 1. Load defaults from config file
    const configFilePath = path.resolve(process.cwd(), CONFIG_FILE_NAME);
    let fileConfig = {};
    try {
      if (fs.existsSync(configFilePath)) {
        const raw = fs.readFileSync(configFilePath, 'utf-8');
        fileConfig = JSON.parse(raw);
      }
    } catch (err) {
      console.error(`Warning: Could not read config file ${configFilePath}: ${err.message}`);
    }
    this._defaults = { ...fileConfig };
    this._values = { ...fileConfig };

    // 2. Override with environment variables
    for (const key of Object.keys(this._defaults)) {
      const envVar = configKeyToEnvVar(key);
      if (process.env[envVar] !== undefined) {
        this._values[key] = coerceValue(process.env[envVar], this._defaults[key]);
      }
    }

    // Special case: OPENAI_API_KEY env var maps to openaiApiKey
    if (process.env.OPENAI_API_KEY && !this._values.openaiApiKey) {
      this._values.openaiApiKey = process.env.OPENAI_API_KEY;
    }

    // 3. Override with CLI arguments
    this._cliOverrides = { ...cliArgs };
    for (const [key, value] of Object.entries(cliArgs)) {
      if (key in this._defaults) {
        this._values[key] = coerceValue(String(value), this._defaults[key]);
      } else {
        this._values[key] = value;
      }
    }

    return this;
  }

  /**
   * Get a config value by key.
   * @param {string} key
   * @returns {*}
   */
  get(key) {
    return this._values[key];
  }

  /**
   * Get all config values as a plain object.
   * @returns {object}
   */
  getAll() {
    return { ...this._values };
  }

  /**
   * Resolve a path config value relative to cwd.
   * @param {string} key
   * @returns {string}
   */
  resolvePath(key) {
    const val = this._values[key];
    if (!val) return val;
    return path.resolve(process.cwd(), val);
  }
}

// Singleton
const config = new Config();

export { Config, config };
