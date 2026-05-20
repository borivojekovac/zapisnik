import fs from 'fs';
import os from 'os';
import path from 'path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Transcriber } from '../lib/transcriber.js';

function makeConfig(overrides = {}) {
  return {
    openaiTranscriptionModel: 'gpt-4o-transcribe',
    transcriptionLanguage: 'sr',
    targetScript: 'none',
    audioChunkDurationMinutes: 10,
    audioChunkOverlapSeconds: 30,
    audioChunkSafetyMarginSeconds: 60,
    audioFormat: 'mp3',
    audioBitrate: '64k',
    audioSampleRate: 16000,
    audioChannels: 1,
    transcriptionModelLimits: {
      'gpt-4o-transcribe': { maxFileSizeMb: 25, maxDurationSeconds: 1400 },
    },
    ...overrides,
  };
}

test('chunks files that are under size limit but over selected model duration limit', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zapisnik-transcriber-'));
  const mp3Path = path.join(tempDir, 'long.mp3');
  fs.writeFileSync(mp3Path, Buffer.alloc(1024));

  const calls = [];
  const transcriber = new Transcriber({
    openaiClient: {
      async transcribe(filePath) {
        calls.push(path.basename(filePath));
        return `text from ${path.basename(filePath)}`;
      },
    },
    ffmpeg: {
      async getDuration() {
        return 2355.084;
      },
      async splitAudio(_inputPath, outputDir, options) {
        assert.equal(options.chunkDurationSec, 600);
        assert.equal(options.overlapSec, 30);
        fs.mkdirSync(outputDir, { recursive: true });
        const first = path.join(outputDir, 'long_chunk_0000.mp3');
        const second = path.join(outputDir, 'long_chunk_0001.mp3');
        fs.writeFileSync(first, Buffer.alloc(1));
        fs.writeFileSync(second, Buffer.alloc(1));
        return [first, second];
      },
    },
    scriptConverter: {
      detectScript() {
        return 'unknown';
      },
      convert(text) {
        return text;
      },
    },
    config: makeConfig(),
  });

  const text = await transcriber.transcribe(mp3Path, tempDir);

  assert.equal(calls.length, 2);
  assert.match(text, /long_chunk_0000\.mp3/);
  assert.match(text, /long_chunk_0001\.mp3/);

  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('uses single request when file is within size and duration limits', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zapisnik-transcriber-'));
  const mp3Path = path.join(tempDir, 'short.mp3');
  fs.writeFileSync(mp3Path, Buffer.alloc(1024));

  let transcribeCount = 0;
  const transcriber = new Transcriber({
    openaiClient: {
      async transcribe(filePath) {
        transcribeCount++;
        return `text from ${path.basename(filePath)}`;
      },
    },
    ffmpeg: {
      async getDuration() {
        return 600;
      },
      async splitAudio() {
        throw new Error('splitAudio should not be called');
      },
    },
    scriptConverter: {
      detectScript() {
        return 'unknown';
      },
      convert(text) {
        return text;
      },
    },
    config: makeConfig(),
  });

  const text = await transcriber.transcribe(mp3Path, tempDir);

  assert.equal(transcribeCount, 1);
  assert.equal(text, 'text from short.mp3');

  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('caps overlap below effective chunk duration', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zapisnik-transcriber-'));
  const mp3Path = path.join(tempDir, 'tiny-cap.mp3');
  fs.writeFileSync(mp3Path, Buffer.alloc(1024));

  const transcriber = new Transcriber({
    openaiClient: {
      async transcribe() {
        return 'chunk text';
      },
    },
    ffmpeg: {
      async getDuration() {
        return 100;
      },
      async splitAudio(_inputPath, outputDir, options) {
        assert.equal(options.chunkDurationSec, 1);
        assert.equal(options.overlapSec, 0);
        fs.mkdirSync(outputDir, { recursive: true });
        const chunk = path.join(outputDir, 'tiny-cap_chunk_0000.mp3');
        fs.writeFileSync(chunk, Buffer.alloc(1));
        return [chunk];
      },
    },
    scriptConverter: {
      detectScript() {
        return 'unknown';
      },
      convert(text) {
        return text;
      },
    },
    config: makeConfig({
      audioChunkOverlapSeconds: 30,
      audioChunkSafetyMarginSeconds: 120,
      transcriptionModelLimits: {
        'gpt-4o-transcribe': { maxFileSizeMb: 25, maxDurationSeconds: 60 },
      },
    }),
  });

  const text = await transcriber.transcribe(mp3Path, tempDir);

  assert.equal(text, 'chunk text');

  fs.rmSync(tempDir, { recursive: true, force: true });
});
