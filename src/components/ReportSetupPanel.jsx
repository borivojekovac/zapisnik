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
// i18n: all user-visible strings in this component use t()
import { useTranslation } from '../i18n/I18nContext.jsx';

const api = getZapisnik();

// i18n: report type labels/descriptions use t() keys, resolved at render time
const REPORT_TYPES = [
  {
    id: 'meeting-minutes',
    labelKey: 'report.meetingMinutes',
    descKey: 'report.meetingMinutesDesc',
    icon: ArticleIcon,
  },
  {
    id: 'executive-briefing',
    labelKey: 'report.executiveBriefing',
    descKey: 'report.executiveBriefingDesc',
    icon: SummarizeIcon,
  },
  {
    id: 'narrative-report',
    labelKey: 'report.narrativeReport',
    descKey: 'report.narrativeReportDesc',
    icon: MenuBookIcon,
  },
];

// i18n: detail level labels use t() keys, resolved at render time
const DETAIL_LEVELS = [
  { value: 'brief', labelKey: 'report.detailBrief', range: '300–600' },
  { value: 'standard', labelKey: 'report.detailStandard', range: '800–2,000' },
  { value: 'detailed', labelKey: 'report.detailDetailed', range: '2,000–5,000' },
  { value: 'comprehensive', labelKey: 'report.detailComprehensive', range: '5,000–15,000' },
];

export default function ReportSetupPanel({ transcriptPaths, onGenerate, onOpenGuidebook, activeInstructions }) {
  const { t } = useTranslation();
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
          {t('report.generateTitle')}
        </Typography>
        {estimation && (
          <Chip
            label={t('report.wordsTranscript', { count: estimation.wordCount.toLocaleString() })}
            size="small"
            variant="outlined"
            sx={{ ml: 'auto' }}
          />
        )}
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {t('report.chooseType')}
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
                    {t(rt.labelKey)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, lineHeight: 1.3 }}>
                    {t(rt.descKey)}
                  </Typography>
                </Box>
              </CardActionArea>
            </Card>
          );
        })}
      </Stack>

      {/* Guidebook summary row */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2, px: 0.5 }}>
        <PsychologyIcon sx={{ fontSize: 20, color: 'text.secondary' }} />
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
          {count > 0
            ? (count !== 1 ? t('report.instructionsActivePlural', { count }) : t('report.instructionsActive', { count }))
            : t('report.noInstructions')}
        </Typography>
        <Button size="small" variant="outlined" onClick={onOpenGuidebook} startIcon={<PsychologyIcon />}>
          {t('report.editGuidebook')}
        </Button>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel shrink>{t('report.detailLevel')}</InputLabel>
          <Select
            value={detailLevel}
            label={t('report.detailLevel')}
            onChange={(e) => setDetailLevel(e.target.value)}
            displayEmpty
            notched
            renderValue={(val) => {
              if (!val) return t('report.detailAuto', { level: autoDetailLevel });
              const dl = DETAIL_LEVELS.find(d => d.value === val);
              return dl ? t(dl.labelKey) : val;
            }}
          >
            <MenuItem value="">
              <em>{t('report.detailAuto', { level: autoDetailLevel })}</em>
            </MenuItem>
            {DETAIL_LEVELS.map((dl) => (
              <MenuItem key={dl.value} value={dl.value}>
                {t(dl.labelKey)} — {dl.range}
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
          {t('report.generateButton')}
        </Button>
      </Box>
    </Box>
  );
}
