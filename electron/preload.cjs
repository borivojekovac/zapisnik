const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('zapisnik', {
  // File dialogs
  openFiles: (filters) => ipcRenderer.invoke('dialog:open-files', filters),
  saveAs: (sourcePath, suggestedName) => ipcRenderer.invoke('files:save-as', { sourcePath, suggestedName }),
  saveAll: (files, targetDir) => ipcRenderer.invoke('files:save-all', { files, targetDir }),
  chooseSaveDir: () => ipcRenderer.invoke('dialog:choose-dir'),

  // File probing
  probeFiles: (filePaths) => ipcRenderer.invoke('files:probe', filePaths),

  // Pipeline control
  startPipeline: (options) => ipcRenderer.invoke('pipeline:start', options),
  cancelPipeline: () => ipcRenderer.invoke('pipeline:cancel'),

  // Progress events (main → renderer)
  onProgress: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('pipeline:progress', handler);
    return () => ipcRenderer.removeListener('pipeline:progress', handler);
  },

  // File reading (for preview)
  readFile: (filePath) => ipcRenderer.invoke('files:read', filePath),

  // Settings
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (settings) => ipcRenderer.invoke('settings:set', settings),
  hasEnvApiKey: () => ipcRenderer.invoke('app:get-env-key'),

  // Report generation
  estimateReport: (transcriptPaths) => ipcRenderer.invoke('report:estimate', { transcriptPaths }),
  generateReport: (options) => ipcRenderer.invoke('report:generate', options),
  cancelReport: () => ipcRenderer.invoke('report:cancel'),
  onReportProgress: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('report:progress', handler);
    return () => ipcRenderer.removeListener('report:progress', handler);
  },

  // Guidebook CRUD
  listMemories: () => ipcRenderer.invoke('memory:list'),
  addMemory: (text, scope) => ipcRenderer.invoke('memory:add', { text, scope }),
  updateMemory: (id, text) => ipcRenderer.invoke('memory:update', { id, text }),
  removeMemory: (id) => ipcRenderer.invoke('memory:remove', { id }),

  // Report refinement
  refineReport: (options) => ipcRenderer.invoke('report:refine', options),

  // Save with format filter (for report HTML/MD)
  saveAsWithFilter: (sourcePath, suggestedName, filterType) =>
    ipcRenderer.invoke('files:save-as-with-filter', { sourcePath, suggestedName, filterType }),

  // Utility: get native file path from a dropped File object
  getPathForFile: (file) => webUtils.getPathForFile(file),
});
