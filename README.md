# Pixel Switch

A one-click switch between **Pixel Art** and **Digital Painting** tool setups in
Photoshop. One click rewrites the options for seven tools at once.

Verified working on **Photoshop CC 2019 (20.0.2)**, the version installed on this
machine. (The `Adobe Photoshop 2025` folder under Program Files contains only a
leftover `Presets` directory - there is no 2025 install here.)

---

## Is this actually possible?

Yes. It is worth writing down *why* earlier attempts failed, because the reason
is not obvious and nothing about it is discoverable from Adobe's documentation.

Tool options live in an action descriptor called `currentToolOptions`. Dumping
that descriptor for each tool shows the option keys are **four-character charIDs
that have no stringID equivalent**:

| Tool | Option | Key |
|---|---|---|
| Rect / Elliptical Marquee | Feather | `MrqF` |
| Elliptical Marquee | Anti-alias | `MrqA` |
| Lasso / Polygonal Lasso | Feather | `DrwR` |
| Lasso / Polygonal Lasso | Anti-alias | `DrwA` |
| Magic Wand | Tolerance | `WndT` |
| Magic Wand | Anti-alias | `WndA` |
| Paint Bucket | Tolerance | `BckT` |
| Paint Bucket | Anti-alias | `BckA` |
| Eraser | Mode | `ErsB` |

`typeIDToStringID(charIDToTypeID('MrqF'))` returns `""` - there is no readable
name for it. So the natural-looking code that an LLM or a human will reach for
first,

```javascript
d.putUnitDouble(stringIDToTypeID('feather'), ...)   // wrong
```

quietly resolves to a freshly minted, meaningless ID and the call dies with
*"General Photoshop error occurred. This functionality may not be available in
this version of Photoshop."* That error reads like "the API can't do this",
which is why the task gets reported as impossible. The API can do it - the key
name just has to be `charIDToTypeID('MrqF')`.

Three further findings that make the one-click switch work:

- **Options can be written to a tool that is not selected**, by targeting the
  tool class (`ref.putClass(s2t('marqueeRectTool'))`). Reading an unselected
  tool is *not* possible ("The command Get is not currently available"), which
  is why the current mode is stored in a small state file instead of inferred.
- **Rect and Elliptical marquee are separate option sets**, as are Lasso and
  Polygonal Lasso, even though they share key names. Each is written separately.
- **`ErsB` is an integer**, confirmed by reading the options bar: `1` = Brush,
  `2` = Pencil, `3` = Block.

Fractional feather (`0.5`) is stored and read back exactly.

---

## What each mode sets

| Tool | Pixel Art | Digital Painting |
|---|---|---|
| Rectangular Marquee | Feather 0 px | Feather 0.5 px |
| Elliptical Marquee | Feather 0 px, Anti-alias off | Feather 0.5 px, Anti-alias on |
| Lasso | Feather 0 px, Anti-alias off | Feather 0.5 px, Anti-alias on |
| Polygonal Lasso | Feather 0 px, Anti-alias off | Feather 0.5 px, Anti-alias on |
| Eraser | Mode: Pencil | Mode: Brush |
| Magic Wand | Tolerance 0, Anti-alias off | Tolerance 10, Anti-alias on |
| Paint Bucket | Tolerance 0, Anti-alias off | Tolerance 10, Anti-alias on |

---

## Requirements

- **Windows.** The installer is a PowerShell script; the panel itself is
  cross-platform HTML/ExtendScript, but nothing here installs it on macOS.
- **Photoshop CC 2019 (20.0) or newer.** CC 2019 is what this was built and
  tested against. The manifest declares `20.0` as the minimum, so newer versions
  are accepted, but they are untested - see [Caveats](#caveats).
- No Administrator rights, no Node, no build step. Nothing is written outside
  your user profile.

---

## Install

**1. Get the files.**

```bash
git clone https://github.com/Square-Atom/Pixel-Switch.git
```

Or download the ZIP from the repo's green **Code** button and extract it
anywhere you like - the installer works out its own location, so the folder can
live wherever is convenient and can be renamed later.

**2. Quit Photoshop.** It holds the panel's files open while running, and a copy
over a live install leaves a half-written extension behind.

**3. Run the installer** from that folder, in **your own** PowerShell window:

```powershell
powershell -ExecutionPolicy Bypass -File ".\install.ps1"
```

`-ExecutionPolicy Bypass` is needed because the script is unsigned; it applies
to that one invocation only and does not change your machine's policy.

Run it from a normal shell you opened yourself. The `PlayerDebugMode` value
below must land in your real user registry; a sandboxed or virtualised shell
will report success while Photoshop sees nothing, producing the "not properly
signed" dialog with no obvious cause. Add `-Force` to update the panel files
while Photoshop is still open (useful when the panel failed to load, so nothing
has them locked).

The installer does two things:

1. Copies the panel to `%APPDATA%\Adobe\CEP\extensions\com.whiletrue.pixelswitch`.
2. Sets `PlayerDebugMode=1` under `HKCU\Software\Adobe\CSXS.9-12`, which lets
   Photoshop load an unsigned panel. Without it Photoshop refuses the panel with
   *"could not be loaded because it was not properly signed"*.

**4. Start Photoshop** and open **Window > Extensions > Pixel Switch**.

To update later, pull and run `install.ps1` again - it copies over the top.

### If the panel does not appear

- **"could not be loaded because it was not properly signed"** - the registry
  flag did not reach your real hive. Check it with
  `reg query "HKCU\Software\Adobe\CSXS.9" /v PlayerDebugMode`; it should read
  `REG_SZ  1`. The same dialog also appears for manifest problems, so if the
  flag is set, read `%TEMP%\CEP9-PHXS.log` for the real reason.
- **Not in the Extensions menu at all** - confirm
  `%APPDATA%\Adobe\CEP\extensions\com.whiletrue.pixelswitch\CSXS\manifest.xml`
  exists, and that Photoshop was fully restarted after installing.

---

## Use

The panel is two 40x40 squares side by side - the mode switch on the left, the
settings cog on the right - in a fixed 80x40 frame. Dock it beside your toolbar
and it reads like a pair of tools.

Click the switch to flip modes. Its glyph and border show where you are:

- **Pixel Art** - hard white square, green border
- **Digital Painting** - soft white dab, blue border

Hovering shows the current mode and what a click will switch to.

The panel reopens automatically on the next Photoshop launch once it is part of
your saved workspace (confirmed: quit with the panel open, relaunch, it is
back). The current mode is remembered in
`%APPDATA%\Adobe\PixelSwitch\mode.txt`, so the panel is never out of step with
your tools after a restart.

---

## Settings

The cog opens a settings window for the tool attributes: a row per tool, a column per attribute (feather,
tolerance, eraser mode, anti-alias). Tabs at the top choose which mode you are
editing - Digital Painting or Pixel Art. Cells that a tool does not have show a
dash. **Save** writes the values and immediately re-applies whichever mode you
are currently in, so changes are visible at once. **Reset defaults** restores
the table at the top of this file.

Settings live in `%APPDATA%\Adobe\PixelSwitch\settings.json`. A corrupt or
partial file falls back to defaults per-attribute rather than breaking the
toggle.

---

## Changing the values without the UI

Everything lives in one table in [`src/ps-core.jsx`](src/ps-core.jsx) - the
`defaults()` function. `SCHEMA` right above it maps each friendly attribute
name to its charID and write type: `'u'` a pixel value, `'b'` a checkbox, `'i'`
an integer. Add an attribute there and it appears in the settings window
automatically; the form is built from what the host reports.

---

## Uninstall

Quit Photoshop, then from the project folder:

```powershell
powershell -ExecutionPolicy Bypass -File ".\install.ps1" -Uninstall
```

This removes the panel. Your saved settings in `%APPDATA%\Adobe\PixelSwitch`
are left alone - delete that folder too for a clean sweep.

`PlayerDebugMode` is left in place, since other unsigned panels may rely on it.
To clear it: `reg delete "HKCU\Software\Adobe\CSXS.9" /v PlayerDebugMode /f`

---

## Layout

```
src/ps-core.jsx         all the logic: SCHEMA (charIDs) + defaults() (the values)
src/cep/index.html      the 40x40 switch + cog
src/cep/main.js         panel behaviour
src/cep/settings.html   settings window
src/cep/settings.js     settings form, built from what the host reports
src/cep/CSXS/           manifest declaring both windows
src/cep/icons/          panel tab icons - a 23x23 pixel "P", grey + white hover
install.ps1             installer / uninstaller
test/verify.jsx         regression test, run against a live Photoshop
```

The installer copies `ps-core.jsx` into the panel, so the mode table is only
ever defined in one place.

`test/verify.jsx` drives Photoshop through both modes and checks every value
reads back correctly - 42 assertions. Run it after changing `ps-core.jsx`:

```powershell
$ps = New-Object -ComObject Photoshop.Application
$ps.DoJavaScript("`$.evalFile(File('<project>/test/verify.jsx'))")
```

It prints `DONE: N passed, M failed` and writes `test/verify-out.txt`. It resets
your settings to defaults and leaves Photoshop in Pixel Art mode.

---

## Caveats

- **Unsigned panel.** Photoshop only loads it because `PlayerDebugMode` is set.
  That flag is per-user and reversible, but it does mean Photoshop will load any
  unsigned CEP panel you install. Signing the panel into a `.zxp` with Adobe's
  `ZXPSignCmd` would remove the need for it.
- **The options bar does not repaint** when the *currently active* tool is
  rewritten by a script - the stored value is correct but the visible field
  keeps the old number. The code works around this by reselecting the active
  tool after applying a mode.
- Magic Wand / Paint Bucket tolerance is a 0-255 unitless value, not pixels.
- Rectangular Marquee has no anti-alias option in Photoshop (it is always
  aliased), which matches the spec as written.
- **Only CC 2019 is tested.** The charIDs above are long-standing and the
  manifest allows 20.0 and newer, but nobody has run this against CC 2020+ or
  the current Creative Cloud releases. If you do, an issue saying whether it
  worked is welcome.

---

## License

MIT - see [LICENSE](LICENSE).
