import { EventEmitter } from 'events';
import fs from 'fs';
import path from 'path';
import { logger as rootLogger } from './logger.js';
import { FFmpeg } from './ffmpeg.js';
import { OpenAIClient } from './openai-client.js';
import { ScriptConverter } from './script-converter.js';
import { Transcriber } from './transcriber.js';
import { CleanupService } from './cleanup-service.js';
import { FormatterService } from './formatter-service.js';

class Pipeline extends EventEmitter {
  /**
   * @param {import('../config').Config} config
   */
  constructor(config) {
    super();
    this._config = config;
    this._log = rootLogger.child('Pipeline');

    // Resolve all directory paths
    this._inputDir = config.resolvePath('inputDir');
    this._outputDir = config.resolvePath('outputDir');
    this._processingDir = config.resolvePath('processingDir');
    this._tempDir = config.resolvePath('tempDir');
    this._instructionsDir = config.resolvePath('instructionsDir');

    // Initialize services
    this._ffmpeg = new FFmpeg({
      ffmpegPath: config.resolvePath('ffmpegPath'),
      ffprobePath: config.resolvePath('ffprobePath'),
      execTimeoutMs: config.get('ffmpegExecTimeoutMs'),
      probeTimeoutMs: config.get('ffprobeExecTimeoutMs'),
    });

    this._openai = new OpenAIClient({
      apiKey: config.get('openaiApiKey'),
      transcriptionModel: config.get('openaiTranscriptionModel'),
      llmModel: config.get('openaiLlmModel'),
      maxRetries: config.get('openaiMaxRetries'),
      retryDelayMs: config.get('openaiRetryDelayMs'),
      timeoutMs: config.get('openaiTimeoutMs'),
    });

    this._scriptConverter = new ScriptConverter();

    this._transcriber = new Transcriber({
      openaiClient: this._openai,
      ffmpeg: this._ffmpeg,
      scriptConverter: this._scriptConverter,
      config: config.getAll(),
    });

    this._cleanupService = new CleanupService({
      openaiClient: this._openai,
      config: config.getAll(),
      instructionsDir: this._instructionsDir,
    });

    this._formatterService = new FormatterService({
      openaiClient: this._openai,
      config: config.getAll(),
      instructionsDir: this._instructionsDir,
    });
  }

  /**
   * Run the full pipeline for a single file or all files in the input directory.
   * @param {string|null} inputFile - Specific file path, or null for bulk processing
   */
  async run(inputFile) {
    this._ensureDirectories();

    let filesToProcess;

    if (inputFile) {
      const resolved = path.resolve(inputFile);
      if (!fs.existsSync(resolved)) {
        throw new Error(`Input file not found: ${resolved}`);
      }
      filesToProcess = [resolved];
    } else {
      filesToProcess = this._listInputFiles();
      if (filesToProcess.length === 0) {
        this._log.info('No files found in input directory', { dir: this._inputDir });
        return;
      }
    }

    this._log.info('Starting pipeline', { fileCount: filesToProcess.length });
    this.emit('progress', { type: 'pipeline:start', totalFiles: filesToProcess.length });

    for (let i = 0; i < filesToProcess.length; i++) {
      const filePath = filesToProcess[i];
      const fileName = path.basename(filePath);
      this._log.info(`Processing file ${i + 1}/${filesToProcess.length}`, { file: fileName });
      this.emit('progress', { type: 'file:start', fileIndex: i, totalFiles: filesToProcess.length, fileName });

      try {
        await this._processFile(filePath, i, filesToProcess.length);
        this._log.info(`File ${i + 1}/${filesToProcess.length} completed successfully`, { file: fileName });
        const baseName = path.basename(filePath, path.extname(filePath));
        const outputPath = path.join(this._outputDir, `${baseName} transcript.md`);
        this.emit('progress', { type: 'file:complete', fileIndex: i, totalFiles: filesToProcess.length, fileName, outputPath });
      } catch (err) {
        this._log.error(`Failed to process file ${i + 1}/${filesToProcess.length}`, {
          file: fileName,
          error: err.message,
          stack: err.stack,
        });
        this.emit('progress', { type: 'file:error', fileIndex: i, totalFiles: filesToProcess.length, fileName, error: err.message });
        // Continue with next file on error
      }
    }

    this._log.info('Pipeline finished', { totalFiles: filesToProcess.length });
  }

  /**
   * Process a single media file through the full pipeline.
   * @param {string} originalFilePath
   * @param {number} [fileIndex=0] - Index of the file being processed
   * @param {number} [totalFiles=1] - Total number of files in the batch
   */
  async _processFile(originalFilePath, fileIndex = 0, totalFiles = 1) {
    const fileName = path.basename(originalFilePath);
    const baseName = path.basename(originalFilePath, path.extname(originalFilePath));

    // Step 0: Move file to processing directory
    const processingFilePath = path.join(this._processingDir, fileName);
    this._log.info('Moving file to processing directory', { from: originalFilePath, to: processingFilePath });
    fs.copyFileSync(originalFilePath, processingFilePath);
    fs.unlinkSync(originalFilePath);

    // Create temp directory for this file
    const fileTempDir = path.join(this._tempDir, baseName);
    if (!fs.existsSync(fileTempDir)) {
      fs.mkdirSync(fileTempDir, { recursive: true });
    }

    try {
      // Step 1: Identify and prepare audio
      this.emit('progress', { type: 'stage:start', fileIndex, stage: 'audio-prep', fileName });
      const mp3Path = await this._prepareAudio(processingFilePath, fileTempDir);
      this.emit('progress', { type: 'stage:complete', fileIndex, stage: 'audio-prep', fileName });

      // Step 2: Transcribe
      this.emit('progress', { type: 'stage:start', fileIndex, stage: 'transcription', fileName });
      const onTranscriptionProgress = (current, total) => {
        this.emit('progress', { type: 'stage:progress', fileIndex, stage: 'transcription', current, total, message: `Transcribing chunk ${current} of ${total}` });
      };
      const rawTranscript = await this._transcriber.transcribe(mp3Path, fileTempDir, onTranscriptionProgress);
      this.emit('progress', { type: 'stage:complete', fileIndex, stage: 'transcription', fileName });

      // Save raw transcript
      const rawOutputPath = path.join(this._outputDir, `${baseName} raw transcript.txt`);
      fs.writeFileSync(rawOutputPath, rawTranscript, 'utf-8');
      this._log.info('Raw transcript saved', { path: rawOutputPath });

      // Step 3: Cleanup transcription errors
      this.emit('progress', { type: 'stage:start', fileIndex, stage: 'cleanup', fileName });
      const onCleanupProgress = (current, total) => {
        this.emit('progress', { type: 'stage:progress', fileIndex, stage: 'cleanup', current, total, message: `Improving quality — chunk ${current} of ${total}` });
      };
      const cleanedOutputPath = path.join(this._outputDir, `${baseName} transcript.txt`);
      const cleanedTranscript = await this._cleanupService.cleanup(rawTranscript, cleanedOutputPath, onCleanupProgress);
      this._log.info('Cleaned transcript saved', { path: cleanedOutputPath });
      this.emit('progress', { type: 'stage:complete', fileIndex, stage: 'cleanup', fileName });

      // Step 4: Format transcript as Markdown
      this.emit('progress', { type: 'stage:start', fileIndex, stage: 'formatting', fileName });
      const onFormatProgress = (current, total) => {
        this.emit('progress', { type: 'stage:progress', fileIndex, stage: 'formatting', current, total, message: `Formatting — chunk ${current} of ${total}` });
      };
      const formattedOutputPath = path.join(this._outputDir, `${baseName} transcript.md`);
      await this._formatterService.format(cleanedTranscript, formattedOutputPath, onFormatProgress);
      this._log.info('Formatted transcript saved', { path: formattedOutputPath });
      this.emit('progress', { type: 'stage:complete', fileIndex, stage: 'formatting', fileName });

      // Cleanup: remove temp files
      this._cleanupTempDir(fileTempDir);

      // Remove the file from processing directory
      if (fs.existsSync(processingFilePath)) {
        fs.unlinkSync(processingFilePath);
        this._log.debug('Removed processing file', { path: processingFilePath });
      }

    } catch (err) {
      this._log.error('Error during file processing, preserving processing file for inspection', {
        file: fileName,
        error: err.message,
      });
      throw err;
    }
  }

  /**
   * Detect media type and convert/extract to mp3 as needed.
   * @param {string} filePath - Path in the processing directory
   * @param {string} tempDir - Temp directory for this file
   * @returns {Promise<string>} - Path to the mp3 file
   */
  async _prepareAudio(filePath, tempDir) {
    const ext = path.extname(filePath).toLowerCase();
    const baseName = path.basename(filePath, path.extname(filePath));
    const cfg = this._config.getAll();
    const videoExts = cfg.fileExtensionsVideo;
    const audioExts = cfg.fileExtensionsAudio;

    // Use ffprobe to detect actual media type
    const mediaInfo = await this._ffmpeg.detectMediaType(filePath);

    if (mediaInfo.type === 'unknown') {
      throw new Error(`Unsupported or unrecognized media file: ${path.basename(filePath)}`);
    }

    if (!mediaInfo.hasAudio) {
      throw new Error(`No audio stream found in file: ${path.basename(filePath)}`);
    }

    // If it's already mp3, use it directly
    if (ext === '.mp3' && mediaInfo.type === 'audio') {
      this._log.info('File is already mp3, using as-is');
      return filePath;
    }

    // Convert/extract to mp3
    const mp3Path = path.join(tempDir, `${baseName}.mp3`);
    this._log.info('Converting to mp3', {
      type: mediaInfo.type,
      sourceExt: ext,
      output: path.basename(mp3Path),
    });

    await this._ffmpeg.toMp3(filePath, mp3Path, {
      bitrate: cfg.audioBitrate,
      sampleRate: cfg.audioSampleRate,
      channels: cfg.audioChannels,
    });

    return mp3Path;
  }

  /**
   * List all supported media files in the input directory.
   * @returns {string[]}
   */
  _listInputFiles() {
    const cfg = this._config.getAll();
    const supportedExts = [...cfg.fileExtensionsVideo, ...cfg.fileExtensionsAudio];

    if (!fs.existsSync(this._inputDir)) {
      this._log.warn('Input directory does not exist', { dir: this._inputDir });
      return [];
    }

    const files = fs.readdirSync(this._inputDir)
      .filter(f => {
        const ext = path.extname(f).toLowerCase();
        return supportedExts.includes(ext);
      })
      .sort()
      .map(f => path.join(this._inputDir, f));

    this._log.debug('Found input files', { count: files.length, files: files.map(f => path.basename(f)) });
    return files;
  }

  /**
   * Ensure all required directories exist.
   */
  _ensureDirectories() {
    const dirs = [this._inputDir, this._outputDir, this._processingDir, this._tempDir];
    for (const dir of dirs) {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
        this._log.debug('Created directory', { dir });
      }
    }
  }

  /**
   * Remove a temporary directory and its contents.
   * @param {string} dirPath
   */
  _cleanupTempDir(dirPath) {
    try {
      if (fs.existsSync(dirPath)) {
        fs.rmSync(dirPath, { recursive: true, force: true });
        this._log.debug('Cleaned up temp directory', { dir: dirPath });
      }
    } catch (err) {
      this._log.warn('Failed to clean up temp directory', { dir: dirPath, error: err.message });
    }
  }
}

export { Pipeline };
