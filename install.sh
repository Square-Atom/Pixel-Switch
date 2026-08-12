#!/bin/bash
#
# Pixel Switch - installer (macOS)
#
# Installs the CEP panel -> ~/Library/Application Support/Adobe/CEP/extensions/com.whiletrue.pixelswitch
#
# Photoshop refuses to load unsigned CEP panels unless PlayerDebugMode is set,
# so this also writes that flag into the CSXS preference domains. No sudo needed;
# nothing is written outside your home folder.
#
# Usage:
#   bash install.sh
#   bash install.sh --uninstall
#   bash install.sh --force        # skip the "Photoshop is running" guard
#
# STATUS: untested. The Windows installer has been run many times against a
# real Photoshop; this one has not been run against a Mac at all. If it
# misbehaves, the manual steps in README.md are the fallback.

set -u

BUNDLE_ID="com.whiletrue.pixelswitch"
LEGACY_BUNDLE_ID="com.whiletrue.pixelartmode"   # name before the rename to Pixel Switch

UNINSTALL=0
FORCE=0
for arg in "$@"; do
    case "$arg" in
        --uninstall) UNINSTALL=1 ;;
        --force)     FORCE=1 ;;
        -h|--help)
            echo "usage: bash install.sh [--uninstall] [--force]"
            exit 0 ;;
        *)
            echo "Unknown option: $arg" >&2
            echo "usage: bash install.sh [--uninstall] [--force]" >&2
            exit 1 ;;
    esac
done

# Resolve the project folder from this script, so it survives being moved or renamed.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)"
SRC_CEP="$ROOT/src/cep"
SRC_CORE="$ROOT/src/ps-core.jsx"

EXT_ROOT="$HOME/Library/Application Support/Adobe/CEP/extensions"
EXT_DIR="$EXT_ROOT/$BUNDLE_ID"
LEGACY_EXT_DIR="$EXT_ROOT/$LEGACY_BUNDLE_ID"

green() { printf '\033[32m%s\033[0m\n' "$1"; }
cyan()  { printf '\033[36m%s\033[0m\n' "$1"; }
warn()  { printf '\033[33m%s\033[0m\n' "$1" >&2; }
die()   { printf '\033[31m%s\033[0m\n' "$1" >&2; exit 1; }

remove_legacy() {
    # Left in place it would show up as a second, stale panel in Window > Extensions.
    [ -d "$LEGACY_EXT_DIR" ] || return 0
    if rm -rf "$LEGACY_EXT_DIR" 2>/dev/null; then
        green "Removed old 'Pixel Art Mode' panel: $LEGACY_EXT_DIR"
    else
        warn "Could not remove the old panel at $LEGACY_EXT_DIR - quit Photoshop and run this again."
    fi
}

# Photoshop holds the panel's files open while it runs, so copying over a live
# install fails partway and leaves a broken extension behind.
#
# Matching on the app bundle's own executable rather than a bare "Adobe Photoshop"
# so that helper processes (CEPHtmlEngine and friends) do not read as a live
# Photoshop and block the install.
photoshop_running() {
    pgrep -f "Adobe Photoshop[^/]*\.app/Contents/MacOS/Adobe Photoshop" >/dev/null 2>&1
}

if [ "$FORCE" -eq 0 ] && photoshop_running; then
    die 'Photoshop is running. Quit it completely, then run this again (or pass --force).'
fi

# ---------------------------------------------------------------- uninstall
if [ "$UNINSTALL" -eq 1 ]; then
    if [ -d "$EXT_DIR" ]; then
        rm -rf "$EXT_DIR" && green "Removed panel: $EXT_DIR" || die "Could not remove $EXT_DIR"
    else
        echo "Panel not installed."
    fi
    remove_legacy
    echo
    cyan "Uninstall complete. Restart Photoshop."
    echo "PlayerDebugMode is left in place, since other unsigned panels may rely on it."
    echo "To clear it:  defaults delete com.adobe.CSXS.9 PlayerDebugMode"
    exit 0
fi

# ------------------------------------------------------------------ install
[ -f "$SRC_CORE" ] || die "Missing $SRC_CORE"
[ -d "$SRC_CEP" ]  || die "Missing $SRC_CEP"

# 1. allow unsigned extensions (CSXS 9 is CC 2019; later domains cover newer builds)
for v in 9 10 11 12; do
    # Written as a string, matching the REG_SZ the Windows installer writes.
    # An integer here is not what CEP looks for.
    defaults write "com.adobe.CSXS.$v" PlayerDebugMode -string "1" 2>/dev/null || \
        warn "Could not write PlayerDebugMode for CSXS.$v"
done

# macOS caches preference domains; without this flush Photoshop can start up
# still believing the flag is unset.
killall cfprefsd >/dev/null 2>&1 || true

# Read it back. If the flag does not actually land, Photoshop refuses the panel
# with a misleading "not properly signed" dialog, so fail loudly here instead.
check="$(defaults read com.adobe.CSXS.9 PlayerDebugMode 2>/dev/null || true)"
if [ "$check" != "1" ]; then
    die "PlayerDebugMode did not persist (read back: '${check:-<empty>}'). Photoshop will reject the panel as unsigned."
fi
green "Enabled unsigned CEP extensions (PlayerDebugMode, CSXS.9-12)."

# 2. drop the pre-rename panel so it does not linger alongside the new one
remove_legacy

# 3. copy the panel.
# ditto merges into the destination rather than replacing it, which matters
# because Photoshop can hold the icon PNGs open for its Window > Extensions
# menu even when the panel itself never loaded.
mkdir -p "$EXT_DIR/host" || die "Could not create $EXT_DIR"
ditto "$SRC_CEP" "$EXT_DIR" || die "Could not copy the panel into $EXT_DIR. Quit Photoshop completely and run this again."

# ps-core.jsx lives outside src/cep and the manifest declares it as
# ./host/ps-core.jsx, so it is placed separately rather than copied with the rest.
cp "$SRC_CORE" "$EXT_DIR/host/ps-core.jsx" || die "Could not copy ps-core.jsx"

green "Installed panel: $EXT_DIR"

echo
cyan "Done. Restart Photoshop, then open it from:"
echo
echo "  Window > Extensions > Pixel Switch"
echo
echo "Once it is part of your saved workspace it reopens by itself on launch."
