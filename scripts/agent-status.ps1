# Windows status board for the Antigravity tool jobs.
#   powershell -ExecutionPolicy Bypass -File scripts\agent-status.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\agent-status.ps1 -Watch
# Antigravity gives no outside view of its token use: read that inside the app.
param([switch]$Watch)

$root = Split-Path $PSScriptRoot -Parent

function Show-Status {
    Write-Host ("Status  " + (Get-Date -Format 'HH:mm:ss'))
    $gui = if (Get-Process Antigravity -ErrorAction SilentlyContinue) { 'app is open' } else { 'app is closed' }
    Write-Host "Antigravity: $gui (token use: see the app)"
    Write-Host ("changed files: " + @(git -C $root status --short).Count)

    # The subcategory being worked on = the progress note written to most recently
    $jobFile = Join-Path $PSScriptRoot 'current-job.txt'
    $job = if (Test-Path $jobFile) { (Get-Content $jobFile -TotalCount 1) } else { 'none recorded' }
    Write-Host ""
    Write-Host "NOW RUNNING: $job"

    Write-Host ""
    Write-Host "Progress notes, newest first (changes only when the worker saves them):"
    Get-ChildItem (Join-Path $root 'docs\AGY_PROGRESS_*.md') |
        Sort-Object LastWriteTime -Descending |
        ForEach-Object {
            $name = $_.BaseName -replace '^AGY_PROGRESS_', ''
            $age = [int]((Get-Date) - $_.LastWriteTime).TotalMinutes
            Write-Host ("  {0,-10} updated {1} min ago" -f $name, $age)
        }
}

do {
    if ($Watch) { Clear-Host }
    Show-Status
    if ($Watch) { Start-Sleep -Seconds 10 }
} while ($Watch)
