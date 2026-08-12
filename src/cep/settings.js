/* Pixel Switch - settings window.
 * Builds the form from the schema the host reports, so adding a tool or an
 * attribute in ps-core.jsx surfaces here with no changes to this file. */

(function () {
    'use strict';

    var COLUMNS = ['feather', 'tolerance', 'eraserMode'];   // + antiAlias, always last
    var ERASER_MODES = [[1, 'Brush'], [2, 'Pencil'], [3, 'Block']];

    var rows = document.getElementById('rows');
    var status = document.getElementById('status');
    var tabPixel = document.getElementById('tabPixel');
    var tabPaint = document.getElementById('tabPaint');
    var ftEnabled = document.getElementById('ftEnabled');
    var ftMethod = document.getElementById('ftMethod');
    var ftLabel = document.getElementById('ftLabel');
    var ftRow = document.getElementById('ftRow');

    var state = null;      // full payload from the host
    var mode = 'paint';    // the mode being edited
    var dirty = false;

    function evalScript(script) {
        return new Promise(function (resolve) {
            window.__adobe_cep__.evalScript(script, resolve);
        });
    }

    function say(msg, cls) {
        status.textContent = msg || '';
        status.className = cls || '';
    }

    function markDirty() {
        dirty = true;
        say('Unsaved changes', 'warn');
    }

    /* ---- form ---------------------------------------------------------- */

    function cell(tool, attr, type, value) {
        var td = document.createElement('td');

        if (type === undefined) {
            td.innerHTML = '<span class="dash">—</span>';
            return td;
        }

        var input;
        if (attr === 'eraserMode') {
            input = document.createElement('select');
            ERASER_MODES.forEach(function (m) {
                var o = document.createElement('option');
                o.value = m[0];
                o.textContent = m[1];
                input.appendChild(o);
            });
            input.value = String(value);
        } else if (type === 'b') {
            input = document.createElement('input');
            input.type = 'checkbox';
            input.checked = !!value;
        } else {
            input = document.createElement('input');
            input.type = 'number';
            input.min = '0';
            if (type === 'i') { input.step = '1'; input.max = '255'; }
            else { input.step = '0.1'; }
            input.value = value;
        }

        input.addEventListener('change', function () {
            var v;
            if (attr === 'eraserMode')   { v = parseInt(input.value, 10); }
            else if (type === 'b')       { v = input.checked; }
            else {
                v = parseFloat(input.value);
                if (isNaN(v) || v < 0) { v = 0; }
                if (type === 'i') { v = Math.min(255, Math.round(v)); }
                input.value = v;
            }
            state.config.modes[mode][tool][attr] = v;
            markDirty();
        });

        td.appendChild(input);
        return td;
    }

    function build() {
        rows.innerHTML = '';
        state.toolOrder.forEach(function (tool) {
            var meta = state.tools[tool];
            var vals = state.config.modes[mode][tool] || {};
            var tr = document.createElement('tr');

            var name = document.createElement('td');
            name.className = 'toolname';
            name.textContent = meta.label;
            tr.appendChild(name);

            COLUMNS.forEach(function (attr) {
                tr.appendChild(cell(tool, attr, meta.attrs[attr], vals[attr]));
            });
            tr.appendChild(cell(tool, 'antiAlias', meta.attrs.antiAlias, vals.antiAlias));

            rows.appendChild(tr);
        });

        buildFreeTransform();

        tabPixel.classList.toggle('on', mode === 'pixel');
        tabPaint.classList.toggle('on', mode === 'paint');
    }

    /* Free Transform interpolation is not a tool option, so it is not part of
     * the generated table - it gets its own row, and follows the same mode tab. */
    function buildFreeTransform() {
        var ft = state.config.freeTransform || {};

        if (!ftMethod.options.length) {
            (state.interpMethods || []).forEach(function (m) {
                var o = document.createElement('option');
                o.value = m[0];
                o.textContent = m[1];
                ftMethod.appendChild(o);
            });
        }

        ftEnabled.checked = !!ft.enabled;
        ftMethod.value = ft[mode] || '';
        ftLabel.textContent = (mode === 'pixel') ? 'Pixel Art' : 'Digital Painting';
        ftMethod.disabled = !ft.enabled;
        ftRow.classList.toggle('off', !ft.enabled);
    }

    /* ---- load / save --------------------------------------------------- */

    function load() {
        return evalScript('pxsGetConfig()').then(function (raw) {
            var data;
            try { data = JSON.parse(raw); }
            catch (e) { say('Could not read settings: ' + raw, 'warn'); return; }

            if (!data.ok) { say('Error: ' + data.error, 'warn'); return; }

            state = data;
            mode = 'paint';
            build();
            dirty = false;
            say('');
        });
    }

    document.getElementById('save').addEventListener('click', function () {
        var payload = JSON.stringify(state.config);
        evalScript('pxsSetConfig(' + JSON.stringify(payload) + ')').then(function (res) {
            if (res === 'ok') {
                dirty = false;
                say('Saved and applied', 'good');
            } else {
                say(String(res), 'warn');
            }
        });
    });

    document.getElementById('reset').addEventListener('click', function () {
        evalScript('pxsResetConfig()').then(function (res) {
            if (res !== 'ok') { say(String(res), 'warn'); return; }
            load().then(function () { say('Reset to defaults', 'good'); });
        });
    });

    ftEnabled.addEventListener('change', function () {
        state.config.freeTransform.enabled = ftEnabled.checked;
        ftMethod.disabled = !ftEnabled.checked;
        ftRow.classList.toggle('off', !ftEnabled.checked);
        markDirty();
    });

    ftMethod.addEventListener('change', function () {
        state.config.freeTransform[mode] = ftMethod.value;
        markDirty();
    });

    tabPixel.addEventListener('click', function () { mode = 'pixel'; build(); });
    tabPaint.addEventListener('click', function () { mode = 'paint'; build(); });

    /* A plain <a> would try to navigate the settings window itself, so hand the
     * URL to CEP's own opener. If that is unavailable the text is still
     * selectable, which is why failing quietly is acceptable. */
    Array.prototype.forEach.call(document.querySelectorAll('.ext'), function (el) {
        el.addEventListener('click', function () {
            try {
                window.cep.util.openURLInDefaultBrowser(el.getAttribute('data-url'));
            } catch (e) { /* the text can still be copied by hand */ }
        });
    });

    load();
})();
