// Official-mode page-side uninstall cleanup expression.
// Extracted so the async onUninstall/order behavior can be unit-tested without booting Electron.
export function uninstallPageExpression(slug) {
  const safe = JSON.stringify(String(slug));
  return '(async function(){var slug=' + safe + ';var out={ok:true,hooks:0,errors:[],removedKeys:[]};var ctx=window.loadedPlugins&&window.loadedPlugins[slug];if(ctx&&ctx.__hooks&&ctx.__hooks.uninstall){var list=ctx.__hooks.uninstall;out.hooks=list.length;for(var i=0;i<list.length;i++){try{await list[i].call(ctx,ctx);}catch(e){out.errors.push(String(e&&e.message||e));}}}var keys=["config.betterncm."+slug,"storage.betterncm."+slug];for(var ki=0;ki<keys.length;ki++){try{if(localStorage.getItem(keys[ki])!==null){localStorage.removeItem(keys[ki]);out.removedKeys.push(keys[ki]);}}catch(e){out.errors.push(String(e&&e.message||e));}}return JSON.stringify(out);})()';
}

export function parseUninstallPageResult(raw) {
  let result = raw;
  if (typeof raw === 'string') { try { result = JSON.parse(raw); } catch (e) {} }
  if (result && result.ok === true) {
    return { ok: true, hooks: Number(result.hooks) || 0, errors: Array.isArray(result.errors) ? result.errors : [], removedKeys: Array.isArray(result.removedKeys) ? result.removedKeys : [] };
  }
  return { ok: false, error: String((result && result.error) || '页面清理失败'), hooks: 0, errors: [], removedKeys: [] };
}
