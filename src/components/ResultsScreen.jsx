import React, { useState, useCallback, useRef, useMemo } from 'react';
import {
  Box, Typography, Button, Card, CardContent, CardActions,
  Stack, Collapse, Divider,
} from '@mui/material';
import { getZapisnik } from '../hooks/useZapisnik.js';
import SaveAltIcon from '@mui/icons-material/SaveAlt';
import FolderIcon from '@mui/icons-material/Folder';
import AddIcon from '@mui/icons-material/Add';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import DescriptionIcon from '@mui/icons-material/Description';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import TranscriptPreview from './TranscriptPreview.jsx';
import ReportSetupPanel from './ReportSetupPanel.jsx';
import ReportProgressPanel from './ReportProgressPanel.jsx';
import ReportResultCard from './ReportResultCard.jsx';

const api = getZapisnik();

export default function ResultsScreen({ results, language, onNewTranscription, reportResult, setReportResult, onOpenMemory, activeInstructions }) {
  const [expandedIndex, setExpandedIndex] = useState(null);
  // Report section state: 'setup' | 'generating' | 'ready'
  const [reportState, setReportState] = useState(reportResult ? 'ready' : 'setup');
  const [generatingType, setGeneratingType] = useState(null);
  const generatingRef = useRef(false);

  const successResults = results.filter((r) => !r.error && r.outputPath);
  const errorResults = results.filter((r) => r.error);

  const transcriptPaths = useMemo(
    () => successResults.map((r) => r.outputPath).filter(Boolean),
    [results]
  );

  const sourceFileNames = useMemo(
    () => successResults.map((r) => r.fileName).filter(Boolean),
    [results]
  );

  const handleSaveAs = async (result) => {
    const suggestedName = result.fileName
      ? result.fileName.replace(/\.[^.]+$/, '') + ' transcript.md'
      : 'transcript.md';
    await api.saveAs(result.outputPath, suggestedName);
  };

  const handleSaveAll = async () => {
    const files = [...successResults.map((r) => r.outputPath)];
    if (reportResult) {
      if (reportResult.mdPath) files.push(reportResult.mdPath);
      if (reportResult.htmlPath) files.push(reportResult.htmlPath);
    }
    await api.saveAll(files);
  };

  const togglePreview = (index) => {
    setExpandedIndex(expandedIndex === index ? null : index);
  };

  const handleGenerate = useCallback(async ({ reportType, detailLevel, instructions }) => {
    if (generatingRef.current) return;
    generatingRef.current = true;
    setReportState('generating');
    setGeneratingType(reportType);

    const result = await api.generateReport({
      transcriptPaths,
      reportType,
      detailLevel,
      language: language || 'sr-cyrillic',
      sourceFileNames,
      instructions: instructions || [],
    });

    generatingRef.current = false;

    if (result.error) {
      setReportState('setup');
      setGeneratingType(null);
      return;
    }

    if (result.cancelled) {
      setReportState('setup');
      setGeneratingType(null);
      return;
    }

    setReportResult(result);
    setReportState('ready');
    setGeneratingType(null);
  }, [transcriptPaths, language, sourceFileNames, setReportResult]);

  const handleCancelReport = useCallback(() => {
    generatingRef.current = false;
    setReportState('setup');
    setGeneratingType(null);
  }, []);

  const handleGenerateDifferent = useCallback(() => {
    setReportState('setup');
  }, []);

  return (
    <Box sx={{ maxWidth: 700, mx: 'auto', width: '100%', pb: 4 }}>
      <Typography variant="h6" sx={{ mb: 2 }}>
        {successResults.length} file{successResults.length !== 1 ? 's' : ''} transcribed successfully
        {errorResults.length > 0 && `, ${errorResults.length} failed`}
      </Typography>

      {/* Transcript cards */}
      <Stack spacing={1.5}>
        {results.map((result, index) => (
          <Card key={index} variant="outlined">
            <CardContent sx={{ py: 1.5, px: 2, '&:last-child': { pb: result.error ? 1.5 : 0 } }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                {result.error ? (
                  <ErrorOutlineIcon sx={{ color: 'error.main', fontSize: 32 }} />
                ) : (
                  <DescriptionIcon sx={{ color: 'primary.main', fontSize: 32 }} />
                )}
                <Box sx={{ flex: 1 }}>
                  <Typography variant="body1" sx={{ fontWeight: 500 }}>
                    {result.fileName
                      ? result.fileName.replace(/\.[^.]+$/, '') + ' transcript.md'
                      : 'transcript.md'}
                  </Typography>
                  {result.error ? (
                    <Typography variant="body2" color="error.main">
                      {result.error}
                    </Typography>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      {result.wordCount ? `${result.wordCount.toLocaleString()} words` : ''}
                    </Typography>
                  )}
                </Box>
              </Box>
            </CardContent>
            {!result.error && (
              <>
                <CardActions sx={{ px: 2, pb: 1.5 }}>
                  <Button
                    size="small"
                    startIcon={expandedIndex === index ? <VisibilityOffIcon /> : <VisibilityIcon />}
                    onClick={() => togglePreview(index)}
                  >
                    {expandedIndex === index ? 'Hide Preview' : 'Preview'}
                  </Button>
                  <Button
                    size="small"
                    startIcon={<SaveAltIcon />}
                    onClick={() => handleSaveAs(result)}
                  >
                    Save As...
                  </Button>
                </CardActions>
                <Collapse in={expandedIndex === index}>
                  <Divider />
                  <Box sx={{ p: 2, maxHeight: '70vh', overflow: 'auto', bgcolor: 'grey.50' }}>
                    <TranscriptPreview filePath={result.outputPath} />
                  </Box>
                </Collapse>
              </>
            )}
          </Card>
        ))}
      </Stack>

      {/* Report section — only if there are successful transcripts */}
      {successResults.length > 0 && (
        <Box sx={{ mt: 3 }}>
          <Divider sx={{ mb: 3 }} />

          {reportState === 'setup' && (
            <ReportSetupPanel
              transcriptPaths={transcriptPaths}
              onGenerate={handleGenerate}
              onOpenMemory={onOpenMemory}
              activeInstructions={activeInstructions}
            />
          )}

          {reportState === 'generating' && (
            <ReportProgressPanel
              reportType={generatingType}
              onCancel={handleCancelReport}
            />
          )}

          {reportState === 'ready' && reportResult && (
            <ReportResultCard
              reportResult={reportResult}
              onGenerateDifferent={handleGenerateDifferent}
              onReportUpdated={(updated) => setReportResult({ ...reportResult, ...updated })}
              onOpenMemory={onOpenMemory}
              activeInstructions={activeInstructions}
            />
          )}
        </Box>
      )}

      {/* Bottom actions */}
      <Box sx={{ mt: 3, display: 'flex', gap: 2, justifyContent: 'center' }}>
        <Button
          variant="outlined"
          startIcon={<FolderIcon />}
          onClick={handleSaveAll}
        >
          Save All
        </Button>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={onNewTranscription}
        >
          New Transcription
        </Button>
      </Box>
    </Box>
  );
}
