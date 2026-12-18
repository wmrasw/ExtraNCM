const { ipcRenderer } = require('electron');

let exposure = null;

exports.activate = function (runtime) {
  exposure = runtime.mainWorld.expose('__bnmCompatBridge', {
    request: function (op, args) {
      return ipcRenderer.invoke('bnm-compat:bridge', { op: String(op), args: Array.isArray(args) ? args : [] });
    },
    requestSync: function (op, args) {
      var res = ipcRenderer.sendSync('bnm-compat:bridge-sync', { op: String(op), args: Array.isArray(args) ? args : [] });
      if (res && res.ok) return res.value;
      throw new Error(res && res.error ? res.error : 'sync bridge failed');
    },
  });
};

exports.deactivate = function () {
  try { if (exposure) exposure.dispose(); } finally { exposure = null; }
};
