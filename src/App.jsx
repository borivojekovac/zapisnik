import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { Box } from '@mui/material';
import Layout from './components/Layout.jsx';
import HomeScreen from './components/HomeScreen.jsx';
import ProcessingScreen from './components/ProcessingScreen.jsx';
import ResultsScreen from './components/ResultsScreen.jsx';
import SettingsDialog from './components/SettingsDialog.jsx';
import MemoryPanel from './components/MemoryPanel.jsx';
import { getZapisnik } from './hooks/useZapisnik.js';

const api = getZapisnik();

export default function App() {
  const [screen, setScreen] = useState('home'); // 'home' | 'processing' | 'results'
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [language, setLanguage] = useState('sr-cyrillic');
  const [results, setResults] = useState([]);
  const [reportResult, setReportResult] = useState(null);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [sessionMemories, setSessionMemories] = useState([]);
  const [permanentMemories, setPermanentMemories] = useState([]);
  const [disabledMemoryIds, setDisabledMemoryIds] = useState(new Set());
  const [memoryVersion, setMemoryVersion] = useState(0);

  // Reload permanent memories on mount and whenever the panel closes (version bumps)
  useEffect(() => {
    api.listMemories().then((list) => {
      setPermanentMemories(list.filter(m => m.scope === 'permanent'));
    }).catch(() => {});
  }, [memoryVersion]);

  const handleToggleMemory = useCallback((id) => {
    setDisabledMemoryIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleMemoryClose = useCallback(() => {
    setMemoryOpen(false);
    setMemoryVersion(v => v + 1);
  }, []);

  // Compute active instructions from permanent + session, minus disabled
  const activeInstructions = useMemo(() => {
    const all = [...permanentMemories, ...sessionMemories];
    return all.filter(m => !disabledMemoryIds.has(m.id)).map(m => m.text);
  }, [permanentMemories, sessionMemories, disabledMemoryIds]);

  const memoryCount = permanentMemories.length + sessionMemories.length;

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
    setSessionMemories([]);
    setDisabledMemoryIds(new Set());
    setScreen('home');
  }, []);

  return (
    <Layout
      onSettingsClick={() => setSettingsOpen(true)}
      onMemoryClick={() => setMemoryOpen(true)}
      memoryCount={memoryCount}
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
            onOpenMemory={() => setMemoryOpen(true)}
            activeInstructions={activeInstructions}
          />
        )}
      </Box>
      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
      <MemoryPanel
        open={memoryOpen}
        onClose={handleMemoryClose}
        sessionMemories={sessionMemories}
        onSessionMemoriesChange={setSessionMemories}
        disabledMemoryIds={disabledMemoryIds}
        onToggleMemory={handleToggleMemory}
      />
    </Layout>
  );
}
