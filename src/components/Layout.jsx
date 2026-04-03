import React from 'react';
import { IconButton, Box } from '@mui/material';
import SettingsIcon from '@mui/icons-material/Settings';

export default function Layout({ children, onSettingsClick, screen }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      {screen === 'home' && (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', px: 1, pt: 0.5 }}>
          <IconButton onClick={onSettingsClick} size="medium" sx={{ color: 'text.secondary' }}>
            <SettingsIcon />
          </IconButton>
        </Box>
      )}
      <Box sx={{ flex: 1, overflow: 'auto', p: 3, pt: screen === 'home' ? 1 : 3 }}>
        {children}
      </Box>
    </Box>
  );
}
