import React from 'react';
import { FormControl, InputLabel, Select, MenuItem, ListSubheader } from '@mui/material';
// i18n: only the form label is translated; language names stay in their original form
import { useTranslation } from '../i18n/I18nContext.jsx';

const LANGUAGE_GROUPS = [
  {
    label: 'Serbian',
    languages: [
      { value: 'sr-cyrillic', label: 'Serbian Cyrillic' },
      { value: 'sr-latin', label: 'Serbian Latin' },
    ],
  },
  {
    label: 'English',
    languages: [
      { value: 'en', label: 'English (US)' },
      { value: 'en-gb', label: 'English (UK)' },
    ],
  },
  {
    label: 'Western European',
    languages: [
      { value: 'de', label: 'German' },
      { value: 'fr', label: 'French' },
      { value: 'es', label: 'Spanish' },
      { value: 'it', label: 'Italian' },
      { value: 'pt', label: 'Portuguese' },
      { value: 'nl', label: 'Dutch' },
    ],
  },
  {
    label: 'Central & Eastern European',
    languages: [
      { value: 'pl', label: 'Polish' },
      { value: 'cs', label: 'Czech' },
      { value: 'ro', label: 'Romanian' },
      { value: 'hu', label: 'Hungarian' },
      { value: 'el', label: 'Greek' },
      { value: 'tr', label: 'Turkish' },
      { value: 'uk', label: 'Ukrainian' },
      { value: 'ru', label: 'Russian' },
    ],
  },
  {
    label: 'Americas',
    languages: [
      { value: 'pt-br', label: 'Portuguese (Brazil)' },
      { value: 'es-latam', label: 'Spanish (Latin America)' },
    ],
  },
  {
    label: 'Asian & Other',
    languages: [
      { value: 'zh', label: 'Chinese (Mandarin)' },
      { value: 'ja', label: 'Japanese' },
      { value: 'ko', label: 'Korean' },
      { value: 'hi', label: 'Hindi' },
      { value: 'ar', label: 'Arabic' },
    ],
  },
];

export default function LanguageSelector({ value, onChange }) {
  const { t } = useTranslation();
  return (
    <FormControl size="small" sx={{ minWidth: 220 }}>
      <InputLabel>{t('language.label')}</InputLabel>
      <Select
        value={value}
        label={t('language.label')}
        onChange={(e) => onChange(e.target.value)}
        MenuProps={{ PaperProps: { sx: { maxHeight: 400 } } }}
      >
        {LANGUAGE_GROUPS.flatMap((group) => [
          <ListSubheader key={`header-${group.label}`} sx={{ fontWeight: 600, fontSize: '0.75rem', lineHeight: '32px', color: 'text.secondary' }}>
            {group.label}
          </ListSubheader>,
          ...group.languages.map((lang) => (
            <MenuItem key={lang.value} value={lang.value} sx={{ pl: 3 }}>
              {lang.label}
            </MenuItem>
          )),
        ])}
      </Select>
    </FormControl>
  );
}
