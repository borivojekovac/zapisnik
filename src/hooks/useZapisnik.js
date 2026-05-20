/**
 * Safe accessor for the Zapisnik IPC bridge.
 * Returns a Proxy that lazily resolves to window.zapisnik (Electron) or
 * a no-op mock (plain browser). The Proxy defers the check to each method
 * call, so it works even when the module is evaluated before the preload
 * script has run contextBridge.exposeInMainWorld().
 */

const mockApi = {
  openFiles: async () => [],
  saveAs: async () => null,
  saveAll: async () => null,
  chooseSaveDir: async () => null,
  probeFiles: async () => [],
  startPipeline: async () => ({ error: 'Not running in Electron' }),
  cancelPipeline: async () => ({}),
  onProgress: () => () => {},
  readFile: async () => '',
  getSettings: async () => ({ apiKey: '', language: 'sr-cyrillic', llmModel: 'gpt-5.5', transcriptionModel: 'whisper-1', uiLocale: 'sr-Latn' }),
  setSettings: async () => true,
  hasEnvApiKey: async () => false,
  getPathForFile: (file) => file.path || file.name,
  estimateReport: async () => ({ wordCount: 0, durationMinutes: 0, detailLevel: 'standard', segments: 1, reportWordRange: { min: 800, max: 2000 } }),
  generateReport: async () => ({ error: 'Not running in Electron' }),
  cancelReport: async () => ({}),
  onReportProgress: () => () => {},
  listMemories: async () => [],
  addMemory: async (text, scope) => ({ id: `mock_${Date.now()}`, text, scope: scope || 'permanent', createdAt: new Date().toISOString() }),
  updateMemory: async () => ({}),
  removeMemory: async () => ({ success: true }),
  refineReport: async () => ({ error: 'Not running in Electron' }),
  saveAsWithFilter: async () => null,
};

function resolve() {
  return (typeof window !== 'undefined' && window.zapisnik) || mockApi;
}

const proxy = new Proxy({}, {
  get(_target, prop) {
    return resolve()[prop];
  },
});

export function getZapisnik() {
  return proxy;
}
