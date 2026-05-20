import { config } from './config.js';
import { logger } from './lib/logger.js';
import { Pipeline } from './lib/pipeline.js';

/**
 * Parse command-line arguments into a key-value object.
 * Supports: --key value, --key=value, --flag (boolean true)
 * @param {string[]} argv
 * @returns {{ positional: string[], options: object }}
 */
function parseArgs(argv) {
  const positional = [];
  const options = {};

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg.startsWith('--')) {
      const eqIndex = arg.indexOf('=');
      if (eqIndex !== -1) {
        // --key=value
        const key = arg.slice(2, eqIndex);
        const value = arg.slice(eqIndex + 1);
        options[key] = value;
      } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
        // --key value
        const key = arg.slice(2);
        options[key] = argv[i + 1];
        i++;
      } else {
        // --flag
        const key = arg.slice(2);
        options[key] = true;
      }
    } else {
      positional.push(arg);
    }
  }

  return { positional, options };
}

/**
 * Print usage information.
 */
function printUsage() {
  const usage = `
zapisnik - Media file transcription utility

Usage:
  node main.js [options] [input-file]

Arguments:
  input-file                  Path to a specific media file to process.
                              If omitted, processes all files in the input directory.

Options:
  --help                      Show this help message
  --openaiApiKey <key>        OpenAI API key (overrides OPENAI_API_KEY env var)
  --logLevel <level>          Log level: debug, info, warn, error
  --transcriptionLanguage <l> Language code for transcription (default: sr)
  --targetScript <script>     Target script: cyrillic, latin, none (default: cyrillic)
  --openaiLlmModel <model>    LLM model for cleanup/formatting (default: gpt-5.5)
  --audioChunkDurationMinutes <n>  Audio chunk duration in minutes (default: 10)
  --audioChunkOverlapSeconds <n>   Audio chunk overlap in seconds (default: 30)
  --audioChunkSafetyMarginSeconds <n>  Safety margin below model duration limit (default: 60)

  Any config key from zapisnik.config.json can be overridden via:
    --<configKey> <value>

Environment Variables:
  OPENAI_API_KEY              OpenAI API key
  ZAPISNIK_<KEY>              Override any config value (e.g. ZAPISNIK_LOG_LEVEL=debug)

Examples:
  node main.js                             Process all files in ./input
  node main.js recording.mp4               Process a specific file
  node main.js --logLevel debug            Process all with debug logging
  node main.js --targetScript latin file.mp3
`.trim();

  console.log(usage);
}

/**
 * Main entry point.
 */
async function main() {
  const { positional, options } = parseArgs(process.argv.slice(2));

  // Handle --help
  if (options.help) {
    printUsage();
    process.exit(0);
  }

  // Load configuration: file → env → CLI
  config.load(options);

  // Set log level from config
  const logLevel = config.get('logLevel');
  logger.setLevel(logLevel);
  logger.info('Configuration loaded', { logLevel });
  logger.debug('Full configuration', config.getAll());

  // Validate API key
  const apiKey = config.get('openaiApiKey');
  if (!apiKey) {
    logger.error('OpenAI API key is required. Set OPENAI_API_KEY environment variable or use --openaiApiKey <key>');
    process.exit(1);
  }

  // Determine input file
  const inputFile = positional.length > 0 ? positional[0] : null;

  if (inputFile) {
    logger.info('Processing specific file', { file: inputFile });
  } else {
    logger.info('Bulk processing mode — processing all files in input directory', { dir: config.resolvePath('inputDir') });
  }

  // Run the pipeline
  const pipeline = new Pipeline(config);

  try {
    await pipeline.run(inputFile);
    logger.info('All processing complete');
  } catch (err) {
    logger.error('Pipeline failed with unrecoverable error', { error: err.message, stack: err.stack });
    process.exit(1);
  }
}

// Run
main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
