import React, { useState, useEffect, useCallback } from 'react';
import {
  Drawer, Box, Typography, IconButton, Button,
  Divider, Chip, Tooltip, Switch, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import AddIcon from '@mui/icons-material/Add';
import LockIcon from '@mui/icons-material/Lock';
import PushPinIcon from '@mui/icons-material/PushPin';
import { getZapisnik } from '../hooks/useZapisnik.js';

const api = getZapisnik();

function MemoryItemDialog({ open, onClose, onSave, initialText, title }) {
  const [text, setText] = useState(initialText || '');

  useEffect(() => {
    if (open) setText(initialText || '');
  }, [open, initialText]);

  const handleSave = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    onSave(trimmed);
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ pb: 1 }}>{title || 'Add Instruction'}</DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          fullWidth
          multiline
          minRows={2}
          maxRows={6}
          placeholder="e.g. Replace 'Borivoje Kovac' with 'Borivoje Kovač'"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) handleSave(); }}
          sx={{ mt: 1 }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={handleSave} disabled={!text.trim()}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}

function MemoryItem({ mem, disabled, onToggle, onEdit, onDelete, actions }) {
  return (
    <Box
      sx={{
        display: 'flex', alignItems: 'flex-start', gap: 1,
        py: 0.75, px: 1, borderRadius: 1,
        opacity: disabled ? 0.5 : 1,
        userSelect: 'none',
        '&:hover': { bgcolor: 'grey.50' },
      }}
    >
      <Tooltip title={disabled ? 'Disabled for this run' : 'Enabled'}>
        <Switch
          size="small"
          checked={!disabled}
          onChange={() => onToggle(mem.id)}
          sx={{ mt: -0.25, mr: -0.5 }}
        />
      </Tooltip>
      <Tooltip title={mem.text} enterDelay={400} placement="top-start">
        <Typography
          variant="body2"
          sx={{
            flex: 1, minWidth: 0, lineHeight: 1.5, pt: 0.25, userSelect: 'text',
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}
        >
          {mem.text}
        </Typography>
      </Tooltip>
      <Box sx={{ display: 'flex', flexShrink: 0, gap: 0.25 }}>
        {actions}
        <Tooltip title="Edit">
          <IconButton size="small" onClick={() => onEdit(mem)}>
            <EditIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Tooltip>
        <Tooltip title="Delete">
          <IconButton size="small" onClick={() => onDelete(mem.id)}>
            <DeleteIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );
}

export default function MemoryPanel({ open, onClose, sessionMemories, onSessionMemoriesChange, disabledMemoryIds, onToggleMemory }) {
  const [permanentMemories, setPermanentMemories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogTarget, setDialogTarget] = useState(null); // { scope, mem? }

  const loadMemories = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.listMemories();
      setPermanentMemories(list.filter(m => m.scope === 'permanent'));
    } catch (e) {
      console.error('Failed to load memories', e);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (open) loadMemories();
  }, [open, loadMemories]);

  // --- Add / Edit via dialog ---
  const openAddDialog = (scope) => {
    setDialogTarget({ scope, mem: null });
    setDialogOpen(true);
  };

  const openEditDialog = (scope, mem) => {
    setDialogTarget({ scope, mem });
    setDialogOpen(true);
  };

  const handleDialogSave = async (text) => {
    if (!dialogTarget) return;
    const { scope, mem } = dialogTarget;

    if (scope === 'permanent') {
      if (mem) {
        // Edit existing permanent
        const updated = await api.updateMemory(mem.id, text);
        if (updated && !updated.error) {
          setPermanentMemories(prev => prev.map(m => m.id === mem.id ? { ...m, text } : m));
        }
      } else {
        // Add new permanent
        const entry = await api.addMemory(text, 'permanent');
        if (entry && !entry.error) {
          setPermanentMemories(prev => [...prev, entry]);
        }
      }
    } else {
      if (mem) {
        // Edit existing session
        onSessionMemoriesChange(sessionMemories.map(m => m.id === mem.id ? { ...m, text } : m));
      } else {
        // Add new session
        const entry = {
          id: `session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          text,
          scope: 'session',
          createdAt: new Date().toISOString(),
        };
        onSessionMemoriesChange([...sessionMemories, entry]);
      }
    }
  };

  // --- Delete ---
  const handleRemovePermanent = async (id) => {
    await api.removeMemory(id);
    setPermanentMemories(prev => prev.filter(m => m.id !== id));
  };

  const handleRemoveSession = (id) => {
    onSessionMemoriesChange(sessionMemories.filter(m => m.id !== id));
  };

  // --- Promote / Demote ---
  const handlePromote = async (sessionEntry) => {
    const entry = await api.addMemory(sessionEntry.text, 'permanent');
    if (entry && !entry.error) {
      setPermanentMemories(prev => [...prev, entry]);
      onSessionMemoriesChange(sessionMemories.filter(m => m.id !== sessionEntry.id));
    }
  };

  const handleDemote = async (permEntry) => {
    await api.removeMemory(permEntry.id);
    setPermanentMemories(prev => prev.filter(m => m.id !== permEntry.id));
    const sessionEntry = {
      id: `session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      text: permEntry.text,
      scope: 'session',
      createdAt: new Date().toISOString(),
    };
    onSessionMemoriesChange([...sessionMemories, sessionEntry]);
  };

  const disabledSet = disabledMemoryIds || new Set();

  return (
    <>
      <Drawer
        anchor="right"
        open={open}
        onClose={onClose}
        PaperProps={{ sx: { width: 420, maxWidth: '90vw', borderRadius: 0 } }}
      >
        <Box sx={{ p: 2.5, height: '100%', display: 'flex', flexDirection: 'column', userSelect: 'none' }}>
          {/* Header */}
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
            <Typography variant="h6" sx={{ fontWeight: 600, flex: 1 }}>
              Memory
            </Typography>
            <IconButton size="small" onClick={onClose} sx={{ ml: 1 }}>
              <CloseIcon />
            </IconButton>
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Instructions applied to every report. Toggle off to skip for this run.
          </Typography>

          {/* Permanent section */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
            <LockIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
            <Typography variant="subtitle2" color="text.secondary">Permanent</Typography>
            <Chip label={permanentMemories.length} size="small" sx={{ ml: 'auto', height: 20, fontSize: '0.75rem' }} />
          </Box>

          <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', mb: 1 }}>
            {permanentMemories.length === 0 && !loading && (
              <Typography variant="body2" color="text.disabled" sx={{ py: 1, px: 1, fontStyle: 'italic' }}>
                No permanent instructions yet.
              </Typography>
            )}
            {permanentMemories.map((mem) => (
              <MemoryItem
                key={mem.id}
                mem={mem}
                disabled={disabledSet.has(mem.id)}
                onToggle={onToggleMemory}
                onEdit={(m) => openEditDialog('permanent', m)}
                onDelete={handleRemovePermanent}
                actions={
                  <Tooltip title="Move to Session">
                    <IconButton size="small" onClick={() => handleDemote(mem)}>
                      <ArrowDownwardIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                  </Tooltip>
                }
              />
            ))}
          </Box>

          <Button
            size="small"
            startIcon={<AddIcon />}
            onClick={() => openAddDialog('permanent')}
            sx={{ mb: 2, alignSelf: 'flex-start' }}
          >
            Add Permanent
          </Button>

          <Divider sx={{ mb: 2 }} />

          {/* Session section */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
            <PushPinIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
            <Typography variant="subtitle2" color="text.secondary">This Session Only</Typography>
            <Chip label={sessionMemories.length} size="small" sx={{ ml: 'auto', height: 20, fontSize: '0.75rem' }} />
          </Box>

          <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', mb: 1 }}>
            {sessionMemories.length === 0 && (
              <Typography variant="body2" color="text.disabled" sx={{ py: 1, px: 1, fontStyle: 'italic' }}>
                No session instructions.
              </Typography>
            )}
            {sessionMemories.map((mem) => (
              <MemoryItem
                key={mem.id}
                mem={mem}
                disabled={disabledSet.has(mem.id)}
                onToggle={onToggleMemory}
                onEdit={(m) => openEditDialog('session', m)}
                onDelete={handleRemoveSession}
                actions={
                  <Tooltip title="Make Permanent">
                    <IconButton size="small" onClick={() => handlePromote(mem)}>
                      <ArrowUpwardIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                  </Tooltip>
                }
              />
            ))}
          </Box>

          <Button
            size="small"
            startIcon={<AddIcon />}
            onClick={() => openAddDialog('session')}
            sx={{ alignSelf: 'flex-start' }}
          >
            Add Session
          </Button>
        </Box>
      </Drawer>

      <MemoryItemDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSave={handleDialogSave}
        initialText={dialogTarget?.mem?.text || ''}
        title={dialogTarget?.mem ? 'Edit Instruction' : `Add ${dialogTarget?.scope === 'permanent' ? 'Permanent' : 'Session'} Instruction`}
      />
    </>
  );
}
