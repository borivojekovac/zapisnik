#!/usr/bin/env node

/**
 * Estimates the appropriate detail level and segment count for report generation
 * based on the word count of a transcript file.
 *
 * Usage:
 *   node estimate-detail-level.js <transcript-file>
 *
 * Output: JSON to stdout with recommendation.
 */

import fs from 'fs';
import path from 'path';

// Thresholds — configurable constants
const BRIEF_MAX_WORDS = 2000;           // Up to ~5 minutes of speech
const STANDARD_MAX_WORDS = 10000;       // Up to ~30 minutes
const DETAILED_MAX_WORDS = 30000;       // Up to ~90 minutes
// Above DETAILED_MAX_WORDS → comprehensive

const WORDS_PER_MINUTE_SPEECH = 150;    // Average speech rate

const SEGMENT_THRESHOLD = 10000;        // Start segmenting above this
const WORDS_PER_SEGMENT = 8000;         // Target transcript words per report segment

function main() {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.error('Usage: node estimate-detail-level.js <transcript-file>');
    process.exit(1);
  }

  const filePath = path.resolve(args[0]);

  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    process.exit(1);
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const words = content.split(/\s+/).filter(w => w.length > 0);
  const wordCount = words.length;
  const estimatedDurationMinutes = Math.round(wordCount / WORDS_PER_MINUTE_SPEECH);

  let recommendedDetailLevel;
  if (wordCount <= BRIEF_MAX_WORDS) {
    recommendedDetailLevel = 'brief';
  } else if (wordCount <= STANDARD_MAX_WORDS) {
    recommendedDetailLevel = 'standard';
  } else if (wordCount <= DETAILED_MAX_WORDS) {
    recommendedDetailLevel = 'detailed';
  } else {
    recommendedDetailLevel = 'comprehensive';
  }

  let recommendedSegments = 1;
  if (wordCount > SEGMENT_THRESHOLD) {
    recommendedSegments = Math.max(2, Math.ceil(wordCount / WORDS_PER_SEGMENT));
  }

  // Recommended report word count ranges
  const reportWordRanges = {
    brief: { min: 300, max: 600 },
    standard: { min: 800, max: 2000 },
    detailed: { min: 2000, max: 5000 },
    comprehensive: { min: 5000, max: 15000 },
  };

  const range = reportWordRanges[recommendedDetailLevel];

  const result = {
    filePath,
    wordCount,
    estimatedDurationMinutes,
    recommendedDetailLevel,
    recommendedSegments,
    recommendedReportWords: {
      min: range.min,
      max: range.max,
    },
  };

  console.log(JSON.stringify(result, null, 2));
}

main();
