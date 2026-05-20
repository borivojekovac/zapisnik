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
// i18n: import hook and locale options for the UI language selector
import { useTranslation, UI_LOCALE_OPTIONS } from '../i18n/I18nContext.jsx';

const api = getZapisnik();

// i18n: Model labels and descriptions are technical/brand names — NOT translated.
const LLM_MODELS = [
  { value: 'gpt-5.5', label: 'GPT-5.5', description: 'Default - flagship intelligence' },
  { value: 'gpt-5.4', label: 'GPT-5.4', description: 'Strong, lower cost than GPT-5.5' },
  { value: 'gpt-5.4-mini', label: 'GPT-5.4 Mini', description: 'Faster, lower cost' },
  { value: 'gpt-5.4-nano', label: 'GPT-5.4 Nano', description: 'Lowest cost GPT-5.4-class' },
  { value: 'gpt-4.1', label: 'GPT-4.1', description: 'Legacy - still available in API' },
  { value: 'gpt-4.1-mini', label: 'GPT-4.1 Mini', description: 'Legacy - fast, affordable' },
  { value: 'gpt-4.1-nano', label: 'GPT-4.1 Nano', description: 'Legacy - fastest' },
  { value: 'gpt-4o', label: 'GPT-4o', description: 'Legacy - general-purpose' },
  { value: 'gpt-4o-mini', label: 'GPT-4o Mini', description: 'Legacy - cheapest' },
];

// i18n: Transcription model labels are technical/brand names — NOT translated.
const TRANSCRIPTION_MODELS = [
  { value: 'whisper-1', label: 'Whisper v2', description: 'Reliable, supports language hint' },
  { value: 'gpt-4o-transcribe', label: 'GPT-4o Transcribe', description: 'Higher accuracy, auto-detects language' },
  { value: 'gpt-4o-mini-transcribe', label: 'GPT-4o Mini Transcribe', description: 'Fast, good accuracy' },
];

export default function SettingsDialog({ open, onClose }) {
  // i18n: t() for translated UI strings, setLocale to change language live
  const { t, locale, setLocale } = useTranslation();
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [hasEnvKey, setHasEnvKey] = useState(false);
  const [llmModel, setLlmModel] = useState('gpt-5.5');
  const [transcriptionModel, setTranscriptionModel] = useState('whisper-1');
  const [uiLocale, setUiLocale] = useState(locale);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      Promise.all([
        api.getSettings(),
        api.hasEnvApiKey(),
      ]).then(([settings, envKey]) => {
        setApiKey(settings.apiKey || '');
        setHasEnvKey(envKey);
        setLlmModel(settings.llmModel || 'gpt-5.5');
        setTranscriptionModel(settings.transcriptionModel || 'whisper-1');
        setUiLocale(settings.uiLocale || 'sr-Latn');
      });
    }
  }, [open]);

  const handleSave = async () => {
    setSaving(true);
    // i18n: persist uiLocale alongside other settings, then apply live
    await api.setSettings({ apiKey, llmModel, transcriptionModel, uiLocale });
    setLocale(uiLocale);
    setSaving(false);
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{t('settings.title')}</DialogTitle>
      <DialogContent>
        {/* i18n: UI language selector — placed first so user sees it immediately */}
        <FormControl fullWidth size="small" sx={{ mt: 1, mb: 2.5 }}>
          <InputLabel>{t('settings.uiLanguageLabel')}</InputLabel>
          <Select
            value={uiLocale}
            label={t('settings.uiLanguageLabel')}
            onChange={(e) => setUiLocale(e.target.value)}
          >
            {UI_LOCALE_OPTIONS.map((opt) => (
              <MenuItem key={opt.value} value={opt.value}>
                {opt.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <Divider sx={{ mb: 2.5 }} />

        <Box>
          <TextField
            label={t('settings.apiKeyLabel')}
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
                label={t('settings.envKeyDetected')}
                color="success"
                variant="outlined"
                size="small"
              />
            ) : (
              <Typography variant="caption" color="text.secondary">
                {t('settings.noEnvKey')}
                {!apiKey && t('settings.enterKeyHint')}
              </Typography>
            )}
          </Box>
          {hasEnvKey && apiKey && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              {t('settings.keyOverrideHint')}
            </Typography>
          )}
        </Box>

        <Divider sx={{ my: 2.5 }} />

        <Typography variant="subtitle2" sx={{ mb: 1.5 }}>{t('settings.modelsTitle')}</Typography>

        <FormControl fullWidth size="small" sx={{ mb: 2 }}>
          <InputLabel>{t('settings.llmModelLabel')}</InputLabel>
          <Select
            value={llmModel}
            label={t('settings.llmModelLabel')}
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
          <InputLabel>{t('settings.transcriptionModelLabel')}</InputLabel>
          <Select
            value={transcriptionModel}
            label={t('settings.transcriptionModelLabel')}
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
            {t('settings.transcriptionAutoDetectHint')}
          </Typography>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>{t('common.cancel')}</Button>
        <Button onClick={handleSave} variant="contained" disabled={saving}>
          {t('common.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
