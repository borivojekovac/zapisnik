import React, { useState, useCallback } from 'react';
import { Box } from '@mui/material';
import Layout from './components/Layout.jsx';
import HomeScreen from './components/HomeScreen.jsx';
import ProcessingScreen from './components/ProcessingScreen.jsx';
import ResultsScreen from './components/ResultsScreen.jsx';
import SettingsDialog from './components/SettingsDialog.jsx';

export default function App() {
  const [screen, setScreen] = useState('home'); // 'home' | 'processing' | 'results'
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [language, setLanguage] = useState('sr-cyrillic');
  const [results, setResults] = useState([]);
  const [reportResult, setReportResult] = useState(null);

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
    setScreen('home');
  }, []);

  return (
    <Layout onSettingsClick={() => setSettingsOpen(true)} screen={screen}>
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
          />
        )}
      </Box>
      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
    </Layout>
  );
}
