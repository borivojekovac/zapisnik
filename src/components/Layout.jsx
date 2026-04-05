import React from 'react';
import { IconButton, Box, Badge, Tooltip } from '@mui/material';
import SettingsIcon from '@mui/icons-material/Settings';
import PsychologyIcon from '@mui/icons-material/Psychology';
// i18n: all user-visible strings in this component use t()
import { useTranslation } from '../i18n/I18nContext.jsx';

export default function Layout({ children, onSettingsClick, onGuidebookClick, guidebookCount, screen }) {
  const { t } = useTranslation();
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      {(screen === 'home' || screen === 'results') && (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', px: 1, pt: 0.5, gap: 0.5 }}>
          <Tooltip title={t('layout.guidebookTooltip')}>
            <IconButton onClick={onGuidebookClick} size="medium" sx={{ color: 'text.secondary' }}>
              <Badge badgeContent={guidebookCount || 0} color="primary" max={99}
                sx={{ '& .MuiBadge-badge': { fontSize: '0.65rem', minWidth: 16, height: 16 } }}
                invisible={!guidebookCount}
              >
                <PsychologyIcon />
              </Badge>
            </IconButton>
          </Tooltip>
          <IconButton onClick={onSettingsClick} size="medium" sx={{ color: 'text.secondary' }}>
            <SettingsIcon />
          </IconButton>
        </Box>
      )}
      <Box sx={{ flex: 1, overflow: 'auto', p: 3, pt: (screen === 'home' || screen === 'results') ? 1 : 3 }}>
        {children}
      </Box>
    </Box>
  );
}
