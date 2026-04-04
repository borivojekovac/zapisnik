import React, { useState, useEffect } from 'react';
import {
  Box, Typography, Card, CardActionArea, Button,
  FormControl, InputLabel, Select, MenuItem, Chip, Stack,
} from '@mui/material';
import { getZapisnik } from '../hooks/useZapisnik.js';
import ArticleIcon from '@mui/icons-material/Article';
import SummarizeIcon from '@mui/icons-material/Summarize';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import PsychologyIcon from '@mui/icons-material/Psychology';

const api = getZapisnik();

const REPORT_TYPES = [
  {
    id: 'meeting-minutes',
    label: 'Meeting Minutes',
    description: 'Decisions, action items, and accountability.',
    icon: ArticleIcon,
  },
  {
    id: 'executive-briefing',
    label: 'Executive Briefing',
    description: 'Key takeaways and recommendations.',
    icon: SummarizeIcon,
  },
  {
    id: 'narrative-report',
    label: 'Narrative Report',
    description: 'Comprehensive chronological coverage.',
    icon: MenuBookIcon,
  },
];

const DETAIL_LEVELS = [
  { value: 'brief', label: 'Brief', range: '300–600 words' },
  { value: 'standard', label: 'Standard', range: '800–2,000 words' },
  { value: 'detailed', label: 'Detailed', range: '2,000–5,000 words' },
  { value: 'comprehensive', label: 'Comprehensive', range: '5,000–15,000 words' },
];

export default function ReportSetupPanel({ transcriptPaths, onGenerate, onOpenMemory, activeInstructions }) {
  const [selectedType, setSelectedType] = useState(null);
  const [detailLevel, setDetailLevel] = useState('');
  const [autoDetailLevel, setAutoDetailLevel] = useState('standard');
  const [estimation, setEstimation] = useState(null);

  useEffect(() => {
    if (transcriptPaths && transcriptPaths.length > 0) {
      api.estimateReport(transcriptPaths).then((est) => {
        setEstimation(est);
        setAutoDetailLevel(est.detailLevel);
      }).catch(() => {});
    }
  }, [transcriptPaths]);

  const effectiveDetail = detailLevel || autoDetailLevel;

  const handleGenerate = () => {
    if (!selectedType) return;
    onGenerate({ reportType: selectedType, detailLevel: effectiveDetail, instructions: activeInstructions || [] });
  };

  const count = activeInstructions ? activeInstructions.length : 0;

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <AutoAwesomeIcon sx={{ color: 'primary.main', fontSize: 22 }} />
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          Generate Report
        </Typography>
        {estimation && (
          <Chip
            label={`~${estimation.wordCount.toLocaleString()} words transcript`}
            size="small"
            variant="outlined"
            sx={{ ml: 'auto' }}
          />
        )}
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Choose a report type to generate from your transcript.
      </Typography>

      <Stack direction="row" spacing={1.5} sx={{ mb: 2.5 }}>
        {REPORT_TYPES.map((rt) => {
          const Icon = rt.icon;
          const isSelected = selectedType === rt.id;
          return (
            <Card
              key={rt.id}
              variant="outlined"
              sx={{
                flex: 1,
                border: '2px solid',
                borderColor: isSelected ? 'primary.main' : 'divider',
                bgcolor: isSelected ? 'action.hover' : 'background.paper',
              }}
            >
              <CardActionArea onClick={() => setSelectedType(rt.id)} sx={{ p: 1.5, height: '100%' }}>
                <Box sx={{ textAlign: 'center' }}>
                  <Icon sx={{ fontSize: 32, color: isSelected ? 'primary.main' : 'action.active', mb: 0.5 }} />
                  <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.3 }}>
                    {rt.label}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, lineHeight: 1.3 }}>
                    {rt.description}
                  </Typography>
                </Box>
              </CardActionArea>
            </Card>
          );
        })}
      </Stack>

      {/* Memory summary row */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2, px: 0.5 }}>
        <PsychologyIcon sx={{ fontSize: 20, color: 'text.secondary' }} />
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
          {count > 0 ? `${count} instruction${count !== 1 ? 's' : ''} active` : 'No instructions'}
        </Typography>
        <Button size="small" variant="outlined" onClick={onOpenMemory} startIcon={<PsychologyIcon />}>
          Edit Memory
        </Button>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel shrink>Detail Level</InputLabel>
          <Select
            value={detailLevel}
            label="Detail Level"
            onChange={(e) => setDetailLevel(e.target.value)}
            displayEmpty
            notched
            renderValue={(val) => {
              if (!val) return `Auto (${autoDetailLevel})`;
              const dl = DETAIL_LEVELS.find(d => d.value === val);
              return dl ? dl.label : val;
            }}
          >
            <MenuItem value="">
              <em>Auto ({autoDetailLevel})</em>
            </MenuItem>
            {DETAIL_LEVELS.map((dl) => (
              <MenuItem key={dl.value} value={dl.value}>
                {dl.label} — {dl.range}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <Button
          variant="contained"
          onClick={handleGenerate}
          disabled={!selectedType}
          startIcon={<AutoAwesomeIcon />}
          sx={{ ml: 'auto' }}
        >
          Generate Report
        </Button>
      </Box>
    </Box>
  );
}
