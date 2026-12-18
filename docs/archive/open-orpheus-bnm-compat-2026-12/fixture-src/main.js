(function () {
  var R = window.__BNM_POC_RESULTS__ = window.__BNM_POC_RESULTS__ || { steps: [] };
  R.fixtureTopLevel = true;
  R.fixtureSeesGlobalBetterncm = !!(window.betterncm && window.betterncm.ncm);
  R.fixtureSeesLoadedPlugins = !!(window.loadedPlugins && typeof window.loadedPlugins === 'object');

  plugin.onLoad(async function (self) {
    R.onLoadCalled = true;
    R.onLoadThisIsPlugin = this === plugin;
    R.onLoadArgIsPlugin = self === plugin;
    R.slugFromPlugin = plugin.slug;
    try { R.requireSameBetterncm = require('betterncm') === betterncm; } catch (e) { R.requireError = String(e); }
    try {
      var raw = await betterncm.ncm.callRaw('os.querySystemFonts');
      R.callRaw = { isArray: Array.isArray(raw), len: raw.length, status: raw[0], payloadIsArray: Array.isArray(raw[1]), fontCount: Array.isArray(raw[1]) ? raw[1].length : -1 };
      var r = await betterncm.ncm.call('os.querySystemFonts');
      R.call = { isArray: Array.isArray(r), len: r.length, status: r[0], payloadIsArray: Array.isArray(r[1]), fontCount: Array.isArray(r[1]) ? r[1].length : -1 };
      R.ncmCallOk = true;
    } catch (e) { R.ncmCallError = String(e && e.stack || e); }
    try {
      R.configDefault = plugin.getConfig('probe', 'missing');
      plugin.setConfig('probe', 'ok');
      R.configAfter = plugin.getConfig('probe', null);
    } catch (e) { R.configError = String(e && e.stack || e); }
  });

  plugin.onConfig(function () {
    R.onConfigCalled = true;
    var root = document.createElement('div');
    root.id = 'bnm-compat-poc-config';
    var title = document.createElement('span');
    title.textContent = 'BetterNCM compat PoC';
    var button = document.createElement('button');
    button.id = 'bnm-compat-poc-button';
    button.textContent = 'Run test';
    button.addEventListener('click', async function () {
      R.configButtonClicked = true;
      try {
        var r = await betterncm.ncm.call('os.querySystemFonts');
        R.configButtonFontCount = Array.isArray(r) ? (Array.isArray(r[1]) ? r[1].length : r.length) : -1;
      } catch (e) { R.configButtonError = String(e && e.stack || e); }
    });
    root.appendChild(title);
    root.appendChild(button);
    return root;
  });
})();
