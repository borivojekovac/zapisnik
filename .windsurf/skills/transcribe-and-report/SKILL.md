---
name: transcribe-and-report
description: Transcribes media files (audio/video) into text and generates structured reports. Use when the user wants to transcribe recordings, generate meeting minutes, executive briefings, or detailed narrative reports from audio/video files. Handles single or multiple files as one session.
---

# Transcribe and Report

Converts one or more audio/video media files into text transcripts using the stenograf transcription pipeline, then generates a polished, structured report from the combined transcript.

## Quick start

Given media file(s), run the full pipeline:

1. **Transcribe**: Run shell scripts to copy files to `./input`, invoke `node main.js`, collect results
2. **Concatenate**: Merge multiple transcript files into one combined transcript
3. **Generate report**: Produce a structured report in Markdown and HTML

## When to use this Skill

- User provides one or more media file paths and asks for a transcript, summary, or report
- User mentions "transcribe", "meeting minutes", "summary", "briefing", or "report" in relation to audio/video files
- User wants to convert recordings into readable documents

## Workflow overview

Copy this checklist and track progress:

```
Pipeline Progress:
- [ ] Step 1: Validate inputs and determine parameters
- [ ] Step 2: Copy media files to ./input (alphabetically sorted)
- [ ] Step 3: Run transcription pipeline
- [ ] Step 4: Collect and concatenate transcripts
- [ ] Step 5: Determine report type and detail level
- [ ] Step 6: Generate report sections (segmented for large documents)
- [ ] Step 7: Assemble final Markdown report
- [ ] Step 8: Convert to HTML
- [ ] Step 9: Verify outputs
```

See [WORKFLOW.md](WORKFLOW.md) for the detailed step-by-step procedure for each step.

## Report types

Three report styles are available, each for a different use case:

| Type | Best for | Key sections |
|------|----------|-------------|
| **Meeting Minutes** | Meetings, calls, standups | Attendees, agenda, decisions, action items |
| **Executive Briefing** | Leadership summaries, short overviews | Key takeaways, insights, recommendations |
| **Narrative Report** | Lectures, interviews, workshops, long recordings | Chronological coverage, thematic analysis, quotes |

See [REPORT-TEMPLATES.md](REPORT-TEMPLATES.md) for complete template definitions and guidance on selecting the right type.

## Detail level

Detail level is auto-determined based on transcript length but can be overridden:

| Transcript length | Default detail level | Approx. report length |
|-------------------|---------------------|----------------------|
| < 2,000 words (~5 min) | `brief` | 300–600 words |
| 2,000–10,000 words (~5–30 min) | `standard` | 800–2,000 words |
| 10,000–30,000 words (~30–90 min) | `detailed` | 2,000–5,000 words |
| > 30,000 words (~90+ min) | `comprehensive` | 5,000–15,000+ words |

Run `node skills/transcribe-and-report/scripts/estimate-detail-level.js <transcript-file>` to get the recommended level.

## Large document strategy

For transcripts exceeding ~10,000 words, reports are generated in segments and assembled. This ensures each section receives full LLM attention and avoids output truncation.

See [LARGE-DOCUMENT-STRATEGY.md](LARGE-DOCUMENT-STRATEGY.md) for the segmented generation approach.

## Configuration

| Parameter | Default | Description |
|-----------|---------|-------------|
| Report type | Auto-detected (or user-specified) | `meeting-minutes`, `executive-briefing`, `narrative-report` |
| Detail level | Auto from transcript length | `brief`, `standard`, `detailed`, `comprehensive` |
| Report language | Same as transcript | Override with any language name |
| Output directory | `./reports` | Where final report files are saved |

## Utility scripts

All scripts are in `skills/transcribe-and-report/scripts/`:

**transcribe.ps1 / transcribe.sh** — Copy media files to `./input` and run the transcription pipeline
```bash
# Windows
powershell -File skills/transcribe-and-report/scripts/transcribe.ps1 file1.mp4 file2.mp4

# Linux/Mac
bash skills/transcribe-and-report/scripts/transcribe.sh file1.mp4 file2.mp4
```

**concat-transcripts.ps1 / concat-transcripts.sh** — Concatenate transcript files into one
```bash
# Windows
powershell -File skills/transcribe-and-report/scripts/concat-transcripts.ps1 -OutputFile ./reports/combined.txt

# Linux/Mac
bash skills/transcribe-and-report/scripts/concat-transcripts.sh ./reports/combined.txt
```

**estimate-detail-level.js** — Determine appropriate detail level from transcript word count
```bash
node skills/transcribe-and-report/scripts/estimate-detail-level.js ./reports/combined.txt
```

**md-to-html.js** — Convert Markdown report to clean HTML (standard tags only, no CSS)
```bash
node skills/transcribe-and-report/scripts/md-to-html.js ./reports/report.md ./reports/report.html
```

## Examples

**Example 1: Single file, auto-detect everything**
```
User: Transcribe meeting.mp4 and create a report
→ Auto-detects: meeting-minutes, standard detail, same language as transcript
```

**Example 2: Multiple files with explicit report type**
```
User: Transcribe part1.mp3 part2.mp3 part3.mp3 as a detailed narrative report
→ Files sorted alphabetically, concatenated, narrative-report at detailed level
```

**Example 3: Custom language and detail**
```
User: Transcribe lecture.wav, executive briefing in English, comprehensive detail
→ Overrides language to English, uses executive-briefing template, comprehensive detail
```
