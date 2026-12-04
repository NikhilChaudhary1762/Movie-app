$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
Write-Host "Installing MovieFlex Android dependencies..." -ForegroundColor Cyan
npm install
Write-Host "Building MovieFlex web assets..." -ForegroundColor Cyan
npm run build
if (-not (Test-Path ".\android")) {
  npx cap add android
}
Write-Host "Syncing native Android project..." -ForegroundColor Cyan
npx cap sync android
Write-Host "Opening Android project..." -ForegroundColor Green
npx cap open android
