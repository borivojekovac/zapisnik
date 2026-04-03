# Transcribe and Report — Detailed Workflow

This document describes the complete step-by-step procedure for transcribing media files and generating reports.

## Step 1: Validate inputs and determine parameters

1. Confirm the user has provided one or more media file paths
2. Verify each file exists on disk
3. Determine the operating system (Windows vs Linux/Mac) for script selection
4. Determine parameters from user request or use defaults:
   - **Report type**: If user mentions "meeting", "minutes", "call", "standup" → `meeting-minutes`. If user mentions "briefing", "executive", "summary", "overview" → `executive-briefing`. If user mentions "lecture", "interview", "workshop", "narrative", "detailed" → `narrative-report`. If ambiguous, ask the user or default to `executive-briefing`.
   - **Detail level**: Default is auto-determined from transcript length. User can override with `brief`, `standard`, `detailed`, or `comprehensive`.
   - **Report language**: Default is same as the source transcript. User can override.
5. Ensure the `./reports` directory exists. Create it if not.
6. Ensure the `./input` directory is empty before starting. If not, warn the user.

## Step 2: Copy media files to ./input

1. Sort the provided file paths **alphabetically** by filename
2. Copy each file into `./input/` directory
3. Verify all files were copied successfully

**Using the shell script:**
```bash
# Windows
powershell -File skills/transcribe-and-report/scripts/transcribe.ps1 "file1.mp4" "file2.mp4"

# Linux/Mac
bash skills/transcribe-and-report/scripts/transcribe.sh "file1.mp4" "file2.mp4"
```

The transcribe script handles copying AND running the transcription pipeline (Steps 2+3 combined).

**Manual alternative** (if scripts cannot run):
```bash
# Copy files
cp /path/to/file1.mp4 ./input/
cp /path/to/file2.mp4 ./input/

# Run transcription
node main.js
```

## Step 3: Run transcription pipeline

The shell script from Step 2 runs `node main.js` automatically. This:
- Processes each file in `./input/` sequentially
- Moves each file to `./processing/` during work
- Extracts audio, transcribes via Whisper, cleans up via LLM
- Produces three files per input in `./output/`:
  - `<filename> raw transcript.txt` — raw Whisper output
  - `<filename> transcript.txt` — cleaned transcript
  - `<filename> transcript.md` — formatted markdown transcript

**Wait for the script to complete.** For large files this can take several minutes per file.

**Error handling**: If transcription fails for a file, the script will log the error and continue with remaining files. Check `./processing/` for any files that failed (they remain there).

## Step 4: Collect and concatenate transcripts

After transcription completes, collect the cleaned transcript files:

```bash
# Windows
powershell -File skills/transcribe-and-report/scripts/concat-transcripts.ps1 -OutputFile ./reports/combined-transcript.txt

# Linux/Mac
bash skills/transcribe-and-report/scripts/concat-transcripts.sh ./reports/combined-transcript.txt
```

This script:
1. Finds all `*transcript.txt` files (NOT raw, NOT .md) in `./output/`
2. Sorts them alphabetically
3. Concatenates them with clear section separators into a single file
4. Reports the total word count

**Read the combined transcript file** to verify it looks correct before proceeding.

## Step 5: Determine report type and detail level

1. Run the detail level estimator:
```bash
node skills/transcribe-and-report/scripts/estimate-detail-level.js ./reports/combined-transcript.txt
```

This outputs JSON:
```json
{
  "wordCount": 15230,
  "estimatedDurationMinutes": 51,
  "recommendedDetailLevel": "detailed",
  "recommendedSegments": 4
}
```

2. Use the recommended detail level unless the user specified one
3. Use the recommended segment count for the large document strategy
4. Select or confirm the report type based on user request

## Step 6: Generate report sections

**Read the appropriate template** from [REPORT-TEMPLATES.md](REPORT-TEMPLATES.md) for the chosen report type.

**For small transcripts** (< 10,000 words / recommended segments = 1):
- Generate the entire report in a single pass
- Use the full transcript as context

**For large transcripts** (≥ 10,000 words / recommended segments > 1):
- Follow the segmented generation strategy in [LARGE-DOCUMENT-STRATEGY.md](LARGE-DOCUMENT-STRATEGY.md)
- Generate each major section independently
- Each section gets the relevant portion of the transcript plus the report outline

**Critical rules for report generation:**
- The report language must match the transcript language by default, unless overridden
- All claims and quotes must be traceable to the transcript
- Do not fabricate information not present in the transcript
- Preserve the meaning and intent of what was said
- Adapt the template structure as needed — templates are guides, not rigid forms

## Step 7: Assemble final Markdown report

1. If generated in segments, concatenate all sections into one Markdown file
2. Add a document header with metadata:
   - Title (inferred from content)
   - Date of generation
   - Source files listed
   - Report type and detail level
3. Review for coherence:
   - No duplicate content between sections
   - Consistent heading hierarchy
   - Smooth transitions between sections
4. Save to `./reports/<session-name> report.md`

The `<session-name>` should be derived from the source filenames or inferred from the content (e.g., "product-review-meeting" or "q1-strategy-lecture").

## Step 8: Convert to HTML

Run the Markdown-to-HTML converter:
```bash
node skills/transcribe-and-report/scripts/md-to-html.js "./reports/<session-name> report.md" "./reports/<session-name> report.html"
```

This produces clean HTML using only standard HTML tags with no CSS styles, as required.

## Step 9: Verify outputs

Confirm the following files exist and are non-empty:
1. `./reports/combined-transcript.txt` — the merged transcript
2. `./reports/<session-name> report.md` — Markdown report
3. `./reports/<session-name> report.html` — HTML report

Read the first ~500 words of the Markdown report to verify it looks well-structured.

Report the final file paths and sizes to the user.
