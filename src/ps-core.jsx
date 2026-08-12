/**
 * Pixel Switch - core logic (ExtendScript)
 *
 * Defines functions only; it never acts on load. CEP loads this as the
 * extension's ScriptPath and the panel calls in through evalScript.
 *
 * WHY charIDs: every tool option below is addressed by a four-character charID.
 * These keys have NO stringID equivalent - typeIDToStringID(charIDToTypeID('MrqF'))
 * returns "". Descriptive guesses such as 'feather', 'antiAlias' or 'tolerance'
 * silently resolve to freshly-minted, meaningless IDs and the call dies with
 * "General Photoshop error occurred". Verified against Photoshop CC 2019 (20.0.2).
 */

var PXS = (function () {
    var s2t = stringIDToTypeID;
    var c2t = charIDToTypeID;

    var CONFIG_VERSION = 1;

    /* Friendly attribute name -> the charID that actually addresses it, plus how
     * it must be written. 'u' = unit double in pixels, 'b' = boolean, 'i' = int.
     * The settings UI speaks these names; only this table knows the charIDs.
     *
     *   ErsB (eraser mode) is an integer: 1 = Brush, 2 = Pencil, 3 = Block.
     *   Rect/Elliptical marquee share key names but are SEPARATE option sets,
     *   as are Lasso/Polygonal Lasso - each is written individually.
     */
    var SCHEMA = {
        marqueeRectTool:  { label: 'Rectangular Marquee', attrs: {
            feather:    { key: 'MrqF', type: 'u' } } },
        marqueeEllipTool: { label: 'Elliptical Marquee', attrs: {
            feather:    { key: 'MrqF', type: 'u' },
            antiAlias:  { key: 'MrqA', type: 'b' } } },
        lassoTool:        { label: 'Lasso', attrs: {
            feather:    { key: 'DrwR', type: 'u' },
            antiAlias:  { key: 'DrwA', type: 'b' } } },
        polySelTool:      { label: 'Polygonal Lasso', attrs: {
            feather:    { key: 'DrwR', type: 'u' },
            antiAlias:  { key: 'DrwA', type: 'b' } } },
        eraserTool:       { label: 'Eraser', attrs: {
            eraserMode: { key: 'ErsB', type: 'i' } } },
        magicWandTool:    { label: 'Magic Wand', attrs: {
            tolerance:  { key: 'WndT', type: 'i' },
            antiAlias:  { key: 'WndA', type: 'b' } } },
        bucketTool:       { label: 'Paint Bucket', attrs: {
            tolerance:  { key: 'BckT', type: 'i' },
            antiAlias:  { key: 'BckA', type: 'b' } } }
    };

    var TOOL_ORDER = ['marqueeRectTool', 'marqueeEllipTool', 'lassoTool',
                      'polySelTool', 'eraserTool', 'magicWandTool', 'bucketTool'];

    function defaults() {
        return {
            version: CONFIG_VERSION,
            modes: {
                pixel: {
                    marqueeRectTool:  { feather: 0 },
                    marqueeEllipTool: { feather: 0, antiAlias: false },
                    lassoTool:        { feather: 0, antiAlias: false },
                    polySelTool:      { feather: 0, antiAlias: false },
                    eraserTool:       { eraserMode: 2 },
                    magicWandTool:    { tolerance: 0, antiAlias: false },
                    bucketTool:       { tolerance: 0, antiAlias: false }
                },
                paint: {
                    marqueeRectTool:  { feather: 0.5 },
                    marqueeEllipTool: { feather: 0.5, antiAlias: true },
                    lassoTool:        { feather: 0.5, antiAlias: true },
                    polySelTool:      { feather: 0.5, antiAlias: true },
                    eraserTool:       { eraserMode: 1 },
                    magicWandTool:    { tolerance: 10, antiAlias: true },
                    bucketTool:       { tolerance: 10, antiAlias: true }
                }
            }
        };
    }

    /* ---- tiny JSON helpers (ExtendScript has no native JSON) ------------ */

    function jsonEncode(v) {
        var t = typeof v;
        if (v === null || t === 'undefined') { return 'null'; }
        if (t === 'boolean' || t === 'number') { return String(v); }
        if (t === 'string') {
            return '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
                          .replace(/[\r]/g, '\\r').replace(/[\n]/g, '\\n') + '"';
        }
        var parts = [], i;
        if (v instanceof Array) {
            for (i = 0; i < v.length; i++) { parts.push(jsonEncode(v[i])); }
            return '[' + parts.join(',') + ']';
        }
        for (var k in v) {
            if (v.hasOwnProperty(k)) {
                parts.push(jsonEncode(String(k)) + ':' + jsonEncode(v[k]));
            }
        }
        return '{' + parts.join(',') + '}';
    }

    function jsonDecode(str) {
        // Only ever fed our own settings file / the panel's JSON.stringify output.
        // Reject anything with executable syntax before evaluating it.
        if (!str || /[;()]|\bfunction\b|\bnew\b/.test(str)) {
            throw new Error('Malformed settings data');
        }
        return eval('(' + str + ')');
    }

    /* ---- paths --------------------------------------------------------- */

    var LEGACY_FOLDER = 'PixelArtMode';   // name used before the rename to Pixel Switch

    function dataFolder() {
        var dir = new Folder(Folder.userData + '/PixelSwitch');
        if (!dir.exists) {
            dir.create();
            // Carry over settings saved under the old name, once.
            var old = new Folder(Folder.userData + '/' + LEGACY_FOLDER);
            if (old.exists) {
                var names = ['settings.json', 'mode.txt'];
                for (var i = 0; i < names.length; i++) {
                    var src = new File(old.fsName + '/' + names[i]);
                    if (src.exists) { src.copy(dir.fsName + '/' + names[i]); }
                }
            }
        }
        return dir;
    }

    function readFile(f) {
        if (!f.exists) { return null; }
        f.encoding = 'UTF-8';
        f.open('r');
        var raw = f.read();
        f.close();
        return raw;
    }

    function writeFile(f, text) {
        f.encoding = 'UTF-8';
        f.open('w');
        f.write(text);
        f.close();
    }

    /* ---- config -------------------------------------------------------- */

    function configFile() { return new File(dataFolder().fsName + '/settings.json'); }

    /** Fill any missing tool/attribute from the defaults so a partial or
     *  older settings file can never produce an undefined write. */
    function merge(cfg) {
        var base = defaults();
        if (!cfg || typeof cfg !== 'object') { return base; }

        if (!cfg.modes) { return base; }

        var modeName, tool, attr;
        for (modeName in base.modes) {
            if (!base.modes.hasOwnProperty(modeName)) { continue; }
            var src = cfg.modes[modeName];
            if (!src) { continue; }
            for (tool in base.modes[modeName]) {
                if (!base.modes[modeName].hasOwnProperty(tool)) { continue; }
                if (!src[tool]) { continue; }
                for (attr in base.modes[modeName][tool]) {
                    if (!base.modes[modeName][tool].hasOwnProperty(attr)) { continue; }
                    var v = src[tool][attr];
                    if (v === undefined || v === null) { continue; }
                    var spec = SCHEMA[tool].attrs[attr];
                    if (spec.type === 'b') {
                        base.modes[modeName][tool][attr] = (v === true || v === 'true');
                    } else {
                        var n = parseFloat(v);
                        if (!isNaN(n)) {
                            base.modes[modeName][tool][attr] = (spec.type === 'i')
                                ? Math.round(n) : n;
                        }
                    }
                }
            }
        }
        return base;
    }

    function loadConfig() {
        try {
            var raw = readFile(configFile());
            return raw ? merge(jsonDecode(raw)) : defaults();
        } catch (e) {
            return defaults();   // corrupt file must never brick the toggle
        }
    }

    function saveConfig(cfg) {
        var clean = merge(cfg);
        writeFile(configFile(), jsonEncode(clean));
        return clean;
    }

    /* ---- applying ------------------------------------------------------ */

    /** Write options onto a tool WITHOUT selecting it. Targeting the tool by
     *  class is what makes a one-click, seven-tool switch possible. */
    function applyTool(toolName, values) {
        var attrs = SCHEMA[toolName].attrs;
        var to = new ActionDescriptor();
        var wrote = false;

        for (var attr in values) {
            if (!values.hasOwnProperty(attr) || !attrs[attr]) { continue; }
            var spec = attrs[attr];
            var key = c2t(spec.key);
            var val = values[attr];
            if (spec.type === 'u')      { to.putUnitDouble(key, s2t('pixelsUnit'), val); }
            else if (spec.type === 'b') { to.putBoolean(key, val); }
            else                        { to.putInteger(key, val); }
            wrote = true;
        }
        if (!wrote) { return; }

        var ref = new ActionReference();
        ref.putClass(s2t(toolName));

        var cmd = new ActionDescriptor();
        cmd.putReference(s2t('target'), ref);
        cmd.putObject(s2t('to'), s2t('target'), to);

        executeAction(s2t('set'), cmd, DialogModes.NO);
    }

    /* ---- persisted mode ------------------------------------------------ */

    function stateFile() { return new File(dataFolder().fsName + '/mode.txt'); }

    function readMode() {
        var raw = readFile(stateFile());
        return (raw && raw.replace(/\s/g, '') === 'pixel') ? 'pixel' : 'paint';
    }

    function writeMode(mode) { writeFile(stateFile(), mode); }

    /** The options bar does not repaint when the ACTIVE tool is rewritten from a
     *  script - the value is stored, but the visible field keeps the old number.
     *  Reselecting the tool forces a redraw. */
    function refreshOptionsBar(toolName) {
        if (!SCHEMA[toolName]) { return; }
        try {
            app.currentTool = 'moveTool';
            app.currentTool = toolName;
        } catch (e) { /* non-fatal: values are already stored */ }
    }

    /* ---- public -------------------------------------------------------- */

    function setMode(mode) {
        var cfg = loadConfig();
        var tools = cfg.modes[mode];
        if (!tools) { throw new Error('Unknown mode: ' + mode); }

        var active = app.currentTool;
        for (var i = 0; i < TOOL_ORDER.length; i++) {
            var t = TOOL_ORDER[i];
            if (tools[t]) { applyTool(t, tools[t]); }
        }
        writeMode(mode);
        refreshOptionsBar(active);
        return mode;
    }

    function toggle() {
        return setMode(readMode() === 'pixel' ? 'paint' : 'pixel');
    }

    return {
        setMode: setMode,
        toggle: toggle,
        getMode: readMode,
        getConfig: loadConfig,
        saveConfig: saveConfig,
        resetConfig: function () { return saveConfig(defaults()); },
        defaults: defaults,
        schema: SCHEMA,
        toolOrder: TOOL_ORDER,
        encode: jsonEncode,
        decode: jsonDecode
    };
})();

/* Thin wrappers for the panel. evalScript can only pass and receive strings,
 * so everything crosses as JSON and errors come back as text, not a modal. */

function pxsToggle() {
    try { return PXS.toggle(); } catch (e) { return 'ERROR: ' + e.message; }
}

function pxsSetMode(mode) {
    try { return PXS.setMode(mode); } catch (e) { return 'ERROR: ' + e.message; }
}

function pxsGetMode() {
    try { return PXS.getMode(); } catch (e) { return 'ERROR: ' + e.message; }
}

/** Everything the settings window needs, in one round trip. */
function pxsGetConfig() {
    try {
        var labels = {}, order = PXS.toolOrder;
        for (var i = 0; i < order.length; i++) {
            labels[order[i]] = {
                label: PXS.schema[order[i]].label,
                attrs: (function (a) {
                    var out = {};
                    for (var k in a) { if (a.hasOwnProperty(k)) { out[k] = a[k].type; } }
                    return out;
                })(PXS.schema[order[i]].attrs)
            };
        }
        return PXS.encode({
            ok: true,
            config: PXS.getConfig(),
            toolOrder: order,
            tools: labels,
            currentMode: PXS.getMode()
        });
    } catch (e) {
        return PXS.encode({ ok: false, error: e.message });
    }
}

/** Save, then re-apply the current mode so edits take effect immediately. */
function pxsSetConfig(json) {
    try {
        PXS.saveConfig(PXS.decode(json));
        PXS.setMode(PXS.getMode());
        return 'ok';
    } catch (e) {
        return 'ERROR: ' + e.message;
    }
}

function pxsResetConfig() {
    try {
        PXS.resetConfig();
        PXS.setMode(PXS.getMode());
        return 'ok';
    } catch (e) {
        return 'ERROR: ' + e.message;
    }
}
