import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SLEEP_GAP_MS, RESUME_RECOVERY_GRACE_MS, RESUME_ATTACH_WAIT_MS, BOOT_POLL_GAP_MS, isWallClockGap, inResumeGrace } from '../src/shared/sleep-recovery.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const main = readFileSync(join(root, 'src', 'main.mjs'), 'utf8');
const bootMask = readFileSync(join(root, 'src', 'page', 'runtime', 'boot-mask.js'), 'utf8');

test('boot-mask watchdog treats a sleep/wake wall-clock gap as a fresh page window', () => {
  assert.ok(bootMask.includes('var lastPollAt = Date.now();'));
  assert.ok(bootMask.includes("from '../../shared/sleep-recovery.mjs'"));
  assert.ok(bootMask.includes('isWallClockGap(lastPollAt, now, BOOT_POLL_GAP_MS)'));
  assert.ok(bootMask.includes('startedAt = Date.now();\n    lastPollAt = Date.now();'));
  assert.ok(bootMask.includes('if (isWallClockGap(lastPollAt, now, BOOT_POLL_GAP_MS)) {'));
  assert.ok(bootMask.includes('startedAt = now;'));
  const pollAt = bootMask.indexOf('pollTimer = setInterval(function () {');
  const gapAt = bootMask.indexOf('if (isWallClockGap(lastPollAt, now, BOOT_POLL_GAP_MS)) {');
  assert.ok(pollAt >= 0 && gapAt > pollAt);
  const callAt = bootMask.indexOf('maybeRecover();', gapAt);
  assert.ok(callAt > gapAt);
  const gapBlock = bootMask.slice(gapAt, callAt);
  assert.ok(gapBlock.includes('return;'));
  assert.ok(gapBlock.includes("sessionStorage.removeItem(RECOVER_KEY)"));
});

test('sleep-recovery helpers: 153s sleep gap resets watchdog but normal 150ms poll does not; 30s resume grace', () => {
  assert.equal(SLEEP_GAP_MS, 90000);
  assert.equal(RESUME_RECOVERY_GRACE_MS, 30000);
  assert.equal(RESUME_ATTACH_WAIT_MS, 45000);
  assert.equal(BOOT_POLL_GAP_MS, 30000);
  assert.equal(isWallClockGap(1000, 1150, BOOT_POLL_GAP_MS), false);
  assert.equal(isWallClockGap(1000, 1000 + 153000, BOOT_POLL_GAP_MS), true);
  assert.equal(isWallClockGap(1000, 1000 + BOOT_POLL_GAP_MS, BOOT_POLL_GAP_MS), false);
  assert.equal(isWallClockGap(1000, 1000 + BOOT_POLL_GAP_MS + 1, BOOT_POLL_GAP_MS), true);
  assert.equal(inResumeGrace(null, 100000), false);
  assert.equal(inResumeGrace(1000, 1000 + RESUME_RECOVERY_GRACE_MS - 1), true);
  assert.equal(inResumeGrace(1000, 1000 + RESUME_RECOVERY_GRACE_MS), false);
});

test('host sleep recovery: grace avoids instant restart; 45s attach watchdog recovers stuck CDP', () => {
  assert.ok(main.includes("from './shared/sleep-recovery.mjs'"));
  assert.ok(main.includes('if (gap > SLEEP_GAP_MS) {'));
  assert.ok(main.includes('scheduleResumeAttachWatchdog();'));
  assert.ok(main.includes('function scheduleResumeAttachWatchdog() {'));
  assert.ok(main.includes('resumeAttachWatchdog = setTimeout(async function () {'));
  assert.ok(main.includes("log('唤醒后 ' + Math.round(RESUME_ATTACH_WAIT_MS / 1000) + 's 仍未能重新连接客户端，自动以注入模式重启客户端');"));
  assert.ok(main.includes("log('唤醒恢复完成：客户端已重启并重新注入')"));
  assert.ok(main.includes('if (attached) return;'));
  assert.ok(main.includes('if (inResumeGrace(lastResumeAt, Date.now(), RESUME_RECOVERY_GRACE_MS)) {'));
  assert.ok(main.includes("return { ok: true, deferred: true, reason: 'resume-grace' };"));
  const fn = main.indexOf('function recoverRuntime(reason) {');
  const grace = main.indexOf('inResumeGrace(lastResumeAt', fn);
  const inc = main.indexOf('recoveryRestartCount += 1;', fn);
  assert.ok(grace > fn && grace < inc);
});
