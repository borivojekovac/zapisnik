import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getEffectiveChunkDurationSeconds,
  getTranscriptionModelLimit,
} from '../lib/transcription-model-limits.js';

test('returns selected model duration limits with config overrides', () => {
  const limit = getTranscriptionModelLimit('gpt-4o-transcribe', {
    'gpt-4o-transcribe': { maxDurationSeconds: 1200 },
  });

  assert.equal(limit.maxFileSizeMb, 25);
  assert.equal(limit.maxDurationSeconds, 1200);
});

test('clamps chunk duration below model duration limit with safety margin', () => {
  const chunkDurationSec = getEffectiveChunkDurationSeconds(
    { audioChunkDurationMinutes: 30, audioChunkSafetyMarginSeconds: 60 },
    { maxDurationSeconds: 1400 }
  );

  assert.equal(chunkDurationSec, 1340);
});

test('keeps configured chunk duration when model has no duration limit', () => {
  const chunkDurationSec = getEffectiveChunkDurationSeconds(
    { audioChunkDurationMinutes: 10, audioChunkSafetyMarginSeconds: 60 },
    { maxDurationSeconds: null }
  );

  assert.equal(chunkDurationSec, 600);
});

test('keeps chunk duration positive when safety margin exceeds model limit', () => {
  const chunkDurationSec = getEffectiveChunkDurationSeconds(
    { audioChunkDurationMinutes: 10, audioChunkSafetyMarginSeconds: 120 },
    { maxDurationSeconds: 60 }
  );

  assert.equal(chunkDurationSec, 1);
});
