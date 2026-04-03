#!/usr/bin/env bash
#
# Copies media files to ./input and runs the stenograf transcription pipeline.
#
# Usage:
#   bash skills/transcribe-and-report/scripts/transcribe.sh file1.mp4 file2.mp4
#

set -euo pipefail

if [ $# -eq 0 ]; then
    echo "Usage: $0 <file1> [file2] [file3] ..."
    echo "Copies media files to ./input and runs the transcription pipeline."
    exit 1
fi

# Resolve project root (three levels up from this script)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"

INPUT_DIR="$PROJECT_ROOT/input"
OUTPUT_DIR="$PROJECT_ROOT/output"
PROCESSING_DIR="$PROJECT_ROOT/processing"
REPORTS_DIR="$PROJECT_ROOT/reports"

echo "=== Stenograf Transcription Pipeline ==="
echo "Project root: $PROJECT_ROOT"
echo "Input files:  $#"

# Ensure directories exist
for dir in "$INPUT_DIR" "$OUTPUT_DIR" "$PROCESSING_DIR" "$REPORTS_DIR"; do
    mkdir -p "$dir"
done

# Check if input directory has files
existing_count=$(find "$INPUT_DIR" -maxdepth 1 -type f 2>/dev/null | wc -l)
if [ "$existing_count" -gt 0 ]; then
    echo "WARNING: Input directory is not empty ($existing_count files). These will also be processed."
fi

# Validate all files exist
validated_files=()
for file in "$@"; do
    if [ ! -f "$file" ]; then
        echo "ERROR: File not found: $file" >&2
        exit 1
    fi
    validated_files+=("$(realpath "$file")")
done

# Sort alphabetically by filename
IFS=$'\n' sorted_files=($(for f in "${validated_files[@]}"; do echo "$f"; done | sort -t/ -k$(echo "${validated_files[0]}" | tr '/' '\n' | wc -l)))
unset IFS

echo ""
echo "Files to process (sorted):"
for file in "${sorted_files[@]}"; do
    echo "  - $(basename "$file")"
done

# Copy files to input directory
echo ""
echo "Copying files to input directory..."
for file in "${sorted_files[@]}"; do
    cp "$file" "$INPUT_DIR/$(basename "$file")"
    echo "  Copied: $(basename "$file")"
done

# Run transcription
echo ""
echo "Starting transcription pipeline..."
echo "Running: node main.js"

cd "$PROJECT_ROOT"
node main.js
exit_code=$?

if [ $exit_code -ne 0 ]; then
    echo "ERROR: Transcription pipeline failed with exit code $exit_code" >&2
    exit $exit_code
fi

# Report results
echo ""
echo "=== Transcription Complete ==="
transcript_count=$(find "$OUTPUT_DIR" -maxdepth 1 -name "*transcript.txt" -type f 2>/dev/null | wc -l)
if [ "$transcript_count" -gt 0 ]; then
    echo "Output files:"
    find "$OUTPUT_DIR" -maxdepth 1 -name "*transcript.txt" -type f | sort | while read -r t; do
        size=$(du -h "$t" | cut -f1)
        echo "  - $(basename "$t") ($size)"
    done
else
    echo "WARNING: No transcript files found in output directory."
fi
