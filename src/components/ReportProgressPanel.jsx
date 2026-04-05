import React, { useState, useEffect } from 'react';
import {
  Box, Typography, LinearProgress, Button, Card, CardContent,
} from '@mui/material';
import { getZapisnik } from '../hooks/useZapisnik.js';
import CancelIcon from '@mui/icons-material/Cancel';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
// i18n: all user-visible strings in this component use t()
import { useTranslation } from '../i18n/I18nContext.jsx';

const api = getZapisnik();

// i18n: report type labels use t() keys, resolved at render time
const REPORT_TYPE_LABEL_KEYS = {
  'meeting-minutes': 'report.meetingMinutes',
  'executive-briefing': 'report.executiveBriefing',
  'narrative-report': 'report.narrativeReport',
};

export default function ReportProgressPanel({ reportType, onCancel }) {
  const { t } = useTranslation();
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    const unsubscribe = api.onReportProgress((event) => {
      if (event.phase === 'cancelled') {
        return;
      }
      setMessage(event.message || t('reportProgress.generatingGeneric'));
      if (event.total > 0 && event.phase === 'section') {
        setProgress(Math.round((event.current / event.total) * 80) + 10);
      } else if (event.phase === 'outline') {
        setProgress(5);
      } else if (event.phase === 'assemble') {
        setProgress(90);
      } else if (event.phase === 'complete') {
        setProgress(100);
      }
    });

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  const handleCancel = async () => {
    await api.cancelReport();
    if (onCancel) onCancel();
  };

  const label = t(REPORT_TYPE_LABEL_KEYS[reportType] || 'report.generateTitle');

  return (
    <Card variant="outlined">
      <CardContent sx={{ py: 2, px: 2.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
          <AutoAwesomeIcon sx={{ color: 'primary.main', fontSize: 22 }} />
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            {t('reportProgress.generating', { label })}
          </Typography>
        </Box>

        <LinearProgress
          variant="determinate"
          value={progress}
          sx={{ height: 6, borderRadius: 3, mb: 1 }}
        />

        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            {message || t('reportProgress.starting')}
          </Typography>
          <Button
            size="small"
            color="error"
            startIcon={<CancelIcon />}
            onClick={handleCancel}
          >
            {t('common.cancel')}
          </Button>
        </Box>
      </CardContent>
    </Card>
  );
}
