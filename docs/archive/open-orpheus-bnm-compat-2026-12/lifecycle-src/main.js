(function(){
  var probe = window.__lifecycleProbe = window.__lifecycleProbe || { loadCallCount: 0, allLoadedCount: 0, timerTicks: 0, unloadCount: 0, disposeCount: 0, cleanups: 0 };
  probe.createdAt = Date.now();
  var cleaned = false, timer = null, el = null;
  function cleanup() {
    if (cleaned) return; cleaned = true; probe.cleanups++;
    if (timer) clearInterval(timer); timer = null;
    if (el && el.parentNode) el.parentNode.removeChild(el);
    el = null; probe.domPresent = false; probe.cleanedAt = Date.now();
  }
  plugin.onLoad(function () {
    probe.loadCallCount++;
    el = document.createElement("div"); el.id = "bnm-lifecycle-probe"; el.textContent = "lifecycle probe active"; el.style.display = "none";
    document.body.appendChild(el); probe.domPresent = true;
    timer = setInterval(function () { probe.timerTicks++; }, 100);
    plugin.onUnload(function () { probe.unloadCount++; cleanup(); });
    plugin.dispose(function () { probe.disposeCount++; cleanup(); });
    return new Promise(function (resolve) { setTimeout(function () { probe.loadResolved = true; resolve(); }, 150); });
  });
  plugin.onAllPluginsLoaded(function () { probe.allLoadedCount++; probe.allLoadedSlugs = Object.keys(window.loadedPlugins); });
  plugin.onConfig(function () { var d = document.createElement("div"); d.id = "bnm-lifecycle-config"; d.textContent = "lifecycle probe config"; return d; });
})();
