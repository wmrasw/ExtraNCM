// v1 插件 app.exec 子进程环境。
// BetterNCM 生态里的伴生程序（例如 skyline-lyric 的 overlay.exe）会读取 BETTERNCM_PROFILE
// 作为数据根目录；ExtraNCM 的数据目录与 BetterNCM 默认的 C:\betterncm 不同，显式指向
// DATA_DIR，让子进程与插件 betterncm.app.getDataPath() 看到同一个数据目录。
export function buildPluginExecEnv(baseEnv, dataDir) {
  const env = Object.assign({}, baseEnv || {});
  if (dataDir) env.BETTERNCM_PROFILE = String(dataDir);
  return env;
}
