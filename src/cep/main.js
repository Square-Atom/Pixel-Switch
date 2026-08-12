/* Pixel Switch - panel UI (the 40x40 switch + settings cog).
 * Talks to ps-core.jsx through evalScript, which marshals only strings. */

(function () {
    'use strict';

    var SETTINGS_EXTENSION = 'com.whiletrue.pixelswitch.settings';

    var btn = document.getElementById('toggle');
    var gear = document.getElementById('gear');
    var glyph = document.getElementById('glyph');

    var GLYPHS = {
        // Hard-edged square - what pixel mode produces.
        pixel: '<rect x="2" y="2" width="12" height="12" fill="#ffffff"/>',
        // Soft feathered dab - what painting mode produces.
        paint: '<defs><radialGradient id="soft">' +
               '<stop offset="30%" stop-color="#ffffff"/>' +
               '<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>' +
               '</radialGradient></defs>' +
               '<circle cx="8" cy="8" r="7.5" fill="url(#soft)"/>'
    };

    var LABELS = { pixel: 'Pixel Art', paint: 'Digital Painting' };

    function evalScript(script) {
        return new Promise(function (resolve) {
            window.__adobe_cep__.evalScript(script, resolve);
        });
    }

    function render(mode) {
        btn.disabled = false;
        btn.classList.remove('pixel', 'paint', 'err');

        if (mode !== 'pixel' && mode !== 'paint') {
            btn.classList.add('err');
            glyph.innerHTML = '';
            btn.title = 'Photoshop error: ' + String(mode).replace(/^ERROR:\s*/, '');
            return;
        }

        btn.classList.add(mode);
        glyph.innerHTML = GLYPHS[mode];
        btn.title = LABELS[mode] + ' — click to switch to ' +
                    LABELS[mode === 'pixel' ? 'paint' : 'pixel'];
    }

    btn.addEventListener('click', function () {
        btn.disabled = true;
        evalScript('pxsToggle()').then(render);
    });

    gear.addEventListener('click', function () {
        window.__adobe_cep__.requestOpenExtension(SETTINGS_EXTENSION, '');
    });

    // Settings can change values but never the current mode, so the panel only
    // needs to re-sync when it comes back into view (e.g. after a restart).
    function sync() { evalScript('pxsGetMode()').then(render); }

    window.addEventListener('focus', sync);
    sync();
})();
