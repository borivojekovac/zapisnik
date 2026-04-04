import fs from 'fs';
import path from 'path';
import { logger as rootLogger } from './logger.js';

class CleanupService {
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
    this._log = rootLogger.child('CleanupService');
    this._systemPrompt = null;
  }

  /**
   * Load the cleanup system prompt from the instructions folder.
   * Replaces {LANGUAGE} placeholders with the configured language name.
   */
  _loadSystemPrompt() {
    if (this._systemPrompt) return this._systemPrompt;
    const promptPath = path.join(this._instructionsDir, 'cleanup.md');
    try {
      let raw = fs.readFileSync(promptPath, 'utf-8');
      const lang = this._config.languageName || 'Serbian';
      raw = raw.replace(/\{LANGUAGE\}/g, lang);
      this._systemPrompt = raw;
      this._log.debug('Loaded cleanup prompt', { path: promptPath, language: lang, length: this._systemPrompt.length });
    } catch (err) {
      this._log.error('Failed to load cleanup prompt', { path: promptPath, error: err.message });
      throw new Error(`Cannot load cleanup prompt from ${promptPath}: ${err.message}`);
    }
    return this._systemPrompt;
  }

  /**
   * Clean up transcription errors in the full text, processing in chunks.
   * Writes incrementally to the output file.
   * @param {string} rawText - The raw transcription text
   * @param {string} outputPath - Path to write the corrected transcription
   * @param {function} [onProgress] - Optional callback(current, total) for chunk progress
   * @returns {Promise<string>} - The full corrected text
   */
  async cleanup(rawText, outputPath, onProgress) {
    this._log.info('Starting transcription cleanup', { textLength: rawText.length, outputPath });

    const systemPrompt = this._loadSystemPrompt();
    const chunks = this._splitIntoChunks(rawText, this._config.cleanupChunkTargetWords);
    this._log.info('Split text into cleanup chunks', { count: chunks.length, targetWords: this._config.cleanupChunkTargetWords });

    // Ensure output directory exists
    const outputDir = path.dirname(outputPath);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    // Clear or create the output file
    fs.writeFileSync(outputPath, '', 'utf-8');

    let fullCorrected = '';
    let previousChunkCorrected = '';

    for (let i = 0; i < chunks.length; i++) {
      this._log.info(`Cleaning chunk ${i + 1}/${chunks.length}`, { wordCount: chunks[i].split(/\s+/).length });
      if (onProgress) onProgress(i + 1, chunks.length);

      const userMessage = this._buildUserMessage(chunks[i], previousChunkCorrected, i, chunks.length);

      try {
        const corrected = await this._openai.chatCompletion(systemPrompt, userMessage, {
          temperature: this._config.cleanupLlmTemperature,
          maxTokens: this._config.cleanupLlmMaxTokens,
        });

        // Strip any markdown code fences the LLM might wrap around the output
        const cleaned = this._stripCodeFences(corrected).trim();

        this._log.debug(`Chunk ${i + 1} cleaned`, { inputLen: chunks[i].length, outputLen: cleaned.length });

        // Append to output file incrementally
        const separator = fullCorrected.length > 0 ? ' ' : '';
        fs.appendFileSync(outputPath, separator + cleaned, 'utf-8');

        fullCorrected += separator + cleaned;
        previousChunkCorrected = cleaned;
      } catch (err) {
        this._log.error(`Failed to clean chunk ${i + 1}`, { error: err.message });
        // On failure, preserve the original chunk text rather than losing it
        this._log.warn('Using original text for failed chunk');
        const separator = fullCorrected.length > 0 ? ' ' : '';
        fs.appendFileSync(outputPath, separator + chunks[i], 'utf-8');
        fullCorrected += separator + chunks[i];
        previousChunkCorrected = chunks[i];
      }
    }

    this._log.info('Cleanup complete', { originalLen: rawText.length, correctedLen: fullCorrected.length });
    return fullCorrected;
  }

  /**
   * Build the user message for the cleanup LLM call.
   * @param {string} chunk
   * @param {string} previousChunk
   * @param {number} chunkIndex
   * @param {number} totalChunks
   * @returns {string}
   */
  _buildUserMessage(chunk, previousChunk, chunkIndex, totalChunks) {
    let message = `[Chunk ${chunkIndex + 1} of ${totalChunks}]\n\n`;

    if (previousChunk) {
      message += `=== PREVIOUS CHUNK (for context only, do NOT include in your output) ===\n${previousChunk}\n=== END PREVIOUS CHUNK ===\n\n`;
    }

    message += `=== TEXT TO CORRECT ===\n${chunk}\n=== END TEXT TO CORRECT ===`;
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
    // Split into sentences using common sentence-ending patterns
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
    // Split on sentence-ending punctuation followed by space or end of string.
    // Preserve the punctuation with the sentence.
    const parts = text.match(/[^.!?]*[.!?]+[\s]*/g);
    if (!parts) return [text];

    // Check if there's remaining text after the last match
    const joined = parts.join('');
    if (joined.length < text.length) {
      parts.push(text.slice(joined.length));
    }

    return parts.map(s => s.trim()).filter(s => s.length > 0);
  }

  /**
   * Strip markdown code fences from LLM output.
   * @param {string} text
   * @returns {string}
   */
  _stripCodeFences(text) {
    return text.replace(/^```[\w]*\n?/gm, '').replace(/\n?```$/gm, '');
  }
}

export { CleanupService };
