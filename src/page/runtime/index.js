// 页面运行时入口：被 CDP 在 document-start 注入
import { installBetterncm, installNative } from './betterncm.js';
import { pollMount } from './ui.js';
import { showBootMask, setBootMaskLabel } from './boot-mask.js';

(function () {
  if (window.__EXTRANCM__ && window.__EXTRANCM__.mountedOnce) return;
  try { showBootMask(); } catch (e) {}
  try { if (window.__EXTRANCM_CONFIG__ && window.__EXTRANCM_CONFIG__.reloadText) setBootMaskLabel(window.__EXTRANCM_CONFIG__.reloadText); } catch (e) {}
  try {
    var bootCfg = window.__EXTRANCM_CONFIG__ || {};
    if (bootCfg.hostUrl && bootCfg.token) {
      fetch(bootCfg.hostUrl + '/api/runtime/reload-reason', { headers: { 'x-extrancm-token': bootCfg.token } })
        .then(function (r) { return r.json(); })
        .then(function (d) { if (d && d.text) setBootMaskLabel(d.text); })
        .catch(function () {});
    }
  } catch (e) {}
  try { installBetterncm(); installNative(); } catch (e) { try { console.warn('[ncm-ui] early api install failed', e); } catch (x) {} }
  try {
    var cfg = window.__EXTRANCM_CONFIG__ || {};
    var scripts = cfg.startupScripts || [];
    for (var i = 0; i < scripts.length; i++) {
      try {
        window.eval(scripts[i].code + '\n//# sourceURL=' + scripts[i].slug + '.startup.js');
      } catch (e) {
        try { console.warn('[ncm-ui] startup_script failed:', scripts[i].slug, e); } catch (x) {}
      }
    }
  } catch (e) {}
  pollMount();
})();
