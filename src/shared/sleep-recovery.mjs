// Windows sleep/resume has no reliable event here; timers are suspended and Date.now() jumps.
// Keep the thresholds shared so main and the page boot-mask watchdog don't drift.
export const SLEEP_GAP_MS = 90000;
export const RESUME_RECOVERY_GRACE_MS = 30000;
export const RESUME_ATTACH_WAIT_MS = 45000;
export const BOOT_POLL_GAP_MS = 30000;

export function isWallClockGap(lastAt, now, thresholdMs) {
  return now - lastAt > thresholdMs;
}

export function inResumeGrace(lastResumeAt, now, graceMs = RESUME_RECOVERY_GRACE_MS) {
  return !!(lastResumeAt && now - lastResumeAt < graceMs);
}
