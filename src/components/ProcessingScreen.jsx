import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Box, Typography, LinearProgress, Button, Card, CardContent,
  Stack, Dialog, DialogTitle, DialogContent, DialogActions,
} from '@mui/material';
import { getZapisnik } from '../hooks/useZapisnik.js';
import CancelIcon from '@mui/icons-material/Cancel';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import ErrorIcon from '@mui/icons-material/Error';
// i18n: all user-visible strings in this component use t()
import { useTranslation } from '../i18n/I18nContext.jsx';

const api = getZapisnik();

// i18n: stage labels are now t() keys, resolved at render time inside StageIndicator
const STAGE_LABEL_KEYS = {
  'audio-prep': 'processing.stageAudioPrep',
  'transcription': 'processing.stageTranscription',
  'cleanup': 'processing.stageCleanup',
  'formatting': 'processing.stageFormatting',
};

const STAGE_ORDER = ['audio-prep', 'transcription', 'cleanup', 'formatting'];

// i18n: formatEta receives t() so it can produce translated time strings
function formatEta(seconds, t) {
  if (!seconds || seconds <= 0) return t('processing.estimating');
  if (seconds < 60) return t('processing.secondsRemaining', { count: Math.ceil(seconds) });
  const m = Math.ceil(seconds / 60);
  return m !== 1
    ? t('processing.minutesRemainingPlural', { count: m })
    : t('processing.minutesRemaining', { count: m });
}

function StageIndicator({ stage, currentStage, completedStages, stageProgress, t }) {
  const isCompleted = completedStages.has(stage);
  const isCurrent = stage === currentStage;

  let icon;
  if (isCompleted) {
    icon = <CheckCircleIcon sx={{ color: 'success.main', fontSize: 20 }} />;
  } else if (isCurrent) {
    icon = <HourglassEmptyIcon sx={{ color: 'primary.main', fontSize: 20 }} />;
  } else {
    icon = <RadioButtonUncheckedIcon sx={{ color: 'grey.400', fontSize: 20 }} />;
  }

  const label = t(STAGE_LABEL_KEYS[stage] || stage);
  const progress = isCurrent && stageProgress ? t('processing.chunkProgress', { current: stageProgress.current, total: stageProgress.total }) : '';

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.3 }}>
      {icon}
      <Typography
        variant="body2"
        color={isCurrent ? 'text.primary' : isCompleted ? 'success.main' : 'text.disabled'}
        sx={{ fontWeight: isCurrent ? 500 : 400 }}
      >
        {label}{progress}
      </Typography>
    </Box>
  );
}

export default function ProcessingScreen({ files, language, onComplete, onCancel }) {
  const { t } = useTranslation();
  const [overallProgress, setOverallProgress] = useState(0);
  const [eta, setEta] = useState(null);
  const [fileStates, setFileStates] = useState(() =>
    files.map((f) => ({
      fileName: f.name,
      status: 'queued', // 'queued' | 'processing' | 'complete' | 'error'
      currentStage: null,
      completedStages: new Set(),
      stageProgress: null,
      error: null,
    }))
  );
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);

  const startTimeRef = useRef(null);
  const startedRef = useRef(false);
  const completedUnitsRef = useRef(0);
  const totalUnitsRef = useRef(files.length * 4); // rough estimate: 4 stages per file

  // Subscribe to progress events (always active while mounted)
  useEffect(() => {
    const unsubscribe = api.onProgress((event) => {
      switch (event.type) {
        case 'pipeline:start':
          totalUnitsRef.current = event.totalFiles * 4;
          break;

        case 'file:start':
          setFileStates((prev) => prev.map((fs, i) =>
            i === event.fileIndex ? { ...fs, status: 'processing', currentStage: null, completedStages: new Set() } : fs
          ));
          break;

        case 'stage:start':
          setFileStates((prev) => prev.map((fs, i) =>
            i === event.fileIndex ? { ...fs, currentStage: event.stage, stageProgress: null } : fs
          ));
          break;

        case 'stage:progress':
          setFileStates((prev) => prev.map((fs, i) =>
            i === event.fileIndex ? {
              ...fs,
              stageProgress: { current: event.current, total: event.total },
            } : fs
          ));
          // Update overall progress
          if (event.total > 0) {
            const stageIdx = STAGE_ORDER.indexOf(event.stage);
            const fileBaseUnits = event.fileIndex * 4;
            const stageContrib = event.current / event.total;
            const completedUnits = fileBaseUnits + stageIdx + stageContrib;
            const total = files.length * 4;
            setOverallProgress(Math.min((completedUnits / total) * 100, 99));

            // ETA calculation
            completedUnitsRef.current = completedUnits;
            const elapsed = (Date.now() - startTimeRef.current) / 1000;
            if (completedUnits > 0.5) {
              const rate = elapsed / completedUnits;
              const remaining = (total - completedUnits) * rate;
              setEta(remaining);
            }
          }
          break;

        case 'stage:complete':
          setFileStates((prev) => prev.map((fs, i) => {
            if (i !== event.fileIndex) return fs;
            const completed = new Set(fs.completedStages);
            completed.add(event.stage);
            return { ...fs, completedStages: completed, currentStage: null, stageProgress: null };
          }));
          break;

        case 'file:complete':
          setFileStates((prev) => prev.map((fs, i) =>
            i === event.fileIndex ? {
              ...fs,
              status: 'complete',
              currentStage: null,
              completedStages: new Set(STAGE_ORDER),
            } : fs
          ));
          break;

        case 'file:error':
          setFileStates((prev) => prev.map((fs, i) =>
            i === event.fileIndex ? { ...fs, status: 'error', error: event.error } : fs
          ));
          break;

        case 'pipeline:complete':
          setOverallProgress(100);
          setEta(0);
          onComplete(event.results || []);
          break;

        case 'pipeline:cancelled':
          onCancel();
          break;

        default:
          break;
      }
    });

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [files, onComplete, onCancel]);

  // Start pipeline once (useRef guard survives StrictMode remount)
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const filePaths = files.map((f) => f.path);
    startTimeRef.current = Date.now();

    api.startPipeline({ files: filePaths, language }).then((result) => {
      if (result.error) {
        setFileStates((prev) => prev.map((fs) => ({ ...fs, status: 'error', error: result.error })));
      }
    });
  }, [files, language]);

  const handleCancel = async () => {
    setCancelDialogOpen(false);
    await api.cancelPipeline();
    onCancel();
  };

  return (
    <Box sx={{ maxWidth: 700, mx: 'auto', width: '100%' }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 500, mb: 1 }}>
          {t('processing.overallProgress')}
        </Typography>
        <LinearProgress
          variant="determinate"
          value={overallProgress}
          sx={{ height: 8, borderRadius: 4, mb: 1 }}
        />
        <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
          <Typography variant="body2" color="text.secondary">
            {Math.round(overallProgress)}%
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {formatEta(eta, t)}
          </Typography>
        </Box>
      </Box>

      <Stack spacing={1.5}>
        {fileStates.map((fs, index) => (
          <Card key={index} variant="outlined">
            <CardContent sx={{ py: 1.5, px: 2, '&:last-child': { pb: 1.5 } }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: fs.status === 'processing' ? 1 : 0 }}>
                {fs.status === 'complete' && <CheckCircleIcon sx={{ color: 'success.main' }} />}
                {fs.status === 'error' && <ErrorIcon sx={{ color: 'error.main' }} />}
                {fs.status === 'processing' && <HourglassEmptyIcon sx={{ color: 'primary.main' }} />}
                {fs.status === 'queued' && <RadioButtonUncheckedIcon sx={{ color: 'grey.400' }} />}
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {fs.fileName}
                </Typography>
                {fs.status === 'queued' && (
                  <Typography variant="body2" color="text.disabled" sx={{ ml: 'auto' }}>
                    {t('processing.queued')}
                  </Typography>
                )}
              </Box>
              {fs.status === 'processing' && (
                <Box sx={{ pl: 4 }}>
                  {STAGE_ORDER.map((stage) => (
                    <StageIndicator
                      key={stage}
                      stage={stage}
                      currentStage={fs.currentStage}
                      completedStages={fs.completedStages}
                      stageProgress={fs.currentStage === stage ? fs.stageProgress : null}
                      t={t}
                    />
                  ))}
                </Box>
              )}
              {fs.error && (
                <Typography variant="body2" color="error.main" sx={{ mt: 0.5, pl: 4 }}>
                  {fs.error}
                </Typography>
              )}
            </CardContent>
          </Card>
        ))}
      </Stack>

      <Box sx={{ mt: 3, textAlign: 'center' }}>
        <Button
          variant="outlined"
          color="error"
          startIcon={<CancelIcon />}
          onClick={() => setCancelDialogOpen(true)}
        >
          {t('processing.cancelButton')}
        </Button>
      </Box>

      <Dialog open={cancelDialogOpen} onClose={() => setCancelDialogOpen(false)}>
        <DialogTitle>{t('processing.cancelTitle')}</DialogTitle>
        <DialogContent>
          <Typography>
            {t('processing.cancelMessage')}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCancelDialogOpen(false)}>{t('processing.continueButton')}</Button>
          <Button onClick={handleCancel} color="error" variant="contained">{t('processing.cancelConfirm')}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
