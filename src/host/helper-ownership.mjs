// helper 单实例资源（overlay / audioFft）的独占 owner 状态机。
// 纯逻辑模块：不做 I/O，便于单测；main.mjs 负责实际的 helper 调用与释放动作。
export function createHelperOwnership() {
  let overlayOwner = null;
  let overlayPending = null;
  let audioFftOwner = null;

  function fftBusyResult() {
    return { available: false, busy: true, owner: audioFftOwner, error: 'audio.fft 正被插件 ' + audioFftOwner + ' 占用；请等待其停止或卸载' };
  }

  function overlayBusyError() {
    return new Error('helper.overlay 正被插件 ' + (overlayOwner || overlayPending) + ' 占用；请等待其关闭或卸载');
  }

  // 悬浮窗：被识别的插件按独占 owner 管理。beginOverlay 只做检查/预留（不写 owner），
  // helper.request 成功后 commitOverlay 才真正占用；失败/超时 abortOverlay 不留状态。
  function beginOverlay(slug, method) {
    const who = String(slug || '');
    if (overlayOwner && overlayOwner !== who) throw overlayBusyError();
    if (overlayPending && overlayPending !== who) throw overlayBusyError();
    const kind = method === 'overlay.close' ? 'close' : 'open';
    if (kind === 'open' && who && !overlayOwner) overlayPending = who;
    return { kind: kind, slug: who };
  }

  function commitOverlay(ticket, keepOwnerOnClose) {
    if (!ticket) return;
    if (overlayPending === ticket.slug) overlayPending = null;
    if (ticket.kind === 'close') {
      if (!keepOwnerOnClose && overlayOwner === ticket.slug) overlayOwner = null;
    } else if (ticket.slug && !overlayOwner) {
      overlayOwner = ticket.slug;
    }
  }

  function abortOverlay(ticket) {
    if (!ticket) return;
    if (overlayPending === ticket.slug) overlayPending = null;
  }

  // 兼容旧调用：校验并立即占用（等价 begin+commit）。生产 helperCall 使用 runOverlay。
  function guardOverlay(slug, method) {
    const ticket = beginOverlay(slug, method);
    commitOverlay(ticket);
    return ticket;
  }

  // 事务式调用：request 成功才占用 owner；reject（含超时）或同步抛错都回滚预留。
  function runOverlay(slug, method, request, extra) {
    const ticket = beginOverlay(slug, method);
    let pending;
    try { pending = Promise.resolve(request()); }
    catch (e) { abortOverlay(ticket); throw e; }
    return pending.then(function (result) {
      commitOverlay(ticket, !!(extra && extra.keepOwnerOnClose));
      return result;
    }, function (err) {
      abortOverlay(ticket);
      throw err;
    });
  }

  return {
    owners() { return { overlay: overlayOwner, audioFft: audioFftOwner }; },

    beginOverlay: beginOverlay,
    commitOverlay: commitOverlay,
    abortOverlay: abortOverlay,
    runOverlay: runOverlay,
    guardOverlay: guardOverlay,
    releaseOverlay(slug) { const who = String(slug || ''); if (overlayOwner && overlayOwner === who) { overlayOwner = null; overlayPending = null; return true; } return false; },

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
      if (overlayPending && list.indexOf(overlayPending) < 0) overlayPending = null;
      if (audioFftOwner && list.indexOf(audioFftOwner) < 0) { audioFftReleased = audioFftOwner; audioFftOwner = null; }
      return { overlayReleased: overlayReleased, audioFftReleased: audioFftReleased };
    }
  };
}
