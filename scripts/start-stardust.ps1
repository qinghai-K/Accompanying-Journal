$ErrorActionPreference = 'Continue'

$Root = Split-Path -Parent $PSScriptRoot
$AppUrl = 'http://localhost:3000'
$GatewayHealthUrl = 'http://127.0.0.1:8080/health'
$CosyVoiceDocsUrl = 'http://127.0.0.1:50002/docs'
$CosyVoiceDir = 'D:\Cosyvoice'
$CosyVoiceApi = Join-Path $CosyVoiceDir 'emo_note_api.py'
$CosyVoiceModel = 'pretrained_models/Fun-CosyVoice3-0.5B'

function Write-Step {
  param([string]$Message)
  Write-Host ''
  Write-Host $Message -ForegroundColor Cyan
}

function Stop-Port {
  param([int]$Port)
  try {
    $pids = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
      Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($processId in $pids) {
      if ($processId) {
        Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue
        Write-Host "  stopped port $Port pid $processId"
      }
    }
  } catch {
    Write-Host "  skip port ${Port}: $($_.Exception.Message)" -ForegroundColor Yellow
  }
}

function Wait-Http {
  param(
    [string]$Url,
    [int]$Seconds = 90,
    [string]$Name = 'service'
  )

  $deadline = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $deadline) {
    try {
      $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
      if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500) {
        Write-Host "  $Name ready: $Url" -ForegroundColor Green
        return $true
      }
    } catch {
      Start-Sleep -Seconds 2
    }
  }

  Write-Host "  $Name is not ready yet: $Url" -ForegroundColor Yellow
  return $false
}

function Start-ServiceWindow {
  param(
    [string]$Title,
    [string]$WorkingDirectory,
    [string]$Command
  )

  $escapedTitle = $Title.Replace("'", "''")
  $escapedDir = $WorkingDirectory.Replace("'", "''")
  $cmd = "`$Host.UI.RawUI.WindowTitle = '$escapedTitle'; Set-Location -LiteralPath '$escapedDir'; $Command"

  Start-Process powershell.exe -ArgumentList @(
    '-NoProfile',
    '-ExecutionPolicy', 'Bypass',
    '-NoExit',
    '-Command', $cmd
  )
}

Write-Host ''
Write-Host '============================================================' -ForegroundColor DarkGray
Write-Host '  Stardust launcher' -ForegroundColor White
Write-Host '============================================================' -ForegroundColor DarkGray
Write-Host ''

if (!(Test-Path (Join-Path $Root 'package.json'))) {
  Write-Host '[ERROR] package.json not found. Put start-emo-note.bat in the project root.' -ForegroundColor Red
  exit 1
}

if (!(Test-Path (Join-Path $Root 'node_modules'))) {
  Write-Host '[ERROR] node_modules not found. Run npm install in the project root first.' -ForegroundColor Red
  exit 1
}

if (!(Test-Path (Join-Path $Root 'gateway\node_modules'))) {
  Write-Host '[ERROR] gateway\node_modules not found. Run npm install inside gateway first.' -ForegroundColor Red
  exit 1
}

Write-Step '[1/5] Stop old demo services on ports 3000, 3001, 8080, 50002'
3000, 3001, 8080, 50002 | ForEach-Object { Stop-Port $_ }

Write-Step '[2/5] Clean Next.js cache'
$nextDir = Join-Path $Root '.next'
if (Test-Path $nextDir) {
  Remove-Item -LiteralPath $nextDir -Recurse -Force
  Write-Host '  .next removed' -ForegroundColor Green
} else {
  Write-Host '  .next not found, skipped'
}

Write-Step '[3/5] Start gateway service'
Start-ServiceWindow -Title 'Stardust Gateway - ASR WebSocket' `
  -WorkingDirectory (Join-Path $Root 'gateway') `
  -Command 'npm run dev'

Write-Step '[4/5] Start CosyVoice local clone service'
if (Test-Path $CosyVoiceApi) {
  Start-ServiceWindow -Title 'Stardust CosyVoice - Voice Clone' `
    -WorkingDirectory $CosyVoiceDir `
    -Command "python emo_note_api.py --port 50002 --model_dir $CosyVoiceModel"
} else {
  Write-Host "  CosyVoice API not found: $CosyVoiceApi" -ForegroundColor Yellow
  Write-Host '  Voice clone in garden will be unavailable, but MIMO TTS can still work.'
}

Write-Step '[5/5] Start Next.js web app'
Start-ServiceWindow -Title 'Stardust Web - Next.js' `
  -WorkingDirectory $Root `
  -Command 'npm run dev'

Write-Host ''
Write-Host 'Waiting for services. First start after cleaning .next can take 20-60 seconds...' -ForegroundColor White
Wait-Http -Url $GatewayHealthUrl -Seconds 30 -Name 'gateway' | Out-Null
if (Test-Path $CosyVoiceApi) {
  Wait-Http -Url $CosyVoiceDocsUrl -Seconds 90 -Name 'CosyVoice' | Out-Null
}
$webReady = Wait-Http -Url $AppUrl -Seconds 120 -Name 'web app'

if ($webReady) {
  Write-Host ''
  Write-Host "Opening $AppUrl" -ForegroundColor Green
  Start-Process $AppUrl
} else {
  Write-Host ''
  Write-Host 'Web app did not respond in time. Check the "Stardust Web - Next.js" window.' -ForegroundColor Yellow
}

Write-Host ''
Write-Host '============================================================' -ForegroundColor DarkGray
Write-Host 'Launcher finished.' -ForegroundColor White
Write-Host "Web:       $AppUrl"
Write-Host "Gateway:   $GatewayHealthUrl"
Write-Host "CosyVoice: $CosyVoiceDocsUrl"
Write-Host ''
Write-Host 'Keep the Stardust Web / Gateway / CosyVoice windows open during demo.' -ForegroundColor White
Write-Host 'If anything looks wrong, close those service windows and run start-emo-note.bat again.' -ForegroundColor White
Write-Host '============================================================' -ForegroundColor DarkGray
