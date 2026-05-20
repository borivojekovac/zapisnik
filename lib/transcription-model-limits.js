const DEFAULT_TRANSCRIPTION_MODEL_LIMITS = {
  'whisper-1': {
    maxFileSizeMb: 25,
    maxDurationSeconds: null,
  },
  'gpt-4o-transcribe': {
    maxFileSizeMb: 25,
    // Observed from the API error response. Keep configurable because this
    // duration cap is not currently listed in public OpenAI docs.
    maxDurationSeconds: 1400,
  },
  'gpt-4o-mini-transcribe': {
    maxFileSizeMb: 25,
    maxDurationSeconds: 1400,
  },
  'gpt-4o-transcribe-diarize': {
    maxFileSizeMb: 25,
    maxDurationSeconds: 1400,
  },
};

function coercePositiveNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function mergeLimit(base, override = {}) {
  const maxFileSizeMb = coercePositiveNumber(override.maxFileSizeMb) ?? base.maxFileSizeMb;
  const overrideDuration = override.maxDurationSeconds === null
    ? null
    : coercePositiveNumber(override.maxDurationSeconds);

  return {
    maxFileSizeMb,
    maxDurationSeconds: override.maxDurationSeconds === null
      ? null
      : overrideDuration ?? base.maxDurationSeconds,
  };
}

function getTranscriptionModelLimit(model, configuredLimits = {}) {
  const base = DEFAULT_TRANSCRIPTION_MODEL_LIMITS[model] || {
    maxFileSizeMb: DEFAULT_TRANSCRIPTION_MODEL_LIMITS['whisper-1'].maxFileSizeMb,
    maxDurationSeconds: null,
  };

  return mergeLimit(base, configuredLimits?.[model]);
}

function getEffectiveChunkDurationSeconds(config, modelLimit) {
  const configuredDuration = Math.max(1, Number(config.audioChunkDurationMinutes || 10) * 60);
  const margin = Math.max(0, Number(config.audioChunkSafetyMarginSeconds || 0));

  if (!modelLimit.maxDurationSeconds) {
    return configuredDuration;
  }

  const cappedDuration = Math.max(1, modelLimit.maxDurationSeconds - margin);
  return Math.min(configuredDuration, cappedDuration);
}

export {
  DEFAULT_TRANSCRIPTION_MODEL_LIMITS,
  getTranscriptionModelLimit,
  getEffectiveChunkDurationSeconds,
};
