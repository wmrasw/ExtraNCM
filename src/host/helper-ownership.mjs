// helper 单实例资源（overlay / audioFft）的独占 owner 状态机。
// 纯逻辑模块：不做 I/O，便于单测；main.mjs 负责实际的 helper 调用与释放动作。
export function createHelperOwnership() {
  let overlayOwner = null;
  let audioFftOwner = null;

  function fftBusyResult() {
    return { available: false, busy: true, owner: audioFftOwner, error: 'audio.fft 正被插件 ' + audioFftOwner + ' 占用；请等待其停止或卸载' };
  }

  return {
    owners() { return { overlay: overlayOwner, audioFft: audioFftOwner }; },

    // 悬浮窗：被识别的插件按独占 owner 管理；close 清空 owner；无 slug 的 v1 调用不占用 owner，但也不能覆盖已有 v2 owner。
    guardOverlay(slug, method) {
      const who = String(slug || '');
      if (overlayOwner && overlayOwner !== who) throw new Error('helper.overlay 正被插件 ' + overlayOwner + ' 占用；请等待其关闭或卸载');
      if (method === 'overlay.close') overlayOwner = null;
      else if (who) overlayOwner = who;
    },

    // FFT：start 前检查占用；start 成功后 claim；read/stop 按 owner 校验。
    fftBusyResult: fftBusyResult,
    checkFftStart(slug) {
      return !!(audioFftOwner && audioFftOwner !== String(slug || ''));
    },
    claimFft(slug) {
      const who = String(slug || '');
      if (who) audioFftOwner = who;
    },
    checkFftRead(slug) {
      const who = String(slug || '');
      if (who) {
        if (audioFftOwner !== who) return audioFftOwner ? fftBusyResult() : { available: false, busy: false, error: 'audio.fft 未由当前插件启动' };
      } else if (audioFftOwner) {
        return fftBusyResult();
      }
      return null;
    },
    checkFftStop(slug) {
      return audioFftOwner && audioFftOwner !== String(slug || '') ? fftBusyResult() : null;
    },
    releaseFft(slug) {
      const who = String(slug || '');
      if (who && audioFftOwner === who) { audioFftOwner = null; return true; }
      return false;
    },

    // 页面卸载/禁用/重载后释放已不在 loaded 列表中的 owner；返回需要 host 实际关闭/停止的资源。
    releaseUnloaded(loaded) {
      const list = Array.isArray(loaded) ? loaded.map(String) : [];
      let overlayReleased = null;
      let audioFftReleased = null;
      if (overlayOwner && list.indexOf(overlayOwner) < 0) { overlayReleased = overlayOwner; overlayOwner = null; }
      if (audioFftOwner && list.indexOf(audioFftOwner) < 0) { audioFftReleased = audioFftOwner; audioFftOwner = null; }
      return { overlayReleased: overlayReleased, audioFftReleased: audioFftReleased };
    }
  };
}
