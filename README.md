# Pixel Switch

A tiny Photoshop panel with one button. Click it, and your selection tools flip
between **Pixel Art** and **Digital Painting** settings.

Pixel art needs hard, crisp edges - no feather, no anti-aliasing, or your
selections come back with blurry half-transparent pixels around them. Painting
wants the opposite: soft edges that blend. Photoshop keeps those settings on
each tool separately, so switching between the two kinds of work normally means
clicking through seven tools and changing their options by hand, every time.

Pixel Switch does all seven at once.

---

## What it changes

| Tool | Pixel Art | Digital Painting |
|---|---|---|
| Rectangular Marquee | Feather 0 px | Feather 0.5 px |
| Elliptical Marquee | Feather 0 px, Anti-alias off | Feather 0.5 px, Anti-alias on |
| Lasso | Feather 0 px, Anti-alias off | Feather 0.5 px, Anti-alias on |
| Polygonal Lasso | Feather 0 px, Anti-alias off | Feather 0.5 px, Anti-alias on |
| Magic Wand | Tolerance 0, Anti-alias off | Tolerance 10, Anti-alias on |
| Paint Bucket | Tolerance 0, Anti-alias off | Tolerance 10, Anti-alias on |
| Eraser | Mode: Pencil | Mode: Brush |
| Free Transform | Nearest Neighbor | Bicubic Automatic |

All of these numbers are yours to change - see [Settings](#settings).

**Free Transform** is the interpolation Photoshop uses when you scale or rotate
with Ctrl+T. Nearest Neighbor keeps pixels as hard squares when you resize;
Bicubic Automatic smooths them. It works a little differently from the rest -
see [Free Transform](#free-transform) below.

### What it does *not* change

> [!IMPORTANT]
> **Your drawing tools are not touched.** The **Brush** and **Pencil** are left
> exactly as you set them, and Pixel Switch will never change your brush, its
> size, its hardness, or its opacity.

Pixel Switch only affects the **selection tools** (Marquee, Lasso, Magic Wand),
the **Paint Bucket**, and the **Eraser**.

On the Eraser it changes only the **mode** (Brush / Pencil / Block). Your eraser
brush settings — Scattering, Shape Dynamics, Texture, and the rest of the Brush
Settings panel — are left exactly as you had them.

For drawing itself, Photoshop already gives you the switch: the **Pencil** draws
hard-edged pixels and the **Brush** draws soft ones. Pick whichever suits what
you're doing. What Pixel Switch fixes is everything *around* drawing - selecting,
filling, and erasing - which is where the soft-edge settings hide and quietly
ruin pixel art.

---

## Install

You need **Photoshop CC 2019 or newer**, on **Windows or macOS**. You do not
need administrator rights, and nothing is installed outside your own user
folder.

> [!NOTE]
> The Windows installer is well used. The macOS one is **new and untested** -
> written from Adobe's documented behaviour, but never yet run against a Mac.
> If you try it, please open an issue saying whether it worked.

### 1. Download the files

Click the green **Code** button at the top of this page, choose **Download ZIP**,
and unzip it somewhere you'll remember - your Documents folder is fine. The
folder can be moved or renamed later; the installer works out where it is.

If you use Git, you can clone it instead:

```bash
git clone https://github.com/Square-Atom/Pixel-Switch.git
```

### 2. Close Photoshop

Fully quit it, don't just minimise it. Photoshop holds on to the panel's files
while it's running, and the install will fail halfway if it's open.

### 3. Run the installer

**On Windows** — open the folder you just unzipped. Click the address bar at the
top of the window (where the folder path is shown), type `powershell`, and press
**Enter**. A blue or black text window opens, already pointed at the right
folder. Copy this line into it and press **Enter**:

```powershell
powershell -ExecutionPolicy Bypass -File ".\install.ps1"
```

**On macOS** — open **Terminal** (press Cmd+Space, type `Terminal`, press
Return). Type `cd ` — with a space after it — then drag the unzipped folder from
Finder onto the Terminal window, which fills in the path for you, and press
Return. Then run:

```bash
bash install.sh
```

Either way you should see a couple of green lines and a message telling you to
restart Photoshop. It takes about a second.

<details>
<summary>What that command actually does, if you'd rather know before running it</summary>

On Windows, `-ExecutionPolicy Bypass` tells Windows to run this one script even
though it isn't signed by a company with a certificate. It applies to that
single command and changes nothing permanently on your machine.

Either script does two things:

1. Copies the panel into your user extensions folder —
   `%APPDATA%\Adobe\CEP\extensions\com.whiletrue.pixelswitch` on Windows,
   `~/Library/Application Support/Adobe/CEP/extensions/com.whiletrue.pixelswitch`
   on macOS.
2. Sets a value called `PlayerDebugMode`, which is Photoshop's switch for "allow
   panels that aren't signed by Adobe". Without it, Photoshop refuses to load
   Pixel Switch. On Windows that's a registry value under `HKCU`; on macOS it's
   a preference in the `com.adobe.CSXS.*` domains.

Both live inside your own user account, and neither needs an administrator
password. You can read the whole thing - [install.ps1](install.ps1) and
[install.sh](install.sh) are commented throughout.
</details>

### 4. Open the panel

Start Photoshop, then go to **Window → Extensions → Pixel Switch**.

Drag the little panel next to your toolbar. Once it's part of your workspace it
comes back by itself every time you open Photoshop.

### Updating later

Download the new version and run step 3 again, with Photoshop closed.

---

## Using it

The panel is two small squares side by side: the **switch** on the left, a
**settings cog** on the right. It's deliberately tiny so it can sit beside your
toolbar without getting in the way.

Click the switch to flip modes. You can always tell which mode you're in at a
glance:

- **Pixel Art** - a hard white square, green border
- **Digital Painting** - a soft white dab, blue border

Hover over it and a tooltip tells you the current mode and what clicking will
switch you to.

**Expect a brief pause.** A click takes about a fifth of a second, and a small
document window flashes open and shut while it works. That's normal - it's how
Photoshop's Free Transform setting has to be changed, and it's explained under
[Free Transform](#free-transform). If you'd rather the switch were instant, turn
that option off in the settings and clicks become immediate.

Your mode is remembered between sessions, so the panel always matches what your
tools are actually set to, even after restarting Photoshop.

---

## Settings

Click the cog to open the settings window.

It's a simple table: one row per tool, one column per setting (feather,
tolerance, eraser mode, anti-alias). The tabs at the top choose which mode
you're editing - **Digital Painting** or **Pixel Art**. A dash means that tool
doesn't have that setting.

So if 0.5 px of feather isn't soft enough for your painting, or you want the
Magic Wand more forgiving, change the number and click **Save**. Your new values
are applied straight away. **Reset defaults** puts everything back to the table
at the top of this page.

Below the table is the Free Transform section, covered next.

---

## Free Transform

Photoshop's Free Transform (Ctrl+T) has its own interpolation setting, and it's
the one that decides whether scaling a sprite keeps hard pixel edges or blurs
them. Pixel Switch flips it along with everything else: **Nearest Neighbor** for
Pixel Art, **Bicubic Automatic** for Digital Painting.

It's a checkbox in the settings window, **on by default**. It gets its own
section because it behaves differently from the tool options:

- **A small window flashes open and shut** each time you switch, for about a
  fifth of a second. That's unavoidable. Photoshop offers no way to write this
  setting directly - the only way to change it is to actually *perform* a
  transform, so Pixel Switch runs a do-nothing transform on a throwaway
  document and lets the setting stick. **Your own work is never touched** and
  nothing lands in your undo history.
- **Turn the checkbox off** if you'd rather not have the flash, or if you set
  your transform interpolation once and leave it alone.

Worth knowing: this is *not* the same as Edit → Preferences → General → Image
Interpolation. Those are two independent settings in Photoshop and can hold
different values at the same time. Pixel Switch changes only the Free Transform
one and leaves your General preference alone.

---

## If something goes wrong

**"could not be loaded because it was not properly signed"**

Photoshop didn't get the permission flag from step 3. The usual cause is running
the installer in an unusual shell. Close Photoshop, open a normal PowerShell
window as described above, and run the installer again.

**Pixel Switch isn't in the Window → Extensions menu**

Make sure you fully restarted Photoshop after installing - a new panel only
appears on a fresh launch.

**A document window flashes open and shut when I click the switch**

That's expected, not a bug. Photoshop gives no way to set the Free Transform
interpolation directly - it can only be changed by performing a transform, so
Pixel Switch runs a do-nothing transform on a throwaway document. Your own files
are never touched and nothing is added to your undo history. Turn off the Free
Transform checkbox in the settings if you'd prefer the switch to be instant.

**A number in the options bar looks wrong after switching**

If the tool you're currently holding was the one being changed, Photoshop
sometimes keeps the old number on screen even though the real setting has
already changed. Click a different tool and back again to refresh it. Pixel
Switch tries to do this for you automatically.

---

## Uninstall

Close Photoshop, open a terminal in the project folder the same way as before,
and run:

```powershell
powershell -ExecutionPolicy Bypass -File ".\install.ps1" -Uninstall
```

On macOS:

```bash
bash install.sh --uninstall
```

That removes the panel. Your saved settings are left behind in
`%APPDATA%\Adobe\PixelSwitch` in case you reinstall - delete that folder too if
you want everything gone.

---

## Notes and limitations

- **Tested on Photoshop CC 2019 (20.0.2).** Newer versions are accepted and
  should work, but nobody has confirmed them. If you try one, an issue saying
  whether it worked is welcome.
- **macOS is untested.** There's an installer ([install.sh](install.sh)) and the
  panel itself is portable HTML and ExtendScript with nothing Windows-specific
  in it, but no part of this has been run on a Mac. Treat it as "should work"
  rather than "does work", and please report back either way.
- **The panel isn't signed by Adobe**, which is why the installer has to turn on
  Photoshop's "allow unsigned panels" setting. That setting is per-user and
  reversible, but it does mean Photoshop will also load any *other* unsigned
  panel you install.
- Magic Wand and Paint Bucket tolerance is a 0-255 sensitivity value, not
  pixels.
- The Rectangular Marquee has no anti-alias option in Photoshop at all - it's
  always hard-edged, which is why that cell is blank.
- There's no keyboard shortcut. Photoshop doesn't allow panels to claim one; you
  can add your own through Edit → Keyboard Shortcuts if you want.
- The Free Transform interpolation can't be read back by a script, only set. So
  the panel can't detect if you change it by hand, and the regression test can't
  verify it - it's the one part of Pixel Switch with no automated coverage.

---

## For developers

<details>
<summary>Why this is harder than it looks, and how it works</summary>

Tool options live in an action descriptor called `currentToolOptions`. Dumping
that descriptor for each tool shows the option keys are **four-character charIDs
with no stringID equivalent**:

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
name for it. So the natural-looking code that an LLM or a human reaches for
first,

```javascript
d.putUnitDouble(stringIDToTypeID('feather'), ...)   // wrong
```

quietly resolves to a freshly minted, meaningless ID, and the call dies with
*"General Photoshop error occurred. This functionality may not be available in
this version of Photoshop."* That error reads like "the API can't do this",
which is why the task gets reported as impossible. The API can do it - the key
just has to be `charIDToTypeID('MrqF')`.

Three further findings make the one-click switch work:

- **Options can be written to a tool that isn't selected**, by targeting the
  tool class (`ref.putClass(s2t('marqueeRectTool'))`). Reading an unselected
  tool is *not* possible ("The command Get is not currently available"), which
  is why the current mode is kept in a small state file rather than inferred.
- **Rect and Elliptical marquee are separate option sets**, as are Lasso and
  Polygonal Lasso, even though they share key names. Each is written
  separately.
- **`ErsB` is an integer**: `1` = Brush, `2` = Pencil, `3` = Block.

Fractional feather (`0.5`) stores and reads back exactly.

The options bar does not repaint when the *currently active* tool is rewritten
from a script - the stored value is correct but the visible field keeps the old
number. The code works around this by reselecting the active tool after applying
a mode.

The eraser needs special handling. It is backed by the brush engine, and *any*
`set` on its tool class makes Photoshop re-apply the current brush preset's
dynamics - writing an unrelated boolean was enough to switch Scattering back on,
and to reset a custom scatter jitter. So `applyTool()` reads the eraser's whole
option descriptor and writes it back with only `ErsB` changed, which means the
eraser is the one tool that must be selected during a switch. Block mode is the
exception: Photoshop drops every brush option in Block, so there is nothing to
carry across.

### Free Transform interpolation is a separate problem

None of the above applies to it, and the obvious target is a trap.

`app.preferences.interpolation` is **not** it. That's Edit > Preferences >
General > Image Interpolation, and it's independent of the Free Transform
dropdown - a dump read `interpolationMethod = bicubicAutomatic` at the same
moment the options bar read *Nearest Neighbor*. It's a convincing dead end
because it round-trips every value perfectly.

The real setting isn't exposed at all. The application descriptor recursed four
levels deep holds exactly two interpolation keys and both are the General
preference; `moveTool` has only auto-select and bounding-box options. It can't
be read during a transform either - `runMenuItem(charIDToTypeID('FrTr'))` blocks
until the transform ends, and COM calls made meanwhile fail with
`RPC_E_SERVERCALL_RETRYLATER`.

The only way in is to *run* a transform carrying an explicit `Intr` key; the
dropdown then keeps that value for later interactive transforms. Note the enum
value is a stringID even though the key is a charID:

```javascript
d.putEnumerated(c2t('Intr'), c2t('Intp'), s2t('nearestNeighbor'));
```

And the sharp edge: **an unknown method name is accepted silently**.
`notARealMethod` returned without error, unlike a bad tool charID. Nothing in
code can validate these names, which is why `merge()` whitelists them.

</details>

### Layout

```
src/ps-core.jsx         all the logic: SCHEMA (charIDs) + defaults() (the values)
src/cep/index.html      the switch + cog
src/cep/main.js         panel behaviour
src/cep/settings.html   settings window
src/cep/settings.js     settings form, built from what the host reports
src/cep/CSXS/           manifest declaring both windows
src/cep/icons/          panel tab icons
install.ps1             installer / uninstaller (Windows)
install.sh              installer / uninstaller (macOS, untested)
test/verify.jsx         regression test, run against a live Photoshop
```

Everything a mode *means* lives in one table - the `defaults()` function in
[`src/ps-core.jsx`](src/ps-core.jsx). `SCHEMA` just above it maps each friendly
attribute name to its charID and write type: `'u'` a pixel value, `'b'` a
checkbox, `'i'` an integer. Add an attribute there and it appears in the
settings window automatically, because the form is generated from what the host
reports. The installer copies `ps-core.jsx` into the panel, so the mode table is
only ever defined in one place.

`test/verify.jsx` drives Photoshop through both modes and checks every value
reads back correctly - 65 assertions. Run it after changing `ps-core.jsx`:

```powershell
$ps = New-Object -ComObject Photoshop.Application
$ps.DoJavaScript("`$.evalFile(File('<project>/test/verify.jsx'))")
```

It prints `DONE: N passed, M failed` and writes `test/verify-out.txt`. It resets
your settings to defaults and leaves Photoshop in Pixel Art mode.

---

## Credits

Created by **Hau Tran** at **Pixelmancer Studio** —
[www.pixelmancer.studio](https://www.pixelmancer.studio)

Feedback and bug reports are welcome — open an
[issue](https://github.com/Square-Atom/Pixel-Switch/issues) or email
[contact@pixelmancer.studio](mailto:contact@pixelmancer.studio). If you've run
it on a Mac, or on anything newer than CC 2019, that's especially useful to
hear.

---

## License

MIT - see [LICENSE](LICENSE).
