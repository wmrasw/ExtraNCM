import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function createSafetyState(dataDir) {
  const file = join(dataDir, 'safety.json');
  function read() {
    try {
      const j = JSON.parse(readFileSync(file, 'utf8'));
      return {
        safeMode: !!j.safeMode,
        lastCrashAt: j.lastCrashAt || null,
        lastLaunchError: j.lastLaunchError || null
      };
    } catch {
      return { safeMode: false, lastCrashAt: null, lastLaunchError: null };
    }
  }
  function write(state) {
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(file, JSON.stringify(state, null, 2) + '\n', 'utf8');
  }
  return {
    get: read,
    setSafeMode(on) { const s = read(); s.safeMode = !!on; write(s); return s; },
    noteCrash() { const s = read(); s.lastCrashAt = new Date().toISOString(); write(s); return s; },
    noteLaunchError(message) { const s = read(); s.lastLaunchError = message ? String(message) : null; write(s); return s; }
  };
}
