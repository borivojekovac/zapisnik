import React from 'react';
import { Box, Card, CardContent, Typography, IconButton, Chip, Stack } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import AudioFileIcon from '@mui/icons-material/AudioFile';
import VideoFileIcon from '@mui/icons-material/VideoFile';
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
// i18n: all user-visible strings in this component use t()
import { useTranslation } from '../i18n/I18nContext.jsx';

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return '—';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function FileIcon({ type }) {
  if (type === 'video') return <VideoFileIcon sx={{ fontSize: 36, color: 'primary.main' }} />;
  if (type === 'audio') return <AudioFileIcon sx={{ fontSize: 36, color: 'secondary.main' }} />;
  return <InsertDriveFileIcon sx={{ fontSize: 36, color: 'grey.500' }} />;
}

export default function FileList({ files, onRemove }) {
  const { t } = useTranslation();
  if (files.length === 0) return null;

  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
        {t('filelist.selectedFiles', { count: files.length })}
      </Typography>
      <Stack spacing={1}>
        {files.map((file, index) => (
          <Card key={file.path} variant="outlined" sx={{ bgcolor: file.error ? 'error.50' : 'background.paper' }}>
            <CardContent sx={{ py: 1.5, px: 2, '&:last-child': { pb: 1.5 }, display: 'flex', alignItems: 'center', gap: 2 }}>
              <FileIcon type={file.type} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body1" noWrap sx={{ fontWeight: 500 }}>
                  {file.name}
                </Typography>
                <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>
                  <Chip label={formatSize(file.size)} size="small" variant="outlined" />
                  <Chip label={formatDuration(file.duration)} size="small" variant="outlined" />
                  {file.error && (
                    <Chip
                      icon={<ErrorOutlineIcon />}
                      label={file.error}
                      size="small"
                      color="error"
                      variant="outlined"
                    />
                  )}
                </Stack>
              </Box>
              <IconButton onClick={() => onRemove(index)} size="small" sx={{ color: 'grey.500' }}>
                <CloseIcon fontSize="small" />
              </IconButton>
            </CardContent>
          </Card>
        ))}
      </Stack>
    </Box>
  );
}
