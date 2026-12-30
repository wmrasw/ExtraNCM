// 插件子进程环境辅助。
// v1 app.exec：BetterNCM 生态里的伴生程序（例如 skyline-lyric 的 overlay.exe）会读取
// BETTERNCM_PROFILE 作为数据根目录；ExtraNCM 的数据目录与 BetterNCM 默认的 C:\betterncm 不同，
// 显式指向 DATA_DIR，让子进程与插件 betterncm.app.getDataPath() 看到同一个数据目录。
export function buildPluginExecEnv(baseEnv, dataDir) {
  const env = Object.assign({}, baseEnv || {});
  if (dataDir) env.BETTERNCM_PROFILE = String(dataDir);
  return env;
}

function envValue(env, key) {
  if (!env) return undefined;
  if (env[key] != null) return env[key];
  const real = Object.keys(env).find(function (k) { return k.toLowerCase() === key.toLowerCase(); });
  return real ? env[real] : undefined;
}

function setEnvValue(env, key, value) {
  const existing = Object.keys(env).find(function (k) { return k.toLowerCase() === key.toLowerCase(); });
  env[existing || key] = value;
}

// Windows 平台变量兜底：SystemDrive / ProgramData 缺失时，Windows 会把注册表里的
// %SystemDrive%\ProgramData 当成相对路径，在进程工作目录生成
// %SystemDrive%\ProgramData\Microsoft\Windows\Caches 缓存目录。启动器/宿主启动时补齐，
// 避免 WebView2、v2 子进程或客户端继承被裁剪的环境。
export function ensureWindowsPlatformEnv(env = process.env, platform = process.platform) {
  if (platform !== "win32") return env;
  let drive = String(envValue(env, "SystemDrive") || "");
  if (!/^[A-Za-z]:$/.test(drive)) {
    const root = String(envValue(env, "SystemRoot") || envValue(env, "WINDIR") || envValue(env, "ProgramFiles") || "");
    const match = /^([A-Za-z]:)/.exec(root);
    drive = match ? match[1] : "C:";
    setEnvValue(env, "SystemDrive", drive);
  }
  if (!envValue(env, "ProgramData")) setEnvValue(env, "ProgramData", drive + "\\ProgramData");
  return env;
}

// v2 ctx.process.spawn 的最小环境白名单：不继承插件无关的环境变量或密钥，
// 但必须带齐 Windows 平台路径变量（否则子进程同样会把 %SystemDrive% 缓存写到工作目录）。
const V2_PROCESS_ENV_KEYS = ["SYSTEMROOT", "WINDIR", "PATH", "TEMP", "TMP", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "SYSTEMDRIVE", "PROGRAMDATA"];
export function buildV2ProcessEnv(baseEnv = process.env, platform = process.platform) {
  const env = {};
  V2_PROCESS_ENV_KEYS.forEach(function (key) {
    const value = envValue(baseEnv, key);
    if (value != null) env[key] = String(value);
  });
  if (platform === "win32") {
    let drive = env.SYSTEMDRIVE || "";
    if (!/^[A-Za-z]:$/.test(drive)) {
      const match = /^([A-Za-z]:)/.exec(env.SYSTEMROOT || env.WINDIR || env.PATH || "");
      drive = match ? match[1] : "C:";
      env.SYSTEMDRIVE = drive;
    }
    if (!env.PROGRAMDATA) env.PROGRAMDATA = drive + "\\ProgramData";
  }
  return env;
}
