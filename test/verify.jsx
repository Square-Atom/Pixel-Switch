/**
 * Pixel Switch - regression test.
 *
 * Run against a live Photoshop. Paths resolve relative to this file, so the
 * project folder can be renamed or moved freely.
 *
 * How to run (Photoshop may be open or closed; it will be launched if needed):
 *
 *   $ps = New-Object -ComObject Photoshop.Application
 *   $ps.DoJavaScript("`$.evalFile(File('P:/path/to/project/test/verify.jsx'))")
 *
 * It returns "DONE: N passed, M failed" and writes test/verify-out.txt.
 * It resets settings to defaults and leaves Photoshop in Pixel Art mode.
 */
#target photoshop

var HERE = new File($.fileName).parent;
var PROJECT = HERE.parent;
$.evalFile(new File(PROJECT.fsName + '/src/ps-core.jsx'));

var s2t = stringIDToTypeID, c2t = charIDToTypeID;
var log = [], pass = 0, fail = 0;

function opts(tool){
    app.currentTool = tool;
    var r = new ActionReference();
    r.putProperty(s2t('property'), s2t('tool'));
    r.putEnumerated(s2t('application'), s2t('ordinal'), s2t('targetEnum'));
    return executeActionGet(r).getObjectValue(s2t('currentToolOptions'));
}
function u(t,k){ return opts(t).getUnitDoubleValue(c2t(k)); }
function b(t,k){ return opts(t).getBoolean(c2t(k)); }
function i(t,k){ return opts(t).getInteger(c2t(k)); }

function check(name, actual, expected){
    var ok = (actual === expected);
    if (ok) { pass++; } else { fail++; }
    log.push((ok ? '  PASS  ' : '  FAIL  ') + name + ': expected ' + expected + ', got ' + actual);
}

// ---- defaults match the spec ----
PXS.resetConfig();

PXS.setMode('pixel');
log.push('=== PIXEL ART (defaults) ===');
check('RectMarquee feather',    u('marqueeRectTool','MrqF'), 0);
check('EllipMarquee feather',   u('marqueeEllipTool','MrqF'), 0);
check('EllipMarquee anti-alias',b('marqueeEllipTool','MrqA'), false);
check('Lasso feather',          u('lassoTool','DrwR'), 0);
check('Lasso anti-alias',       b('lassoTool','DrwA'), false);
check('PolyLasso feather',      u('polySelTool','DrwR'), 0);
check('PolyLasso anti-alias',   b('polySelTool','DrwA'), false);
check('Eraser mode (Pencil)',   i('eraserTool','ErsB'), 2);
check('Wand tolerance',         i('magicWandTool','WndT'), 0);
check('Wand anti-alias',        b('magicWandTool','WndA'), false);
check('Bucket tolerance',       i('bucketTool','BckT'), 0);
check('Bucket anti-alias',      b('bucketTool','BckA'), false);
log.push('');

PXS.setMode('paint');
log.push('=== DIGITAL PAINTING (defaults) ===');
check('RectMarquee feather',    u('marqueeRectTool','MrqF'), 0.5);
check('EllipMarquee feather',   u('marqueeEllipTool','MrqF'), 0.5);
check('EllipMarquee anti-alias',b('marqueeEllipTool','MrqA'), true);
check('Lasso feather',          u('lassoTool','DrwR'), 0.5);
check('Lasso anti-alias',       b('lassoTool','DrwA'), true);
check('PolyLasso feather',      u('polySelTool','DrwR'), 0.5);
check('PolyLasso anti-alias',   b('polySelTool','DrwA'), true);
check('Eraser mode (Brush)',    i('eraserTool','ErsB'), 1);
check('Wand tolerance',         i('magicWandTool','WndT'), 10);
check('Wand anti-alias',        b('magicWandTool','WndA'), true);
check('Bucket tolerance',       i('bucketTool','BckT'), 10);
check('Bucket anti-alias',      b('bucketTool','BckA'), true);
log.push('');

// ---- the round trip the settings window performs ----
log.push('=== SETTINGS ROUND TRIP ===');
var parsed = PXS.decode(pxsGetConfig());
check('pxsGetConfig ok', parsed.ok, true);
check('reports 7 tools', parsed.toolOrder.length, 7);
check('exposes a label', parsed.tools.bucketTool.label, 'Paint Bucket');
check('exposes attr type', parsed.tools.magicWandTool.attrs.tolerance, 'i');

var cfg = parsed.config;
cfg.modes.paint.magicWandTool.tolerance = 42;
cfg.modes.paint.marqueeRectTool.feather = 2.5;
cfg.modes.paint.bucketTool.antiAlias = false;
cfg.modes.paint.eraserTool.eraserMode = 3;

check('pxsSetConfig returns ok', pxsSetConfig(PXS.encode(cfg)), 'ok');

PXS.setMode('paint');
check('edited wand tolerance',    i('magicWandTool','WndT'), 42);
check('edited rect feather',      u('marqueeRectTool','MrqF'), 2.5);
check('edited bucket anti-alias', b('bucketTool','BckA'), false);
check('edited eraser -> Block',   i('eraserTool','ErsB'), 3);

// the hotkey feature was removed - make sure it stays removed
check('no hotkey field',        PXS.getConfig().hotkey, undefined);
check('no scriptStatus export', typeof PXS.scriptStatus, 'undefined');
check('no script in payload',   PXS.decode(pxsGetConfig()).script, undefined);

// editing one mode must not touch the other
PXS.setMode('pixel');
check('pixel wand still 0', i('magicWandTool','WndT'), 0);
log.push('');

// ---- the eraser's brush settings must survive a switch ----
//
// Any set on the eraser tool class makes Photoshop re-apply the current brush
// preset's dynamics, so writing ErsB used to switch Scattering back on and
// reset a custom scatter jitter. applyTool now hands the whole descriptor back.
log.push('=== ERASER BRUSH STATE PRESERVED ===');

function eraserDesc() {
    app.currentTool = 'eraserTool';
    var r = new ActionReference();
    r.putProperty(s2t('property'), s2t('tool'));
    r.putEnumerated(s2t('application'), s2t('ordinal'), s2t('targetEnum'));
    return executeActionGet(r).getObjectValue(s2t('currentToolOptions'));
}
function getScatter() {
    try { return eraserDesc().getBoolean(s2t('useScatter')); } catch (e) { return '(absent)'; }
}
function setScatter(on) {
    var to = new ActionDescriptor();
    to.putBoolean(s2t('useScatter'), on);
    var ref = new ActionReference();
    ref.putClass(s2t('eraserTool'));
    var cmd = new ActionDescriptor();
    cmd.putReference(s2t('target'), ref);
    cmd.putObject(s2t('to'), s2t('target'), to);
    executeAction(s2t('set'), cmd, DialogModes.NO);
}

PXS.resetConfig();          // Pencil <-> Brush, the pair people actually switch between

var scatterWasOn = getScatter();

setScatter(false);
check('scattering off before switch', getScatter(), false);
PXS.setMode('paint');
check('still off after setMode(paint)', getScatter(), false);
PXS.setMode('pixel');
check('still off after setMode(pixel)', getScatter(), false);

setScatter(true);
check('scattering on before switch', getScatter(), true);
PXS.setMode('paint');
check('still on after setMode(paint)', getScatter(), true);
PXS.setMode('pixel');
check('still on after setMode(pixel)', getScatter(), true);

// the mode itself must still be applied while all that is preserved
check('eraser mode still applied', i('eraserTool', 'ErsB'), 2);

// Block is the documented exception: Photoshop itself drops every brush option
// when the eraser is in Block mode, so there is nothing left to carry across.
// Asserted here so the behaviour is on the record rather than a surprise.
var blockCfg = PXS.getConfig();
blockCfg.modes.paint.eraserTool.eraserMode = 3;
PXS.saveConfig(blockCfg);
PXS.setMode('paint');
check('Block mode has no brush options', getScatter(), '(absent)');
PXS.resetConfig();
PXS.setMode('pixel');

setScatter(scatterWasOn === true);   // leave it as it was found
log.push('restored scattering to ' + scatterWasOn);
log.push('');

// ---- free transform interpolation ----
//
// The one thing that CANNOT be asserted here is whether the options bar
// dropdown actually changed. Photoshop exposes no way to read it, and it
// accepts an unknown method name without error, so a wrong name would pass
// every check below in silence. Confirm that part by eye after touching it.
log.push('=== FREE TRANSFORM INTERPOLATION ===');
PXS.resetConfig();

var d0 = PXS.defaults();
check('default: enabled',        d0.freeTransform.enabled, true);
check('default: pixel method',   d0.freeTransform.pixel, 'nearestNeighbor');
check('default: paint method',   d0.freeTransform.paint, 'bicubicAutomatic');

var payload = PXS.decode(pxsGetConfig());
check('reports method list',     payload.interpMethods.length, 6);
check('list is [id, label]',     payload.interpMethods[0][0], 'nearestNeighbor');

// A bogus method must be dropped rather than stored. Photoshop takes one
// without complaint, so this is the only line of defence against a typo.
check('bogus method accepted as json',
      pxsSetConfig('{"freeTransform":{"pixel":"notARealMethod"}}'), 'ok');
check('bogus fell back to default', PXS.getConfig().freeTransform.pixel, 'nearestNeighbor');
check('bogus refused by applier',   PXS.applyInterpolation('notARealMethod'), false);

check('valid method accepted',
      pxsSetConfig('{"freeTransform":{"pixel":"bicubic"}}'), 'ok');
check('valid method stored',        PXS.getConfig().freeTransform.pixel, 'bicubic');

check('can be turned off',
      pxsSetConfig('{"freeTransform":{"enabled":false}}'), 'ok');
check('off is stored',              PXS.getConfig().freeTransform.enabled, false);

// The scratch document must never survive a switch.
PXS.resetConfig();                     // back to enabled
var docsBefore = app.documents.length;
PXS.setMode('pixel');
check('no scratch doc left open',   app.documents.length, docsBefore);
PXS.setMode('paint');
check('still no stray documents',   app.documents.length, docsBefore);

pxsSetConfig('{"freeTransform":{"enabled":false}}');
PXS.setMode('pixel');
check('disabled touches no docs',   app.documents.length, docsBefore);
log.push('');

// ---- robustness ----
log.push('=== ROBUSTNESS ===');
check('bad JSON rejected',     pxsSetConfig('alert("x")').substr(0,5), 'ERROR');
check('unknown mode rejected', pxsSetMode('nope').substr(0,5), 'ERROR');
check('partial config accepted',
      pxsSetConfig('{"modes":{"paint":{"bucketTool":{"tolerance":7}}}}'), 'ok');
PXS.setMode('paint');
check('partial: bucket set',            i('bucketTool','BckT'), 7);
check('partial: wand back to default',  i('magicWandTool','WndT'), 10);
log.push('');

// ---- leave things tidy ----
PXS.resetConfig();
PXS.setMode('pixel');
log.push('restored defaults, mode = ' + PXS.getMode());
log.push('');
log.push('RESULT: ' + pass + ' passed, ' + fail + ' failed');

var out = new File(HERE.fsName + '/verify-out.txt');
out.encoding = 'UTF-8';
out.open('w');
out.write(log.join('\n'));
out.close();

'DONE: ' + pass + ' passed, ' + fail + ' failed';
