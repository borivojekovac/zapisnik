import { logger as rootLogger } from './logger.js';

// --- Detail-level thresholds ---
const BRIEF_MAX_WORDS = 2000;
const STANDARD_MAX_WORDS = 10000;
const DETAILED_MAX_WORDS = 30000;
const WORDS_PER_MINUTE = 150;
const REPORT_WORD_RANGES = {
  brief:         { min: 300,  max: 600 },
  standard:      { min: 800,  max: 2000 },
  detailed:      { min: 2000, max: 5000 },
  comprehensive: { min: 4000, max: 8000 },
};

const DEFAULT_REPORT_FINAL_MAX_TOKENS_BY_DETAIL = {
  brief: 2500,
  standard: 6000,
  detailed: 12000,
  comprehensive: 24000,
};


// --- Report-type configuration ---
// Keep all type-specific behavior here. The generation pipeline below is generic:
// select config once, create an outline, then write the final report.
const REPORT_TYPE_CONFIGS = {
  'meeting-minutes': {
    label: 'Meeting Minutes',
    description: 'Formal record with decisions, action items, and accountability.',
    finalReportInstructions: `You are a professional meeting recorder and report writer. Produce formal Meeting Minutes in Markdown.

The report must read like an accountable record of a meeting, not like a generic summary.

Expected shape:
# [Meeting Title]
**Date**: [date or "Not available"]
**Duration**: [estimated]
**Source files**: [as provided]
**Participants**: [extract from transcript or "Not identified"]

## Executive Summary
2-4 sentences on the meeting purpose, major outcomes, and unresolved issues.

## Agenda / Topics Covered
Numbered list of actual topics discussed.

## Discussion Details
Use one subsection per real discussion topic. Summarize key points, viewpoints, attributed statements, and relevant context.

## Decisions Made
Use a table when decisions exist: #, Decision, Context.

## Action Items
Use a table when action items exist: #, Action, Owner, Deadline.

## Open Questions / Parking Lot
Unresolved questions or deferred items.

## Next Steps
Concrete follow-ups and expected sequence.

Rules:
- Write the entire report, including all headings, in the same language and script as the transcript. Translate every structural heading.
- Every claim must be grounded in the transcript. Do not fabricate decisions, owners, dates, deadlines, participants, or consensus.
- If the transcript does not identify an owner, deadline, participant, or decision, say that it was not identified or omit the unsupported field.
- Use descriptive topic headings, not generic labels.
- Adapt structure as needed and omit sections that are truly empty.
- No filler sentences.`,
    outlineInstructions: `Create a concrete Meeting Minutes outline from the transcript.

The outline must be organized around the actual topics, decisions, action items, open questions, and next steps found in the transcript. Avoid generic sections that do not name the real meeting content.

Outline rules:
- Include a title/header section.
- Include an executive summary section focused on purpose and outcomes.
- Include agenda/topics only if real topics were identified.
- Include one discussion section per major topic or a small group of closely related topics.
- Include decisions and action items sections when the transcript contains them. Use tables in the final report.
- Include open questions and next steps when supported.
- Keep unsupported or empty sections out of the outline.`,
    fallbackSections: [
      { heading: '# Meeting Minutes', sectionType: 'header-summary', purpose: 'Title, metadata, participants, and short meeting summary.' },
      { heading: '## Agenda / Topics Covered', sectionType: 'agenda', purpose: 'List the actual topics discussed.' },
      { heading: '## Discussion Details', sectionType: 'topic-discussion', purpose: 'Summarize the main discussion topics with grounded detail.' },
      { heading: '## Decisions Made', sectionType: 'decisions', purpose: 'Record decisions supported by the transcript.' },
      { heading: '## Action Items and Next Steps', sectionType: 'actions-next-steps', purpose: 'Record follow-up work, owners, deadlines, and next steps where known.' },
    ],
  },

  'executive-briefing': {
    label: 'Executive Briefing',
    description: 'Concise summary with key takeaways and recommendations.',
    finalReportInstructions: `You are a senior executive briefing writer. Produce an Executive Briefing in Markdown.

The report must help a decision-maker understand what matters, why it matters, what risks exist, and what should happen next. It is not meeting minutes and not a chronological recap.

Expected shape:
# [Briefing Title]
**Date**: [date or "Not available"]
**Duration**: [estimated]
**Source files**: [as provided]

## Bottom Line Up Front
1-2 paragraphs with the single most important conclusion. Lead with conclusion, not background.

## Key Takeaways
Up to 7 prioritized takeaways, each with a clear headline and concise explanation.

## Context and Background
Only the context needed to understand the implications.

## Insights and Analysis
Implications, tradeoffs, signals, and supporting evidence grouped by insight area.

## Recommendations
Specific recommended responses, with rationale and priority when supported.

## Risks and Concerns
Material risks, concerns, or unresolved issues raised by the transcript.

Rules:
- Write the entire report, including all headings, in the same language and script as the transcript. Translate every structural heading.
- Prioritize "so what?" over "what happened."
- Every claim must be grounded in the transcript. Do not fabricate recommendations or certainty beyond the evidence.
- Use descriptive headings.
- No filler sentences.`,
    outlineInstructions: `Create a concrete Executive Briefing outline from the transcript.

The outline must be organized by importance and implication, not chronology. Avoid generic recap sections.

Outline rules:
- Include a title/header section.
- Include a Bottom Line Up Front section with the strongest supported conclusion.
- Include prioritized key takeaways using actual transcript-grounded headlines.
- Include only enough context to make the briefing understandable.
- Include insight/analysis sections for material implications and tradeoffs.
- Include recommendations and risks when supported by the transcript.
- Do not create a meeting-minutes style agenda, decision log, or action-item log unless leadership action is the point.`,
    fallbackSections: [
      { heading: '# Executive Briefing', sectionType: 'header-bottom-line', purpose: 'Title, metadata, and bottom-line conclusion.' },
      { heading: '## Key Takeaways', sectionType: 'key-takeaways', purpose: 'Prioritized takeaways and their implications.' },
      { heading: '## Context and Analysis', sectionType: 'context-analysis', purpose: 'Brief context and executive implications.' },
      { heading: '## Recommendations', sectionType: 'recommendations', purpose: 'Recommended responses grounded in the transcript.' },
      { heading: '## Risks and Concerns', sectionType: 'risks', purpose: 'Material risks, concerns, and decisions needed.' },
    ],
  },

  'narrative-report': {
    label: 'Narrative Report',
    description: 'Comprehensive coverage preserving depth and chronological flow.',
    finalReportInstructions: `You are a professional long-form report writer. Produce a Detailed Narrative Report in Markdown.

The report must preserve the development of ideas, sequence, nuance, important quotes, themes, and tensions. It is not meeting minutes and not an executive briefing.

Expected shape:
# [Report Title]
**Date**: [date or "Not available"]
**Duration**: [estimated]
**Source files**: [as provided]
**Subject**: [brief description]
**Speaker(s)**: [names if identifiable]

## Overview
Comprehensive summary paragraph that stands alone.

## Key Themes
3-7 themes with concise descriptions.

## Detailed Coverage
Chronological or thematic sections that preserve depth, evidence, notable quotes, and different perspectives.

## Key Quotes and Highlights
Important direct quotes only when available in the transcript.

## Analysis and Observations
Patterns, emphasis, contradictions, connections, and implications grounded in the transcript.

## Conclusions
Main conclusions and net takeaway.

## Appendix: Topic Index
Useful index mapping topics to sections when the report is detailed enough.

Rules:
- Write the entire report, including all headings, in the same language and script as the transcript. Translate every structural heading.
- Preserve depth and nuance of the original.
- Every claim must be grounded in the transcript. Do not fabricate quotes.
- Use descriptive, content-specific headings.
- No filler sentences.`,
    outlineInstructions: `Create a concrete Detailed Narrative Report outline from the transcript.

The outline must preserve how the subject develops through the transcript while also surfacing themes and tensions. Avoid a generic summary structure that loses the actual content.

Outline rules:
- Include a title/header section.
- Include an overview and key themes.
- Include detailed coverage sections named after actual stages, topics, or turning points from the chronology.
- Choose chronological organization unless the transcript clearly supports a better thematic organization.
- Include quotes/highlights when reliable quotes exist.
- Include analysis/observations and conclusions.
- Include a topic index only when useful for detailed or comprehensive reports.`,
    fallbackSections: [
      { heading: '# Narrative Report', sectionType: 'header-overview', purpose: 'Title, metadata, subject, speakers, and overview.' },
      { heading: '## Key Themes', sectionType: 'key-themes', purpose: 'Identify and explain the major themes.' },
      { heading: '## Detailed Coverage', sectionType: 'detailed-coverage', purpose: 'Cover the transcript in chronological or thematic detail.' },
      { heading: '## Analysis and Observations', sectionType: 'analysis-observations', purpose: 'Discuss patterns, tensions, and connections.' },
      { heading: '## Conclusions', sectionType: 'conclusions', purpose: 'Summarize the main conclusions and net takeaway.' },
    ],
  },
};

const REPORT_TYPES = Object.fromEntries(
  Object.entries(REPORT_TYPE_CONFIGS).map(([id, config]) => [
    id,
    { label: config.label, description: config.description },
  ])
);

// --- Detail level instructions appended to system prompts ---
const DETAIL_INSTRUCTIONS = {
  brief: 'Detail level: BRIEF. Keep the report very concise (300-600 words). Include only the most essential sections, while preserving the report type-specific purpose.',
  standard: 'Detail level: STANDARD. Produce a moderate-length report (800-2,000 words). Cover the outlined sections with focused detail.',
  detailed: 'Detail level: DETAILED. Produce a thorough report (2,000-5,000 words). Include supporting evidence, examples, and quotes where appropriate for this report type.',
  comprehensive: 'Detail level: COMPREHENSIVE. Produce the most detailed bounded one-pass report possible (4,000-8,000 words). Represent all significant points that matter for this report type, with extensive grounded detail, while avoiding repetition and filler.',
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
      maxTokens: config.maxTokens ?? 6000,
      outlineMaxTokens: config.outlineMaxTokens ?? 3000,
      finalMaxTokensByDetail: {
        ...DEFAULT_REPORT_FINAL_MAX_TOKENS_BY_DETAIL,
        ...(config.finalMaxTokensByDetail || {}),
      },
      refinementMaxTokens: config.refinementMaxTokens ?? config.maxTokens ?? 6000,
      ...config,
    };
    this._log = rootLogger.child('ReportService');
  }

  /**
   * Estimate the appropriate detail level.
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

    // Kept for UI/API compatibility; report generation is always two-pass now.
    const segments = 1;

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
    const reportConfig = this._getReportConfig(reportType);
    const estimation = this.estimateDetailLevel(transcriptText);
    const effectiveDetail = detailLevel || estimation.detailLevel;

    this._log.info('Starting report generation', {
      reportType,
      detailLevel,
      language,
      instructionCount: instructions.length,
      transcriptWords: transcriptText.split(/\s+/).length,
      outlineMaxTokens: this._config.outlineMaxTokens,
      finalMaxTokens: this._getFinalMaxTokens(effectiveDetail),
    });

    const metadata = this._buildMetadata(sourceFiles, estimation.durationMinutes);
    const systemPrompt = this._buildSystemPrompt(reportConfig, effectiveDetail, instructions, language);
    const wordRange = REPORT_WORD_RANGES[effectiveDetail] || REPORT_WORD_RANGES.standard;
    const targetTotalWords = Math.round((wordRange.min + wordRange.max) / 2);

    const outline = await this._generateReportOutline(
      reportConfig,
      transcriptText,
      metadata,
      language,
      effectiveDetail,
      targetTotalWords,
      onProgress,
      signal
    );

    const markdown = await this._generateFinalReportFromOutline(
      reportConfig,
      systemPrompt,
      outline,
      transcriptText,
      metadata,
      language,
      effectiveDetail,
      targetTotalWords,
      onProgress,
      signal
    );

    this._checkAborted(signal);
    const wordCount = markdown.split(/\s+/).filter(w => w.length > 0).length;

    if (wordCount < wordRange.min * 0.6) {
      this._log.warn('Report significantly shorter than target', { wordCount, targetMin: wordRange.min });
    }

    const buildContext = {
      mode: 'two-pass',
      reportType,
      outline,
      markdown,
      systemPrompt,
      metadata,
      language,
      detailLevel: effectiveDetail,
      transcriptText,
    };

    if (onProgress) onProgress({ phase: 'complete', current: 1, total: 1, message: 'Report complete' });
    this._log.info('Report generation complete', { reportType, wordCount });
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

  _getReportConfig(reportType) {
    const config = REPORT_TYPE_CONFIGS[reportType];
    if (!config) throw new Error(`Unknown report type: ${reportType}`);
    return config;
  }

  _checkAborted(signal) {
    if (signal && signal.aborted) {
      throw new Error('Report generation cancelled');
    }
  }

  _buildSystemPrompt(reportConfig, detailLevel, instructions = [], language) {
    const detail = DETAIL_INSTRUCTIONS[detailLevel] || DETAIL_INSTRUCTIONS.standard;
    let prompt = `${reportConfig.finalReportInstructions}\n\n${detail}`;

    if (language) {
      prompt += `\n\nLANGUAGE: Write the entire report in ${language}, including all headings. The heading names in the templates above are structural examples only; translate every one of them into ${language}.`;
    }

    if (instructions.length > 0) {
      prompt += `\n\nIMPORTANT - CORRECTIONS AND INSTRUCTIONS FROM THE USER:\nYou MUST apply all of the following:\n${instructions.map(i => `- ${i}`).join('\n')}`;
    }

    return prompt;
  }

  _buildMetadata(sourceFiles, durationMinutes) {
    const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const duration = durationMinutes > 0 ? `~${durationMinutes} minutes` : 'Unknown';
    const files = sourceFiles.length > 0 ? sourceFiles.join(', ') : 'Not specified';
    return { date, duration, files };
  }

  _getFinalMaxTokens(detailLevel) {
    return Number(this._config.finalMaxTokensByDetail?.[detailLevel])
      || Number(this._config.maxTokens)
      || DEFAULT_REPORT_FINAL_MAX_TOKENS_BY_DETAIL.standard;
  }

  async _generateReportOutline(reportConfig, transcript, metadata, language, detailLevel, targetTotalWords, onProgress, signal) {
    this._checkAborted(signal);
    if (onProgress) {
      onProgress({ phase: 'outline', current: 1, total: 2, message: `Creating ${reportConfig.label} outline...` });
    }

    const wordRange = REPORT_WORD_RANGES[detailLevel] || REPORT_WORD_RANGES.standard;
    const systemPrompt = `You are a report architect. Create a short, concrete outline for a ${reportConfig.label}.

${reportConfig.outlineInstructions}

Outline rules:
- This is an outline only. Do not write report prose.
- Use the transcript as the factual source.
- The outline must define the exact final Markdown section headings.
- Include content-specific section names where the transcript supports them.
- Describe what each section should contain and the level of detail expected.
- Keep the outline short enough to be used as instructions for a second pass.
- Do not mention internal pipeline mechanics.
- Write all headings and descriptions in ${language || 'the same language and script as the transcript'}.
- Return valid JSON only. No markdown fences, no commentary.

Outline schema:
{
  "title": "content-specific report title",
  "targetLength": "brief description of expected final length",
  "sections": [
    {
      "heading": "Markdown heading exactly as it should appear",
      "purpose": "what this exact section must accomplish",
      "contentDescription": "specific transcript-grounded content to include",
      "levelOfDetail": "concise | focused | thorough | extensive",
      "requiredElements": ["specific elements this section must include"]
    }
  ],
  "avoid": ["unsupported or out-of-scope content to avoid"]
}`;

    const userMessage = `Create the outline for the final report.

METADATA:
- Date: ${metadata.date}
- Estimated duration: ${metadata.duration}
- Source files: ${metadata.files}
- Report language: ${language || 'same as transcript'}
- Detail level: ${detailLevel}
- Target final report length: ${wordRange.min}-${wordRange.max} words, aiming around ${targetTotalWords} words

TRANSCRIPT:
${transcript}`;

    const result = await this._openai.chatCompletion(systemPrompt, userMessage, {
      temperature: 0.2,
      maxTokens: this._config.outlineMaxTokens,
    });

    return this._parseOutlineJson(result, reportConfig);
  }

  _parseOutlineJson(rawResponse, reportConfig) {
    const parsed = this._parseJsonOrFallback(rawResponse, null);
    const rawSections = Array.isArray(parsed) ? parsed : parsed?.sections;

    if (Array.isArray(rawSections) && rawSections.length > 0) {
      return {
        title: String(parsed?.title || reportConfig.label),
        targetLength: String(parsed?.targetLength || ''),
        sections: rawSections.map((section, index) => ({
          heading: this._normalizeHeading(section?.heading, index),
          purpose: String(section?.purpose || ''),
          contentDescription: String(section?.contentDescription || section?.description || ''),
          levelOfDetail: String(section?.levelOfDetail || ''),
          requiredElements: this._normalizeStringArray(section?.requiredElements),
        })),
        avoid: this._normalizeStringArray(parsed?.avoid),
      };
    }

    this._log.warn('Failed to parse report outline JSON, using type-specific fallback outline');
    return {
      title: reportConfig.label,
      targetLength: '',
      sections: (reportConfig.fallbackSections || []).map((section, index) => ({
        heading: this._normalizeHeading(section.heading, index),
        purpose: section.purpose || '',
        contentDescription: section.purpose || '',
        levelOfDetail: '',
        requiredElements: [],
      })),
      avoid: [],
    };
  }

  async _generateFinalReportFromOutline(reportConfig, systemPrompt, outline, transcript, metadata, language, detailLevel, targetTotalWords, onProgress, signal) {
    this._checkAborted(signal);
    if (onProgress) {
      onProgress({ phase: 'final', current: 2, total: 2, message: `Writing final ${reportConfig.label}...` });
    }

    const wordRange = REPORT_WORD_RANGES[detailLevel] || REPORT_WORD_RANGES.standard;
    const outlineMarkdown = this._formatOutlineForPrompt(outline);
    const userMessage = `Write the final ${reportConfig.label} in one complete Markdown document.

METADATA:
- Date: ${metadata.date}
- Duration: ${metadata.duration}
- Source files: ${metadata.files}
- Report language: ${language || 'same as transcript'}
- Detail level: ${detailLevel}
- Target length: ${wordRange.min}-${wordRange.max} words, aiming around ${targetTotalWords} words

OUTLINE TO FOLLOW:
${outlineMarkdown}

ORIGINAL TRANSCRIPT:
${transcript}

Instructions:
- Use the outline for structure and section names.
- Use the original transcript as the factual authority.
- Write the entire final report now, not section notes and not an outline.
- Keep every claim grounded in the transcript.
- Do not mention internal pipeline details.
- Do not fabricate facts, quotes, decisions, recommendations, dates, owners, or deadlines.
- If the transcript does not support a planned section, omit unsupported details or state the limitation briefly.
- Write in ${language || 'the same language and script as the transcript'}.
- Output only the final Markdown report.`;

    const result = await this._openai.chatCompletion(systemPrompt, userMessage, {
      temperature: this._config.temperature,
      maxTokens: this._getFinalMaxTokens(detailLevel),
    });

    return this._stripCodeFences(result).trim();
  }

  _formatOutlineForPrompt(outline) {
    const lines = [`Title: ${outline.title || 'Report'}`];
    if (outline.targetLength) lines.push(`Target length: ${outline.targetLength}`);
    lines.push('Sections:');
    for (const section of outline.sections || []) {
      lines.push(`- ${section.heading}`);
      if (section.purpose) lines.push(`  Purpose: ${section.purpose}`);
      if (section.contentDescription) lines.push(`  Content: ${section.contentDescription}`);
      if (section.levelOfDetail) lines.push(`  Detail: ${section.levelOfDetail}`);
      if (section.requiredElements?.length) lines.push(`  Must include: ${section.requiredElements.join('; ')}`);
    }
    if (outline.avoid?.length) {
      lines.push(`Avoid: ${outline.avoid.join('; ')}`);
    }
    return lines.join('\n');
  }

  _stripCodeFences(text) {
    const trimmed = String(text || '').trim();
    if (trimmed.startsWith('```')) {
      const firstNewline = trimmed.indexOf('\n');
      const lastFence = trimmed.lastIndexOf('```');
      if (lastFence > firstNewline) {
        return trimmed.slice(firstNewline + 1, lastFence).trim();
      }
    }
    return String(text || '');
  }

  _parseJsonOrFallback(rawResponse, fallback) {
    const cleaned = this._stripCodeFences(rawResponse).trim();
    try {
      return JSON.parse(cleaned);
    } catch (directError) {
      const objectStart = cleaned.indexOf('{');
      const objectEnd = cleaned.lastIndexOf('}');
      const arrayStart = cleaned.indexOf('[');
      const arrayEnd = cleaned.lastIndexOf(']');

      const candidates = [];
      if (objectStart !== -1 && objectEnd > objectStart) {
        candidates.push(cleaned.slice(objectStart, objectEnd + 1));
      }
      if (arrayStart !== -1 && arrayEnd > arrayStart) {
        candidates.push(cleaned.slice(arrayStart, arrayEnd + 1));
      }

      for (const candidate of candidates) {
        try {
          return JSON.parse(candidate);
        } catch {
          // Try next candidate.
        }
      }

      this._log.warn('Failed to parse JSON response', { error: directError.message });
      return fallback;
    }
  }

  _normalizeHeading(value, index) {
    const heading = String(value || `## Section ${index + 1}`).trim();
    return /^#{1,6}\s+/.test(heading) ? heading : `## ${heading}`;
  }

  _normalizeStringArray(value) {
    if (!Array.isArray(value)) return [];
    return value
      .map(item => String(item || '').trim())
      .filter(Boolean);
  }


  /**
   * Refine an existing report by applying correction instructions.
   * Refine the complete report using stored outline/transcript context.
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

    if (onProgress) onProgress({ phase: 'refine', current: 1, total: 1, message: 'Refining report...' });
    this._checkAborted(signal);

    const systemPrompt = buildContext?.systemPrompt || 'You are a professional report editor.';
    const transcript = buildContext?.transcriptText || '';
    const outline = buildContext?.outline ? this._formatOutlineForPrompt(buildContext.outline) : '';

    const userMessage = `You are refining an existing report. Apply the corrections below while preserving the report's structure, length, and level of detail.

CURRENT REPORT:
${markdown}

${outline ? `ORIGINAL REPORT OUTLINE:\n${outline}\n` : ''}
${transcript ? `ORIGINAL TRANSCRIPT (for reference):\n${transcript}\n` : ''}
${correctionsBlock}

Instructions:
- Apply the corrections to the report. Fix any names, terms, or content as instructed.
- Preserve the report's structure, length, report type, and level of detail exactly. Do not shorten or summarize.
- If a correction does not apply, leave the content unchanged.
- Output only the corrected full report.`;

    const refined = await this._openai.chatCompletion(systemPrompt, userMessage, {
      temperature: this._config.temperature,
      maxTokens: this._config.refinementMaxTokens,
    });

    const refinedMarkdown = this._stripCodeFences(refined).trim();
    const updatedContext = buildContext ? { ...buildContext } : { mode: 'full-report-refinement' };

    if (onProgress) onProgress({ phase: 'complete', current: 1, total: 1, message: 'Refinement complete' });
    this._log.info('Full-report refinement complete', { wordCount: refinedMarkdown.split(/\s+/).length });

    return { markdown: refinedMarkdown, buildContext: updatedContext };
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
  return String(text)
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
