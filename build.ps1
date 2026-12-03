# Packages the game into dist\comet-dash.zip with index.html at the zip root,
# which is the layout YouTube Playables expects for upload.
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$dist = Join-Path $root 'dist'
$zip  = Join-Path $dist 'comet-dash.zip'

New-Item -ItemType Directory -Force $dist | Out-Null
if (Test-Path $zip) { Remove-Item $zip -Force }

$files = 'index.html', 'game.js', 'style.css' | ForEach-Object { Join-Path $root $_ }
Compress-Archive -Path $files -DestinationPath $zip

$sizeKb = [math]::Round((Get-Item $zip).Length / 1KB, 1)
Write-Host "Built $zip ($sizeKb KB)"
