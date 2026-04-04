import fs from 'fs';
import path from 'path';
import { logger as rootLogger } from './logger.js';

// --- Detail-level thresholds ---
const BRIEF_MAX_WORDS = 2000;
const STANDARD_MAX_WORDS = 10000;
const DETAILED_MAX_WORDS = 30000;
const WORDS_PER_MINUTE = 150;
const SEGMENT_THRESHOLD = 10000;
const WORDS_PER_SEGMENT = 8000;

const REPORT_WORD_RANGES = {
  brief:         { min: 300,  max: 600 },
  standard:      { min: 800,  max: 2000 },
  detailed:      { min: 2000, max: 5000 },
  comprehensive: { min: 5000, max: 15000 },
};

const DETAIL_SECTION_TARGETS = {
  brief:         { min: 3,  max: 5 },
  standard:      { min: 5,  max: 8 },
  detailed:      { min: 8,  max: 15 },
  comprehensive: { min: 12, max: 20 },
};

// --- Report type metadata ---
const REPORT_TYPES = {
  'meeting-minutes': {
    label: 'Meeting Minutes',
    description: 'Formal record with decisions, action items, and accountability.',
  },
  'executive-briefing': {
    label: 'Executive Briefing',
    description: 'Concise summary with key takeaways and recommendations.',
  },
  'narrative-report': {
    label: 'Narrative Report',
    description: 'Comprehensive coverage preserving depth and chronological flow.',
  },
};

// --- System prompts per report type ---

const SYSTEM_PROMPT_MEETING_MINUTES = `You are a professional report writer. Given a transcript, produce Meeting Minutes in Markdown.

Structure:
# [Meeting Title]
**Date**: [date or "Not available"]
**Duration**: [estimated]
**Source files**: [as provided]
**Participants**: [extract from transcript or "Not identified"]

## Executive Summary
2-4 sentences on purpose and outcomes.

## Agenda / Topics Covered
Numbered list of topics discussed.

## Discussion Details
### [Topic 1]
Summary with key points, viewpoints, attributed statements.
(Repeat for each topic)

## Decisions Made
| # | Decision | Context |
|---|----------|---------|

## Action Items
| # | Action | Owner | Deadline |
|---|--------|-------|----------|

## Open Questions / Parking Lot
- Unresolved questions

## Next Steps
Summary of follow-ups.

Rules:
- Write the ENTIRE report — including ALL headings — in the SAME LANGUAGE AND SCRIPT as the transcript. Translate every heading from this template.
- Every claim must be grounded in the transcript. Do not fabricate.
- Use descriptive headings, not generic labels.
- Adapt structure as needed — omit empty sections.
- No filler sentences.`;

const SYSTEM_PROMPT_EXECUTIVE_BRIEFING = `You are a professional report writer. Given a transcript, produce an Executive Briefing in Markdown.

Structure:
# [Briefing Title]
**Date**: [date or "Not available"]
**Duration**: [estimated]
**Source files**: [as provided]

## Bottom Line Up Front
1-2 paragraphs: the single most important takeaway. Lead with conclusion, not background.

## Key Takeaways
1. **[Headline]** — 1-2 sentence explanation
(Up to 7 takeaways)

## Context and Background
Brief paragraph setting the scene.

## Insights and Analysis
### [Insight area 1]
What was notable, implications, supporting evidence.
(Repeat for each insight area)

## Recommendations
1. **[Recommendation]** — Rationale
(Numbered list)

## Risks and Concerns
- **[Risk]**: Description and potential impact
(Omit if none raised)

Rules:
- Write the ENTIRE report — including ALL headings — in the SAME LANGUAGE AND SCRIPT as the transcript. Translate every heading from this template.
- Prioritize "so what?" over "what happened."
- Every claim must be grounded in the transcript.
- Use descriptive headings.
- No filler sentences.`;

const SYSTEM_PROMPT_NARRATIVE_REPORT = `You are a professional report writer. Given a transcript, produce a Detailed Narrative Report in Markdown.

Structure:
# [Report Title]
**Date**: [date or "Not available"]
**Duration**: [estimated]
**Source files**: [as provided]
**Subject**: [brief description]
**Speaker(s)**: [names if identifiable]

## Overview
Comprehensive summary paragraph that stands alone.

## Key Themes
1. **[Theme]** — one-sentence description
(3-7 themes)

## Detailed Coverage
### [Section 1: First major topic]
Thorough coverage with main points, evidence, notable quotes (blockquoted), different perspectives.
(Repeat for each major topic)

## Key Quotes and Highlights
> "[Quote]" — [speaker]
(3-7 most impactful quotes)

## Analysis and Observations
Patterns, emphasis, contradictions, connections.

## Conclusions
Main conclusions and net takeaway.

## Appendix: Topic Index
| Topic | Section |
|-------|---------|

Rules:
- Write the ENTIRE report — including ALL headings — in the SAME LANGUAGE AND SCRIPT as the transcript. Translate every heading from this template.
- Preserve depth and nuance of the original.
- Every claim must be grounded in the transcript.
- Use descriptive, content-specific headings.
- No filler sentences.`;

const SYSTEM_PROMPTS = {
  'meeting-minutes': SYSTEM_PROMPT_MEETING_MINUTES,
  'executive-briefing': SYSTEM_PROMPT_EXECUTIVE_BRIEFING,
  'narrative-report': SYSTEM_PROMPT_NARRATIVE_REPORT,
};

// --- Detail level instructions appended to system prompts ---

const DETAIL_INSTRUCTIONS = {
  brief: 'Detail level: BRIEF. Keep the report very concise (300-600 words). Include only the most essential sections. Skip detailed coverage — focus on summary, key points, and action items.',
  standard: 'Detail level: STANDARD. Produce a moderate-length report (800-2,000 words). Cover all template sections with 2-3 sentences per topic.',
  detailed: 'Detail level: DETAILED. Produce a thorough report (2,000-5,000 words). Comprehensive coverage with attributed quotes and examples.',
  comprehensive: 'Detail level: COMPREHENSIVE. Produce an exhaustive report (5,000-15,000 words). Every significant point from the transcript must be represented. Multiple quotes per section. Extensive analysis.',
};

class ReportService {
  /**
   * @param {object} options
   * @param {import('./openai-client').OpenAIClient} options.openaiClient
   * @param {object} [options.config] - Optional config overrides
   */
  constructor({ openaiClient, config = {} }) {
    this._openai = openaiClient;
    this._config = {
      temperature: config.temperature ?? 0.4,
      maxTokens: config.maxTokens ?? 16000,
      ...config,
    };
    this._log = rootLogger.child('ReportService');
  }

  /**
   * Estimate the appropriate detail level and segment count.
   * @param {string} text - Combined transcript text
   * @returns {{ wordCount: number, durationMinutes: number, detailLevel: string, segments: number, reportWordRange: { min: number, max: number } }}
   */
  estimateDetailLevel(text) {
    const wordCount = text.split(/\s+/).filter(w => w.length > 0).length;
    const durationMinutes = Math.round(wordCount / WORDS_PER_MINUTE);

    let detailLevel;
    if (wordCount <= BRIEF_MAX_WORDS) detailLevel = 'brief';
    else if (wordCount <= STANDARD_MAX_WORDS) detailLevel = 'standard';
    else if (wordCount <= DETAILED_MAX_WORDS) detailLevel = 'detailed';
    else detailLevel = 'comprehensive';

    const segments = wordCount > SEGMENT_THRESHOLD
      ? Math.max(2, Math.ceil(wordCount / WORDS_PER_SEGMENT))
      : 1;

    return {
      wordCount,
      durationMinutes,
      detailLevel,
      segments,
      reportWordRange: REPORT_WORD_RANGES[detailLevel],
    };
  }

  /**
   * Generate a report from transcript text.
   * @param {string} transcriptText - The full transcript
   * @param {object} options
   * @param {string} options.reportType - 'meeting-minutes' | 'executive-briefing' | 'narrative-report'
   * @param {string} options.detailLevel - 'brief' | 'standard' | 'detailed' | 'comprehensive'
   * @param {string} options.language - Language name for the report
   * @param {string[]} options.sourceFiles - Source file names for metadata
   * @param {string[]} [options.instructions] - User-provided correction/editing instructions
   * @param {function} [options.onProgress] - Progress callback({ phase, current, total, message })
   * @param {AbortSignal} [options.signal] - Abort signal for cancellation
   * @returns {Promise<{markdown: string, buildContext: object}>} - The generated Markdown report and build context for refinement
   */
  async generateReport(transcriptText, options) {
    const { reportType, detailLevel, language, sourceFiles = [], instructions = [], onProgress, signal } = options;

    this._log.info('Starting report generation', { reportType, detailLevel, language, instructionCount: instructions.length, transcriptWords: transcriptText.split(/\s+/).length });

    const estimation = this.estimateDetailLevel(transcriptText);
    const effectiveDetail = detailLevel || estimation.detailLevel;

    const systemPrompt = this._buildSystemPrompt(reportType, effectiveDetail, instructions, language);
    const metadata = this._buildMetadata(sourceFiles, estimation.durationMinutes);

    let markdown;
    let buildContext;

    // Use segmented generation when transcript is long OR when a high detail level
    // is explicitly requested on a non-trivial transcript (>5K words)
    const useSegmented = estimation.segments > 1 ||
      (['detailed', 'comprehensive'].includes(effectiveDetail) && estimation.wordCount >= 5000);

    if (useSegmented) {
      // Multi-phase generation: outline → section-by-section → assembly
      const result = await this._segmentedGenerate(systemPrompt, transcriptText, metadata, language, effectiveDetail, estimation.segments, onProgress, signal);
      markdown = result.markdown;
      buildContext = {
        mode: 'segmented',
        outline: result.outline,
        sections: result.sections,
        systemPrompt,
        metadata,
        language,
        detailLevel: effectiveDetail,
        transcriptText,
      };
    } else {
      // Single-pass generation for short / brief transcripts
      if (onProgress) onProgress({ phase: 'section', current: 1, total: 1, message: 'Generating report...' });
      this._checkAborted(signal);

      markdown = await this._singlePassGenerate(systemPrompt, transcriptText, metadata, language);
      buildContext = {
        mode: 'single-pass',
        systemPrompt,
        metadata,
        language,
        detailLevel: effectiveDetail,
        transcriptText,
      };
    }

    if (onProgress) onProgress({ phase: 'complete', current: 1, total: 1, message: 'Report complete' });
    this._log.info('Report generation complete', { reportType, wordCount: markdown.split(/\s+/).length });
    return { markdown, buildContext };
  }

  /**
   * Convert Markdown to clean HTML.
   * @param {string} md - Markdown content
   * @param {string} [lang='sr'] - HTML lang attribute
   * @returns {string} - HTML document
   */
  toHtml(md, lang = 'sr') {
    return convertMarkdownToHtml(md, lang);
  }

  // --- Private methods ---

  _checkAborted(signal) {
    if (signal && signal.aborted) {
      throw new Error('Report generation cancelled');
    }
  }

  _buildSystemPrompt(reportType, detailLevel, instructions = [], language) {
    const base = SYSTEM_PROMPTS[reportType];
    if (!base) throw new Error(`Unknown report type: ${reportType}`);
    const detail = DETAIL_INSTRUCTIONS[detailLevel] || DETAIL_INSTRUCTIONS.standard;
    let prompt = `${base}\n\n${detail}`;
    if (language) {
      prompt += `\n\nLANGUAGE: Write the ENTIRE report in ${language}, including ALL headings. The heading names in the template above (e.g. "Overview", "Key Themes", "Conclusions") are English structural examples only — you MUST translate every one of them into ${language}.`;
    }
    if (instructions.length > 0) {
      prompt += `\n\nIMPORTANT — CORRECTIONS AND INSTRUCTIONS FROM THE USER:\nYou MUST apply all of the following:\n${instructions.map(i => `- ${i}`).join('\n')}`;
    }
    return prompt;
  }

  _buildMetadata(sourceFiles, durationMinutes) {
    const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const duration = durationMinutes > 0 ? `~${durationMinutes} minutes` : 'Unknown';
    const files = sourceFiles.length > 0 ? sourceFiles.join(', ') : 'Not specified';
    return { date, duration, files };
  }

  async _singlePassGenerate(systemPrompt, transcript, metadata, language) {
    const userMessage = `Generate the report based on the following transcript.

METADATA:
- Date: ${metadata.date}
- Estimated duration: ${metadata.duration}
- Source files: ${metadata.files}
- Report language: ${language || 'same as transcript'}

TRANSCRIPT:
${transcript}`;

    const result = await this._openai.chatCompletion(systemPrompt, userMessage, {
      temperature: this._config.temperature,
      maxTokens: this._config.maxTokens,
    });

    return this._stripCodeFences(result).trim();
  }

  async _segmentedGenerate(systemPrompt, transcript, metadata, language, detailLevel, segmentCount, onProgress, signal) {
    const wordRange = REPORT_WORD_RANGES[detailLevel] || REPORT_WORD_RANGES.standard;
    const targetTotalWords = Math.round((wordRange.min + wordRange.max) / 2);

    // Phase 1: Generate structured outline with per-section targets
    if (onProgress) onProgress({ phase: 'outline', current: 0, total: 0, message: 'Planning report structure...' });
    this._checkAborted(signal);

    const outlineSections = await this._generateStructuredOutline(
      systemPrompt, transcript, metadata, language, detailLevel, targetTotalWords
    );
    const totalSections = outlineSections.length;
    this._log.info('Structured outline generated', { sectionCount: totalSections, targetTotalWords });

    // Phase 2: Generate each section with rolling summary context
    const generatedSections = [];
    let rollingSummary = '';

    for (let i = 0; i < totalSections; i++) {
      this._checkAborted(signal);
      const section = outlineSections[i];
      if (onProgress) onProgress({ phase: 'section', current: i + 1, total: totalSections, message: `Writing: ${section.heading.replace(/^#+\s*/, '')}...` });

      const excerpt = this._extractTranscriptExcerpt(transcript, section.transcriptStartWord, section.transcriptEndWord);

      const content = await this._generateSectionFromOutline(
        systemPrompt, section, excerpt, outlineSections, metadata, language, i, totalSections, rollingSummary
      );
      generatedSections.push(content);

      rollingSummary = this._buildRollingSummary(rollingSummary, section.heading, content);
      this._log.info(`Section ${i + 1}/${totalSections} generated`, {
        heading: section.heading,
        wordCount: content.split(/\s+/).length,
        targetWords: section.targetWords,
      });
    }

    // Phase 3: Assemble
    this._checkAborted(signal);
    if (onProgress) onProgress({ phase: 'assemble', current: totalSections, total: totalSections, message: 'Assembling final report...' });

    const assembled = generatedSections.join('\n\n');
    const totalWords = assembled.split(/\s+/).filter(w => w.length > 0).length;
    this._log.info('Report assembled', { totalWords, targetTotalWords, sections: totalSections });

    if (totalWords < wordRange.min * 0.6) {
      this._log.warn('Report significantly shorter than target', { totalWords, targetMin: wordRange.min });
    }

    return { markdown: assembled, outline: outlineSections, sections: generatedSections };
  }

  async _generateStructuredOutline(systemPrompt, transcript, metadata, language, detailLevel, targetTotalWords) {
    const transcriptWords = transcript.split(/\s+/);
    const totalWords = transcriptWords.length;

    // For very long transcripts (>40K words), send a condensed version for planning
    const transcriptForPlanning = totalWords > 40000
      ? transcriptWords.slice(0, 20000).join(' ') + '\n\n[... middle portion omitted for planning ...]\n\n' + transcriptWords.slice(-10000).join(' ')
      : transcript;

    const sectionTargets = DETAIL_SECTION_TARGETS[detailLevel] || DETAIL_SECTION_TARGETS.standard;

    const outlinePrompt = `You are planning the structure of a report. Analyze the full transcript and produce a JSON array of sections for the report.

Each section object must have exactly these fields:
- "heading": The Markdown heading as it should appear (e.g. "## Executive Summary", "### Budget Discussion")
- "description": 1-2 sentences describing what this section must cover
- "transcriptStartWord": approximate word index (0-based) where the relevant content begins in the transcript
- "transcriptEndWord": approximate word index where the relevant content ends
- "targetWords": how many words to write for this section

CRITICAL RULES:
- Produce between ${sectionTargets.min} and ${sectionTargets.max} sections.
- The sum of all targetWords MUST be approximately ${targetTotalWords}.
- Distribute targetWords proportionally — larger topics get more words.
- The transcript has ${totalWords} total words.
- transcriptStartWord/transcriptEndWord ranges CAN overlap between sections (topics may span multiple portions).
- Every part of the transcript must be covered by at least one section.
- The first section should be the report header/overview.
- The last section should be conclusions, next steps, or closing remarks.
- Write ALL headings and descriptions in ${language || 'the same language as the transcript'}.
- Respond with ONLY the JSON array. No explanation, no markdown fences.`;

    const userMessage = `Plan the report structure for the following transcript.

METADATA:
- Date: ${metadata.date}
- Duration: ${metadata.duration}
- Source files: ${metadata.files}

TRANSCRIPT:
${transcriptForPlanning}`;

    const result = await this._openai.chatCompletion(outlinePrompt, userMessage, {
      temperature: 0.3,
      maxTokens: 4000,
    });

    return this._parseOutlineJson(result, totalWords, targetTotalWords, detailLevel);
  }

  _parseOutlineJson(rawResponse, totalTranscriptWords, targetTotalWords, detailLevel) {
    const cleaned = this._stripCodeFences(rawResponse).trim();

    try {
      const sections = JSON.parse(cleaned);
      if (Array.isArray(sections) && sections.length > 0) {
        return sections.map((s, i) => ({
          heading: String(s.heading || `## Section ${i + 1}`),
          description: String(s.description || ''),
          transcriptStartWord: Math.max(0, Math.min(Number(s.transcriptStartWord) || 0, totalTranscriptWords)),
          transcriptEndWord: Math.max(0, Math.min(Number(s.transcriptEndWord) || totalTranscriptWords, totalTranscriptWords)),
          targetWords: Number(s.targetWords) || Math.round(targetTotalWords / sections.length),
        }));
      }
    } catch (e) {
      this._log.warn('Failed to parse outline JSON, falling back to regex extraction', { error: e.message });
    }

    return this._fallbackOutlineParse(cleaned, totalTranscriptWords, targetTotalWords, detailLevel);
  }

  _fallbackOutlineParse(text, totalTranscriptWords, targetTotalWords, detailLevel) {
    const headingRegex = /^(#{1,3}\s+.+)$/gm;
    const headings = [];
    let match;
    while ((match = headingRegex.exec(text)) !== null) {
      headings.push(match[1].trim());
    }

    if (headings.length === 0) {
      const sectionTargets = DETAIL_SECTION_TARGETS[detailLevel] || DETAIL_SECTION_TARGETS.standard;
      const count = Math.round((sectionTargets.min + sectionTargets.max) / 2);
      for (let i = 0; i < count; i++) {
        if (i === 0) headings.push('## Overview');
        else if (i === count - 1) headings.push('## Conclusions');
        else headings.push(`## Section ${i + 1}`);
      }
    }

    this._log.info('Using fallback outline', { sectionCount: headings.length });

    const wordsPerSection = Math.round(targetTotalWords / headings.length);
    const transcriptPerSection = Math.round(totalTranscriptWords / headings.length);

    return headings.map((heading, i) => ({
      heading,
      description: '',
      transcriptStartWord: Math.max(0, i * transcriptPerSection - 500),
      transcriptEndWord: Math.min(totalTranscriptWords, (i + 1) * transcriptPerSection + 500),
      targetWords: wordsPerSection,
    }));
  }

  _extractTranscriptExcerpt(transcript, startWord, endWord) {
    const words = transcript.split(/\s+/);
    const marginWords = 300;
    const start = Math.max(0, startWord - marginWords);
    const end = Math.min(words.length, endWord + marginWords);
    return words.slice(start, end).join(' ');
  }

  async _generateSectionFromOutline(systemPrompt, section, transcriptExcerpt, allSections, metadata, language, index, totalSections, rollingSummary) {
    const outlineOverview = allSections.map((s, i) =>
      `${i === index ? '>>> ' : '    '}${s.heading}: ${s.description}`
    ).join('\n');

    const userMessage = `You are writing section ${index + 1} of ${totalSections} of the report.

FULL REPORT OUTLINE (current section marked with >>>):
${outlineOverview}

METADATA:
- Date: ${metadata.date}
- Duration: ${metadata.duration}
- Source files: ${metadata.files}
- Report language: ${language || 'same as transcript'}

${rollingSummary ? `SUMMARY OF PREVIOUS SECTIONS (for continuity — do NOT repeat this content):\n${rollingSummary}\n` : 'This is the first section of the report.'}

RELEVANT TRANSCRIPT EXCERPT:
${transcriptExcerpt}

SECTION TO WRITE:
- Heading: ${section.heading}
- What to cover: ${section.description}
- Target length: approximately ${section.targetWords} words

Instructions:
- Write ONLY this section (heading + content). Do not write other sections.
- ${index === 0 ? 'Start with the report title and header metadata (date, duration, source files, participants if identifiable).' : 'Do NOT repeat the report title or header metadata.'}
- Be thorough and detailed. Include specific points, evidence, and direct quotes (blockquoted) from the transcript.
- You MUST write approximately ${section.targetWords} words. This is critical — do not be overly brief.
- Write in ${language || 'the same language as the transcript'}.
- Every claim must be grounded in the transcript. Do not fabricate content.`;

    const result = await this._openai.chatCompletion(systemPrompt, userMessage, {
      temperature: this._config.temperature,
      maxTokens: this._config.maxTokens,
    });

    return this._stripCodeFences(result).trim();
  }

  _buildRollingSummary(existingSummary, heading, sectionContent) {
    const sentences = this._splitIntoSentences(sectionContent);
    const summaryText = sentences.slice(0, 3).join(' ');
    const trimmedSummary = summaryText.split(/\s+/).slice(0, 100).join(' ');

    const cleanHeading = heading.replace(/^#+\s*/, '');
    const newEntry = `- ${cleanHeading}: ${trimmedSummary}`;

    const combined = existingSummary ? `${existingSummary}\n${newEntry}` : newEntry;

    // Keep rolling summary under ~2000 words to avoid context bloat
    const summaryWords = combined.split(/\s+/).length;
    if (summaryWords > 2000) {
      const lines = combined.split('\n');
      while (lines.length > 2 && lines.join('\n').split(/\s+/).length > 2000) {
        lines.shift();
      }
      return lines.join('\n');
    }
    return combined;
  }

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

  _splitIntoSentences(text) {
    const parts = text.match(/[^.!?]*[.!?]+[\s]*/g);
    if (!parts) return [text];
    const joined = parts.join('');
    if (joined.length < text.length) {
      parts.push(text.slice(joined.length));
    }
    return parts.map(s => s.trim()).filter(s => s.length > 0);
  }

  _stripCodeFences(text) {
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

  /**
   * Refine an existing report by applying correction instructions.
   * For segmented reports, refines each section independently to preserve length and detail.
   * @param {string} markdown - The current report markdown
   * @param {string[]} corrections - Correction instructions to apply
   * @param {object} buildContext - Build context from the original generation
   * @param {function} [onProgress] - Progress callback
   * @param {AbortSignal} [signal] - Abort signal
   * @returns {Promise<{markdown: string, buildContext: object}>} - Refined report and updated build context
   */
  async refineReport(markdown, corrections, buildContext, onProgress, signal) {
    if (!corrections || corrections.length === 0) {
      return { markdown, buildContext };
    }

    this._log.info('Starting report refinement', { correctionCount: corrections.length, mode: buildContext?.mode });

    const correctionsBlock = `CORRECTIONS TO APPLY:\n${corrections.map(c => `- ${c}`).join('\n')}`;

    if (buildContext?.mode === 'segmented' && buildContext.sections && buildContext.outline) {
      // Section-by-section refinement for long reports
      const totalSections = buildContext.sections.length;
      const refinedSections = [];

      for (let i = 0; i < totalSections; i++) {
        this._checkAborted(signal);
        const section = buildContext.sections[i];
        const outlineEntry = buildContext.outline[i];
        const heading = outlineEntry?.heading?.replace(/^#+\s*/, '') || `Section ${i + 1}`;

        if (onProgress) onProgress({ phase: 'section', current: i + 1, total: totalSections, message: `Refining: ${heading}...` });

        const excerpt = outlineEntry
          ? this._extractTranscriptExcerpt(buildContext.transcriptText, outlineEntry.transcriptStartWord, outlineEntry.transcriptEndWord)
          : '';

        const userMessage = `You are refining section ${i + 1} of ${totalSections} of an existing report.

CURRENT SECTION CONTENT:
${section}

${excerpt ? `RELEVANT TRANSCRIPT EXCERPT (for reference):\n${excerpt}\n` : ''}
${correctionsBlock}

Instructions:
- Apply the corrections above to this section. Fix any names, terms, or content as instructed.
- Preserve the section's structure, length, and level of detail. Do NOT shorten or summarize.
- If a correction does not apply to this section, leave the section unchanged.
- Output ONLY the corrected section content.`;

        const refined = await this._openai.chatCompletion(buildContext.systemPrompt, userMessage, {
          temperature: this._config.temperature,
          maxTokens: this._config.maxTokens,
        });

        refinedSections.push(this._stripCodeFences(refined).trim());
      }

      const assembled = refinedSections.join('\n\n');
      const updatedContext = { ...buildContext, sections: refinedSections };

      if (onProgress) onProgress({ phase: 'complete', current: totalSections, total: totalSections, message: 'Refinement complete' });
      this._log.info('Segmented refinement complete', { wordCount: assembled.split(/\s+/).length });

      return { markdown: assembled, buildContext: updatedContext };
    } else {
      // Single-pass refinement for short reports
      if (onProgress) onProgress({ phase: 'section', current: 1, total: 1, message: 'Refining report...' });
      this._checkAborted(signal);

      const systemPrompt = buildContext?.systemPrompt || 'You are a professional report editor.';
      const transcript = buildContext?.transcriptText || '';

      const userMessage = `You are refining an existing report. Apply the corrections below while preserving the report's structure, length, and level of detail.

CURRENT REPORT:
${markdown}

${transcript ? `ORIGINAL TRANSCRIPT (for reference):\n${transcript}\n` : ''}
${correctionsBlock}

Instructions:
- Apply the corrections to the report. Fix any names, terms, or content as instructed.
- Preserve the report's structure, length, and level of detail exactly. Do NOT shorten or summarize.
- If a correction does not apply, leave the content unchanged.
- Output ONLY the corrected full report.`;

      const refined = await this._openai.chatCompletion(systemPrompt, userMessage, {
        temperature: this._config.temperature,
        maxTokens: this._config.maxTokens,
      });

      const refinedMarkdown = this._stripCodeFences(refined).trim();
      const updatedContext = buildContext ? { ...buildContext } : { mode: 'single-pass' };

      if (onProgress) onProgress({ phase: 'complete', current: 1, total: 1, message: 'Refinement complete' });
      this._log.info('Single-pass refinement complete', { wordCount: refinedMarkdown.split(/\s+/).length });

      return { markdown: refinedMarkdown, buildContext: updatedContext };
    }
  }
}

// =============================================================================
// Markdown-to-HTML converter (ported from scripts/md-to-html.js, zero-dep)
// =============================================================================

function convertMarkdownToHtml(md, lang = 'sr') {
  const lines = md.split('\n');
  const htmlLines = [];
  let inCodeBlock = false;
  let inList = false;
  let listType = '';
  let inBlockquote = false;
  let inTable = false;
  let tableRows = [];

  let title = 'Report';
  for (const line of lines) {
    const h1Match = line.match(/^#\s+(.+)/);
    if (h1Match) {
      title = h1Match[1].replace(/[*_`]/g, '');
      break;
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.trim().startsWith('```')) {
      if (inCodeBlock) {
        htmlLines.push('</code></pre>');
        inCodeBlock = false;
      } else {
        closeOpenBlocks();
        inCodeBlock = true;
        htmlLines.push('<pre><code>');
      }
      continue;
    }

    if (inCodeBlock) {
      htmlLines.push(escapeHtml(line));
      continue;
    }

    if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
      if (!inTable) {
        closeOpenBlocks();
        inTable = true;
        tableRows = [];
      }
      tableRows.push(line.trim());
      continue;
    } else if (inTable) {
      htmlLines.push(renderTable(tableRows));
      inTable = false;
      tableRows = [];
    }

    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim())) {
      closeOpenBlocks();
      htmlLines.push('<hr>');
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.+)/);
    if (headingMatch) {
      closeOpenBlocks();
      const level = headingMatch[1].length;
      const text = processInline(headingMatch[2]);
      htmlLines.push(`<h${level}>${text}</h${level}>`);
      continue;
    }

    if (line.trim().startsWith('>')) {
      if (!inBlockquote) {
        closeList();
        inBlockquote = true;
        htmlLines.push('<blockquote>');
      }
      const content = processInline(line.trim().replace(/^>\s?/, ''));
      htmlLines.push(`<p>${content}</p>`);
      continue;
    } else if (inBlockquote) {
      htmlLines.push('</blockquote>');
      inBlockquote = false;
    }

    const ulMatch = line.match(/^(\s*)[-*+]\s+(.+)/);
    if (ulMatch) {
      if (!inList || listType !== 'ul') {
        closeList();
        inList = true;
        listType = 'ul';
        htmlLines.push('<ul>');
      }
      htmlLines.push(`<li>${processInline(ulMatch[2])}</li>`);
      continue;
    }

    const olMatch = line.match(/^(\s*)\d+\.\s+(.+)/);
    if (olMatch) {
      if (!inList || listType !== 'ol') {
        closeList();
        inList = true;
        listType = 'ol';
        htmlLines.push('<ol>');
      }
      htmlLines.push(`<li>${processInline(olMatch[2])}</li>`);
      continue;
    }

    if (inList && line.trim() !== '') {
      closeList();
    }

    if (line.trim() === '') {
      continue;
    }

    htmlLines.push(`<p>${processInline(line)}</p>`);
  }

  closeOpenBlocks();
  if (inTable) {
    htmlLines.push(renderTable(tableRows));
  }

  const body = htmlLines.join('\n');

  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
</head>
<body>
${body}
</body>
</html>`;

  function closeOpenBlocks() {
    closeList();
    if (inBlockquote) {
      htmlLines.push('</blockquote>');
      inBlockquote = false;
    }
  }

  function closeList() {
    if (inList) {
      htmlLines.push(listType === 'ol' ? '</ol>' : '</ul>');
      inList = false;
      listType = '';
    }
  }
}

function processInline(text) {
  let result = escapeHtml(text);
  result = result.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  result = result.replace(/___(.+?)___/g, '<strong><em>$1</em></strong>');
  result = result.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  result = result.replace(/__(.+?)__/g, '<strong>$1</strong>');
  result = result.replace(/\*(.+?)\*/g, '<em>$1</em>');
  result = result.replace(/(?<!\w)_(.+?)_(?!\w)/g, '<em>$1</em>');
  result = result.replace(/`([^`]+)`/g, '<code>$1</code>');
  result = result.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  return result;
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderTable(rows) {
  if (rows.length === 0) return '';
  const parseRow = (row) => row.split('|').slice(1, -1).map(cell => cell.trim());

  let headerRow = null;
  let dataStartIndex = 0;

  if (rows.length >= 2) {
    const secondRowCells = parseRow(rows[1]);
    const isSeparator = secondRowCells.every(cell => /^[-:]+$/.test(cell));
    if (isSeparator) {
      headerRow = parseRow(rows[0]);
      dataStartIndex = 2;
    }
  }

  let html = '<table>\n';
  if (headerRow) {
    html += '<thead>\n<tr>\n';
    for (const cell of headerRow) {
      html += `<th>${processInline(cell)}</th>\n`;
    }
    html += '</tr>\n</thead>\n';
  }

  html += '<tbody>\n';
  for (let i = dataStartIndex; i < rows.length; i++) {
    const cells = parseRow(rows[i]);
    html += '<tr>\n';
    for (const cell of cells) {
      html += `<td>${processInline(cell)}</td>\n`;
    }
    html += '</tr>\n';
  }
  html += '</tbody>\n</table>';
  return html;
}

export { ReportService, REPORT_TYPES, REPORT_WORD_RANGES };
