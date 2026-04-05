import React, { useState, useCallback } from 'react';
import { Box, Typography } from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import { getZapisnik } from '../hooks/useZapisnik.js';
// i18n: all user-visible strings in this component use t()
import { useTranslation } from '../i18n/I18nContext.jsx';

const api = getZapisnik();

const SUPPORTED_EXTENSIONS = [
  '.mp4', '.mkv', '.avi', '.mov', '.wmv', '.flv', '.webm', '.m4v', '.mpg', '.mpeg',
  '.mp3', '.wav', '.ogg', '.flac', '.aac', '.wma', '.m4a', '.opus',
];

function isSupportedFile(name) {
  const ext = '.' + name.split('.').pop().toLowerCase();
  return SUPPORTED_EXTENSIONS.includes(ext);
}

export default function DropZone({ onFilesAdded }) {
  const { t } = useTranslation();
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    const files = Array.from(e.dataTransfer.files);
    const paths = files
      .filter((f) => isSupportedFile(f.name))
      .map((f) => api.getPathForFile ? api.getPathForFile(f) : f.path);

    if (paths.length > 0) {
      onFilesAdded(paths);
    }
  }, [onFilesAdded]);

  const handleClick = useCallback(async () => {
    const paths = await api.openFiles();
    if (paths.length > 0) {
      onFilesAdded(paths);
    }
  }, [onFilesAdded]);

  return (
    <Box
      onClick={handleClick}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      sx={{
        border: '2px dashed',
        borderColor: isDragOver ? 'primary.main' : 'grey.400',
        borderRadius: '6px',
        p: 5,
        textAlign: 'center',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        bgcolor: isDragOver ? 'primary.50' : 'transparent',
        '&:hover': {
          borderColor: 'primary.light',
          bgcolor: 'action.hover',
        },
      }}
    >
      <CloudUploadIcon sx={{ fontSize: 48, color: isDragOver ? 'primary.main' : 'grey.500', mb: 1 }} />
      <Typography variant="h6" color={isDragOver ? 'primary.main' : 'text.secondary'}>
        {t('dropzone.dragText')}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        {t('dropzone.browseText')}
      </Typography>
    </Box>
  );
}
