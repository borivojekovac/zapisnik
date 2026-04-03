#!/usr/bin/env bash
#
# Concatenates transcript files from ./output into a single combined transcript.
#
# Usage:
#   bash skills/transcribe-and-report/scripts/concat-transcripts.sh [output-file]
#   Default output: ./reports/combined-transcript.txt
#

set -euo pipefail

# Resolve project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"

OUTPUT_DIR="$PROJECT_ROOT/output"
REPORTS_DIR="$PROJECT_ROOT/reports"

OUTPUT_FILE="${1:-$REPORTS_DIR/combined-transcript.txt}"

# Ensure output directory exists
mkdir -p "$(dirname "$OUTPUT_FILE")"

echo "=== Concatenating Transcripts ==="
echo "Source directory: $OUTPUT_DIR"
echo "Output file:     $OUTPUT_FILE"

# Find cleaned transcript files (exclude "raw transcript" files)
mapfile -t transcripts < <(find "$OUTPUT_DIR" -maxdepth 1 -name "* transcript.txt" -type f ! -name "*raw transcript*" | sort)

if [ ${#transcripts[@]} -eq 0 ]; then
    echo "ERROR: No cleaned transcript files found in $OUTPUT_DIR" >&2
    exit 1
fi

echo ""
echo "Found ${#transcripts[@]} transcript file(s):"
for t in "${transcripts[@]}"; do
    size=$(du -h "$t" | cut -f1)
    echo "  - $(basename "$t") ($size)"
done

# Concatenate with section separators
: > "$OUTPUT_FILE"
total_words=0
count=0

for t in "${transcripts[@]}"; do
    content=$(cat "$t")
    words=$(echo "$content" | wc -w | tr -d ' ')
    total_words=$((total_words + words))

    if [ $count -gt 0 ]; then
        printf "\n\n---\n\n" >> "$OUTPUT_FILE"
    fi

    if [ ${#transcripts[@]} -gt 1 ]; then
        base_name=$(basename "$t" .txt)
        base_name="${base_name% transcript}"
        printf "## Part %d: %s\n\n" "$((count + 1))" "$base_name" >> "$OUTPUT_FILE"
    fi

    printf "%s" "$(echo "$content" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')" >> "$OUTPUT_FILE"

    count=$((count + 1))
done

file_size=$(wc -c < "$OUTPUT_FILE" | tr -d ' ')
file_size_kb=$(echo "scale=1; $file_size / 1024" | bc)

echo ""
echo "=== Concatenation Complete ==="
echo "Total transcripts: ${#transcripts[@]}"
echo "Total words:       $total_words"
echo "Output file:       $OUTPUT_FILE (${file_size_kb} KB)"

# Output summary as JSON
echo ""
echo "Summary JSON:"
echo "{\"transcriptCount\":${#transcripts[@]},\"totalWords\":$total_words,\"outputFile\":\"$OUTPUT_FILE\",\"fileSizeBytes\":$file_size}"
