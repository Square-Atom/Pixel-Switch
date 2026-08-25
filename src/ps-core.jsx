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

    var CONFIG_VERSION = 2;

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

    /* Free Transform interpolation - deliberately NOT in SCHEMA.
     *
     * It is not a tool option: there is no tool class to target, and the Move
     * tool (active during a transform) exposes only auto-select and bounding
     * box. It is also NOT Edit > Preferences > General > Image Interpolation -
     * verified on CC 2019 with the preference reading bicubicAutomatic while
     * the options bar dropdown read Nearest Neighbor at the same moment.
     *
     * Nothing exposes it for reading. The whole application descriptor recursed
     * four levels deep contains exactly two interpolation keys and both are the
     * General preference. It also cannot be read during a transform, because
     * Photoshop refuses scripting while one is live.
     *
     * The only way in is to RUN a transform carrying an explicit 'Intr' key -
     * the dropdown then keeps that value for later interactive transforms.
     * See applyInterpolation().
     *
     * WARNING: an unknown method name is accepted SILENTLY. executeAction does
     * not throw the way a bad tool charID does - 'notARealMethod' returned
     * cleanly. Nothing in this file or in verify.jsx can check these names; the
     * two in use were confirmed by reading the options bar by hand.
     */
    var INTERP_METHODS = [
        ['nearestNeighbor',  'Nearest Neighbor'],
        ['bilinear',         'Bilinear'],
        ['bicubic',          'Bicubic'],
        ['bicubicSmoother',  'Bicubic Smoother'],
        ['bicubicSharper',   'Bicubic Sharper'],
        ['bicubicAutomatic', 'Bicubic Automatic']
    ];

    function isInterpMethod(name) {
        for (var i = 0; i < INTERP_METHODS.length; i++) {
            if (INTERP_METHODS[i][0] === name) { return true; }
        }
        return false;
    }

    function defaults() {
        return {
            version: CONFIG_VERSION,
            /* Off-by-tool setting, so it sits beside modes rather than inside
             * one - keeping cfg.modes purely tool data for merge() and for the
             * generated settings form. */
            freeTransform: {
                enabled: true,
                pixel: 'nearestNeighbor',
                paint: 'bicubicAutomatic'
            },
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

        var ft = cfg.freeTransform;
        if (ft && typeof ft === 'object') {
            if (ft.enabled !== undefined && ft.enabled !== null) {
                base.freeTransform.enabled = (ft.enabled === true || ft.enabled === 'true');
            }
            // An unrecognised method is dropped rather than written: Photoshop
            // accepts a bogus one without complaint, so a typo would silently
            // leave the dropdown wrong with nothing to show for it.
            if (isInterpMethod(ft.pixel)) { base.freeTransform.pixel = ft.pixel; }
            if (isInterpMethod(ft.paint)) { base.freeTransform.paint = ft.paint; }
        }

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

    /* Tools whose options must be written back WHOLE rather than as a patch.
     *
     * The eraser is backed by the brush engine, and ANY set on its tool class
     * makes Photoshop re-apply the current brush preset's dynamics. Verified on
     * CC 2019: with Scattering switched off, writing an entirely unrelated
     * boolean (noise) switched it back on, and with Scattering on, a custom
     * scatter jitter of 7 reverted to the preset's 30. It is not specific to
     * ErsB - any write does it.
     *
     * Handing back the complete current descriptor with only our key changed
     * leaves everything else exactly as the user set it. Reading a tool's
     * options requires SELECTING it, which is why this is limited to the one
     * tool that needs it instead of being done for all seven.
     */
    var PRESERVE_WHOLE = { eraserTool: true };

    /** Shallow-copy every key of src into dst, preserving types. Nested objects
     *  are carried across by reference, which is enough: Photoshop only rebuilds
     *  what is absent, and a partial nested descriptor is rejected outright. */
    function copyInto(src, dst) {
        for (var i = 0; i < src.count; i++) {
            var k = src.getKey(i);
            var t = String(src.getType(k)).replace('DescValueType.', '');
            try {
                if (t === 'BOOLEANTYPE')         { dst.putBoolean(k, src.getBoolean(k)); }
                else if (t === 'INTEGERTYPE')    { dst.putInteger(k, src.getInteger(k)); }
                else if (t === 'DOUBLETYPE')     { dst.putDouble(k, src.getDouble(k)); }
                else if (t === 'STRINGTYPE')     { dst.putString(k, src.getString(k)); }
                else if (t === 'UNITDOUBLE')     { dst.putUnitDouble(k, src.getUnitDoubleType(k),
                                                                     src.getUnitDoubleValue(k)); }
                else if (t === 'ENUMERATEDTYPE') { dst.putEnumerated(k, src.getEnumerationType(k),
                                                                     src.getEnumerationValue(k)); }
                else if (t === 'OBJECTTYPE')     { dst.putObject(k, src.getObjectType(k),
                                                                 src.getObjectValue(k)); }
                else if (t === 'LISTTYPE')       { dst.putList(k, src.getList(k)); }
            } catch (e) {
                // A key that cannot be carried across is better skipped than fatal.
            }
        }
        return dst;
    }

    /** Read a tool's live options. Requires selecting the tool - an unselected
     *  one answers "The command Get is not currently available." */
    function readToolOptions(toolName) {
        app.currentTool = toolName;
        var r = new ActionReference();
        r.putProperty(s2t('property'), s2t('tool'));
        r.putEnumerated(s2t('application'), s2t('ordinal'), s2t('targetEnum'));
        return executeActionGet(r).getObjectValue(s2t('currentToolOptions'));
    }

    /** Write options onto a tool. Targeting the tool by class is what makes a
     *  one-click, seven-tool switch possible - no tool has to be selected,
     *  except for the ones in PRESERVE_WHOLE, which must be read first. */
    function applyTool(toolName, values) {
        var attrs = SCHEMA[toolName].attrs;
        var to = new ActionDescriptor();
        var wrote = false;
        var attr;

        // Nothing to do? Then do not read, and do not disturb the current tool.
        var hasWork = false;
        for (attr in values) {
            if (values.hasOwnProperty(attr) && attrs[attr]) { hasWork = true; break; }
        }
        if (!hasWork) { return; }

        // Carry the tool's existing options across FIRST, so the writes below
        // overwrite them and nothing is left for Photoshop to rebuild.
        if (PRESERVE_WHOLE[toolName]) {
            try { copyInto(readToolOptions(toolName), to); }
            catch (e) { /* fall back to a plain partial write */ }
        }

        for (attr in values) {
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

    /** Set the Free Transform options bar interpolation.
     *
     * There is no property to write (see INTERP_METHODS above), so this runs a
     * real transform and lets the dropdown keep the value. The transform is a
     * no-op - 100%, no offset - on a scratch 8x8 document created and closed
     * here, so the user's documents and history are never touched. Doing it on
     * their active layer instead would push a "Free Transform" entry onto their
     * undo stack and mark the file dirty.
     *
     * Costs ~200 ms and briefly flashes a document window, which is why the
     * feature is a setting rather than unconditional.
     *
     * Returns true/false and never throws: a mode switch must still succeed if
     * this cannot run (no permission to create a document, Photoshop busy, an
     * open modal dialog).
     */
    function applyInterpolation(method) {
        if (!isInterpMethod(method)) { return false; }

        var doc = null, ok = false, prevDoc = null;
        var prevDialogs = app.displayDialogs;
        var prevUnits = app.preferences.rulerUnits;

        try { prevDoc = app.documents.length ? app.activeDocument : null; } catch (e) {}

        try {
            app.displayDialogs = DialogModes.NO;
            app.preferences.rulerUnits = Units.PIXELS;

            doc = app.documents.add(8, 8, 72, 'pxs-interpolation',
                                    NewDocumentMode.RGB, DocumentFill.WHITE);

            // A transform needs pixels to act on, so the layer cannot be empty.
            doc.artLayers.add();
            doc.selection.selectAll();
            var ink = new SolidColor();
            ink.rgb.red = 0; ink.rgb.green = 0; ink.rgb.blue = 0;
            doc.selection.fill(ink);
            doc.selection.deselect();

            var cmd = new ActionDescriptor();
            var ref = new ActionReference();
            ref.putEnumerated(c2t('Lyr '), c2t('Ordn'), c2t('Trgt'));
            cmd.putReference(c2t('null'), ref);
            cmd.putEnumerated(c2t('FTcs'), c2t('QCSt'), c2t('Qcsa'));

            var offset = new ActionDescriptor();
            offset.putUnitDouble(c2t('Hrzn'), c2t('#Pxl'), 0);
            offset.putUnitDouble(c2t('Vrtc'), c2t('#Pxl'), 0);
            cmd.putObject(c2t('Ofst'), c2t('Ofst'), offset);

            cmd.putUnitDouble(c2t('Wdth'), c2t('#Prc'), 100);
            cmd.putUnitDouble(c2t('Hght'), c2t('#Prc'), 100);
            cmd.putEnumerated(c2t('Intr'), c2t('Intp'), s2t(method));

            executeAction(c2t('Trnf'), cmd, DialogModes.NO);
            ok = true;
        } catch (e) {
            ok = false;
        }

        // Clean up in the order that leaves the least mess if a step fails.
        try { if (doc) { doc.close(SaveOptions.DONOTSAVECHANGES); } } catch (e) {}
        try { if (prevDoc) { app.activeDocument = prevDoc; } } catch (e) {}
        try { app.preferences.rulerUnits = prevUnits; } catch (e) {}
        try { app.displayDialogs = prevDialogs; } catch (e) {}

        return ok;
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
        // Before refreshOptionsBar: the transform can leave a different tool
        // selected, and the refresh below puts the user's tool back.
        if (cfg.freeTransform && cfg.freeTransform.enabled) {
            applyInterpolation(cfg.freeTransform[mode]);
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
        interpMethods: INTERP_METHODS,
        applyInterpolation: applyInterpolation,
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
            interpMethods: PXS.interpMethods,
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
