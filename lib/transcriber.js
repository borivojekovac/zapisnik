import fs from 'fs';
import path from 'path';
import { logger as rootLogger } from './logger.js';
import {
  getEffectiveChunkDurationSeconds,
  getTranscriptionModelLimit,
} from './transcription-model-limits.js';

class Transcriber {
  /**
   * @param {object} options
   * @param {import('./openai-client').OpenAIClient} options.openaiClient
   * @param {import('./ffmpeg').FFmpeg} options.ffmpeg
   * @param {import('./script-converter').ScriptConverter} options.scriptConverter
   * @param {object} options.config - Relevant config values
   */
  constructor({ openaiClient, ffmpeg, scriptConverter, config }) {
    this._openai = openaiClient;
    this._ffmpeg = ffmpeg;
    this._scriptConverter = scriptConverter;
    this._config = config;
    this._log = rootLogger.child('Transcriber');
  }

  /**
   * Transcribe an mp3 file. Splits first when the selected model's size or
   * duration limits require chunking.
   * @param {string} mp3Path - Path to the mp3 file
   * @param {string} tempDir - Directory for temporary chunk files
   * @param {function} [onProgress] - Optional callback(current, total) for chunk progress
   * @returns {Promise<string>} - Full transcription text
   */
  async transcribe(mp3Path, tempDir, onProgress) {
    const fileSizeMb = fs.statSync(mp3Path).size / (1024 * 1024);
    const model = this._config.openaiTranscriptionModel;
    const modelLimit = getTranscriptionModelLimit(model, this._config.transcriptionModelLimits);
    const durationSeconds = await this._ffmpeg.getDuration(mp3Path);
    const maxSizeMb = modelLimit.maxFileSizeMb;
    const language = this._config.transcriptionLanguage;
    const targetScript = this._config.targetScript;

    this._log.info('Starting transcription', {
      file: path.basename(mp3Path),
      model,
      sizeMb: fileSizeMb.toFixed(2),
      maxSizeMb,
      durationSeconds,
      maxDurationSeconds: modelLimit.maxDurationSeconds,
      language,
      targetScript,
    });

    let rawText;
    const exceedsSizeLimit = fileSizeMb > maxSizeMb;
    const exceedsDurationLimit = modelLimit.maxDurationSeconds
      ? durationSeconds > modelLimit.maxDurationSeconds
      : false;

    if (!exceedsSizeLimit && !exceedsDurationLimit) {
      this._log.info('File within transcription limits, transcribing as single request');
      if (onProgress) onProgress(1, 1);
      rawText = await this._openai.transcribe(mp3Path, language);
    } else {
      this._log.info('File exceeds transcription limits, splitting into chunks', {
        exceedsSizeLimit,
        exceedsDurationLimit,
      });
      rawText = await this._transcribeInChunks(mp3Path, tempDir, language, modelLimit, onProgress);
    }

    // Convert script if needed
    if (targetScript && targetScript !== 'none') {
      const detectedScript = this._scriptConverter.detectScript(rawText);
      this._log.info('Script detection', { detected: detectedScript, target: targetScript });

      if (detectedScript !== targetScript && detectedScript !== 'unknown') {
        this._log.info('Converting script', { from: detectedScript, to: targetScript });
        rawText = this._scriptConverter.convert(rawText, targetScript);
      } else {
        this._log.debug('No script conversion needed');
      }
    }

    this._log.info('Transcription complete', { totalLength: rawText.length });
    return rawText;
  }

  /**
   * Transcribe a large file by splitting into overlapping chunks,
   * transcribing each, and merging with overlap removal.
   * @param {string} mp3Path
   * @param {string} tempDir
   * @param {string} language
   * @returns {Promise<string>}
   */
  async _transcribeInChunks(mp3Path, tempDir, language, modelLimit, onProgress) {
    const chunkDurationSec = getEffectiveChunkDurationSeconds(this._config, modelLimit);
    const configuredOverlapSec = Math.max(0, Number(this._config.audioChunkOverlapSeconds || 0));
    const overlapSec = Math.min(configuredOverlapSec, Math.max(0, chunkDurationSec - 1));

    const chunkDir = path.join(tempDir, 'audio_chunks');

    this._log.info('Using audio chunk settings', {
      chunkDurationSec,
      configuredChunkDurationMinutes: this._config.audioChunkDurationMinutes,
      configuredOverlapSec,
      overlapSec,
      maxDurationSeconds: modelLimit.maxDurationSeconds,
      safetyMarginSeconds: this._config.audioChunkSafetyMarginSeconds,
    });

    const chunkPaths = await this._ffmpeg.splitAudio(mp3Path, chunkDir, {
      chunkDurationSec,
      overlapSec,
      format: this._config.audioFormat,
      bitrate: this._config.audioBitrate,
      sampleRate: this._config.audioSampleRate,
      channels: this._config.audioChannels,
    });

    this._log.info('Audio split into chunks', { count: chunkPaths.length });

    const transcriptions = [];
    let previousEndText = '';

    for (let i = 0; i < chunkPaths.length; i++) {
      this._log.info(`Transcribing chunk ${i + 1}/${chunkPaths.length}`, { file: path.basename(chunkPaths[i]) });
      if (onProgress) onProgress(i + 1, chunkPaths.length);

      // Use the end of the previous transcription as a prompt hint for continuity
      const prompt = previousEndText ? previousEndText.slice(-200) : undefined;

      const chunkText = await this._openai.transcribe(chunkPaths[i], language, prompt);
      this._log.debug(`Chunk ${i + 1} transcription`, { length: chunkText.length, preview: chunkText.slice(0, 100) });

      transcriptions.push(chunkText);
      previousEndText = chunkText;
    }

    // Merge transcriptions, removing overlapping text
    const merged = this._mergeTranscriptions(transcriptions);
    this._log.info('Merged chunk transcriptions', { totalLength: merged.length });
    return merged;
  }

  /**
   * Merge overlapping transcriptions by finding the best overlap point.
   * Each consecutive pair has overlap due to the audio overlap.
   * We find the longest common substring at the junction and remove duplicates.
   * @param {string[]} transcriptions
   * @returns {string}
   */
  _mergeTranscriptions(transcriptions) {
    if (transcriptions.length === 0) return '';
    if (transcriptions.length === 1) return transcriptions[0];

    let merged = transcriptions[0];

    for (let i = 1; i < transcriptions.length; i++) {
      const current = transcriptions[i];
      this._log.debug(`Merging chunk ${i} with previous`, {
        prevTailLen: merged.length,
        currentLen: current.length,
      });

      const overlapPoint = this._findOverlapPoint(merged, current);

      if (overlapPoint > 0) {
        this._log.debug('Overlap detected', { overlapChars: overlapPoint });
        merged = merged + ' ' + current.slice(overlapPoint).trimStart();
      } else {
        this._log.debug('No overlap found, appending with space');
        merged = merged + ' ' + current;
      }
    }

    return merged;
  }

  /**
   * Find where the current transcription overlaps with the end of the previous one.
   * Uses word-level matching to find the best overlap point.
   * @param {string} previous
   * @param {string} current
   * @returns {number} - Character index in `current` where unique content begins
   */
  _findOverlapPoint(previous, current) {
    // Take the tail of the previous transcription
    const tailWords = previous.split(/\s+/).slice(-30);
    const currentWords = current.split(/\s+/);

    if (tailWords.length === 0 || currentWords.length === 0) return 0;

    // Try to find a sequence of matching words at the start of current
    // that appears at the end of previous
    let bestMatchLen = 0;
    let bestMatchStartInCurrent = 0;

    // Minimum consecutive words to consider a valid overlap
    const minConsecutive = 3;

    for (let startInCurrent = 0; startInCurrent < Math.min(currentWords.length, 50); startInCurrent++) {
      // Try to match currentWords starting at startInCurrent with the tail of previous
      for (let tailStart = 0; tailStart < tailWords.length; tailStart++) {
        let matchLen = 0;
        while (
          tailStart + matchLen < tailWords.length &&
          startInCurrent + matchLen < currentWords.length &&
          this._normalizeWord(tailWords[tailStart + matchLen]) === this._normalizeWord(currentWords[startInCurrent + matchLen])
        ) {
          matchLen++;
        }

        if (matchLen >= minConsecutive && matchLen > bestMatchLen) {
          bestMatchLen = matchLen;
          bestMatchStartInCurrent = startInCurrent;
        }
      }
    }

    if (bestMatchLen >= minConsecutive) {
      // Calculate character offset in current for the end of the overlapping region
      const wordsToSkip = bestMatchStartInCurrent + bestMatchLen;
      let charOffset = 0;
      let wordsCounted = 0;
      let inWord = false;

      for (let i = 0; i < current.length && wordsCounted < wordsToSkip; i++) {
        const isSpace = /\s/.test(current[i]);
        if (!isSpace && !inWord) {
          inWord = true;
        } else if (isSpace && inWord) {
          inWord = false;
          wordsCounted++;
        }
        charOffset = i + 1;
      }

      this._log.debug('Overlap resolution', {
        matchedWords: bestMatchLen,
        startInCurrent: bestMatchStartInCurrent,
        charOffset,
      });

      return charOffset;
    }

    return 0;
  }

  /**
   * Normalize a word for comparison (lowercase, strip punctuation).
   * @param {string} word
   * @returns {string}
   */
  _normalizeWord(word) {
    return word.toLowerCase().replace(/[.,!?;:'"()\[\]{}\-–—]/g, '');
  }
}

export { Transcriber };
