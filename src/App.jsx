import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { Box } from '@mui/material';
import Layout from './components/Layout.jsx';
import HomeScreen from './components/HomeScreen.jsx';
import ProcessingScreen from './components/ProcessingScreen.jsx';
import ResultsScreen from './components/ResultsScreen.jsx';
import SettingsDialog from './components/SettingsDialog.jsx';
import GuidebookPanel from './components/GuidebookPanel.jsx';
import { getZapisnik } from './hooks/useZapisnik.js';
import { useTranslation } from './i18n/I18nContext.jsx';

const api = getZapisnik();

export default function App() {
  const [screen, setScreen] = useState('home'); // 'home' | 'processing' | 'results'
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [language, setLanguage] = useState('sr-cyrillic');
  const [results, setResults] = useState([]);
  const [reportResult, setReportResult] = useState(null);
  const [guidebookOpen, setGuidebookOpen] = useState(false);
  const [sessionEntries, setSessionEntries] = useState([]);
  const [permanentEntries, setPermanentEntries] = useState([]);
  const [disabledEntryIds, setDisabledEntryIds] = useState(new Set());
  const [guidebookVersion, setGuidebookVersion] = useState(0);

  // i18n: Load persisted UI locale on app start
  const { setLocale } = useTranslation();
  useEffect(() => {
    api.getSettings().then((s) => {
      if (s.uiLocale) setLocale(s.uiLocale);
    }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Reload permanent entries on mount and whenever the panel closes (version bumps)
  useEffect(() => {
    api.listMemories().then((list) => {
      setPermanentEntries(list.filter(m => m.scope === 'permanent'));
    }).catch(() => {});
  }, [guidebookVersion]);

  const handleToggleEntry = useCallback((id) => {
    setDisabledEntryIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleGuidebookClose = useCallback(() => {
    setGuidebookOpen(false);
    setGuidebookVersion(v => v + 1);
  }, []);

  // Compute active instructions from permanent + session, minus disabled
  const activeInstructions = useMemo(() => {
    const all = [...permanentEntries, ...sessionEntries];
    return all.filter(m => !disabledEntryIds.has(m.id)).map(m => m.text);
  }, [permanentEntries, sessionEntries, disabledEntryIds]);

  const guidebookCount = permanentEntries.length + sessionEntries.length;

  const handleStartProcessing = useCallback(() => {
    setScreen('processing');
  }, []);

  const handleProcessingComplete = useCallback((completedResults) => {
    setResults(completedResults);
    setScreen('results');
  }, []);

  const handleProcessingCancel = useCallback(() => {
    setScreen('home');
  }, []);

  const handleNewTranscription = useCallback(() => {
    setSelectedFiles([]);
    setResults([]);
    setReportResult(null);
    setSessionEntries([]);
    setDisabledEntryIds(new Set());
    setScreen('home');
  }, []);

  return (
    <Layout
      onSettingsClick={() => setSettingsOpen(true)}
      onGuidebookClick={() => setGuidebookOpen(true)}
      guidebookCount={guidebookCount}
      screen={screen}
    >
      <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
        {screen === 'home' && (
          <HomeScreen
            selectedFiles={selectedFiles}
            setSelectedFiles={setSelectedFiles}
            language={language}
            setLanguage={setLanguage}
            onStart={handleStartProcessing}
          />
        )}
        {screen === 'processing' && (
          <ProcessingScreen
            files={selectedFiles}
            language={language}
            onComplete={handleProcessingComplete}
            onCancel={handleProcessingCancel}
          />
        )}
        {screen === 'results' && (
          <ResultsScreen
            results={results}
            language={language}
            onNewTranscription={handleNewTranscription}
            reportResult={reportResult}
            setReportResult={setReportResult}
            onOpenGuidebook={() => setGuidebookOpen(true)}
            activeInstructions={activeInstructions}
          />
        )}
      </Box>
      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
      <GuidebookPanel
        open={guidebookOpen}
        onClose={handleGuidebookClose}
        sessionEntries={sessionEntries}
        onSessionEntriesChange={setSessionEntries}
        disabledEntryIds={disabledEntryIds}
        onToggleEntry={handleToggleEntry}
      />
    </Layout>
  );
}
