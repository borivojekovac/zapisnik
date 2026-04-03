<#
.SYNOPSIS
    Concatenates transcript files from ./output into a single combined transcript.
.DESCRIPTION
    Finds all cleaned transcript files (*transcript.txt, excluding raw) in ./output,
    sorts them alphabetically, and concatenates them with section separators.
.PARAMETER OutputFile
    Path to the output combined transcript file. Default: ./reports/combined-transcript.txt
.EXAMPLE
    powershell -File scripts/concat-transcripts.ps1 -OutputFile ./reports/combined-transcript.txt
#>

param(
    [Parameter(Mandatory=$false)]
    [string]$OutputFile = ""
)

$ErrorActionPreference = "Stop"

# Resolve project root
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Resolve-Path (Join-Path $ScriptDir "..\..\..") | Select-Object -ExpandProperty Path

$OutputDir = Join-Path $ProjectRoot "output"
$ReportsDir = Join-Path $ProjectRoot "reports"

if (-not $OutputFile) {
    $OutputFile = Join-Path $ReportsDir "combined-transcript.txt"
}

# Ensure reports directory exists
$outDir = Split-Path -Parent $OutputFile
if (-not (Test-Path $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}

Write-Host "=== Concatenating Transcripts ===" -ForegroundColor Cyan
Write-Host "Source directory: $OutputDir"
Write-Host "Output file:     $OutputFile"

# Find cleaned transcript files (exclude "raw transcript" files)
$transcripts = Get-ChildItem -Path $OutputDir -Filter "* transcript.txt" -File |
    Where-Object { $_.Name -notmatch "raw transcript" } |
    Sort-Object Name

if ($transcripts.Count -eq 0) {
    Write-Error "No cleaned transcript files found in $OutputDir"
    exit 1
}

Write-Host "`nFound $($transcripts.Count) transcript file(s):" -ForegroundColor Yellow
foreach ($t in $transcripts) {
    $sizeKB = [math]::Round($t.Length / 1024, 1)
    Write-Host "  - $($t.Name) ($sizeKB KB)"
}

# Concatenate with section separators
$combined = ""
$totalWords = 0

for ($i = 0; $i -lt $transcripts.Count; $i++) {
    $t = $transcripts[$i]
    $content = Get-Content -Path $t.FullName -Raw -Encoding UTF8

    if ($i -gt 0) {
        $combined += "`n`n---`n`n"
    }

    if ($transcripts.Count -gt 1) {
        $baseName = [System.IO.Path]::GetFileNameWithoutExtension($t.Name) -replace " transcript$", ""
        $combined += "## Part $($i + 1): $baseName`n`n"
    }

    $combined += $content.Trim()

    $words = ($content -split '\s+' | Where-Object { $_.Length -gt 0 }).Count
    $totalWords += $words
}

# Write output
Set-Content -Path $OutputFile -Value $combined -Encoding UTF8 -NoNewline

$fileSizeKB = [math]::Round((Get-Item $OutputFile).Length / 1024, 1)

Write-Host "`n=== Concatenation Complete ===" -ForegroundColor Green
Write-Host "Total transcripts: $($transcripts.Count)"
Write-Host "Total words:       $totalWords"
Write-Host "Output file:       $OutputFile ($fileSizeKB KB)"

# Output summary as JSON for programmatic use
$summary = @{
    transcriptCount = $transcripts.Count
    totalWords = $totalWords
    outputFile = $OutputFile
    fileSizeBytes = (Get-Item $OutputFile).Length
} | ConvertTo-Json -Compress

Write-Host "`nSummary JSON:"
Write-Host $summary
