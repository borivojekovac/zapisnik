import React, { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, InputAdornment, IconButton, Typography, Box, Chip,
} from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import { getStenograf } from '../hooks/useStenograf.js';

const api = getStenograf();

export default function SettingsDialog({ open, onClose }) {
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [hasEnvKey, setHasEnvKey] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      Promise.all([
        api.getSettings(),
        api.hasEnvApiKey(),
      ]).then(([settings, envKey]) => {
        setApiKey(settings.apiKey || '');
        setHasEnvKey(envKey);
      });
    }
  }, [open]);

  const handleSave = async () => {
    setSaving(true);
    await api.setSettings({ apiKey });
    setSaving(false);
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Settings</DialogTitle>
      <DialogContent>
        <Box sx={{ mt: 1 }}>
          <TextField
            label="OpenAI API Key"
            fullWidth
            type={showKey ? 'text' : 'password'}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-..."
            slotProps={{
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton onClick={() => setShowKey(!showKey)} edge="end" size="small">
                      {showKey ? <VisibilityOffIcon /> : <VisibilityIcon />}
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />
          <Box sx={{ mt: 1.5 }}>
            {hasEnvKey ? (
              <Chip
                icon={<CheckCircleOutlineIcon />}
                label="Environment variable OPENAI_API_KEY detected"
                color="success"
                variant="outlined"
                size="small"
              />
            ) : (
              <Typography variant="caption" color="text.secondary">
                No OPENAI_API_KEY environment variable found.
                {!apiKey && ' Enter your API key above to get started.'}
              </Typography>
            )}
          </Box>
          {hasEnvKey && apiKey && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              The key entered above will override the environment variable.
            </Typography>
          )}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={handleSave} variant="contained" disabled={saving}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
