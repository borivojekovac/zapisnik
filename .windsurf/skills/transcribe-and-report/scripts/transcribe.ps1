<#
.SYNOPSIS
    Copies media files to ./input and runs the stenograf transcription pipeline.
.DESCRIPTION
    Accepts one or more media file paths, sorts them alphabetically,
    copies them to the ./input directory, then runs node main.js to transcribe.
.PARAMETER Files
    One or more paths to media files to transcribe.
.EXAMPLE
    powershell -File scripts/transcribe.ps1 meeting_part1.mp4 meeting_part2.mp4
#>

param(
    [Parameter(Mandatory=$true, Position=0, ValueFromRemainingArguments=$true)]
    [string[]]$Files
)

$ErrorActionPreference = "Stop"

# Resolve the project root (two levels up from this script)
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Resolve-Path (Join-Path $ScriptDir "..\..\..") | Select-Object -ExpandProperty Path

$InputDir = Join-Path $ProjectRoot "input"
$OutputDir = Join-Path $ProjectRoot "output"
$ProcessingDir = Join-Path $ProjectRoot "processing"
$ReportsDir = Join-Path $ProjectRoot "reports"

Write-Host "=== Stenograf Transcription Pipeline ===" -ForegroundColor Cyan
Write-Host "Project root: $ProjectRoot"
Write-Host "Input files:  $($Files.Count)"

# Ensure directories exist
foreach ($dir in @($InputDir, $OutputDir, $ProcessingDir, $ReportsDir)) {
    if (-not (Test-Path $dir)) {
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
        Write-Host "Created directory: $dir"
    }
}

# Check if input directory is empty
$existingFiles = Get-ChildItem -Path $InputDir -File -ErrorAction SilentlyContinue
if ($existingFiles.Count -gt 0) {
    Write-Warning "Input directory is not empty ($($existingFiles.Count) files). These will also be processed."
}

# Validate all files exist
$validFiles = @()
foreach ($file in $Files) {
    $resolved = Resolve-Path $file -ErrorAction SilentlyContinue
    if ($resolved) {
        $validFiles += $resolved.Path
    } else {
        Write-Error "File not found: $file"
        exit 1
    }
}

# Sort alphabetically by filename
$sortedFiles = $validFiles | Sort-Object { [System.IO.Path]::GetFileName($_) }

Write-Host "`nFiles to process (sorted):" -ForegroundColor Yellow
foreach ($file in $sortedFiles) {
    Write-Host "  - $(Split-Path -Leaf $file)"
}

# Copy files to input directory
Write-Host "`nCopying files to input directory..." -ForegroundColor Yellow
foreach ($file in $sortedFiles) {
    $dest = Join-Path $InputDir (Split-Path -Leaf $file)
    Copy-Item -Path $file -Destination $dest -Force
    Write-Host "  Copied: $(Split-Path -Leaf $file)"
}

# Run transcription
Write-Host "`nStarting transcription pipeline..." -ForegroundColor Yellow
Write-Host "Running: node main.js" -ForegroundColor Gray

Push-Location $ProjectRoot
try {
    & node main.js
    $exitCode = $LASTEXITCODE
    if ($exitCode -ne 0) {
        Write-Error "Transcription pipeline failed with exit code $exitCode"
        exit $exitCode
    }
} finally {
    Pop-Location
}

# Report results
Write-Host "`n=== Transcription Complete ===" -ForegroundColor Green
$transcripts = Get-ChildItem -Path $OutputDir -Filter "*transcript.txt" -File -ErrorAction SilentlyContinue
if ($transcripts.Count -gt 0) {
    Write-Host "Output files:"
    foreach ($t in $transcripts) {
        $sizeKB = [math]::Round($t.Length / 1024, 1)
        Write-Host "  - $($t.Name) ($sizeKB KB)"
    }
} else {
    Write-Warning "No transcript files found in output directory."
}
