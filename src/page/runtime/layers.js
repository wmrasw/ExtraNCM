// 页面运行时 - 受控 UI 层级容器
// 每个层级都是一个独立 stacking context，插件内部的 z-index 不会越过本层。
const LAYERS = {
  underlay: -1,
  content: 1000,
  takeover: 1500,
  floating: 10000,
  overlay: 20000,
  modal: 30000,
  toast: 40000
};
const roots = {};

export function isLayer(name) {
  return Object.prototype.hasOwnProperty.call(LAYERS, String(name || ''));
}

export function layerZ(name) {
  var key = String(name || '');
  if (!isLayer(key)) throw new Error('未知 UI 层级: ' + key);
  return LAYERS[key];
}

export function ensureLayerRoots() {
  if (typeof document === 'undefined') return roots;
  var parent = document.body || document.documentElement;
  if (!parent) return roots;
  Object.keys(LAYERS).forEach(function (name) {
    if (roots[name] && roots[name].isConnected) return;
    var el = document.getElementById('extrancm-layer-' + name);
    if (!el) {
      el = document.createElement('div');
      el.id = 'extrancm-layer-' + name;
      el.setAttribute('data-extrancm-layer', name);
      el.style.cssText = 'position:fixed;inset:0;pointer-events:none;isolation:isolate;z-index:' + LAYERS[name] + ';';
      parent.appendChild(el);
    }
    roots[name] = el;
  });
  return roots;
}

export function mountLayer(name, node) {
  var key = String(name || '');
  var root = ensureLayerRoots()[key];
  if (!root) throw new Error('未知 UI 层级: ' + key);
  if (!node || node.nodeType !== 1) throw new Error('layer.mount 需要 DOM 元素');
  if (node.parentNode) node.parentNode.removeChild(node);
  node.style.pointerEvents = key === 'underlay' ? 'none' : 'auto';
  root.appendChild(node);
  var removed = false;
  return function () {
    if (removed) return;
    removed = true;
    try { if (node.parentNode) node.parentNode.removeChild(node); } catch (e) {}
  };
}
