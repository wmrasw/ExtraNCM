import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const helper = readFileSync('helper/ExtraNCMHelper.cs', 'utf8');
const loopback = readFileSync('helper/ProcessLoopbackCapture.cs', 'utf8');
const buildHelper = readFileSync('scripts/build-helper.mjs', 'utf8');

test('helper process loopback: 构建包含进程 loopback 源码且 capabilities 声明 0.6.0 能力', () => {
  assert.ok(buildHelper.includes('ProcessLoopbackCapture.cs'), 'build-helper 必须编译 ProcessLoopbackCapture.cs');
  assert.ok(helper.includes('"audioFftProcess", true'));
  assert.ok(helper.includes('new string[] { "netease", "system" }'));
  assert.ok(helper.includes('"overlayPageMaxPerOwner", 4'));
  assert.ok(helper.includes('"overlayPageMaxGlobal", 8'));
  assert.ok(helper.includes('"version", "0.6.0"'));
  assert.ok(helper.includes('"audioFftFrameMeta", true'));
  assert.ok(helper.includes('{ "at", lastFrameAt }, { "seq", frameSeq }'));
  assert.ok(helper.includes('TakeFftSnapshotLocked'));
  assert.ok(helper.includes('ComputeFftAndPublish'), 'FFT 计算应在采集锁外执行');
  assert.ok(loopback.includes('Process_Loopback'));
  assert.ok(loopback.includes('PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE'));
  assert.ok(loopback.includes('MinBuild = 20348'));
  assert.ok(loopback.includes('WaveFormatPcm = 1'));
  assert.ok(loopback.includes('BitsPerSample = 16'));
});

test('helper process loopback: 根 PID 回退只接受可验证存活或完整快照命中的候选', () => {
  assert.match(loopback, /TryGetProcessStartTime/);
  assert.match(loopback, /IsProcessRunning/);
  assert.match(loopback, /error = "client pids not running"/);
  assert.doesNotMatch(loopback, /rootPid = candidates\[0\]/, 'Toolhelp 快照为 null 时不得直接接受候选 PID');
  assert.match(loopback, /if \(parents\.ContainsKey\(pid\) && IsProcessRunning\(pid\)\)/);
  assert.match(loopback, /PickFallbackRoot\(liveCandidates\)/);
  assert.match(loopback, /if \(!IsProcessRunning\(bestPid\)\)/);
  assert.ok(helper.includes('StartSystemCapture(ProcessLoopbackCapture.SourceNetease, true, reason)'), '进程 loopback 失败应回退系统采集并带 fallback 元数据');
  assert.ok(helper.includes('"audioStream", true'));
  assert.ok(helper.includes('"audioStreamFormat", "f32le"'));
  assert.ok(helper.includes('audio.pcm.start') && helper.includes('audio.pcm.read') && helper.includes('audio.pcm.stop'));
  assert.ok(helper.includes('AppendPcmFrameLocked') && helper.includes('FinishPcmChunkLocked'));
});
