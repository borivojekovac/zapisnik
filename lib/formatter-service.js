import fs from 'fs';
import path from 'path';
import { logger as rootLogger } from './logger.js';

class FormatterService {
  /**
   * @param {object} options
   * @param {import('./openai-client').OpenAIClient} options.openaiClient
   * @param {object} options.config - Relevant config values
   * @param {string} options.instructionsDir - Path to instructions folder
   */
  constructor({ openaiClient, config, instructionsDir }) {
    this._openai = openaiClient;
    this._config = config;
    this._instructionsDir = instructionsDir;
    this._log = rootLogger.child('FormatterService');
    this._systemPrompt = null;
  }

  /**
   * Load the formatting system prompt from the instructions folder.
   * Replaces {LANGUAGE} placeholders with the configured language name.
   */
  _loadSystemPrompt() {
    if (this._systemPrompt) return this._systemPrompt;
    const promptPath = path.join(this._instructionsDir, 'format.md');
    try {
      let raw = fs.readFileSync(promptPath, 'utf-8');
      const lang = this._config.languageName || 'Serbian';
      raw = raw.replace(/\{LANGUAGE\}/g, lang);
      this._systemPrompt = raw;
      this._log.debug('Loaded format prompt', { path: promptPath, language: lang, length: this._systemPrompt.length });
    } catch (err) {
      this._log.error('Failed to load format prompt', { path: promptPath, error: err.message });
      throw new Error(`Cannot load format prompt from ${promptPath}: ${err.message}`);
    }
    return this._systemPrompt;
  }

  /**
   * Format the corrected transcript into a well-structured Markdown document.
   * Processes in chunks to handle large texts, then assembles.
   * @param {string} correctedText - The cleaned-up transcript text
   * @param {string} outputPath - Path to write the formatted markdown file
   * @param {function} [onProgress] - Optional callback(current, total) for chunk progress
   * @returns {Promise<string>} - The formatted markdown content
   */
  async format(correctedText, outputPath, onProgress) {
    this._log.info('Starting transcript formatting', { textLength: correctedText.length, outputPath });

    const systemPrompt = this._loadSystemPrompt();
    const chunks = this._splitIntoChunks(correctedText, this._config.formatChunkTargetWords);
    this._log.info('Split text into format chunks', { count: chunks.length, targetWords: this._config.formatChunkTargetWords });

    // Ensure output directory exists
    const outputDir = path.dirname(outputPath);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    let fullFormatted = '';

    for (let i = 0; i < chunks.length; i++) {
      this._log.info(`Formatting chunk ${i + 1}/${chunks.length}`, { wordCount: chunks[i].split(/\s+/).length });
      if (onProgress) onProgress(i + 1, chunks.length);

      const userMessage = this._buildUserMessage(chunks[i], i, chunks.length);

      try {
        const formatted = await this._openai.chatCompletion(systemPrompt, userMessage, {
          temperature: this._config.formatLlmTemperature,
          maxTokens: this._config.formatLlmMaxTokens,
        });

        // Strip any outer code fences the LLM might add
        const cleaned = this._stripOuterCodeFences(formatted).trim();

        this._log.debug(`Chunk ${i + 1} formatted`, { inputLen: chunks[i].length, outputLen: cleaned.length });

        if (fullFormatted.length > 0) {
          fullFormatted += '\n\n' + cleaned;
        } else {
          fullFormatted = cleaned;
        }
      } catch (err) {
        this._log.error(`Failed to format chunk ${i + 1}`, { error: err.message });
        // On failure, include the raw text as a fallback
        this._log.warn('Using raw text for failed formatting chunk');
        if (fullFormatted.length > 0) {
          fullFormatted += '\n\n' + chunks[i];
        } else {
          fullFormatted = chunks[i];
        }
      }
    }

    // Write the full formatted document
    fs.writeFileSync(outputPath, fullFormatted, 'utf-8');
    this._log.info('Formatting complete', { outputPath, length: fullFormatted.length });
    return fullFormatted;
  }

  /**
   * Build the user message for the formatting LLM call.
   * @param {string} chunk
   * @param {number} chunkIndex
   * @param {number} totalChunks
   * @returns {string}
   */
  _buildUserMessage(chunk, chunkIndex, totalChunks) {
    let message = '';
    if (totalChunks > 1) {
      message += `[Section ${chunkIndex + 1} of ${totalChunks}]\n\n`;
    }
    message += `=== TEXT TO FORMAT ===\n${chunk}\n=== END TEXT TO FORMAT ===`;
    return message;
  }

  /**
   * Split text into chunks of approximately targetWords words,
   * breaking at sentence boundaries.
   * @param {string} text
   * @param {number} targetWords
   * @returns {string[]}
   */
  _splitIntoChunks(text, targetWords) {
    const sentences = this._splitIntoSentences(text);
    const chunks = [];
    let currentChunk = '';
    let currentWordCount = 0;

    for (const sentence of sentences) {
      const sentenceWordCount = sentence.split(/\s+/).filter(w => w.length > 0).length;

      if (currentWordCount + sentenceWordCount > targetWords && currentChunk.length > 0) {
        chunks.push(currentChunk.trim());
        currentChunk = '';
        currentWordCount = 0;
      }

      currentChunk += (currentChunk.length > 0 ? ' ' : '') + sentence;
      currentWordCount += sentenceWordCount;
    }

    if (currentChunk.trim().length > 0) {
      chunks.push(currentChunk.trim());
    }

    return chunks;
  }

  /**
   * Split text into sentences.
   * @param {string} text
   * @returns {string[]}
   */
  _splitIntoSentences(text) {
    const parts = text.match(/[^.!?]*[.!?]+[\s]*/g);
    if (!parts) return [text];

    const joined = parts.join('');
    if (joined.length < text.length) {
      parts.push(text.slice(joined.length));
    }

    return parts.map(s => s.trim()).filter(s => s.length > 0);
  }

  /**
   * Strip outer markdown code fences from LLM output.
   * @param {string} text
   * @returns {string}
   */
  _stripOuterCodeFences(text) {
    const trimmed = text.trim();
    if (trimmed.startsWith('```')) {
      const firstNewline = trimmed.indexOf('\n');
      const lastFence = trimmed.lastIndexOf('```');
      if (lastFence > firstNewline) {
        return trimmed.slice(firstNewline + 1, lastFence).trim();
      }
    }
    return text;
  }
}

export { FormatterService };
