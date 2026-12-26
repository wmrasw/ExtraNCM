// 插件环境探测：v2 用 ctx.env，v1 用 betterncm.env（同一份只读快照）。
// 只用稳定 ID 做分支；版本只做诊断/兼容提示，能力仍应 feature-detect。

export const PLUGIN_FRAMEWORK_EXTRANCM = 'extrancm';
export const PLUGIN_HOST_NCM = 'ncm';
export const PLUGIN_HOST_OPEN_ORPHEUS = 'open-orpheus';

/**
 * @param {{ frameworkVersion?: string|null, host?: 'ncm'|'open-orpheus'|'unknown', hostVersion?: string|null, adapterVersion?: string|null }} input
 * @returns {{ framework: 'extrancm', frameworkVersion: string|null, host: 'ncm'|'open-orpheus'|'unknown', hostVersion: string|null, adapterVersion?: string }}
 */
export function buildPluginEnv(input) {
  const source = input && typeof input === 'object' ? input : {};
  const host = source.host === PLUGIN_HOST_OPEN_ORPHEUS ? PLUGIN_HOST_OPEN_ORPHEUS : (source.host === PLUGIN_HOST_NCM ? PLUGIN_HOST_NCM : 'unknown');
  const env = {
    framework: PLUGIN_FRAMEWORK_EXTRANCM,
    frameworkVersion: source.frameworkVersion == null ? null : String(source.frameworkVersion),
    host: host,
    hostVersion: source.hostVersion == null ? null : String(source.hostVersion),
  };
  if (source.adapterVersion != null && source.adapterVersion !== '') env.adapterVersion = String(source.adapterVersion);
  return Object.freeze(env);
}
