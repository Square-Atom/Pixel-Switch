# Pixel Switch — working notes

A Photoshop CEP panel that switches every selection/paint tool between a
**Pixel Art** setup (aliased, zero feather) and a **Digital Painting** setup
(anti-aliased, soft feather) in one click. Seven tools rewritten per click.

Current version **1.3.0**, installed and working. `README.md` is the user-facing
doc; this file is the context a fresh session needs.

---

## Environment (verify before assuming)

- **Photoshop CC 2019 (20.0.2) is the only real install.** `C:\Program Files\Adobe\Adobe Photoshop 2025`
  exists but contains only a leftover `Presets` folder — no `Photoshop.exe`. Do not
  target it.
- **CC 2019 predates UXP**, so UXP plugins are not an option. CEP 9 is the right
  and only panel technology here.
- **COM automation works** and is the fastest way to drive Photoshop:
  ```powershell
  $ps = New-Object -ComObject Photoshop.Application
  $ps.DoJavaScript("`$.evalFile(File('P:/.../test/verify.jsx'))")
  ```
  Only `Photoshop.Application` / `.130` are registered (130 = CC 2019).
- Node is available for `node --check`, but it rejects the `.jsx` extension —
  copy to `.js` first.

---

## Commands

```powershell
# install / update  (quit Photoshop first, or add -Force)
powershell -ExecutionPolicy Bypass -File "<project>\install.ps1"

# remove
powershell -ExecutionPolicy Bypass -File "<project>\install.ps1" -Uninstall
```

Regression test — 42 checks against live Photoshop, paths resolve relative to
the script so it survives a folder rename:

```powershell
$ps = New-Object -ComObject Photoshop.Application
$ps.DoJavaScript("`$.evalFile(File('<project>/test/verify.jsx'))")
```

Returns `DONE: N passed, M failed`, writes `test/verify-out.txt`. It resets
settings to defaults and leaves Photoshop in Pixel Art mode. **Run it after any
change to `src/ps-core.jsx`.**

---

## Architecture

```
src/ps-core.jsx        ExtendScript. SCHEMA (charIDs) + defaults() (values).
                       Functions only, no side effects on load — CEP loads it
                       as ScriptPath. Global is PXS; bridge fns are pxs*().
src/cep/index.html     80x40 panel: 40x40 switch + 40x40 cog, side by side
src/cep/main.js        panel behaviour
src/cep/settings.html  settings window (Modeless, 620x470)
src/cep/settings.js    form built from the schema the host reports
src/cep/CSXS/          manifest declaring both windows
src/cep/icons/         23x23 pixel "P", #B4B4B4 / #FFFFFF hover
install.ps1            installer / uninstaller
test/verify.jsx        regression test
```

Installs to `%APPDATA%\Adobe\CEP\extensions\com.whiletrue.pixelswitch`.
User data (`settings.json`, `mode.txt`) lives in `%APPDATA%\Adobe\PixelSwitch`.

**Single source of truth:** the mode values exist only in `defaults()` and the
charIDs only in `SCHEMA`. The settings form is generated from what
`pxsGetConfig()` reports, so adding an attribute in `ps-core.jsx` surfaces in
the UI with no change to `settings.js`.

---

## Photoshop API knowledge (the expensive part)

**Tool options are addressed by four-character charIDs that have NO stringID.**
`typeIDToStringID(charIDToTypeID('MrqF'))` returns `""`. Writing
`stringIDToTypeID('feather')` mints a meaningless new ID and the call fails with
*"General Photoshop error occurred. This functionality may not be available in
this version of Photoshop."* — which reads like "unsupported" and is why this
task is widely reported as impossible. It is not.

| Tool | Option | charID | Type |
|---|---|---|---|
| Rect / Elliptical Marquee | Feather | `MrqF` | unitDouble px |
| Elliptical Marquee | Anti-alias | `MrqA` | bool |
| Lasso / Polygonal Lasso | Feather | `DrwR` | unitDouble px |
| Lasso / Polygonal Lasso | Anti-alias | `DrwA` | bool |
| Magic Wand | Tolerance | `WndT` | int (0–255, not px) |
| Magic Wand | Anti-alias | `WndA` | bool |
| Paint Bucket | Tolerance | `BckT` | int |
| Paint Bucket | Anti-alias | `BckA` | bool |
| Eraser | Mode | `ErsB` | int: **1=Brush, 2=Pencil, 3=Block** |

Confirmed behaviours:

- **You can write options to a tool that is not selected** by targeting the tool
  class (`ref.putClass(s2t('marqueeRectTool'))`). This is what makes a one-click
  seven-tool switch possible.
- **You cannot read an unselected tool** — `executeActionGet` on a tool class
  fails with *"The command Get is not currently available."* Reading requires
  selecting the tool. This is why the current mode is stored in a file rather
  than inferred from the tools.
- **Rect and Elliptical marquee are separate option sets**, as are Lasso and
  Polygonal Lasso, despite sharing key names. Each must be written individually.
- **Fractional feather (0.5) stores and reads back exactly.**
- **The options bar does not repaint** when the *currently active* tool is
  rewritten from a script — the stored value is right, the visible field is
  stale. `refreshOptionsBar()` reselects the tool to force a redraw.
- **Rectangular Marquee has no anti-alias option** in Photoshop at all.
- **There is no API to assign a keyboard shortcut.** It is GUI-only (Edit >
  Keyboard Shortcuts, or an Action with a function key). A hotkey feature was
  built and then removed for this reason — don't rebuild it without saying so.

---

## CEP gotchas (each cost a debugging cycle)

- **Unsigned panels need `PlayerDebugMode`** = REG_SZ `1` under
  `HKCU\Software\Adobe\CSXS.9` (9 = CEP 9 = CC 2019). Without it Photoshop shows
  *"could not be loaded because it was not properly signed"*.
- **That same dialog also appears for manifest problems**, so don't trust it to
  mean "signing". Check `%TEMP%\CEP9-PHXS.log` and
  `%TEMP%\CEPHtmlEngine9-PHXS-*-<extension-id>.log` for the real reason.
- **`ExtensionManifest Version` must match `RequiredRuntime` version** (both
  `7.0` here). A mismatch makes CEP reject the bundle.
- **Modeless dialogs need `<AutoVisible>true</AutoVisible>`.** With `false` the
  first `requestOpenExtension` only *loads* the extension and leaves it hidden —
  the symptom is "the cog needs two clicks".
- **The manifest must be plain ASCII with no BOM.** Writing it via PowerShell
  `Set-Content -Encoding UTF8` adds a BOM and mangles non-ASCII (an em dash
  became `â€”`). Use `[System.IO.File]::WriteAllText` with
  `UTF8Encoding($false)`.
- **Photoshop locks the panel's icon PNGs** for its Window > Extensions menu even
  when the panel itself never loaded. `install.ps1` therefore copies over the top
  instead of delete-then-copy, and tolerates locked files whose hash is unchanged.
- **Changing the extension ID orphans the old install folder**, which then shows
  as a second stale panel. `install.ps1` removes the pre-rename bundle.
- **When a change takes effect:**
  - HTML / CSS / JS → close and reopen the panel
  - anything in `manifest.xml` (geometry, Lifecycle, icons) → **full Photoshop restart**

---

## Automated-shell gotchas

If you are driving this from an agent or CI shell rather than a normal terminal:

- **A sandboxed shell may have a virtualised registry.** `reg add` /
  `New-ItemProperty` appear to succeed and read back correctly *from inside the
  shell*, but the value never reaches the real hive, so Photoshop cannot see it.
  The symptom is a phantom "not properly signed" error that survives every
  apparent fix. To write the registry for real, go through a process outside the
  sandbox tree; to *check* the real value, do the same and write the result to a
  file. Running `install.ps1` from an ordinary shell is unaffected.
- `Get-Process Photoshop` reports zombie entries with `HasExited=True` that WMI
  still lists. Filter on `-not $_.HasExited` to find genuinely live instances.
- Photoshop launched from inside a sandboxed shell inherits that sandbox's view
  of the filesystem and registry, so it can behave differently from a
  user-launched Photoshop. Test the way it will actually be launched.

---

## Working agreements

- **Never send a quit request to the user's Photoshop.** Doing so once raised a
  save prompt on a document with their brush strokes and it ended up closing;
  work was lost. Ask them to close it instead, and check
  `Get-Process ... | Where-Object { -not $_.HasExited }` plus `MainWindowTitle`
  for unsaved documents (`*` suffix) before doing anything disruptive.
- The panel is deliberately minimal: 80x40, no text labels. Resist adding chrome.
- Mode names ("Pixel Art", "Digital Painting") are product vocabulary — the tool
  itself is "Pixel Switch".

---

## Pending

- `%APPDATA%\Adobe\PixelArtMode` still exists as a backup from the rename; the
  migration copies rather than moves. Safe to delete once the new location is
  trusted.
- The panel is unsigned. Signing it into a `.zxp` with Adobe's `ZXPSignCmd` would
  remove the `PlayerDebugMode` dependency entirely.
- Only tested on CC 2019. The manifest accepts 20.0 and newer; nobody has
  confirmed CC 2020+.
