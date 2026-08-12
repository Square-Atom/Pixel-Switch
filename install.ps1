<#
    Pixel Switch - installer

    Installs the CEP panel -> %APPDATA%\Adobe\CEP\extensions\com.whiletrue.pixelswitch

    Photoshop refuses to load unsigned CEP panels unless PlayerDebugMode is set,
    so this also writes that flag under HKCU. No elevation needed.

    Run this from your own shell: the registry write must reach your real user
    hive. A sandboxed or virtualised shell can report success while Photoshop
    sees nothing, which surfaces as a "not properly signed" dialog.

    Usage:
      .\install.ps1
      .\install.ps1 -Uninstall
#>

[CmdletBinding()]
param(
    [switch]$Uninstall,
    # Skip the "Photoshop is running" guard. Safe when the panel failed to load
    # (nothing has the files open); otherwise quit Photoshop first.
    [switch]$Force
)

$ErrorActionPreference = 'Stop'

$BundleId  = 'com.whiletrue.pixelswitch'
# $PSScriptRoot is reliable however the script is invoked; $MyInvocation can come
# back empty when the script is dot-sourced or run through a wrapper.
$Root      = if ($PSScriptRoot) { $PSScriptRoot } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
if (-not $Root) { throw 'Could not determine the script directory. Run install.ps1 by full path.' }
$SrcCep    = Join-Path $Root 'src\cep'
$SrcCore   = Join-Path $Root 'src\ps-core.jsx'
$ExtRoot   = Join-Path $env:APPDATA 'Adobe\CEP\extensions'
$ExtDir    = Join-Path $ExtRoot $BundleId
# Bundle id before the rename to Pixel Switch. Left in place it would show up as
# a second, stale panel in Window > Extensions.
$LegacyExtDir = Join-Path $ExtRoot 'com.whiletrue.pixelartmode'

function Remove-LegacyExtension {
    if (-not (Test-Path $LegacyExtDir)) { return }
    try {
        Remove-Item $LegacyExtDir -Recurse -Force
        Write-Host "Removed old 'Pixel Art Mode' panel: $LegacyExtDir" -ForegroundColor Green
    } catch {
        Write-Warning ("Could not remove the old panel at {0} - quit Photoshop and run this again, " +
                       "or it will keep appearing in Window > Extensions." -f $LegacyExtDir)
    }
}

# Earlier versions also wrote these into <Photoshop>\Presets\Scripts so they
# could be bound to a keyboard shortcut. That feature is gone; uninstall still
# clears any left behind.
$LegacyScripts = @(
    'Pixel Art Mode - Toggle.jsx',
    'Pixel Art Mode - Pixel Art.jsx',
    'Pixel Art Mode - Digital Painting.jsx'
)

function Get-PhotoshopScriptDirs {
    $dirs = @()
    foreach ($base in @("$env:ProgramFiles\Adobe", "${env:ProgramFiles(x86)}\Adobe")) {
        if (-not (Test-Path $base)) { continue }
        Get-ChildItem $base -Directory -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -like '*Photoshop*' } |
            ForEach-Object {
                # Only real installs - a stale folder with just Presets is not one.
                if (Test-Path (Join-Path $_.FullName 'Photoshop.exe')) {
                    $s = Join-Path $_.FullName 'Presets\Scripts'
                    if (Test-Path $s) { $dirs += $s }
                }
            }
    }
    return $dirs
}

# Photoshop keeps the panel's files open while it runs, so copying over a live
# install fails partway and leaves a broken extension behind.
if (-not $Force -and (Get-Process -Name 'Photoshop' -ErrorAction SilentlyContinue |
        Where-Object { -not $_.HasExited })) {
    throw 'Photoshop is running. Quit it completely, then run this again (or pass -Force).'
}

# ---------------------------------------------------------------- uninstall
if ($Uninstall) {
    if (Test-Path $ExtDir) {
        Remove-Item $ExtDir -Recurse -Force
        Write-Host "Removed panel: $ExtDir" -ForegroundColor Green
    } else {
        Write-Host "Panel not installed." -ForegroundColor DarkGray
    }

    Remove-LegacyExtension

    foreach ($dir in Get-PhotoshopScriptDirs) {
        foreach ($name in $LegacyScripts) {
            $p = Join-Path $dir $name
            if (Test-Path $p) {
                try {
                    Remove-Item $p -Force
                    Write-Host "Removed legacy script: $p" -ForegroundColor Green
                } catch {
                    Write-Warning "Could not remove $p - re-run as Administrator."
                }
            }
        }
    }
    Write-Host "`nUninstall complete. Restart Photoshop." -ForegroundColor Cyan
    return
}

# ------------------------------------------------------------------ install
if (-not (Test-Path $SrcCore)) { throw "Missing $SrcCore" }
if (-not (Test-Path $SrcCep))  { throw "Missing $SrcCep" }

# 1. allow unsigned extensions (CSXS 9 is CC 2019; later keys cover newer builds)
foreach ($v in 9..12) {
    $key = "HKCU:\Software\Adobe\CSXS.$v"
    if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
    New-ItemProperty -Path $key -Name 'PlayerDebugMode' -Value '1' -PropertyType String -Force | Out-Null
}

# Read it back. If this flag does not actually reach the registry, Photoshop
# silently refuses the panel with a misleading "not properly signed" dialog,
# so fail loudly here instead.
$check = (reg query 'HKCU\Software\Adobe\CSXS.9' /v PlayerDebugMode 2>&1) -join ' '
if ($check -notmatch 'PlayerDebugMode\s+REG_SZ\s+1') {
    throw "PlayerDebugMode did not persist. Photoshop will reject the panel as unsigned. Raw: $check"
}
Write-Host "Enabled unsigned CEP extensions (PlayerDebugMode, CSXS.9-12)." -ForegroundColor Green

# 2. drop the pre-rename panel so it does not linger alongside the new one
Remove-LegacyExtension

# 3. copy the panel.
# Copy over the top rather than deleting first: Photoshop keeps the panel icons
# open for its Window > Extensions menu even when the panel itself never loaded,
# and a delete-then-copy leaves a half-installed extension behind.
New-Item -ItemType Directory -Force -Path $ExtDir | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $ExtDir 'host') | Out-Null

$failed = @()
Get-ChildItem $SrcCep -Recurse -File | ForEach-Object {
    $rel = $_.FullName.Substring($SrcCep.Length).TrimStart('\')
    $dst = Join-Path $ExtDir $rel
    New-Item -ItemType Directory -Force -Path (Split-Path $dst) | Out-Null
    try { Copy-Item $_.FullName $dst -Force }
    catch {
        # Unchanged-but-locked files (the icons) are harmless; anything else is not.
        if ((Test-Path $dst) -and
            ((Get-FileHash $dst).Hash -eq (Get-FileHash $_.FullName).Hash)) { }
        else { $failed += $rel }
    }
}
try { Copy-Item $SrcCore (Join-Path $ExtDir 'host\ps-core.jsx') -Force }
catch { $failed += 'host\ps-core.jsx' }

if ($failed.Count) {
    throw ("Could not update: {0}. Quit Photoshop completely and run this again." -f ($failed -join ', '))
}
Write-Host "Installed panel: $ExtDir" -ForegroundColor Green

Write-Host @"

Done. Restart Photoshop, then open it from:

  Window > Extensions > Pixel Switch

Once it is part of your saved workspace it reopens by itself on launch.
"@ -ForegroundColor Cyan
