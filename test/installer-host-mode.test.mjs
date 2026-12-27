import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const iss = readFileSync(join(root, 'packaging', 'ExtraNCM.iss'), 'utf8');
const launcher = readFileSync(join(root, 'launcher', 'ExtraNCMLauncher.cs'), 'utf8');
const app = readFileSync(join(root, 'ui', 'src', 'App.jsx'), 'utf8');
const main = readFileSync(join(root, 'src', 'main.mjs'), 'utf8');
const server = readFileSync(join(root, 'src', 'host', 'server.mjs'), 'utf8');

test('inno: host-choice page defaults from previous app.managerHostMode and supports /HOSTMODE override', () => {
  assert.match(iss, /HostModePage: TInputOptionWizardPage/);
  assert.match(iss, /HostModePage := CreateInputOptionPage\(wpSelectDir,/);
  assert.match(iss, /HostModePage\.Add\('官方客户端（网易云音乐）'\);/);
  assert.match(iss, /HostModePage\.Add\('Open Orpheus'\);/);
  assert.match(iss, /Result := ReadExistingHostMode;/);
  assert.match(iss, /\{param:HOSTMODE\|\}/);
  assert.match(iss, /if GetRequestedHostMode = 'open-orpheus' then\s+HostModePage\.SelectedValueIndex := 1/s);
  assert.match(iss, /Result := HostModePage\.SelectedValueIndex = 1;/);
});

test('inno: OO mode skips client path page, omits NetEase shortcuts, and non-blocking warnings replace hard blocks', () => {
  assert.match(iss, /Check: IsOfficialHostSelected/);
  assert.match(iss, /Parameters: "--takeover-shortcuts"; Tasks: desktopicon; Check: IsOfficialHostSelected/);
  assert.match(iss, /if not IsOpenOrpheusInstalled then\s+MsgBox\(/s);
  assert.match(iss, /mbInformation, MB_OK\);/);
  assert.match(iss, /ClientPathPage\.Values\[0\] := '';/);
  assert.doesNotMatch(iss, /请选择有效的 cloudmusic\.exe/);
  assert.match(iss, /DeleteFile\(ExpandConstant\('\{group\}\\网易云音乐（ExtraNCM）\.lnk'\)\);/);
  assert.match(iss, /Parameters: "--set-host-mode \{code:GetHostMode\}"/);
});

test('launcher: first-run host chooser, host-mode persistence, non-blocking warning, and shortcut recreate CLI', () => {
  assert.match(launcher, /private static string PromptHostMode\(\)/);
  assert.match(launcher, /private static void WriteHostMode\(string mode\)/);
  assert.match(launcher, /private static string ReadHostModeRaw\(\)/);
  assert.match(launcher, /args\.Contains\("--set-host-mode"\)/);
  assert.match(launcher, /args\.Contains\("--recreate-shortcuts"\)/);
  assert.match(launcher, /hostChoiceRequired = string\.IsNullOrEmpty\(ReadHostModeRaw\(\)\)/);
  assert.match(launcher, /hostMode == "open-orpheus"/);
  assert.match(launcher, /if \(!IsHostInstalled\(hostMode\)\)/);
  assert.match(launcher, /private static void RecreateHostShortcuts\(string baseDir\)/);
  assert.match(launcher, /RecreateHostShortcuts/);
  assert.match(launcher, /CreateShortcut|SaveShortcut\(Path\.Combine\(group, "ExtraNCM 管理器\.lnk"\), launcher, baseDir, "--manager", launcher\)/);
  assert.match(launcher, /if \(mode == "extrancm"\)/);
});

test('manager: settings recreate-shortcuts control and host API route are wired', () => {
  assert.match(app, /const recreateShortcuts = async \(\) =>/);
  assert.match(app, /apiPost\('\/api\/shortcuts\/recreate', \{\}\)/);
  assert.match(app, /重新创建快捷方式/);
  assert.match(app, /不会创建网易云音乐（ExtraNCM）入口/);
  assert.match(server, /route === '\/api\/shortcuts\/recreate' && req\.method === 'POST'/);
  assert.match(server, /opts\.recreateShortcuts\(\)/);
  assert.match(main, /recreateShortcuts: recreateShortcutsNow/);
  assert.match(main, /execFile\(launcher, \['--recreate-shortcuts'\]/);
});
