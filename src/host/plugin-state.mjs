import { readFileSync, mkdirSync } from 'node:fs';
import { atomicWriteFileSync } from './atomic.mjs';
import { join } from 'node:path';

export function createPluginState(dataDir) {
  const file = join(dataDir, 'plugin-state.json');
  function read() {
    try {
      const j = JSON.parse(readFileSync(file, 'utf8'));
      return { disabled: j && j.disabled && typeof j.disabled === 'object' ? j.disabled : {} };
    } catch {
      return { disabled: {} };
    }
  }
  function write(state) {
    mkdirSync(dataDir, { recursive: true });
    atomicWriteFileSync(file, JSON.stringify({ disabled: state.disabled, updatedAt: new Date().toISOString() }, null, 2) + '\n');
  }
  return {
    list() { return read(); },
    isDisabled(slug) { return !!read().disabled[slug]; },
    setDisabled(slug, disabled) {
      const state = read();
      if (disabled) state.disabled[slug] = true;
      else delete state.disabled[slug];
      write(state);
      return state;
    }
  };
}
