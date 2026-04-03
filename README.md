# Stenograf

**Automated media transcription and report generation pipeline powered by OpenAI Whisper and GPT-4o.**

Stenograf takes audio and video files, transcribes them into clean, structured text, and optionally generates polished reports — meeting minutes, executive briefings, or detailed narrative analyses. It is designed for Serbian language content with full support for Cyrillic and Latin script conversion, but can be configured for any language supported by Whisper.

---

## Table of Contents

- [Features](#features)
- [Prerequisites](#prerequisites)
- [Project Structure](#project-structure)
- [Installation](#installation)
- [Configuration](#configuration)
- [Usage](#usage)
  - [Basic Transcription](#basic-transcription)
  - [Processing a Specific File](#processing-a-specific-file)
  - [Command-Line Options](#command-line-options)
- [Pipeline Architecture](#pipeline-architecture)
  - [Stage 1 — Audio Preparation](#stage-1--audio-preparation)
  - [Stage 2 — Transcription](#stage-2--transcription)
  - [Stage 3 — Cleanup](#stage-3--cleanup)
  - [Stage 4 — Formatting](#stage-4--formatting)
- [Output Files](#output-files)
- [Transcribe and Report Skill](#transcribe-and-report-skill)
  - [Overview](#overview)
  - [Report Types](#report-types)
  - [Detail Levels](#detail-levels)
  - [Large Document Strategy](#large-document-strategy)
  - [Skill Utility Scripts](#skill-utility-scripts)
  - [Skill Workflow](#skill-workflow)
- [Configuration Reference](#configuration-reference)
- [Troubleshooting](#troubleshooting)
- [License](#license)

---

## Features

- **Multi-format input** — accepts all common audio and video formats (MP4, MKV, AVI, MOV, MP3, WAV, FLAC, OGG, AAC, and more)
- **Automatic audio extraction** — uses FFmpeg to extract and normalize audio from video files
- **Chunked transcription** — splits large files into overlapping chunks to stay within Whisper's 25 MB limit, then seamlessly merges results
- **LLM-powered cleanup** — corrects speech-to-text errors using GPT-4o while preserving the speaker's original words and style
- **Structured formatting** — converts raw transcripts into well-organized Markdown with headings, paragraphs, and emphasis
- **Script conversion** — bidirectional Serbian Cyrillic ↔ Latin transliteration
- **Bulk processing** — drop multiple files into `./input/` and process them all in one run
- **Report generation** — an AI skill that produces meeting minutes, executive briefings, or detailed narrative reports from transcripts
- **Zero external Node.js dependencies** — the entire project runs on Node.js built-in modules and the OpenAI REST API

---

## Prerequisites

| Requirement | Version | Notes |
|-------------|---------|-------|
| **Node.js** | ≥ 18.0.0 | Required for native `fetch` and `FormData` support |
| **FFmpeg + FFprobe** | Any modern build | Bundled in `./third-party/ffmpeg/` or provide your own path |
| **OpenAI API key** | — | Whisper (transcription) + GPT-4o (cleanup and formatting) |

---

## Project Structure

```
stenograf/
├── main.js                        # CLI entry point — parses args, loads config, runs pipeline
├── config.js                      # Configuration loader (file → env → CLI cascade)
├── package.json                   # Project metadata (type: module, no dependencies)
├── stenograf.config.json          # Default configuration values
│
├── lib/                           # Core pipeline modules
│   ├── pipeline.js                #   Orchestrates the full transcription workflow
│   ├── ffmpeg.js                  #   FFmpeg/FFprobe wrapper (probe, convert, chunk)
│   ├── openai-client.js           #   OpenAI API client (Whisper + Chat Completions)
│   ├── transcriber.js             #   Transcription logic with chunking and overlap merge
│   ├── cleanup-service.js         #   LLM-based transcription error correction
│   ├── formatter-service.js       #   LLM-based Markdown structuring
│   ├── script-converter.js        #   Serbian Cyrillic ↔ Latin transliteration
│   └── logger.js                  #   Structured logger with levels and child contexts
│
├── instructions/                  # LLM system prompts
│   ├── cleanup.md                 #   Prompt for transcription error correction
│   └── format.md                  #   Prompt for Markdown formatting
│
├── input/                         # Drop media files here for bulk processing
├── output/                        # Transcription results land here
├── processing/                    # Temporary working directory (files in-flight)
├── reports/                       # Generated reports (from the Skill)
│
├── third-party/
│   └── ffmpeg/                    # Bundled FFmpeg and FFprobe binaries
│
└── .windsurf/skills/
    └── transcribe-and-report/     # AI Skill for report generation
        ├── SKILL.md               #   Skill definition and quick-start
        ├── WORKFLOW.md            #   Step-by-step procedure
        ├── REPORT-TEMPLATES.md    #   Three report type templates
        ├── LARGE-DOCUMENT-STRATEGY.md  # Segmented generation for large transcripts
        ├── scripts/               #   Automation scripts
        │   ├── transcribe.ps1 / .sh
        │   ├── concat-transcripts.ps1 / .sh
        │   ├── estimate-detail-level.js
        │   └── md-to-html.js
        └── templates/             #   Report skeleton templates
            ├── meeting-minutes.md
            ├── executive-briefing.md
            └── narrative-report.md
```

---

## Installation

1. **Clone or extract** the repository:
   ```bash
   git clone <repository-url> stenograf
   cd stenograf
   ```

2. **Verify Node.js** version:
   ```bash
   node --version   # must be ≥ 18.0.0
   ```

3. **Set your OpenAI API key** (choose one method):

   ```bash
   # Option A: Environment variable (recommended)
   export OPENAI_API_KEY="sk-..."          # Linux/Mac
   $env:OPENAI_API_KEY = "sk-..."          # Windows PowerShell

   # Option B: Config file
   # Edit stenograf.config.json and set "openaiApiKey": "sk-..."

   # Option C: CLI argument
   node main.js --openaiApiKey "sk-..."
   ```

4. **Verify FFmpeg** is available:
   ```bash
   ./third-party/ffmpeg/ffmpeg.exe -version    # Windows (bundled)
   ffmpeg -version                              # Linux/Mac (system-installed)
   ```
   If FFmpeg is installed elsewhere, update `ffmpegPath` and `ffprobePath` in `stenograf.config.json`.

No `npm install` is required — the project has **zero npm dependencies**.

---

## Configuration

Configuration is loaded in a three-layer cascade, where each layer overrides the previous:

```
stenograf.config.json  →  Environment variables  →  CLI arguments
```

### Configuration file

All defaults live in `stenograf.config.json` in the project root. Edit this file to change persistent defaults.

### Environment variables

Any config key can be overridden via an environment variable using the naming convention:

```
STENOGRAF_<UPPER_SNAKE_CASE_KEY>
```

For example:
- `logLevel` → `STENOGRAF_LOG_LEVEL`
- `audioChunkDurationMinutes` → `STENOGRAF_AUDIO_CHUNK_DURATION_MINUTES`

The special variable `OPENAI_API_KEY` is also recognized directly.

### CLI arguments

Any config key can be passed as a `--key value` or `--key=value` argument:

```bash
node main.js --logLevel debug --targetScript latin
```

---

## Usage

### Basic Transcription

Place one or more media files in the `./input/` directory, then run:

```bash
node main.js
```

The pipeline will process every supported media file in `./input/`, writing results to `./output/`.

### Processing a Specific File

To process a single file from any location (it does not need to be in `./input/`):

```bash
node main.js /path/to/recording.mp4
```

### Command-Line Options

```
stenograf - Media file transcription utility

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
  --openaiLlmModel <model>         LLM model for cleanup/formatting (default: gpt-4o)
  --audioChunkDurationMinutes <n>  Chunk duration in minutes (default: 10)
  --audioChunkOverlapSeconds <n>   Chunk overlap in seconds (default: 30)

Examples:
  node main.js                              # Process all files in ./input
  node main.js recording.mp4               # Process a specific file
  node main.js --logLevel debug             # Verbose logging
  node main.js --targetScript latin file.mp3
```

---

## Pipeline Architecture

When `node main.js` runs, the `Pipeline` class in `lib/pipeline.js` orchestrates four sequential stages for each input file:

```
┌──────────────┐    ┌───────────────┐    ┌─────────────┐    ┌──────────────┐
│  1. Audio    │───▶│ 2. Transcribe │───▶│  3. Cleanup  │───▶│ 4. Format    │
│  Preparation │    │   (Whisper)   │    │   (GPT-4o)   │    │   (GPT-4o)   │
└──────────────┘    └───────────────┘    └─────────────┘    └──────────────┘
     FFmpeg              OpenAI             OpenAI              OpenAI
                       Whisper API        Chat API            Chat API

Input: media file                                    Output: .txt (raw)
                                                             .txt (cleaned)
                                                             .md  (formatted)
```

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
- Sends each chunk to GPT-4o with context from the previous chunk
- Corrects misheard words based on phonetic similarity and context
- **Preserves the original text verbatim** — no rephrasing, no additions, no removals
- Falls back to original text if the LLM call fails for any chunk
- Writes incrementally to the output file

### Stage 4 — Formatting

**Module**: `lib/formatter-service.js`

Uses the system prompt from `instructions/format.md` to structure the cleaned transcript:

- Splits cleaned text into larger chunks (~1,500 words each)
- Adds Markdown headings (`##`, `###`) at topic boundaries
- Inserts paragraph breaks at natural thought boundaries
- Applies bold emphasis on key terms
- Converts spoken lists into bullet-point lists
- **Does not alter any words** — formatting only
- Strips any accidental code fences from the LLM output

---

## Output Files

For each input file `<name>.mp4` (or any supported format), three files are created in `./output/`:

| File | Description |
|------|-------------|
| `<name> raw transcript.txt` | Verbatim Whisper output (or merged chunks), with script conversion applied |
| `<name> transcript.txt` | LLM-cleaned version with transcription errors corrected |
| `<name> transcript.md` | Structured Markdown with headings, paragraphs, and formatting |

---

## Transcribe and Report Skill

The **transcribe-and-report** skill extends the base transcription pipeline with structured report generation. It is implemented as a Windsurf AI Skill located in `.windsurf/skills/transcribe-and-report/`.

### Overview

The skill provides a complete end-to-end workflow:

1. **Transcribe** media files using the stenograf pipeline (`node main.js`)
2. **Concatenate** multiple transcript files into a single combined transcript
3. **Analyze** the combined transcript to determine detail level and segment count
4. **Generate** a structured report in the chosen format
5. **Convert** the Markdown report to HTML

The skill can also work with **pre-existing transcripts**, skipping the transcription step entirely.

### Report Types

| Type | Best For | Key Sections |
|------|----------|--------------|
| **Meeting Minutes** | Meetings, calls, standups | Attendees, agenda items, discussion details, decisions, action items, next steps |
| **Executive Briefing** | Leadership summaries, quick overviews | Bottom line up front, key takeaways, context, insights, recommendations, risks |
| **Narrative Report** | Lectures, interviews, workshops, long recordings | Chronological coverage, thematic analysis, key quotes, conclusions, topic index |

Templates are defined in `REPORT-TEMPLATES.md` with skeleton files in `templates/`.

### Detail Levels

The detail level is automatically determined from transcript length but can be overridden:

| Transcript Length | Duration (approx.) | Detail Level | Report Length |
|-------------------|---------------------|--------------|---------------|
| < 2,000 words | ~5 min | `brief` | 300–600 words |
| 2,000–10,000 words | ~5–30 min | `standard` | 800–2,000 words |
| 10,000–30,000 words | ~30–90 min | `detailed` | 2,000–5,000 words |
| > 30,000 words | ~90+ min | `comprehensive` | 5,000–15,000+ words |

### Large Document Strategy

For transcripts exceeding ~10,000 words, the report is generated using a **segmented approach** to ensure each section receives full LLM attention and avoids output truncation:

1. **Outline** — create a structured outline from the full transcript
2. **Segment** — divide the transcript into sections aligned with the outline
3. **Generate** — produce each report section independently, with the outline as context
4. **Assemble** — concatenate sections and review for coherence
5. **Front matter** — generate the overview, key themes, and metadata last (with full report context)

This strategy is documented in detail in `LARGE-DOCUMENT-STRATEGY.md`.

### Skill Utility Scripts

All scripts are located in `.windsurf/skills/transcribe-and-report/scripts/`:

#### `transcribe.ps1` / `transcribe.sh`

Copies media files to `./input/` and runs the transcription pipeline:

```bash
# Windows
powershell -File .windsurf/skills/transcribe-and-report/scripts/transcribe.ps1 file1.mp4 file2.mp4

# Linux/Mac
bash .windsurf/skills/transcribe-and-report/scripts/transcribe.sh file1.mp4 file2.mp4
```

#### `concat-transcripts.ps1` / `concat-transcripts.sh`

Finds cleaned transcript files in `./output/`, sorts them alphabetically, and concatenates them with section separators:

```bash
# Windows
powershell -File .windsurf/skills/transcribe-and-report/scripts/concat-transcripts.ps1 -OutputFile ./reports/combined.txt

# Linux/Mac
bash .windsurf/skills/transcribe-and-report/scripts/concat-transcripts.sh ./reports/combined.txt
```

#### `estimate-detail-level.js`

Analyzes a transcript file and recommends the appropriate detail level and segment count:

```bash
node .windsurf/skills/transcribe-and-report/scripts/estimate-detail-level.js ./reports/combined.txt
```

Output:
```json
{
  "wordCount": 26862,
  "estimatedDurationMinutes": 179,
  "recommendedDetailLevel": "detailed",
  "recommendedSegments": 4,
  "recommendedReportWords": { "min": 2000, "max": 5000 }
}
```

#### `md-to-html.js`

Zero-dependency Markdown to HTML converter. Produces clean HTML with standard tags only (no CSS, no JavaScript):

```bash
node .windsurf/skills/transcribe-and-report/scripts/md-to-html.js ./reports/report.md ./reports/report.html
```

Supported Markdown features: headings, paragraphs, bold, italic, inline code, code blocks, blockquotes, ordered and unordered lists, tables, and links.

### Skill Workflow

The full workflow is documented in `WORKFLOW.md` and follows these steps:

```
Step 1: Validate inputs and determine parameters
Step 2: Copy media files to ./input (sorted alphabetically)
Step 3: Run transcription pipeline (node main.js)
Step 4: Collect and concatenate transcripts
Step 5: Determine report type and detail level
Step 6: Generate report sections (segmented for large documents)
Step 7: Assemble final Markdown report
Step 8: Convert to HTML
Step 9: Verify outputs
```

**Example — generating a report from existing transcripts:**

```
1. Place transcript files in ./output/
2. Run concat script to merge them into ./reports/combined-transcript.txt
3. Run estimate-detail-level.js to determine parameters
4. Generate the report (via AI Skill)
5. Convert to HTML with md-to-html.js
6. Final outputs in ./reports/:
   - combined-transcript.txt
   - <session-name> report.md
   - <session-name> report.html
```

---

## Configuration Reference

All keys in `stenograf.config.json` with their defaults and descriptions:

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
| `openaiLlmModel` | `gpt-4o` | Model for cleanup and formatting |
| `openaiMaxRetries` | `3` | Max retry attempts for failed API calls |
| `openaiRetryDelayMs` | `2000` | Base delay between retries (exponential backoff) |
| `openaiTimeoutMs` | `120000` (2 min) | Timeout per API request |

### Transcription

| Key | Default | Description |
|-----|---------|-------------|
| `transcriptionLanguage` | `sr` | ISO 639-1 language code for Whisper |
| `targetScript` | `cyrillic` | Output script: `cyrillic`, `latin`, or `none` |
| `whisperMaxFileSizeMb` | `25` | Whisper API file size limit |

### Audio Processing

| Key | Default | Description |
|-----|---------|-------------|
| `audioChunkDurationMinutes` | `10` | Duration of each audio chunk when splitting |
| `audioChunkOverlapSeconds` | `30` | Overlap between adjacent chunks for seamless merging |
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

### File Extensions

| Key | Default | Description |
|-----|---------|-------------|
| `fileExtensionsVideo` | `.mp4`, `.mkv`, `.avi`, `.mov`, `.wmv`, `.flv`, `.webm`, `.m4v`, `.mpg`, `.mpeg` | Recognized video extensions |
| `fileExtensionsAudio` | `.mp3`, `.wav`, `.ogg`, `.flac`, `.aac`, `.wma`, `.m4a`, `.opus` | Recognized audio extensions |

---

## Troubleshooting

### "OpenAI API key is required"

Set the key via one of the three methods described in [Installation](#installation). The env var `OPENAI_API_KEY` is the recommended approach.

### Files remain in `./processing/`

If transcription fails mid-pipeline, the source file stays in `./processing/` for inspection. Check the console output for error details, fix the issue, and move the file back to `./input/` to retry.

### Whisper returns garbled text or wrong language

- Verify `transcriptionLanguage` matches the spoken language (e.g., `sr` for Serbian, `en` for English)
- For multilingual content, try setting it to the dominant language
- Audio quality matters — background noise degrades accuracy significantly

### Large files take very long

- Audio is split into chunks of `audioChunkDurationMinutes` (default: 10 min). Each chunk requires a separate Whisper API call.
- The cleanup and formatting stages also make multiple API calls per chunk.
- Use `--logLevel debug` to monitor progress in detail.

### FFmpeg not found

Update `ffmpegPath` and `ffprobePath` in `stenograf.config.json` to point to your FFmpeg installation. On Linux/Mac, you can install via your package manager:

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
