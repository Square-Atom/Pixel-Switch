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
