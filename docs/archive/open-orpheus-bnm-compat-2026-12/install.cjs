const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const base = 'C:/Users/su/Documents/NextNCM/runtime/review/bnm-compat-poc';
const userData = path.join(process.env.APPDATA, 'open-orpheus');
const dbPath = path.join(userData, 'openorpheus.db');
const pluginDir = path.join(userData, 'plugins', 'bnm-compat-poc');
const pluginId = 'com.wmrasw.bnm-compat-poc';
const backupDir = path.join(base, 'backup');
fs.mkdirSync(backupDir, { recursive: true });
for (const f of ['openorpheus.db', 'openorpheus.db-wal', 'openorpheus.db-shm']) { if (fs.existsSync(path.join(userData, f))) fs.copyFileSync(path.join(userData, f), path.join(backupDir, f + '.before')); }
fs.rmSync(pluginDir, { recursive: true, force: true });
fs.cpSync(path.join(base, 'oo-plugin'), pluginDir, { recursive: true });
const db = new DatabaseSync(dbPath);
const getRow = db.prepare('SELECT value FROM keyv WHERE key = ? AND namespace = ?');
const row = getRow.get('plugins.enabled', 'settings');
let state = {};
if (row) { try { state = JSON.parse(row.value).value || {}; } catch (e) { console.error('bad existing state', e.message); } }
fs.writeFileSync(path.join(backupDir, 'plugins-enabled.before.json'), JSON.stringify(state, null, 2));
state[pluginId] = { enabled: true, revision: 1 };
db.prepare('INSERT INTO keyv (key, namespace, value, expires) VALUES (?, ?, ?, NULL) ON CONFLICT(key, namespace) DO UPDATE SET value = excluded.value').run('plugins.enabled', 'settings', JSON.stringify({ value: state }));
console.log('installed', pluginDir);
console.log('enabled state', JSON.stringify(db.prepare('SELECT key, namespace, value FROM keyv WHERE key = ? AND namespace = ?').get('plugins.enabled', 'settings')));
db.close();
