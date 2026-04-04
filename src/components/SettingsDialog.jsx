import React, { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, InputAdornment, IconButton, Typography, Box, Chip,
  FormControl, InputLabel, Select, MenuItem, Divider,
} from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import { getZapisnik } from '../hooks/useZapisnik.js';

const api = getZapisnik();

const LLM_MODELS = [
  { value: 'gpt-5.4', label: 'GPT-5.4', description: 'Flagship — best intelligence' },
  { value: 'gpt-5.4-mini', label: 'GPT-5.4 Mini', description: 'Fast, strong' },
  { value: 'gpt-5.4-nano', label: 'GPT-5.4 Nano', description: 'Cheapest GPT-5.4-class' },
  { value: 'gpt-4.1', label: 'GPT-4.1', description: 'Legacy — still available in API' },
  { value: 'gpt-4.1-mini', label: 'GPT-4.1 Mini', description: 'Legacy — fast, affordable' },
  { value: 'gpt-4.1-nano', label: 'GPT-4.1 Nano', description: 'Legacy — fastest' },
  { value: 'gpt-4o', label: 'GPT-4o', description: 'Legacy — general-purpose' },
  { value: 'gpt-4o-mini', label: 'GPT-4o Mini', description: 'Legacy — cheapest' },
];

const TRANSCRIPTION_MODELS = [
  { value: 'whisper-1', label: 'Whisper v2', description: 'Reliable, supports language hint' },
  { value: 'gpt-4o-transcribe', label: 'GPT-4o Transcribe', description: 'Higher accuracy, auto-detects language' },
  { value: 'gpt-4o-mini-transcribe', label: 'GPT-4o Mini Transcribe', description: 'Fast, good accuracy' },
];

export default function SettingsDialog({ open, onClose }) {
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [hasEnvKey, setHasEnvKey] = useState(false);
  const [llmModel, setLlmModel] = useState('gpt-5.4');
  const [transcriptionModel, setTranscriptionModel] = useState('whisper-1');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      Promise.all([
        api.getSettings(),
        api.hasEnvApiKey(),
      ]).then(([settings, envKey]) => {
        setApiKey(settings.apiKey || '');
        setHasEnvKey(envKey);
        setLlmModel(settings.llmModel || 'gpt-5.4');
        setTranscriptionModel(settings.transcriptionModel || 'whisper-1');
      });
    }
  }, [open]);

  const handleSave = async () => {
    setSaving(true);
    await api.setSettings({ apiKey, llmModel, transcriptionModel });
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

        <Divider sx={{ my: 2.5 }} />

        <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Models</Typography>

        <FormControl fullWidth size="small" sx={{ mb: 2 }}>
          <InputLabel>LLM Model (reports, cleanup, formatting)</InputLabel>
          <Select
            value={llmModel}
            label="LLM Model (reports, cleanup, formatting)"
            onChange={(e) => setLlmModel(e.target.value)}
          >
            {LLM_MODELS.map((m) => (
              <MenuItem key={m.value} value={m.value}>
                <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>{m.label}</Typography>
                  <Typography variant="caption" color="text.secondary">{m.description}</Typography>
                </Box>
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <FormControl fullWidth size="small">
          <InputLabel>Transcription Model</InputLabel>
          <Select
            value={transcriptionModel}
            label="Transcription Model"
            onChange={(e) => setTranscriptionModel(e.target.value)}
          >
            {TRANSCRIPTION_MODELS.map((m) => (
              <MenuItem key={m.value} value={m.value}>
                <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>{m.label}</Typography>
                  <Typography variant="caption" color="text.secondary">{m.description}</Typography>
                </Box>
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        {transcriptionModel !== 'whisper-1' && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            GPT-4o transcription models auto-detect language — the language selector on the home screen will only affect script conversion for Serbian.
          </Typography>
        )}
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
