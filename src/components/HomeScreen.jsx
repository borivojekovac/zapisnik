import React, { useCallback, useEffect, useState } from 'react';
import { Box, Button, Alert } from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import DropZone from './DropZone.jsx';
import FileList from './FileList.jsx';
import LanguageSelector from './LanguageSelector.jsx';
import { getZapisnik } from '../hooks/useZapisnik.js';
// i18n: all user-visible strings in this component use t()
import { useTranslation } from '../i18n/I18nContext.jsx';

const api = getZapisnik();

export default function HomeScreen({ selectedFiles, setSelectedFiles, language, setLanguage, onStart }) {
  const { t } = useTranslation();
  const [apiKeyStatus, setApiKeyStatus] = useState({ ready: true, source: null });

  useEffect(() => {
    async function checkKey() {
      const [settings, hasEnv] = await Promise.all([
        api.getSettings(),
        api.hasEnvApiKey(),
      ]);
      if (settings.apiKey) {
        setApiKeyStatus({ ready: true, source: 'settings' });
      } else if (hasEnv) {
        setApiKeyStatus({ ready: true, source: 'env' });
      } else {
        setApiKeyStatus({ ready: false, source: null });
      }
    }
    checkKey();
  }, []);

  const handleFilesAdded = useCallback(async (paths) => {
    // Deduplicate
    const existingPaths = new Set(selectedFiles.map((f) => f.path));
    const newPaths = paths.filter((p) => !existingPaths.has(p));
    if (newPaths.length === 0) return;

    // Probe files for metadata
    const probed = await api.probeFiles(newPaths);
    setSelectedFiles((prev) => [...prev, ...probed]);
  }, [selectedFiles, setSelectedFiles]);

  const handleRemoveFile = useCallback((index) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  }, [setSelectedFiles]);

  const canStart = selectedFiles.length > 0 && apiKeyStatus.ready && selectedFiles.every((f) => !f.error);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, maxWidth: 700, mx: 'auto', width: '100%' }}>
      {!apiKeyStatus.ready && (
        <Alert severity="warning" sx={{ borderRadius: '6px' }}>
          {t('home.apiKeyWarning')}
        </Alert>
      )}

      <DropZone onFilesAdded={handleFilesAdded} />

      <FileList files={selectedFiles} onRemove={handleRemoveFile} />

      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 1 }}>
        <LanguageSelector value={language} onChange={setLanguage} />

        <Button
          variant="contained"
          size="large"
          startIcon={<PlayArrowIcon />}
          disabled={!canStart}
          onClick={onStart}
          sx={{ px: 4, py: 1.2 }}
        >
          {t('home.startButton')}
        </Button>
      </Box>
    </Box>
  );
}
