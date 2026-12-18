(function(){
  window.__bnmOrderProbe = window.__bnmOrderProbe || [];
  window.__bnmOrderProbe.push("eval:" + plugin.slug);
  plugin.onLoad(function(){ window.__bnmOrderProbe.push("load:" + plugin.slug); });
})();
