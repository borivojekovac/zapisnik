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

const api = getZapisnik();

const REPORT_TYPE_LABELS = {
  'meeting-minutes': 'Meeting Minutes',
  'executive-briefing': 'Executive Briefing',
  'narrative-report': 'Narrative Report',
};

export default function ReportResultCard({ reportResult, onGenerateDifferent, onReportUpdated, onOpenMemory, activeInstructions }) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [refining, setRefining] = useState(false);
  const [refineProgress, setRefineProgress] = useState(null);
  const [previewKey, setPreviewKey] = useState(0);

  if (!reportResult) return null;

  const { mdPath, htmlPath, wordCount, reportType } = reportResult;
  const label = REPORT_TYPE_LABELS[reportType] || 'Report';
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
              {wordCount ? `${wordCount.toLocaleString()} words` : ''}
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
          {previewOpen ? 'Hide Preview' : 'Preview'}
        </Button>
        <Button size="small" startIcon={<SaveAltIcon />} onClick={handleSaveMd}>
          Save Markdown
        </Button>
        <Button size="small" startIcon={<CodeIcon />} onClick={handleSaveHtml}>
          Save HTML
        </Button>
        <Button size="small" startIcon={<PsychologyIcon />} onClick={onOpenMemory}>
          Edit Memory
        </Button>
        <Button
          size="small"
          startIcon={<BuildIcon />}
          onClick={handleApplyMemory}
          disabled={instructionCount === 0 || refining}
          color="primary"
        >
          {refining ? 'Applying...' : `Apply Memory (${instructionCount})`}
        </Button>
        <Button
          size="small"
          startIcon={<RefreshIcon />}
          onClick={onGenerateDifferent}
          sx={{ ml: 'auto' }}
        >
          Different Report
        </Button>
      </CardActions>

      {/* Refine progress */}
      {refining && (
        <>
          <Divider />
          <Box sx={{ px: 2, py: 1.5 }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
              {refineProgress?.message || 'Refining report with memory instructions...'}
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
