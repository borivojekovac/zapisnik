import React, { useState, useEffect } from 'react';
import { Typography, Box, CircularProgress } from '@mui/material';
import Markdown from 'react-markdown';
import { getStenograf } from '../hooks/useStenograf.js';

const api = getStenograf();

export default function TranscriptPreview({ filePath }) {
  const [content, setContent] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!filePath) return;
    // Read file via a simple IPC call — we'll add this to preload
    // For now, we read the first ~2000 chars via the existing save mechanism
    // Actually, we need a readFile IPC. Let's use a fallback approach.
    setLoading(true);
    api.readFile(filePath).then((text) => {
      // Show first ~5000 chars for preview
      const preview = text.length > 5000 ? text.slice(0, 5000) + '\n\n---\n*Preview truncated...*' : text;
      setContent(preview);
      setLoading(false);
    }).catch(() => {
      setContent('*Unable to load preview*');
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
    return <Typography variant="body2" color="text.secondary">No content available</Typography>;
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
    }}>
      <Markdown>{content}</Markdown>
    </Box>
  );
}
