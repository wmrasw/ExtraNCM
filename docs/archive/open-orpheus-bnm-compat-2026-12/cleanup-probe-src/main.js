(function () {
  var p = window.__bnmCleanupProbe = { createdAt: Date.now() };
  plugin.onLoad(function () {
    p.onLoadSync = true;
    function addStyle(id) { var el = document.createElement("style"); el.id = id; el.textContent = "/* " + id + " */"; document.head.appendChild(el); p.addedStyleIds = (p.addedStyleIds || []).concat(id); }
    addStyle("bnm-cleanup-sync-style");
    p.syncListener = function () { p.listenerFired = (p.listenerFired || 0) + 1; };
    window.addEventListener("bnm-cleanup-probe-event", p.syncListener);
    window.dispatchEvent(new Event("bnm-cleanup-probe-event"));
    window.setTimeout(function () { p.syncTimerFired = true; }, 150);
    window.setInterval(function () { p.syncIntervalTicks = (p.syncIntervalTicks || 0) + 1; }, 50);
    if (window.requestAnimationFrame) window.requestAnimationFrame(function () { p.rafFired = true; });
    p.nativeAppend = !!(window.legacyNativeCmder && typeof window.legacyNativeCmder.appendRegisterCall === "function");
    p.nativeRemove = !!(window.legacyNativeCmder && typeof window.legacyNativeCmder.removeRegisterCall === "function");
    if (p.nativeAppend) {
      try { p.nativeCb = function () { p.nativeFired = (p.nativeFired || 0) + 1; }; window.legacyNativeCmder.appendRegisterCall("click", "trayicon", p.nativeCb); p.nativeRegistered = true; } catch (e) { p.nativeError = String(e); }
    }
    if (p.nativeRegistered && typeof window.legacyNativeCmder.removeRegisterCall === "function") {
      var origRemove = window.legacyNativeCmder.removeRegisterCall;
      window.legacyNativeCmder.removeRegisterCall = function () { p.nativeRemoveCalled = (p.nativeRemoveCalled || 0) + 1; try { return origRemove.apply(this, arguments); } catch (e) { p.nativeRemoveError = String(e); throw e; } };
    }
    return new Promise(function (resolve) {
      setTimeout(function () {
        p.asyncStarted = true;
        addStyle("bnm-cleanup-async-style");
        window.setTimeout(function () { p.asyncTimerFired = true; }, 30);
        p.asyncDone = true;
        resolve();
      }, 60);
    });
  });
  plugin.onUnload(function () { p.onUnloadHookCalled = true; });
})();
