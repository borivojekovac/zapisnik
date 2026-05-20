import fs from 'fs';
import path from 'path';
import { logger as rootLogger } from './logger.js';

class OpenAIClient {
  /**
   * @param {object} options
   * @param {string} options.apiKey
   * @param {string} options.transcriptionModel
   * @param {string} options.llmModel
   * @param {number} options.maxRetries
   * @param {number} options.retryDelayMs
   * @param {number} options.timeoutMs
   */
  constructor({ apiKey, transcriptionModel, llmModel, maxRetries, retryDelayMs, timeoutMs }) {
    if (!apiKey) {
      throw new Error('OpenAI API key is required. Set OPENAI_API_KEY env var or pass --openaiApiKey.');
    }
    this._apiKey = apiKey;
    this._transcriptionModel = transcriptionModel;
    this._llmModel = llmModel;
    this._maxRetries = maxRetries;
    this._retryDelayMs = retryDelayMs;
    this._timeoutMs = timeoutMs;
    this._baseUrl = 'https://api.openai.com/v1';
    this._log = rootLogger.child('OpenAIClient');

    this._log.debug('Initialized', {
      transcriptionModel: this._transcriptionModel,
      llmModel: this._llmModel,
      maxRetries: this._maxRetries,
      timeoutMs: this._timeoutMs,
    });
  }

  /**
   * Transcribe an audio file using Whisper API.
   * @param {string} filePath - Path to the audio file
   * @param {string} language - Language code (e.g. 'sr')
   * @param {string} [prompt] - Optional prompt to guide transcription
   * @returns {Promise<string>} - Transcribed text
   */
  async transcribe(filePath, language, prompt) {
    this._log.info('Transcribing audio file', { file: path.basename(filePath), language });

    const fileSize = fs.statSync(filePath).size;
    this._log.debug('Audio file size', { bytes: fileSize, mb: (fileSize / (1024 * 1024)).toFixed(2) });

    // Use a factory so FormData body is rebuilt on each retry (streams are consumed after first use)
    const optionsFactory = async () => {
      const formData = await this._buildTranscriptionForm(filePath, language, prompt);
      return {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this._apiKey}`,
        },
        body: formData,
      };
    };

    const response = await this._requestWithRetry(
      `${this._baseUrl}/audio/transcriptions`,
      optionsFactory
    );

    const result = await response.json();

    if (result.error) {
      const durationLimitMatch = String(result.error.message || '').match(/audio duration ([\d.]+) seconds is longer than ([\d.]+) seconds/i);
      this._log.error('Transcription API error', { error: result.error });
      if (durationLimitMatch) {
        this._log.error('Observed transcription duration limit from API error', {
          model: this._transcriptionModel,
          audioDurationSeconds: Number(durationLimitMatch[1]),
          maxDurationSeconds: Number(durationLimitMatch[2]),
        });
      }
      throw new Error(`Transcription API error: ${result.error.message || JSON.stringify(result.error)}`);
    }

    this._log.info('Transcription complete', { textLength: result.text?.length || 0 });
    this._log.debug('Transcription result preview', { preview: result.text?.slice(0, 200) });
    return result.text || '';
  }

  /**
   * Send a chat completion request.
   * @param {string} systemPrompt
   * @param {string} userMessage
   * @param {object} options
   * @param {number} [options.temperature]
   * @param {number} [options.maxTokens]
   * @returns {Promise<string>}
   */
  async chatCompletion(systemPrompt, userMessage, { temperature, maxTokens } = {}) {
    this._log.debug('Chat completion request', {
      model: this._llmModel,
      systemLen: systemPrompt.length,
      userLen: userMessage.length,
      temperature,
      maxTokens,
    });

    // GPT-5.x models are reasoning models with different parameter requirements
    const isGpt5 = this._llmModel.startsWith('gpt-5');

    const body = {
      model: this._llmModel,
      messages: [
        { role: isGpt5 ? 'developer' : 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
    };
    if (temperature !== undefined) body.temperature = temperature;
    if (maxTokens !== undefined) {
      // max_tokens is not compatible with reasoning models; use max_completion_tokens
      if (isGpt5) {
        body.max_completion_tokens = maxTokens;
      } else {
        body.max_tokens = maxTokens;
      }
    }
    // Reasoning models need explicit reasoning_effort:"none" for temperature to work
    if (isGpt5) {
      body.reasoning_effort = 'none';
    }

    const optionsFactory = async () => ({
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this._apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const response = await this._requestWithRetry(
      `${this._baseUrl}/chat/completions`,
      optionsFactory
    );

    const result = await response.json();

    if (result.error) {
      this._log.error('Chat completion API error', { error: result.error });
      throw new Error(`Chat completion API error: ${result.error.message || JSON.stringify(result.error)}`);
    }

    const content = result.choices?.[0]?.message?.content || '';
    this._log.debug('Chat completion response', {
      tokensUsed: result.usage?.total_tokens,
      responseLen: content.length,
    });
    return content;
  }

  /**
   * Build multipart form data for transcription request.
   * Uses native Node.js FormData (available in Node 18+).
   * @param {string} filePath
   * @param {string} language
   * @param {string} [prompt]
   * @returns {FormData}
   */
  async _buildTranscriptionForm(filePath, language, prompt) {
    const { FormData, File } = await this._getFormDataImpl();
    const form = new FormData();

    const fileBuffer = fs.readFileSync(filePath);
    const fileName = path.basename(filePath);
    const file = new File([fileBuffer], fileName, { type: 'audio/mpeg' });

    form.append('file', file);
    form.append('model', this._transcriptionModel);
    // Only whisper-1 supports the language hint parameter;
    // gpt-4o-transcribe variants auto-detect language
    if (this._transcriptionModel === 'whisper-1' && language) {
      form.append('language', language);
    }
    form.append('response_format', 'json');

    if (prompt) {
      form.append('prompt', prompt);
    }

    return form;
  }

  /**
   * Get FormData implementation — uses native Node.js globals (Node 18+).
   */
  async _getFormDataImpl() {
    // Node 18+ has global FormData and File via undici
    if (typeof globalThis.FormData !== 'undefined' && typeof globalThis.File !== 'undefined') {
      return { FormData: globalThis.FormData, File: globalThis.File };
    }
    // Fallback: try undici
    try {
      const undici = await import('undici');
      return { FormData: undici.FormData, File: undici.File };
    } catch {
      throw new Error('FormData not available. Node.js 18+ is required, or install the "undici" package.');
    }
  }

  /**
   * HTTP request with retry logic for transient errors.
   * @param {string} url
   * @param {Function} optionsFactory - Async function returning fetch options (rebuilt per attempt)
   * @returns {Promise<Response>}
   */
  async _requestWithRetry(url, optionsFactory) {
    let lastError;

    for (let attempt = 1; attempt <= this._maxRetries; attempt++) {
      try {
        this._log.debug(`HTTP request attempt ${attempt}/${this._maxRetries}`, { url });

        const options = await optionsFactory();
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), this._timeoutMs);
        options.signal = controller.signal;

        let response;
        try {
          response = await fetch(url, options);
        } finally {
          clearTimeout(timeout);
        }

        // Retry on 429 (rate limit) or 5xx (server error)
        if (response.status === 429 || response.status >= 500) {
          const retryAfter = response.headers.get('retry-after');
          const delay = retryAfter ? parseInt(retryAfter, 10) * 1000 : this._retryDelayMs * attempt;
          this._log.warn(`HTTP ${response.status}, retrying in ${delay}ms`, { attempt, url });
          await this._sleep(delay);
          lastError = new Error(`HTTP ${response.status}`);
          continue;
        }

        return response;
      } catch (err) {
        lastError = err;
        if (err.name === 'AbortError') {
          this._log.warn(`Request timed out after ${this._timeoutMs}ms`, { attempt, url });
        } else {
          this._log.warn(`Request failed: ${err.message}`, { attempt, url });
        }

        if (attempt < this._maxRetries) {
          const delay = this._retryDelayMs * attempt;
          this._log.info(`Retrying in ${delay}ms...`, { attempt });
          await this._sleep(delay);
        }
      }
    }

    this._log.error('All retry attempts exhausted', { url, maxRetries: this._maxRetries });
    throw new Error(`Request failed after ${this._maxRetries} attempts: ${lastError?.message}`);
  }

  /**
   * @param {number} ms
   * @returns {Promise<void>}
   */
  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export { OpenAIClient };
