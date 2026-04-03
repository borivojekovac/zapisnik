import React, { useState, useEffect } from 'react';
import {
  Box, Typography, LinearProgress, Button, Card, CardContent,
} from '@mui/material';
import { getStenograf } from '../hooks/useStenograf.js';
import CancelIcon from '@mui/icons-material/Cancel';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';

const api = getStenograf();

const REPORT_TYPE_LABELS = {
  'meeting-minutes': 'Meeting Minutes',
  'executive-briefing': 'Executive Briefing',
  'narrative-report': 'Narrative Report',
};

export default function ReportProgressPanel({ reportType, onCancel }) {
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('Starting report generation...');

  useEffect(() => {
    const unsubscribe = api.onReportProgress((event) => {
      if (event.phase === 'cancelled') {
        return;
      }
      setMessage(event.message || 'Generating...');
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

  const label = REPORT_TYPE_LABELS[reportType] || 'Report';

  return (
    <Card variant="outlined">
      <CardContent sx={{ py: 2, px: 2.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
          <AutoAwesomeIcon sx={{ color: 'primary.main', fontSize: 22 }} />
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            Generating {label}...
          </Typography>
        </Box>

        <LinearProgress
          variant="determinate"
          value={progress}
          sx={{ height: 6, borderRadius: 3, mb: 1 }}
        />

        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            {message}
          </Typography>
          <Button
            size="small"
            color="error"
            startIcon={<CancelIcon />}
            onClick={handleCancel}
          >
            Cancel
          </Button>
        </Box>
      </CardContent>
    </Card>
  );
}
