import { execFile } from 'child_process';
import path from 'path';
import fs from 'fs';
import { logger as rootLogger } from './logger.js';

class FFmpeg {
  /**
   * @param {object} options
   * @param {string} options.ffmpegPath - Path to ffmpeg binary
   * @param {string} options.ffprobePath - Path to ffprobe binary
   * @param {number} options.execTimeoutMs - Timeout for ffmpeg commands
   * @param {number} options.probeTimeoutMs - Timeout for ffprobe commands
   */
  constructor({ ffmpegPath, ffprobePath, execTimeoutMs, probeTimeoutMs }) {
    this._ffmpegPath = path.resolve(ffmpegPath);
    this._ffprobePath = path.resolve(ffprobePath);
    this._execTimeoutMs = execTimeoutMs;
    this._probeTimeoutMs = probeTimeoutMs;
    this._log = rootLogger.child('FFmpeg');

    this._log.debug('Initialized', {
      ffmpeg: this._ffmpegPath,
      ffprobe: this._ffprobePath,
      execTimeout: this._execTimeoutMs,
      probeTimeout: this._probeTimeoutMs,
    });
  }

  /**
   * Run ffprobe and return parsed JSON metadata for a file.
   * @param {string} filePath
   * @returns {Promise<object>}
   */
  async probe(filePath) {
    this._log.debug('Probing file', { filePath });
    const args = [
      '-v', 'quiet',
      '-print_format', 'json',
      '-show_format',
      '-show_streams',
      filePath,
    ];
    const result = await this._exec(this._ffprobePath, args, this._probeTimeoutMs);
    try {
      const parsed = JSON.parse(result.stdout);
      this._log.debug('Probe result', {
        format: parsed.format?.format_name,
        duration: parsed.format?.duration,
        streams: parsed.streams?.length,
      });
      return parsed;
    } catch (err) {
      this._log.error('Failed to parse ffprobe output', { error: err.message, stdout: result.stdout.slice(0, 500) });
      throw new Error(`ffprobe returned invalid JSON: ${err.message}`);
    }
  }

  /**
   * Detect whether a file is video, audio, or unknown.
   * @param {string} filePath
   * @returns {Promise<{type: 'video'|'audio'|'unknown', hasAudio: boolean, duration: number}>}
   */
  async detectMediaType(filePath) {
    const info = await this.probe(filePath);
    const streams = info.streams || [];
    const hasVideo = streams.some(s => s.codec_type === 'video');
    const hasAudio = streams.some(s => s.codec_type === 'audio');
    const duration = parseFloat(info.format?.duration || '0');

    let type = 'unknown';
    if (hasVideo) type = 'video';
    else if (hasAudio) type = 'audio';

    this._log.info('Detected media type', { filePath: path.basename(filePath), type, hasAudio, duration });
    return { type, hasAudio, duration };
  }

  /**
   * Extract or convert audio to mp3.
   * @param {string} inputPath
   * @param {string} outputPath
   * @param {object} options
   * @param {string} options.bitrate
   * @param {number} options.sampleRate
   * @param {number} options.channels
   * @returns {Promise<string>} outputPath
   */
  async toMp3(inputPath, outputPath, { bitrate, sampleRate, channels }) {
    this._log.info('Converting to mp3', { input: path.basename(inputPath), output: path.basename(outputPath) });
    const args = [
      '-y',
      '-i', inputPath,
      '-vn',
      '-acodec', 'libmp3lame',
      '-ab', bitrate,
      '-ar', String(sampleRate),
      '-ac', String(channels),
      outputPath,
    ];
    await this._exec(this._ffmpegPath, args, this._execTimeoutMs);
    this._log.info('Conversion complete', { output: path.basename(outputPath) });
    return outputPath;
  }

  /**
   * Get the duration of a media file in seconds.
   * @param {string} filePath
   * @returns {Promise<number>}
   */
  async getDuration(filePath) {
    const info = await this.probe(filePath);
    const duration = parseFloat(info.format?.duration || '0');
    this._log.debug('Got duration', { filePath: path.basename(filePath), duration });
    return duration;
  }

  /**
   * Split an audio file into chunks with overlap.
   * @param {string} inputPath
   * @param {string} outputDir - Directory to write chunks into
   * @param {object} options
   * @param {number} options.chunkDurationSec - Duration of each chunk in seconds
   * @param {number} options.overlapSec - Overlap between chunks in seconds
   * @param {string} options.format - Output format (e.g. 'mp3')
   * @param {string} options.bitrate
   * @param {number} options.sampleRate
   * @param {number} options.channels
   * @returns {Promise<string[]>} - Ordered list of chunk file paths
   */
  async splitAudio(inputPath, outputDir, { chunkDurationSec, overlapSec, format, bitrate, sampleRate, channels }) {
    const totalDuration = await this.getDuration(inputPath);
    this._log.info('Splitting audio', {
      file: path.basename(inputPath),
      totalDuration,
      chunkDuration: chunkDurationSec,
      overlap: overlapSec,
    });

    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const baseName = path.basename(inputPath, path.extname(inputPath));
    const chunks = [];
    let startSec = 0;
    let chunkIndex = 0;

    while (startSec < totalDuration) {
      const chunkFile = path.join(outputDir, `${baseName}_chunk_${String(chunkIndex).padStart(4, '0')}.${format}`);
      const duration = Math.min(chunkDurationSec, totalDuration - startSec);

      const args = [
        '-y',
        '-i', inputPath,
        '-ss', String(startSec),
        '-t', String(duration),
        '-acodec', 'libmp3lame',
        '-ab', bitrate,
        '-ar', String(sampleRate),
        '-ac', String(channels),
        chunkFile,
      ];

      this._log.debug(`Extracting chunk ${chunkIndex}`, { start: startSec, duration, output: path.basename(chunkFile) });
      await this._exec(this._ffmpegPath, args, this._execTimeoutMs);
      chunks.push(chunkFile);

      chunkIndex++;
      startSec += chunkDurationSec - overlapSec;
    }

    this._log.info('Audio split complete', { totalChunks: chunks.length });
    return chunks;
  }

  /**
   * Execute an ffmpeg/ffprobe binary with arguments.
   * @param {string} bin - Path to binary
   * @param {string[]} args
   * @param {number} timeoutMs
   * @returns {Promise<{stdout: string, stderr: string}>}
   */
  _exec(bin, args, timeoutMs) {
    return new Promise((resolve, reject) => {
      this._log.debug('Exec', { bin: path.basename(bin), args: args.join(' ') });

      const proc = execFile(bin, args, {
        encoding: 'utf8',
        windowsHide: true,
        timeout: timeoutMs,
        maxBuffer: 10 * 1024 * 1024,
      }, (error, stdout, stderr) => {
        if (error) {
          this._log.error('Exec failed', { bin: path.basename(bin), code: error.code, message: error.message, stderr: stderr?.slice(0, 1000) });
          return reject(new Error(`${path.basename(bin)} failed (code ${error.code}): ${error.message}`));
        }
        resolve({ stdout, stderr });
      });
    });
  }
}

export { FFmpeg };
