import React, { useState } from 'react';
import {
  Box, Typography, Card, CardContent, CardActions, Button,
  Collapse, Divider, LinearProgress,
} from '@mui/material';
import { getZapisnik } from '../hooks/useZapisnik.js';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import SaveAltIcon from '@mui/icons-material/SaveAlt';
import CodeIcon from '@mui/icons-material/Code';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import RefreshIcon from '@mui/icons-material/Refresh';
import PsychologyIcon from '@mui/icons-material/Psychology';
import BuildIcon from '@mui/icons-material/Build';
import TranscriptPreview from './TranscriptPreview.jsx';
// i18n: all user-visible strings in this component use t()
import { useTranslation } from '../i18n/I18nContext.jsx';

const api = getZapisnik();

// i18n: report type labels use t() keys, resolved at render time
const REPORT_TYPE_LABEL_KEYS = {
  'meeting-minutes': 'report.meetingMinutes',
  'executive-briefing': 'report.executiveBriefing',
  'narrative-report': 'report.narrativeReport',
};

export default function ReportResultCard({ reportResult, onGenerateDifferent, onReportUpdated, onOpenGuidebook, activeInstructions }) {
  const { t } = useTranslation();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [refining, setRefining] = useState(false);
  const [refineProgress, setRefineProgress] = useState(null);
  const [previewKey, setPreviewKey] = useState(0);

  if (!reportResult) return null;

  const { mdPath, htmlPath, wordCount, reportType } = reportResult;
  const label = t(REPORT_TYPE_LABEL_KEYS[reportType] || 'report.generateTitle');
  const instructionCount = activeInstructions ? activeInstructions.length : 0;

  const handleSaveMd = async () => {
    const suggestedName = `${label.replace(/\s+/g, '-').toLowerCase()}.md`;
    await api.saveAsWithFilter(mdPath, suggestedName, 'markdown');
  };

  const handleSaveHtml = async () => {
    const suggestedName = `${label.replace(/\s+/g, '-').toLowerCase()}.html`;
    await api.saveAsWithFilter(htmlPath, suggestedName, 'html');
  };

  const handleApplyMemory = async () => {
    if (instructionCount === 0) return;
    setRefining(true);
    setRefineProgress(null);

    const unsubscribe = api.onReportProgress((event) => {
      setRefineProgress(event);
    });

    try {
      const result = await api.refineReport({
        mdPath,
        htmlPath,
        corrections: activeInstructions,
        saveToPermanent: [],
      });

      if (result && !result.error && !result.cancelled) {
        onReportUpdated({ wordCount: result.wordCount });
        setPreviewKey(prev => prev + 1);
      }
    } finally {
      if (typeof unsubscribe === 'function') unsubscribe();
      setRefining(false);
      setRefineProgress(null);
    }
  };

  return (
    <Card variant="outlined">
      <CardContent sx={{ py: 1.5, px: 2, '&:last-child': { pb: 0 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <AutoAwesomeIcon sx={{ color: 'primary.main', fontSize: 32 }} />
          <Box sx={{ flex: 1 }}>
            <Typography variant="body1" sx={{ fontWeight: 500 }}>
              {label}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {wordCount ? t('common.words', { count: wordCount.toLocaleString() }) : ''}
            </Typography>
          </Box>
        </Box>
      </CardContent>
      <CardActions sx={{ px: 2, pb: 1.5, flexWrap: 'wrap', gap: 0.5 }}>
        <Button
          size="small"
          startIcon={previewOpen ? <VisibilityOffIcon /> : <VisibilityIcon />}
          onClick={() => setPreviewOpen(!previewOpen)}
        >
          {previewOpen ? t('results.hidePreview') : t('results.preview')}
        </Button>
        <Button size="small" startIcon={<SaveAltIcon />} onClick={handleSaveMd}>
          {t('reportResult.saveMarkdown')}
        </Button>
        <Button size="small" startIcon={<CodeIcon />} onClick={handleSaveHtml}>
          {t('reportResult.saveHtml')}
        </Button>
        <Button size="small" startIcon={<PsychologyIcon />} onClick={onOpenGuidebook}>
          {t('report.editGuidebook')}
        </Button>
        <Button
          size="small"
          startIcon={<BuildIcon />}
          onClick={handleApplyMemory}
          disabled={instructionCount === 0 || refining}
          color="primary"
        >
          {refining ? t('reportResult.applying') : t('reportResult.applyGuidebook', { count: instructionCount })}
        </Button>
        <Button
          size="small"
          startIcon={<RefreshIcon />}
          onClick={onGenerateDifferent}
          sx={{ ml: 'auto' }}
        >
          {t('reportResult.differentReport')}
        </Button>
      </CardActions>

      {/* Refine progress */}
      {refining && (
        <>
          <Divider />
          <Box sx={{ px: 2, py: 1.5 }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
              {refineProgress?.message || t('reportResult.refiningMessage')}
            </Typography>
            <LinearProgress
              variant={refineProgress?.total > 1 ? 'determinate' : 'indeterminate'}
              value={refineProgress?.total > 1 ? (refineProgress.current / refineProgress.total) * 100 : undefined}
            />
          </Box>
        </>
      )}

      <Collapse in={previewOpen}>
        <Divider />
        <Box sx={{ p: 2, maxHeight: '70vh', overflow: 'auto', bgcolor: 'grey.50' }}>
          <TranscriptPreview key={previewKey} filePath={mdPath} />
        </Box>
      </Collapse>
    </Card>
  );
}
