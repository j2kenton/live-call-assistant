# One-line install for Windows (PowerShell):
#
#   irm https://raw.githubusercontent.com/j2kenton/live-call-assistant/main/bin/bootstrap.ps1 | iex
#
# Downloads Live Call Assistant to %USERPROFILE%\live-call-assistant (or $env:LCA_DIR), or updates that
# copy if it's already there and has no local changes. Then runs a read-only check-up and offers to run
# setup. It doesn't install Node.js, git or an assistant, or change your Claude Code settings: the
# check-up says what's missing and how to add it. Safe to run again.
#
# Everything is inside one function so that a stop returns to your prompt instead of closing the window.
function Install-LiveCallAssistant {
  $repo = if ($env:LCA_REPO) { $env:LCA_REPO } else { 'https://github.com/j2kenton/live-call-assistant.git' }
  $dir = if ($env:LCA_DIR) { $env:LCA_DIR } else { Join-Path $HOME 'live-call-assistant' }

  if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host 'git is needed. Install it from https://git-scm.com/download/win, open a new PowerShell window, then run this again.'
    return
  }
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host 'Node.js 18 or later is needed. Install the LTS version from https://nodejs.org/, open a new PowerShell window, then run this again.'
    return
  }
  $major = [int](node -p 'process.versions.node.split(".")[0]')
  if ($major -lt 18) {
    Write-Host "Node.js $(node -v) is too old. Install Node.js 18 or later, then run this again."
    return
  }

  if ((Test-Path $dir) -and -not (Test-Path (Join-Path $dir '.git'))) {
    Write-Host "$dir already exists and isn't a copy of Live Call Assistant. Move it, or set `$env:LCA_DIR to another folder."
    return
  }

  if (Test-Path (Join-Path $dir '.git')) {
    if (git -C $dir status --porcelain) {
      Write-Host "== $dir has local changes, so it wasn't updated."
    } else {
      Write-Host "== Updating $dir"
      git -C $dir pull --ff-only --quiet
      if ($LASTEXITCODE -ne 0) { Write-Host "Couldn't update it automatically. Your copy is unchanged." }
    }
  } else {
    Write-Host "== Downloading to $dir"
    git clone --depth 1 --quiet $repo $dir
    if ($LASTEXITCODE -ne 0) { Write-Host 'The download failed. Check your connection and run this again.'; return }
  }

  Push-Location $dir
  try {
    Write-Host ''
    node bin/doctor.mjs
    $status = $LASTEXITCODE
    $dataDir = if ($env:LCA_DATA_DIR) { $env:LCA_DATA_DIR } else { Join-Path $HOME '.live-call-assistant' }
    $saved = $false
    try { $saved = [bool]((Get-Content (Join-Path $dataDir 'config.json') -Raw -ErrorAction Stop | ConvertFrom-Json).launcher) } catch {}
    if ($status -eq 0 -and -not $saved) {
      Write-Host ''
      $answer = Read-Host 'Run setup now? [Y/n]'
      if ($answer -notmatch '^[nN]') { node bin/call.mjs setup }
    }
  } finally {
    Pop-Location
  }

  Write-Host ''
  Write-Host "Live Call Assistant is in $dir. Run commands from there, for example: cd `"$dir`"; npm run call"
}

Install-LiveCallAssistant
