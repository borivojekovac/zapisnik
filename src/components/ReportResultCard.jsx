import React, { useState } from 'react';
import {
  Box, Typography, Card, CardContent, CardActions, Button,
  Collapse, Divider,
} from '@mui/material';
import { getStenograf } from '../hooks/useStenograf.js';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import SaveAltIcon from '@mui/icons-material/SaveAlt';
import CodeIcon from '@mui/icons-material/Code';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import RefreshIcon from '@mui/icons-material/Refresh';
import TranscriptPreview from './TranscriptPreview.jsx';

const api = getStenograf();

const REPORT_TYPE_LABELS = {
  'meeting-minutes': 'Meeting Minutes',
  'executive-briefing': 'Executive Briefing',
  'narrative-report': 'Narrative Report',
};

export default function ReportResultCard({ reportResult, onGenerateDifferent }) {
  const [previewOpen, setPreviewOpen] = useState(false);

  if (!reportResult) return null;

  const { mdPath, htmlPath, wordCount, reportType } = reportResult;
  const label = REPORT_TYPE_LABELS[reportType] || 'Report';

  const handleSaveMd = async () => {
    const suggestedName = `${label.replace(/\s+/g, '-').toLowerCase()}.md`;
    await api.saveAsWithFilter(mdPath, suggestedName, 'markdown');
  };

  const handleSaveHtml = async () => {
    const suggestedName = `${label.replace(/\s+/g, '-').toLowerCase()}.html`;
    await api.saveAsWithFilter(htmlPath, suggestedName, 'html');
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
        <Button
          size="small"
          startIcon={<RefreshIcon />}
          onClick={onGenerateDifferent}
          sx={{ ml: 'auto' }}
        >
          Different Report
        </Button>
      </CardActions>
      <Collapse in={previewOpen}>
        <Divider />
        <Box sx={{ p: 2, maxHeight: 400, overflow: 'auto', bgcolor: 'grey.50' }}>
          <TranscriptPreview filePath={mdPath} />
        </Box>
      </Collapse>
    </Card>
  );
}
