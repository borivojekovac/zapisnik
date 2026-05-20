# Zapisnik

**Desktop app for automated media transcription and report generation, powered by OpenAI Whisper and GPT-5.5.**

Zapisnik takes audio and video files, transcribes them into clean, structured text, and generates polished reports — meeting minutes, executive briefings, or detailed narrative analyses. Built as an Electron desktop application with a modern React UI, it also retains a fully functional CLI for headless/scripted workflows. Designed for Serbian language content with Cyrillic/Latin script conversion, but configurable for any Whisper-supported language.

---

## Table of Contents

- [Features](#features)
- [Prerequisites](#prerequisites)
- [Project Structure](#project-structure)
- [Installation](#installation)
- [Development](#development)
- [Building](#building)
- [Configuration](#configuration)
- [Usage — Desktop App](#usage--desktop-app)
- [Usage — CLI](#usage--cli)
- [Pipeline Architecture](#pipeline-architecture)
  - [Stage 1 — Audio Preparation](#stage-1--audio-preparation)
  - [Stage 2 — Transcription](#stage-2--transcription)
  - [Stage 3 — Cleanup](#stage-3--cleanup)
  - [Stage 4 — Formatting](#stage-4--formatting)
- [Report Generation](#report-generation)
  - [Report Types](#report-types)
  - [Detail Levels](#detail-levels)
  - [Two-Pass Generation Pipeline](#two-pass-generation-pipeline)
  - [Memory System](#memory-system)
  - [Post-Generation Refinement](#post-generation-refinement)
- [Output Files](#output-files)
- [Configuration Reference](#configuration-reference)
- [Troubleshooting](#troubleshooting)
- [License](#license)

---

## Features

- **Desktop application** — Electron-based GUI with drag-and-drop file input, real-time progress tracking, and integrated report generation
- **Multi-format input** — accepts all common audio and video formats (MP4, MKV, AVI, MOV, MP3, WAV, FLAC, OGG, AAC, and more)
- **Automatic audio extraction** — uses FFmpeg to extract and normalize audio from video files
- **Chunked transcription** — splits large files into overlapping chunks to stay within Whisper's 25 MB limit, then seamlessly merges results
- **LLM-powered cleanup** — corrects speech-to-text errors using GPT-5.5 by default while preserving the speaker's original words and style
- **Structured formatting** — converts raw transcripts into well-organized Markdown with headings, paragraphs, and emphasis
- **Report generation** — produces meeting minutes, executive briefings, or comprehensive narrative reports with configurable detail levels
- **Two-pass report pipeline** — creates a concise report outline, then writes the final report from the outline and full transcript in one bounded pass
- **Memory system** — persistent and session-scoped correction instructions (names, terms, rules) that compound over time, improving report accuracy across sessions
- **Post-generation refinement** — review reports and apply corrections via an LLM refinement pass using the stored outline and transcript context
- **Script conversion** — bidirectional Serbian Cyrillic ↔ Latin transliteration
- **Bulk processing** — process multiple files in one run
- **CLI mode** — headless operation via `node main.js` for scripted/automated workflows
- **Portable Windows build** — self-contained `.exe` with bundled FFmpeg, no installation required

---

## Prerequisites

| Requirement | Version | Notes |
|-------------|---------|-------|
| **Node.js** | ≥ 18.0.0 | Required for native `fetch` and `FormData` support |
| **FFmpeg + FFprobe** | Any modern build | Bundled in `./third-party/ffmpeg/` or provide your own path |
| **OpenAI API key** | — | Whisper (transcription) + GPT-5.5 by default (cleanup, formatting, reports) |

---

## Project Structure

```
zapisnik/
├── package.json                   # Dependencies, scripts, electron-builder config
├── vite.config.js                 # Vite bundler configuration
├── index.html                     # Vite entry HTML
├── zapisnik.config.json          # Default pipeline configuration values
├── config.js                      # Configuration loader (file → env → CLI cascade)
├── main.js                        # CLI entry point — parses args, runs pipeline
├── zapisnik-icon.svg             # Source SVG icon
│
├── electron/                      # Electron main process
│   ├── main.js                    #   App window, menu, lifecycle
│   ├── preload.cjs                #   contextBridge API (window.zapisnik)
│   └── ipc-handlers.js            #   IPC handlers (pipeline, reports, settings, dialogs)
│
├── src/                           # React renderer (Vite-bundled)
│   ├── main.jsx                   #   React entry point
│   ├── App.jsx                    #   Root component with screen routing
│   ├── theme.js                   #   MUI theme configuration
│   ├── hooks/
│   │   └── useZapisnik.js        #   Safe API accessor (mock when outside Electron)
│   └── components/
│       ├── Layout.jsx             #   App shell with settings button
│       ├── HomeScreen.jsx         #   Drag-and-drop file input, language selector
│       ├── DropZone.jsx           #   File drop area component
│       ├── FileList.jsx           #   Selected files display
│       ├── LanguageSelector.jsx   #   Whisper language picker
│       ├── ProcessingScreen.jsx   #   Progress bar, ETA, per-file stage cards
│       ├── ResultsScreen.jsx      #   Transcript preview, save, report generation
│       ├── TranscriptPreview.jsx  #   Markdown preview component
│       ├── ReportSetupPanel.jsx   #   Report type and detail level selection
│       ├── ReportProgressPanel.jsx#   Report generation progress display
│       ├── ReportResultCard.jsx   #   Generated report preview and save
│       └── SettingsDialog.jsx     #   API key configuration (with env var detection)
│
├── lib/                           # Core pipeline modules
│   ├── pipeline.js                #   Orchestrates the full transcription workflow
│   ├── ffmpeg.js                  #   FFmpeg/FFprobe wrapper (probe, convert, chunk)
│   ├── openai-client.js           #   OpenAI API client (Whisper + Chat Completions)
│   ├── transcriber.js             #   Transcription with chunking and overlap merge
│   ├── cleanup-service.js         #   LLM-based transcription error correction
│   ├── formatter-service.js       #   LLM-based Markdown structuring
│   ├── report-service.js          #   Two-pass report generation engine
│   ├── script-converter.js        #   Serbian Cyrillic ↔ Latin transliteration
│   └── logger.js                  #   Structured logger with levels and child contexts
│
├── instructions/                  # LLM system prompts
│   ├── cleanup.md                 #   Prompt for transcription error correction
│   └── format.md                  #   Prompt for Markdown formatting
│
├── scripts/                       # Build and dev utility scripts
│   ├── generate-icons.js          #   Generates .ico and .png from SVG source
│   ├── patch-exe-icon.js          #   Patches built .exe with custom icon via rcedit
│   └── wait-for-vite.js           #   Waits for Vite dev server before launching Electron
│
├── build/                         # Generated icons for Electron
│   ├── icon.svg
│   ├── icon.png
│   └── icon.ico
│
├── input/                         # Drop media files here for CLI bulk processing
├── output/                        # Transcription results
├── processing/                    # Temporary working directory (files in-flight)
├── reports/                       # Generated reports
│
├── third-party/
│   └── ffmpeg/                    # Bundled FFmpeg and FFprobe binaries
│
├── dist/                          # Vite build output (renderer)
└── dist-electron/                 # Electron-builder output
    └── win-unpacked/              #   Portable Windows build
        └── Zapisnik.exe
```

---

## Installation

1. **Clone** the repository:
   ```bash
   git clone <repository-url> zapisnik
   cd zapisnik
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Set your OpenAI API key** (choose one method):

   ```bash
   # Option A: Environment variable (recommended)
   export OPENAI_API_KEY="sk-..."          # Linux/Mac
   $env:OPENAI_API_KEY = "sk-..."          # Windows PowerShell

   # Option B: Via the Settings dialog in the desktop app

   # Option C: Config file — edit zapisnik.config.json and set "openaiApiKey": "sk-..."

   # Option D: CLI argument — node main.js --openaiApiKey "sk-..."
   ```

4. **Verify FFmpeg** is available:
   ```bash
   ./third-party/ffmpeg/ffmpeg.exe -version    # Windows (bundled)
   ffmpeg -version                              # Linux/Mac (system-installed)
   ```
   If FFmpeg is installed elsewhere, update `ffmpegPath` and `ffprobePath` in `zapisnik.config.json`.

---

## Development

The desktop app uses **Electron 41 + Vite 8 + React 19 + MUI v7**.

Start the development environment (Vite dev server + Electron with hot reload):

```bash
npm run dev
```

This launches Vite on `http://localhost:5173` and opens the Electron window pointing to it. DevTools are opened automatically in dev mode.

The original CLI pipeline still works independently:

```bash
npm start             # or: node main.js
```

### Key npm scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start Vite + Electron concurrently for development |
| `npm start` | Run the CLI transcription pipeline |
| `npm run build` | Full production build (icons → Vite → electron-builder → icon patch) |
| `npm run build:renderer` | Vite production build only |
| `npm run build:dir` | electron-builder portable directory build |
| `npm run build:installer` | electron-builder NSIS installer build |
| `npm run build:icons` | Generate .ico and .png from SVG source |
| `npm run build:patch-icon` | Patch Zapisnik.exe icon and metadata via rcedit |
| `npm run build:full` | Full build including NSIS installer |

---

## Building

### Portable build (recommended for distribution)

```bash
npm run build
```

This produces a self-contained directory at `dist-electron/win-unpacked/` with `Zapisnik.exe`. The build:
- Bundles the renderer (Vite build), Electron main process, and all `lib/` modules
- Includes FFmpeg binaries as extra resources
- Patches the `.exe` with the custom Zapisnik icon
- Does **not** use asar packaging (required for FFmpeg binary access)
- Creates a writable working directory alongside the exe for transcription I/O

### NSIS installer

```bash
npm run build:full
```

Produces an installer `.exe` in `dist-electron/` that allows the user to choose an installation directory.

### Dependencies

| Category | Packages |
|----------|----------|
| **Runtime** | `react`, `react-dom`, `@mui/material`, `@emotion/react`, `@emotion/styled`, `@mui/icons-material`, `electron-store`, `react-markdown` |
| **Dev** | `electron`, `electron-builder`, `vite`, `@vitejs/plugin-react`, `concurrently`, `sharp`, `png-to-ico`, `rcedit` |

---

## Configuration

Configuration is loaded in a three-layer cascade, where each layer overrides the previous:

```
zapisnik.config.json  →  Environment variables  →  CLI arguments
```

In the desktop app, the OpenAI API key can also be set via **Settings** (gear icon), which persists it in `electron-store`. The app also auto-detects the `OPENAI_API_KEY` environment variable.

### Configuration file

All defaults live in `zapisnik.config.json` in the project root. Edit this file to change persistent defaults.

### Environment variables

Any config key can be overridden via an environment variable:

```
ZAPISNIK_<UPPER_SNAKE_CASE_KEY>
```

For example:
- `logLevel` → `ZAPISNIK_LOG_LEVEL`
- `audioChunkDurationMinutes` → `ZAPISNIK_AUDIO_CHUNK_DURATION_MINUTES`
- `transcriptionModelLimits` → `ZAPISNIK_TRANSCRIPTION_MODEL_LIMITS` (JSON object)

The special variable `OPENAI_API_KEY` is also recognized directly.

### CLI arguments

Any config key can be passed as a `--key value` or `--key=value` argument:

```bash
node main.js --logLevel debug --targetScript latin
```

---

## Usage — Desktop App

1. **Launch** the app (`npm run dev` or `Zapisnik.exe`)
2. **Add files** — drag and drop media files onto the home screen, or click to browse
3. **Select language** — choose the spoken language for Whisper transcription
4. **Start processing** — the pipeline runs through all four stages with real-time progress
5. **Review results** — preview transcripts, save individual files or all at once
6. **Generate report** — choose a report type and detail level, then generate
7. **Save report** — download the Markdown and HTML report files

The app copies input files to an internal working directory, protecting your originals.

---

## Usage — CLI

### Basic Transcription

Place one or more media files in the `./input/` directory, then run:

```bash
node main.js
```

The pipeline will process every supported media file in `./input/`, writing results to `./output/`.

### Processing a Specific File

```bash
node main.js /path/to/recording.mp4
```

### Command-Line Options

```
zapisnik - Media file transcription utility

Usage:
  node main.js [options] [input-file]

Arguments:
  input-file                       Path to a specific media file to process.
                                   If omitted, processes all files in ./input/.

Options:
  --help                           Show help message
  --openaiApiKey <key>             OpenAI API key (overrides env var)
  --logLevel <level>               debug | info | warn | error (default: info)
  --transcriptionLanguage <lang>   Language code for Whisper (default: sr)
  --targetScript <script>          cyrillic | latin | none (default: cyrillic)
  --openaiLlmModel <model>         LLM model for cleanup/formatting (default: gpt-5.5)
  --audioChunkDurationMinutes <n>  Chunk duration in minutes (default: 10)
  --audioChunkOverlapSeconds <n>   Chunk overlap in seconds (default: 30)
  --audioChunkSafetyMarginSeconds <n>  Safety margin below model duration limit (default: 60)

Examples:
  node main.js                              # Process all files in ./input
  node main.js recording.mp4               # Process a specific file
  node main.js --logLevel debug             # Verbose logging
  node main.js --targetScript latin file.mp3
```

---

## Pipeline Architecture

The `Pipeline` class in `lib/pipeline.js` orchestrates four sequential stages for each input file:

```
┌──────────────┐    ┌───────────────┐    ┌─────────────┐    ┌──────────────┐
│  1. Audio    │───▶│ 2. Transcribe │───▶│  3. Cleanup  │───▶│ 4. Format    │
│  Preparation │    │   (Whisper)   │    │  GPT-5.5    │    │  GPT-5.5    │
└──────────────┘    └───────────────┘    └─────────────┘    └──────────────┘
     FFmpeg              OpenAI             OpenAI              OpenAI
                       Whisper API        Chat API            Chat API

Input: media file                                    Output: .txt (raw)
                                                             .txt (cleaned)
                                                             .md  (formatted)
```

The pipeline emits `progress` events at the file, stage, and chunk level. In the desktop app, these drive the real-time progress bar and ETA display. Files are processed sequentially (one at a time) with a concurrency guard to prevent overlapping runs.

### Stage 1 — Audio Preparation

**Module**: `lib/ffmpeg.js`

- Detects media type using FFprobe (audio vs. video, codec info)
- Extracts the audio stream and converts to MP3 (mono, 16 kHz, 64 kbps) optimized for Whisper
- If the input is already a compatible MP3, it is used as-is

### Stage 2 — Transcription

**Module**: `lib/transcriber.js`

- Checks file size against the Whisper 25 MB limit
- **Small files** (≤ 25 MB): sent directly to the Whisper API
- **Large files** (> 25 MB): split into overlapping chunks using FFmpeg, each chunk transcribed independently, then merged using word-level overlap detection to eliminate duplicated text at chunk boundaries
- Script conversion (Cyrillic ↔ Latin) is applied to the raw output if `targetScript` is set

### Stage 3 — Cleanup

**Module**: `lib/cleanup-service.js`

Uses the system prompt from `instructions/cleanup.md` to correct speech-to-text errors:

- Splits the raw transcript into chunks (~200 words each, at sentence boundaries)
- Sends each chunk to the configured LLM model with context from the previous chunk
- Corrects misheard words based on phonetic similarity and context
- **Preserves the original text verbatim** — no rephrasing, no additions, no removals
- Falls back to original text if the LLM call fails for any chunk

### Stage 4 — Formatting

**Module**: `lib/formatter-service.js`

Uses the system prompt from `instructions/format.md` to structure the cleaned transcript:

- Splits cleaned text into larger chunks (~1,500 words each)
- Adds Markdown headings (`##`, `###`) at topic boundaries
- Inserts paragraph breaks at natural thought boundaries
- Applies bold emphasis on key terms
- Converts spoken lists into bullet-point lists
- **Does not alter any words** — formatting only

---

## Report Generation

**Module**: `lib/report-service.js`

After transcription, the app can generate structured reports from transcripts. In the desktop UI, select a report type and detail level on the results screen. Reports are saved as both Markdown and HTML.

### Report Types

| Type | Best For | Key Sections |
|------|----------|--------------|
| **Meeting Minutes** | Meetings, calls, standups | Attendees, agenda, discussion details, decisions, action items, next steps |
| **Executive Briefing** | Leadership summaries | Bottom line up front, key takeaways, context, insights, recommendations, risks |
| **Narrative Report** | Lectures, interviews, workshops | Chronological coverage, thematic analysis, key quotes, conclusions, topic index |

### Detail Levels

The detail level can be selected in the UI or is auto-determined from transcript length:

| Transcript Length | Duration (approx.) | Detail Level | Target Report Length |
|-------------------|---------------------|--------------|----------------------|
| < 2,000 words | ~5 min | `brief` | 300-600 words |
| 2,000-10,000 words | ~5-30 min | `standard` | 800-2,000 words |
| 10,000-30,000 words | ~30-90 min | `detailed` | 2,000-5,000 words |
| > 30,000 words | ~90+ min | `comprehensive` | 4,000-8,000 words |

### Two-Pass Generation Pipeline

All report types use the same two-prompt pipeline. The report type is selected once, then the generator follows the centralized report-type configuration in `lib/report-service.js`.

**Pass 1 - Outline**: The model reads the transcript and creates a short JSON outline with the exact final section headings, topics, content descriptions, required elements, and expected level of detail. This pass does not write report prose.

**Pass 2 - Final Report**: The model receives the outline, metadata, active memory instructions, report-type rules, detail-level rules, and original transcript, then writes the complete final Markdown report in one response. The transcript remains the factual source of truth; the outline controls structure only.

Output-token budgets are selected by detail level, so brief reports stay compact while comprehensive reports can use a larger one-pass response budget.

Progress events are emitted as outline creation and final report writing, driving the progress display in the UI.

### Memory System

The **Memory** system provides persistent and session-scoped correction instructions that are injected into every LLM prompt during report generation. This addresses recurring STT errors — especially for proper nouns, organisation names, and domain-specific terminology in Serbian — and makes report accuracy compound over time.

**Two scopes:**

| Scope | Stored | Lifetime | Example |
|-------|--------|----------|---------|
| **Permanent** | `electron-store` (persisted to disk) | Across all sessions | `"Borivoje Kovač" is the correct spelling` |
| **Session** | React state (in-memory) | Current transcription only | `Ignore side conversations about lunch` |

**UI access points:**

- **Memory Panel** (drawer) — opened from the toolbar brain icon; full CRUD for permanent and session instructions, with promote-to-permanent for session items
- **Report Setup** — compact inline summary showing active instructions as checkboxes; uncheck to skip a permanent instruction for this run only (auto-reactivates next time); quick-add for session instructions
- **Report Result** — "Refine" section where corrections can be saved to permanent memory

Instructions are appended to the system prompt as an `IMPORTANT - CORRECTIONS AND INSTRUCTIONS FROM THE USER` block, ensuring the LLM applies them during report generation and refinement.

### Post-Generation Refinement

After a report is generated, users can review the full report preview and add corrections via the **Refine** panel on the report result card:

1. Add one or more correction instructions (free-form natural language)
2. Optionally check "Save to permanent memory" per correction
3. Click "Apply Corrections" to trigger an LLM refinement pass

**Refinement strategy:**

| Original Generation | Refinement Approach |
|---------------------|-------------------|
| **Two-pass reports** | One LLM call on the full report + transcript + corrections, using the stored outline and build context |
| **Fallback/full-report context** | One LLM call on the full report + transcript + corrections |

The build context (outline, system prompt, transcript, metadata, and detail level) is retained in main-process memory after generation, enabling refinement without re-running outline generation.

---

## Output Files

### Transcription output

For each input file `<name>.mp4` (or any supported format), three files are created in `./output/`:

| File | Description |
|------|-------------|
| `<name> raw transcript.txt` | Verbatim Whisper output (or merged chunks), with script conversion applied |
| `<name> transcript.txt` | LLM-cleaned version with transcription errors corrected |
| `<name> transcript.md` | Structured Markdown with headings, paragraphs, and formatting |

### Report output

Generated reports are saved in `./reports/`:

| File | Description |
|------|-------------|
| `<name> report.md` | Markdown report |
| `<name> report.html` | Self-contained HTML version |

---

## Configuration Reference

All keys in `zapisnik.config.json` with their defaults and descriptions:

### Directories

| Key | Default | Description |
|-----|---------|-------------|
| `inputDir` | `./input` | Directory to scan for media files in bulk mode |
| `outputDir` | `./output` | Directory for transcription output files |
| `processingDir` | `./processing` | Working directory for files being processed |
| `tempDir` | `./processing/temp` | Temporary files (audio chunks, intermediate data) |
| `instructionsDir` | `./instructions` | Directory containing LLM system prompts |

### FFmpeg

| Key | Default | Description |
|-----|---------|-------------|
| `ffmpegPath` | `./third-party/ffmpeg/ffmpeg.exe` | Path to FFmpeg binary |
| `ffprobePath` | `./third-party/ffmpeg/ffprobe.exe` | Path to FFprobe binary |
| `ffmpegExecTimeoutMs` | `600000` (10 min) | Timeout for FFmpeg commands |
| `ffprobeExecTimeoutMs` | `30000` (30 sec) | Timeout for FFprobe commands |

### OpenAI

| Key | Default | Description |
|-----|---------|-------------|
| `openaiApiKey` | `""` | OpenAI API key (prefer env var `OPENAI_API_KEY`) |
| `openaiTranscriptionModel` | `whisper-1` | Model for audio transcription |
| `openaiLlmModel` | `gpt-5.5` | Model for cleanup, formatting, and report generation |
| `openaiMaxRetries` | `3` | Max retry attempts for failed API calls |
| `openaiRetryDelayMs` | `2000` | Base delay between retries (exponential backoff) |
| `openaiTimeoutMs` | `120000` (2 min) | Timeout per API request |

### Transcription

| Key | Default | Description |
|-----|---------|-------------|
| `transcriptionLanguage` | `sr` | ISO 639-1 language code for transcription models that support language hints |
| `targetScript` | `cyrillic` | Output script: `cyrillic`, `latin`, or `none` |
| `whisperMaxFileSizeMb` | `25` | Legacy Whisper file size limit retained for compatibility |
| `transcriptionModelLimits` | See config file | Per-model transcription API size and duration limits. Defaults include `25 MB` for supported models and a `1400` second observed duration cap for GPT-4o transcription models. |

### Audio Processing

| Key | Default | Description |
|-----|---------|-------------|
| `audioChunkDurationMinutes` | `10` | Duration of each audio chunk when splitting |
| `audioChunkOverlapSeconds` | `30` | Overlap between adjacent chunks for seamless merging |
| `audioChunkSafetyMarginSeconds` | `60` | Margin subtracted from a selected model's max duration when clamping chunk size |
| `audioFormat` | `mp3` | Output audio format |
| `audioBitrate` | `64k` | Audio bitrate (lower = smaller files, sufficient for speech) |
| `audioSampleRate` | `16000` | Sample rate in Hz (16 kHz is optimal for Whisper) |
| `audioChannels` | `1` | Number of audio channels (mono is optimal for speech) |

### LLM Cleanup

| Key | Default | Description |
|-----|---------|-------------|
| `cleanupChunkTargetWords` | `200` | Target words per chunk for cleanup passes |
| `cleanupContextPreviousChunks` | `1` | Number of previous chunks sent as context |
| `cleanupLlmTemperature` | `0.3` | LLM temperature (lower = more conservative corrections) |
| `cleanupLlmMaxTokens` | `4096` | Max output tokens per cleanup call |

### LLM Formatting

| Key | Default | Description |
|-----|---------|-------------|
| `formatChunkTargetWords` | `1500` | Target words per chunk for formatting passes |
| `formatLlmTemperature` | `0.3` | LLM temperature for formatting |
| `formatLlmMaxTokens` | `4096` | Max output tokens per formatting call |

### Report Generation

| Key | Default | Description |
|-----|---------|-------------|
| `reportOpenaiTimeoutMs` | `300000` (5 min) | Timeout per report-generation API request |
| `reportLlmTemperature` | `0.4` | LLM temperature for final report writing |
| `reportLlmMaxTokens` | `6000` | Fallback max output tokens for report calls |
| `reportOutlineMaxTokens` | `3000` | Max output tokens for the outline pass |
| `reportFinalMaxTokensByDetail` | object | Max output tokens for the final report pass by detail level |
| `reportRefinementMaxTokens` | `6000` | Max output tokens per refinement call |

### File Extensions

| Key | Default | Description |
|-----|---------|-------------|
| `fileExtensionsVideo` | `.mp4`, `.mkv`, `.avi`, `.mov`, `.wmv`, `.flv`, `.webm`, `.m4v`, `.mpg`, `.mpeg` | Recognized video extensions |
| `fileExtensionsAudio` | `.mp3`, `.wav`, `.ogg`, `.flac`, `.aac`, `.wma`, `.m4a`, `.opus` | Recognized audio extensions |

---

## Troubleshooting

### "OpenAI API key is required"

Set the key via the Settings dialog in the desktop app, or use one of the methods described in [Installation](#installation). The env var `OPENAI_API_KEY` is auto-detected by both the desktop app and CLI.

### Files remain in `./processing/`

If transcription fails mid-pipeline, the source file stays in `./processing/` for inspection. Check the console output or app logs for error details. In the desktop app, errors are displayed on the processing screen.

### Whisper returns garbled text or wrong language

- Verify `transcriptionLanguage` matches the spoken language (e.g., `sr` for Serbian, `en` for English)
- For multilingual content, try setting it to the dominant language
- Audio quality matters — background noise degrades accuracy significantly

### Large files take very long

- Audio is split when the converted file exceeds the selected transcription model's configured size or duration limit. Each chunk requires a separate transcription API call.
- If a selected model has a duration limit, chunk duration is capped below that limit using `audioChunkSafetyMarginSeconds`.
- The cleanup and formatting stages also make multiple API calls per chunk.
- The desktop app shows per-file progress and ETA estimates.
- For CLI, use `--logLevel debug` to monitor progress in detail.

### Report is shorter than expected

- Select a higher detail level (Detailed or Comprehensive) in the report setup panel
- For long transcripts, comprehensive reports use the largest configured one-pass final report token budget
- Check the app logs for report word-count entries showing actual vs. target word counts

### FFmpeg not found

Update `ffmpegPath` and `ffprobePath` in `zapisnik.config.json` to point to your FFmpeg installation. On Linux/Mac:

```bash
# Ubuntu/Debian
sudo apt install ffmpeg

# macOS
brew install ffmpeg
```

Then set the paths to `ffmpeg` and `ffprobe` (or the full paths returned by `which ffmpeg`).

---

## License

ISC
