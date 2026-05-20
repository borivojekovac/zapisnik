import test from 'node:test';
import assert from 'node:assert/strict';
import { ReportService, REPORT_WORD_RANGES } from '../lib/report-service.js';

function words(count) {
  return Array.from({ length: count }, (_, i) => `word${i}`).join(' ');
}

test('report generation uses two prompts and detail-specific final token budget', async () => {
  const calls = [];
  const openaiClient = {
    async chatCompletion(systemPrompt, userMessage, options) {
      calls.push({ systemPrompt, userMessage, options });
      if (calls.length === 1) {
        return JSON.stringify({
          title: 'Test report',
          targetLength: '4,000-8,000 words',
          sections: [
            {
              heading: '# Test report',
              purpose: 'Summarize the transcript.',
              contentDescription: 'Cover the important points.',
              levelOfDetail: 'extensive',
              requiredElements: ['main points'],
            },
          ],
          avoid: ['unsupported claims'],
        });
      }
      return '# Test report\n\nGenerated complete report.';
    },
  };

  const service = new ReportService({
    openaiClient,
    config: {
      outlineMaxTokens: 3333,
      finalMaxTokensByDetail: {
        brief: 2222,
        standard: 6666,
        detailed: 12345,
        comprehensive: 23456,
      },
    },
  });

  const result = await service.generateReport(words(4972), {
    reportType: 'meeting-minutes',
    detailLevel: 'comprehensive',
    language: 'English',
    sourceFiles: ['test.txt'],
    instructions: [],
  });

  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.maxTokens, 3333);
  assert.equal(calls[1].options.maxTokens, 23456);
  assert.match(calls[0].userMessage, /TRANSCRIPT:/);
  assert.match(calls[1].userMessage, /OUTLINE TO FOLLOW:/);
  assert.match(calls[1].userMessage, /ORIGINAL TRANSCRIPT:/);
  assert.match(result.markdown, /Generated complete report/);
  assert.equal(result.buildContext.mode, 'two-pass');
  assert.equal(result.buildContext.outline.sections.length, 1);
});

test('comprehensive reports are bounded for one-pass final generation', () => {
  assert.deepEqual(REPORT_WORD_RANGES.comprehensive, { min: 4000, max: 8000 });
});

test('report outline falls back to type sections when outline JSON is invalid', async () => {
  const openaiClient = {
    async chatCompletion() {
      return 'not json';
    },
  };

  const service = new ReportService({ openaiClient });
  const outline = await service._generateReportOutline(
    service._getReportConfig('executive-briefing'),
    'A short transcript about risks and recommendations.',
    { date: 'May 20, 2026', duration: '~1 minutes', files: 'test.txt' },
    'English',
    'standard',
    1400,
  );

  assert.equal(outline.title, 'Executive Briefing');
  assert.ok(outline.sections.length > 0);
  assert.match(outline.sections[0].heading, /^#/);
});

test('report refinement uses one full-report pass with outline and transcript context', async () => {
  const calls = [];
  const progress = [];
  const openaiClient = {
    async chatCompletion(systemPrompt, userMessage, options) {
      calls.push({ systemPrompt, userMessage, options });
      return '# Refined report\n\nCorrected content.';
    },
  };

  const service = new ReportService({
    openaiClient,
    config: { refinementMaxTokens: 7777 },
  });

  const result = await service.refineReport(
    '# Original report\n\nOld content.',
    ['Fix the project name.'],
    {
      mode: 'two-pass',
      systemPrompt: 'report system prompt',
      transcriptText: 'Original transcript text.',
      outline: {
        title: 'Original report',
        sections: [
          {
            heading: '# Original report',
            purpose: 'Summarize.',
            contentDescription: 'Use the transcript.',
            requiredElements: ['project name'],
          },
        ],
      },
    },
    event => progress.push(event),
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.maxTokens, 7777);
  assert.match(calls[0].userMessage, /ORIGINAL REPORT OUTLINE:/);
  assert.match(calls[0].userMessage, /ORIGINAL TRANSCRIPT/);
  assert.match(result.markdown, /Corrected content/);
  assert.deepEqual(progress.map(event => event.phase), ['refine', 'complete']);
});
