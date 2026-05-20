import { dialog, app } from 'electron';
import path from 'path';
import fs from 'fs';
import { execSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';
import Store from 'electron-store';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const store = new Store({
  name: 'zapisnik-settings',
  defaults: {
    apiKey: '',
    language: 'sr-cyrillic',
    memories: [],
    llmModel: 'gpt-5.5',
    transcriptionModel: 'whisper-1',
    uiLocale: 'sr-Latn',
  },
});

// ── i18n: Cached UI locale for translating native Electron dialog strings ──
// Updated via 'i18n:set-locale' IPC from renderer whenever user changes language.
// Dialog handlers below read from this to show translated titles/filter names.
let cachedUiLocale = store.get('uiLocale', 'sr-Latn');

// i18n dialog strings per locale — used by native Electron dialogs (showOpenDialog, showSaveDialog).
// When adding new dialogs, add their title/filter translations to all three locale objects
// AND to the matching keys in src/i18n/locales/*.json for consistency.
const DIALOG_STRINGS = {
  'sr-Latn': {
    selectMediaFiles: 'Izaberite medijske fajlove',
    chooseSaveLocation: 'Izaberite lokaciju za čuvanje',
    saveTranscript: 'Sačuvaj transkript',
    saveReport: 'Sačuvaj izveštaj',
    filterMedia: 'Medijski fajlovi',
    filterVideo: 'Video fajlovi',
    filterAudio: 'Audio fajlovi',
    filterAll: 'Svi fajlovi',
    filterMarkdown: 'Markdown',
    filterHtml: 'HTML',
  },
  'sr-Cyrl': {
    selectMediaFiles: 'Изаберите медијске фајлове',
    chooseSaveLocation: 'Изаберите локацију за чување',
    saveTranscript: 'Сачувај транскрипт',
    saveReport: 'Сачувај извештај',
    filterMedia: 'Медијски фајлови',
    filterVideo: 'Видео фајлови',
    filterAudio: 'Аудио фајлови',
    filterAll: 'Сви фајлови',
    filterMarkdown: 'Markdown',
    filterHtml: 'HTML',
  },
  'en': {
    selectMediaFiles: 'Select Media Files',
    chooseSaveLocation: 'Choose Save Location',
    saveTranscript: 'Save Transcript',
    saveReport: 'Save Report',
    filterMedia: 'Media Files',
    filterVideo: 'Video Files',
    filterAudio: 'Audio Files',
    filterAll: 'All Files',
    filterMarkdown: 'Markdown',
    filterHtml: 'HTML',
  },
};

/** Get translated dialog string for the current UI locale */
function ds(key) {
  const strings = DIALOG_STRINGS[cachedUiLocale] || DIALOG_STRINGS['sr-Latn'];
  return strings[key] || DIALOG_STRINGS['sr-Latn'][key] || key;
}

// Resolve project root (where app code lives — read-only in production)
function getProjectRoot() {
  if (app.isPackaged) {
    return path.join(app.getAppPath());
  }
  return path.join(__dirname, '..');
}

// Resolve writable working directory for pipeline data (input/, output/, reports/ etc.)
function getWorkingDir() {
  if (app.isPackaged) {
    return app.getPath('userData');
  }
  return path.join(__dirname, '..');
}

// Resolve FFmpeg paths — bundled as extraResources in production
function getFfmpegPaths() {
  if (app.isPackaged) {
    const resourcesPath = process.resourcesPath;
    return {
      ffmpegPath: path.join(resourcesPath, 'ffmpeg', 'ffmpeg.exe'),
      ffprobePath: path.join(resourcesPath, 'ffmpeg', 'ffprobe.exe'),
    };
  }
  const root = getProjectRoot();
  return {
    ffmpegPath: path.join(root, 'third-party', 'ffmpeg', 'ffmpeg.exe'),
    ffprobePath: path.join(root, 'third-party', 'ffmpeg', 'ffprobe.exe'),
  };
}

/**
 * Resolve OPENAI_API_KEY from multiple sources:
 * 1. process.env (inherited from parent process)
 * 2. Windows user-level registry (HKCU\Environment)
 * 3. Windows system-level registry (HKLM\...\Environment)
 * Returns the key string or empty string if not found.
 */
function resolveEnvApiKey() {
  // 1. Direct process env
  if (process.env.OPENAI_API_KEY) {
    return process.env.OPENAI_API_KEY;
  }
  // 2. Windows registry fallback
  if (process.platform === 'win32') {
    const regPaths = [
      'HKCU\\Environment',
      'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment',
    ];
    for (const regPath of regPaths) {
      try {
        const output = execSync(
          `reg query "${regPath}" /v OPENAI_API_KEY`,
          { encoding: 'utf-8', timeout: 5000, windowsHide: true }
        );
        const match = output.match(/OPENAI_API_KEY\s+REG_\w+\s+(.+)/);
        if (match && match[1].trim()) {
          const key = match[1].trim();
          // Cache it in process.env for the rest of this session
          process.env.OPENAI_API_KEY = key;
          return key;
        }
      } catch {
        // Key not in this registry path, try next
      }
    }
  }
  return '';
}

// Active pipeline reference for cancellation
let activePipeline = null;
let abortController = null;

// Media file filters for open dialog
// i18n: Media filters are now a function so they pick up the current UI locale each time.
function getMediaFilters() {
  return [
    {
      name: ds('filterMedia'),
      extensions: [
        'mp4', 'mkv', 'avi', 'mov', 'wmv', 'flv', 'webm', 'm4v', 'mpg', 'mpeg',
        'mp3', 'wav', 'ogg', 'flac', 'aac', 'wma', 'm4a', 'opus',
      ],
    },
    {
      name: ds('filterVideo'),
      extensions: ['mp4', 'mkv', 'avi', 'mov', 'wmv', 'flv', 'webm', 'm4v', 'mpg', 'mpeg'],
    },
    {
      name: ds('filterAudio'),
      extensions: ['mp3', 'wav', 'ogg', 'flac', 'aac', 'wma', 'm4a', 'opus'],
    },
    { name: ds('filterAll'), extensions: ['*'] },
  ];
}

// Map UI language codes to human-readable names for report generation prompts
const LANGUAGE_NAMES = {
  'sr-cyrillic': 'Serbian (Cyrillic script)',
  'sr-latin': 'Serbian (Latin script)',
  'en': 'English', 'en-gb': 'English',
  'de': 'German', 'fr': 'French', 'es': 'Spanish', 'it': 'Italian',
  'pt': 'Portuguese', 'nl': 'Dutch', 'pl': 'Polish', 'cs': 'Czech',
  'ro': 'Romanian', 'hu': 'Hungarian', 'el': 'Greek', 'tr': 'Turkish',
  'uk': 'Ukrainian', 'ru': 'Russian', 'pt-br': 'Portuguese (Brazil)',
  'es-latam': 'Spanish (Latin America)', 'zh': 'Chinese', 'ja': 'Japanese',
  'ko': 'Korean', 'hi': 'Hindi', 'ar': 'Arabic',
};

let reportAbortController = null;

// In-memory store for report build contexts (for post-generation refinement)
const reportBuildContexts = new Map();

export function registerIpcHandlers(ipcMain, getMainWindow) {

  // --- File Dialogs ---

  ipcMain.handle('dialog:open-files', async () => {
    const result = await dialog.showOpenDialog({
      title: ds('selectMediaFiles'),
      filters: getMediaFilters(),
      properties: ['openFile', 'multiSelections'],
    });
    if (result.canceled) return [];
    return result.filePaths;
  });

  ipcMain.handle('dialog:choose-dir', async () => {
    const result = await dialog.showOpenDialog({
      title: ds('chooseSaveLocation'),
      properties: ['openDirectory'],
    });
    if (result.canceled) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('files:save-as', async (_event, { sourcePath, suggestedName }) => {
    const result = await dialog.showSaveDialog({
      title: ds('saveTranscript'),
      defaultPath: suggestedName,
      filters: [
        { name: ds('filterMarkdown'), extensions: ['md'] },
        { name: ds('filterAll'), extensions: ['*'] },
      ],
    });
    if (result.canceled) return null;
    fs.copyFileSync(sourcePath, result.filePath);
    return result.filePath;
  });

  ipcMain.handle('files:save-all', async (_event, { files, targetDir }) => {
    if (!targetDir) {
      const result = await dialog.showOpenDialog({
        title: ds('chooseSaveLocation'),
        properties: ['openDirectory'],
      });
      if (result.canceled) return null;
      targetDir = result.filePaths[0];
    }
    const saved = [];
    for (const file of files) {
      const destPath = path.join(targetDir, path.basename(file));
      fs.copyFileSync(file, destPath);
      saved.push(destPath);
    }
    return saved;
  });

  // --- File Probing ---

  ipcMain.handle('files:probe', async (_event, filePaths) => {
    const root = getProjectRoot();
    const { FFmpeg } = await import(pathToFileURL(path.join(root, 'lib', 'ffmpeg.js')).href);
    const ffmpegPaths = getFfmpegPaths();

    const ffmpeg = new FFmpeg({
      ffmpegPath: ffmpegPaths.ffmpegPath,
      ffprobePath: ffmpegPaths.ffprobePath,
      execTimeoutMs: 30000,
      probeTimeoutMs: 15000,
    });

    const results = [];
    for (const filePath of filePaths) {
      try {
        const info = await ffmpeg.detectMediaType(filePath);
        const stats = fs.statSync(filePath);
        results.push({
          path: filePath,
          name: path.basename(filePath),
          size: stats.size,
          duration: info.duration,
          type: info.type,
          hasAudio: info.hasAudio,
          error: null,
        });
      } catch (err) {
        results.push({
          path: filePath,
          name: path.basename(filePath),
          size: fs.existsSync(filePath) ? fs.statSync(filePath).size : 0,
          duration: 0,
          type: 'unknown',
          hasAudio: false,
          error: err.message,
        });
      }
    }
    return results;
  });

  // --- Pipeline Control ---

  ipcMain.handle('pipeline:start', async (_event, options) => {
    if (activePipeline) {
      return { error: 'A transcription is already in progress.' };
    }

    const { files, language } = options;
    const win = getMainWindow();
    if (!win) return { error: 'No window available' };

    const sendProgress = (event) => {
      if (win && !win.isDestroyed()) {
        win.webContents.send('pipeline:progress', event);
      }
    };

    // Determine transcription language, target script, and human-readable name from UI language choice
    let transcriptionLanguage, targetScript, languageName;
    if (language === 'sr-cyrillic') {
      transcriptionLanguage = 'sr'; targetScript = 'cyrillic'; languageName = 'Serbian (Cyrillic script)';
    } else if (language === 'sr-latin') {
      transcriptionLanguage = 'sr'; targetScript = 'latin'; languageName = 'Serbian (Latin script)';
    } else {
      // For all non-Serbian languages: extract base ISO code, no script conversion
      transcriptionLanguage = language.split('-')[0]; // 'en-gb' → 'en', 'pt-br' → 'pt'
      targetScript = 'none';
      languageName = LANGUAGE_NAMES[language] || language;
    }

    // Get API key: settings override > env var > registry
    const settingsKey = store.get('apiKey', '');
    const envKey = resolveEnvApiKey();
    const apiKey = settingsKey || envKey || '';

    if (!apiKey) {
      return { error: 'OpenAI API key is required. Set it in Settings or as OPENAI_API_KEY environment variable.' };
    }

    // Get user-selected models from settings
    const llmModel = store.get('llmModel', 'gpt-5.5');
    const transcriptionModel = store.get('transcriptionModel', 'whisper-1');

    const root = getProjectRoot();
    const workDir = getWorkingDir();
    const ffmpegPaths = getFfmpegPaths();

    // Load config from file — must chdir to app root first so Config finds zapisnik.config.json
    const { Config } = await import(pathToFileURL(path.join(root, 'config.js')).href);
    const configInstance = new Config();

    const originalCwd = process.cwd();
    process.chdir(root);

    configInstance.load({
      openaiApiKey: apiKey,
      openaiLlmModel: llmModel,
      openaiTranscriptionModel: transcriptionModel,
      transcriptionLanguage,
      targetScript,
      languageName,
      ffmpegPath: ffmpegPaths.ffmpegPath,
      ffprobePath: ffmpegPaths.ffprobePath,
    });

    // Switch cwd to writable working directory for pipeline data (input/, output/, etc.)
    // Instructions stay in the app root (read-only is fine for them)
    process.chdir(workDir);
    if (app.isPackaged) {
      configInstance._values.instructionsDir = path.join(root, 'instructions');
    }

    // Import and create pipeline
    const { Pipeline } = await import(pathToFileURL(path.join(root, 'lib', 'pipeline.js')).href);

    abortController = new AbortController();

    try {
      const pipeline = new Pipeline(configInstance);
      activePipeline = pipeline;

      // Listen for progress events and forward to renderer
      pipeline.on('progress', sendProgress);

      // Clean input directory to remove any leftovers from previous runs,
      // then copy user files there for processing
      const inputDir = configInstance.resolvePath('inputDir');
      if (fs.existsSync(inputDir)) {
        for (const f of fs.readdirSync(inputDir)) {
          try { fs.unlinkSync(path.join(inputDir, f)); } catch { /* ignore */ }
        }
      } else {
        fs.mkdirSync(inputDir, { recursive: true });
      }
      for (const filePath of files) {
        const dest = path.join(inputDir, path.basename(filePath));
        fs.copyFileSync(filePath, dest);
      }

      // Run the pipeline in bulk mode (processes all files in ./input/)
      await pipeline.run(null);

      // Collect results from output directory
      const outputDir = configInstance.resolvePath('outputDir');
      const results = [];
      for (const filePath of files) {
        const fileName = path.basename(filePath);
        const baseName = path.basename(filePath, path.extname(filePath));
        const mdPath = path.join(outputDir, `${baseName} transcript.md`);

        if (fs.existsSync(mdPath)) {
          const wordCount = fs.readFileSync(mdPath, 'utf-8').split(/\s+/).filter(w => w.length > 0).length;
          results.push({ fileName, outputPath: mdPath, wordCount, error: null });
        } else {
          results.push({ fileName, outputPath: null, wordCount: 0, error: 'Output file not found' });
        }
      }

      sendProgress({ type: 'pipeline:complete', totalFiles: files.length, results });
      activePipeline = null;
      abortController = null;
      return { results };
    } catch (err) {
      sendProgress({ type: 'pipeline:error', error: err.message });
      activePipeline = null;
      abortController = null;
      return { error: err.message };
    } finally {
      process.chdir(originalCwd);
    }
  });

  ipcMain.handle('pipeline:cancel', async () => {
    if (abortController) {
      abortController.abort();
    }
    return { cancelled: true };
  });

  // --- Settings ---

  ipcMain.handle('settings:get', async () => {
    return {
      apiKey: store.get('apiKey', ''),
      language: store.get('language', 'sr-cyrillic'),
      llmModel: store.get('llmModel', 'gpt-5.5'),
      transcriptionModel: store.get('transcriptionModel', 'whisper-1'),
      uiLocale: store.get('uiLocale', 'sr-Latn'),
    };
  });

  ipcMain.handle('settings:set', async (_event, settings) => {
    if (settings.apiKey !== undefined) {
      store.set('apiKey', settings.apiKey);
    }
    if (settings.language !== undefined) {
      store.set('language', settings.language);
    }
    if (settings.llmModel !== undefined) {
      store.set('llmModel', settings.llmModel);
    }
    if (settings.transcriptionModel !== undefined) {
      store.set('transcriptionModel', settings.transcriptionModel);
    }
    if (settings.uiLocale !== undefined) {
      store.set('uiLocale', settings.uiLocale);
      // i18n: Update cached locale so native dialogs use new language immediately
      cachedUiLocale = settings.uiLocale;
    }
    return true;
  });

  ipcMain.handle('app:get-env-key', async () => {
    const key = resolveEnvApiKey();
    console.log('[Zapisnik] OPENAI_API_KEY resolved:', !!key);
    return !!key;
  });

  // --- Guidebook CRUD ---

  ipcMain.handle('memory:list', async () => {
    return store.get('memories', []);
  });

  ipcMain.handle('memory:add', async (_event, { text, scope }) => {
    const memories = store.get('memories', []);
    const entry = {
      id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      text,
      scope: scope || 'permanent',
      createdAt: new Date().toISOString(),
    };
    memories.push(entry);
    store.set('memories', memories);
    return entry;
  });

  ipcMain.handle('memory:update', async (_event, { id, text }) => {
    const memories = store.get('memories', []);
    const idx = memories.findIndex((m) => m.id === id);
    if (idx === -1) return { error: 'Entry not found' };
    memories[idx].text = text;
    store.set('memories', memories);
    return memories[idx];
  });

  ipcMain.handle('memory:remove', async (_event, { id }) => {
    const memories = store.get('memories', []);
    store.set('memories', memories.filter((m) => m.id !== id));
    return { success: true };
  });

  // --- File Reading (for preview) ---

  ipcMain.handle('files:read', async (_event, filePath) => {
    try {
      return fs.readFileSync(filePath, 'utf-8');
    } catch (err) {
      throw new Error(`Failed to read file: ${err.message}`);
    }
  });

  // --- Report Generation ---

  ipcMain.handle('report:estimate', async (_event, { transcriptPaths }) => {
    const root = getProjectRoot();
    const { ReportService } = await import(pathToFileURL(path.join(root, 'lib', 'report-service.js')).href);

    // Read and concatenate transcripts
    let combined = '';
    for (const tp of transcriptPaths) {
      const text = fs.readFileSync(tp, 'utf-8');
      if (combined.length > 0) combined += '\n\n---\n\n';
      combined += text;
    }

    // Use a dummy service just for estimation (no OpenAI needed)
    const service = new ReportService({ openaiClient: null });
    return service.estimateDetailLevel(combined);
  });

  ipcMain.handle('report:generate', async (_event, options) => {
    const { transcriptPaths, reportType, detailLevel, language, sourceFileNames, instructions } = options;
    const win = getMainWindow();
    if (!win) return { error: 'No window available' };

    const sendProgress = (event) => {
      if (win && !win.isDestroyed()) {
        win.webContents.send('report:progress', event);
      }
    };

    // Get API key
    const settingsKey = store.get('apiKey', '');
    const envKey = resolveEnvApiKey();
    const apiKey = settingsKey || envKey || '';
    if (!apiKey) {
      return { error: 'OpenAI API key is required. Set it in Settings or as OPENAI_API_KEY environment variable.' };
    }

    const root = getProjectRoot();
    const workDir = getWorkingDir();
    const originalCwd = process.cwd();
    process.chdir(workDir);

    try {
      const { OpenAIClient } = await import(pathToFileURL(path.join(root, 'lib', 'openai-client.js')).href);
      const { ReportService } = await import(pathToFileURL(path.join(root, 'lib', 'report-service.js')).href);
      const { Config } = await import(pathToFileURL(path.join(root, 'config.js')).href);

      const llmModel = store.get('llmModel', 'gpt-5.5');
      const configInstance = new Config();
      const configCwd = process.cwd();
      process.chdir(root);
      configInstance.load({ openaiLlmModel: llmModel });
      process.chdir(configCwd);
      const cfg = configInstance.getAll();

      const openai = new OpenAIClient({
        apiKey,
        transcriptionModel: 'whisper-1',
        llmModel,
        maxRetries: cfg.openaiMaxRetries,
        retryDelayMs: cfg.openaiRetryDelayMs,
        timeoutMs: cfg.reportOpenaiTimeoutMs ?? cfg.openaiTimeoutMs,
      });

      const service = new ReportService({
        openaiClient: openai,
        config: {
          temperature: cfg.reportLlmTemperature,
          maxTokens: cfg.reportLlmMaxTokens,
          outlineMaxTokens: cfg.reportOutlineMaxTokens,
          finalMaxTokensByDetail: cfg.reportFinalMaxTokensByDetail,
          refinementMaxTokens: cfg.reportRefinementMaxTokens,
        },
      });

      // Read and concatenate transcripts
      let combined = '';
      for (const tp of transcriptPaths) {
        const text = fs.readFileSync(tp, 'utf-8');
        if (combined.length > 0) combined += '\n\n---\n\n';
        combined += text;
      }

      reportAbortController = new AbortController();

      const languageName = LANGUAGE_NAMES[language] || language || 'same as transcript';

      const { markdown, buildContext } = await service.generateReport(combined, {
        reportType,
        detailLevel,
        language: languageName,
        sourceFiles: sourceFileNames || [],
        instructions: instructions || [],
        onProgress: sendProgress,
        signal: reportAbortController.signal,
      });

      // Save outputs
      const reportsDir = path.join(workDir, 'reports');
      if (!fs.existsSync(reportsDir)) {
        fs.mkdirSync(reportsDir, { recursive: true });
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const baseName = `${reportType}-${timestamp}`;
      const mdPath = path.join(reportsDir, `${baseName}.md`);
      const htmlContent = service.toHtml(markdown, language === 'sr-cyrillic' || language === 'sr-latin' ? 'sr' : 'en');
      const htmlPath = path.join(reportsDir, `${baseName}.html`);

      fs.writeFileSync(mdPath, markdown, 'utf-8');
      fs.writeFileSync(htmlPath, htmlContent, 'utf-8');

      const wordCount = markdown.split(/\s+/).filter(w => w.length > 0).length;

      // Store build context for potential refinement
      reportBuildContexts.set(mdPath, buildContext);

      reportAbortController = null;
      return { mdPath, htmlPath, wordCount, reportType };
    } catch (err) {
      reportAbortController = null;
      if (err.message === 'Report generation cancelled') {
        sendProgress({ phase: 'cancelled', current: 0, total: 0, message: 'Cancelled' });
        return { cancelled: true };
      }
      return { error: err.message };
    } finally {
      process.chdir(originalCwd);
    }
  });

  ipcMain.handle('report:cancel', async () => {
    if (reportAbortController) {
      reportAbortController.abort();
    }
    return { cancelled: true };
  });

  ipcMain.handle('report:refine', async (_event, { mdPath, htmlPath, corrections, saveToPermanent }) => {
    const win = getMainWindow();
    if (!win) return { error: 'No window available' };

    const sendProgress = (event) => {
      if (win && !win.isDestroyed()) {
        win.webContents.send('report:progress', event);
      }
    };

    const settingsKey = store.get('apiKey', '');
    const envKey = resolveEnvApiKey();
    const apiKey = settingsKey || envKey || '';
    if (!apiKey) {
      return { error: 'OpenAI API key is required.' };
    }

    const root = getProjectRoot();
    const workDir = getWorkingDir();
    const originalCwd = process.cwd();
    process.chdir(workDir);

    try {
      const { OpenAIClient } = await import(pathToFileURL(path.join(root, 'lib', 'openai-client.js')).href);
      const { ReportService } = await import(pathToFileURL(path.join(root, 'lib', 'report-service.js')).href);
      const { Config } = await import(pathToFileURL(path.join(root, 'config.js')).href);

      const llmModel = store.get('llmModel', 'gpt-5.5');
      const configInstance = new Config();
      const configCwd = process.cwd();
      process.chdir(root);
      configInstance.load({ openaiLlmModel: llmModel });
      process.chdir(configCwd);
      const cfg = configInstance.getAll();

      const openai = new OpenAIClient({
        apiKey,
        transcriptionModel: 'whisper-1',
        llmModel,
        maxRetries: cfg.openaiMaxRetries,
        retryDelayMs: cfg.openaiRetryDelayMs,
        timeoutMs: cfg.reportOpenaiTimeoutMs ?? cfg.openaiTimeoutMs,
      });

      const service = new ReportService({
        openaiClient: openai,
        config: {
          temperature: cfg.reportLlmTemperature,
          maxTokens: cfg.reportLlmMaxTokens,
          outlineMaxTokens: cfg.reportOutlineMaxTokens,
          finalMaxTokensByDetail: cfg.reportFinalMaxTokensByDetail,
          refinementMaxTokens: cfg.reportRefinementMaxTokens,
        },
      });

      const currentMarkdown = fs.readFileSync(mdPath, 'utf-8');
      const buildContext = reportBuildContexts.get(mdPath) || null;

      reportAbortController = new AbortController();

      const result = await service.refineReport(
        currentMarkdown,
        corrections,
        buildContext,
        sendProgress,
        reportAbortController.signal,
      );

      // Overwrite existing files
      fs.writeFileSync(mdPath, result.markdown, 'utf-8');
      const lang = buildContext?.language || 'sr';
      const htmlLang = (lang.includes('Serbian') || lang.includes('sr')) ? 'sr' : 'en';
      const htmlContent = service.toHtml(result.markdown, htmlLang);
      fs.writeFileSync(htmlPath, htmlContent, 'utf-8');

      // Update stored build context
      reportBuildContexts.set(mdPath, result.buildContext);

      const wordCount = result.markdown.split(/\s+/).filter(w => w.length > 0).length;

      // Save corrections to permanent guidebook if requested
      if (saveToPermanent && saveToPermanent.length > 0) {
        const memories = store.get('memories', []);
        for (const text of saveToPermanent) {
          memories.push({
            id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            text,
            scope: 'permanent',
            createdAt: new Date().toISOString(),
          });
        }
        store.set('memories', memories);
      }

      reportAbortController = null;
      return { mdPath, htmlPath, wordCount };
    } catch (err) {
      reportAbortController = null;
      if (err.message === 'Report generation cancelled') {
        sendProgress({ phase: 'cancelled', current: 0, total: 0, message: 'Cancelled' });
        return { cancelled: true };
      }
      return { error: err.message };
    } finally {
      process.chdir(originalCwd);
    }
  });

  // --- Save with format support ---

  ipcMain.handle('files:save-as-with-filter', async (_event, { sourcePath, suggestedName, filterType }) => {
    const filters = [];
    if (filterType === 'html') {
      filters.push({ name: ds('filterHtml'), extensions: ['html'] });
    } else if (filterType === 'markdown') {
      filters.push({ name: ds('filterMarkdown'), extensions: ['md'] });
    }
    filters.push({ name: ds('filterAll'), extensions: ['*'] });

    const result = await dialog.showSaveDialog({
      title: ds('saveReport'),
      defaultPath: suggestedName,
      filters,
    });
    if (result.canceled) return null;
    fs.copyFileSync(sourcePath, result.filePath);
    return result.filePath;
  });
}
