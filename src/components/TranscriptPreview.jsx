import React, { useState, useEffect } from 'react';
import { Typography, Box, CircularProgress } from '@mui/material';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { getZapisnik } from '../hooks/useZapisnik.js';
// i18n: all user-visible strings in this component use t()
import { useTranslation } from '../i18n/I18nContext.jsx';

const api = getZapisnik();

export default function TranscriptPreview({ filePath }) {
  const { t } = useTranslation();
  const [content, setContent] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!filePath) return;
    // Read file via a simple IPC call — we'll add this to preload
    // For now, we read the first ~2000 chars via the existing save mechanism
    // Actually, we need a readFile IPC. Let's use a fallback approach.
    setLoading(true);
    api.readFile(filePath).then((text) => {
      setContent(text);
      setLoading(false);
    }).catch(() => {
      setContent(t('preview.loadError'));
      setLoading(false);
    });
  }, [filePath]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
        <CircularProgress size={24} />
      </Box>
    );
  }

  if (!content) {
    return <Typography variant="body2" color="text.secondary">{t('preview.noContent')}</Typography>;
  }

  return (
    <Box sx={{
      '& h1': { fontSize: '1.3rem', fontWeight: 600, mt: 2, mb: 1 },
      '& h2': { fontSize: '1.15rem', fontWeight: 600, mt: 2, mb: 1 },
      '& h3': { fontSize: '1rem', fontWeight: 600, mt: 1.5, mb: 0.5 },
      '& p': { fontSize: '0.875rem', lineHeight: 1.6, mb: 1 },
      '& blockquote': { borderLeft: '3px solid', borderColor: 'grey.400', pl: 2, ml: 0, fontStyle: 'italic' },
      '& ul, & ol': { pl: 3, fontSize: '0.875rem' },
      '& strong': { fontWeight: 600 },
      '& table': { borderCollapse: 'collapse', width: '100%', fontSize: '0.875rem', my: 1.5 },
      '& th': { border: '1px solid', borderColor: 'grey.300', px: 1.5, py: 0.75, fontWeight: 600, bgcolor: 'grey.100', textAlign: 'left' },
      '& td': { border: '1px solid', borderColor: 'grey.300', px: 1.5, py: 0.75 },
      '& tr:nth-of-type(even)': { bgcolor: 'grey.50' },
    }}>
      <Markdown remarkPlugins={[remarkGfm]}>{content}</Markdown>
    </Box>
  );
}
