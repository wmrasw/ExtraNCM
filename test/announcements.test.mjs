import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHost } from '../src/host/server.mjs';
import {
  createAnnouncementService, normalizeAnnouncement, parseAnnouncementFeed, isAnnouncementActive, announcementInactiveReason,
  normalizeAnnouncementSeen, cleanAnnouncementText, ALLOWED_LINK_HOSTS, ANNOUNCEMENTS_CACHE_FILE
} from '../src/host/announcements.mjs';

const NOW = Date.parse('2026-12-30T10:00:00Z');

function fixture() {
  return {
    schemaVersion: 1,
    announcements: [
      { id: 'a-warn', level: 'warning', title: '  兼容提醒  ', body: '第一行\r\n第二行\u0007\u202E  ', publishedAt: '2026-12-29T00:00:00Z', minVersion: '1.1.0', maxVersion: '1.1.99', link: { label: '查看详情', url: 'https://github.com/wmrasw/ExtraNCM/releases' } },
      { id: 'b-info-future-version', level: 'info', title: '未来版本公告', body: '仅 1.1.41+ 可见', publishedAt: '2026-12-30T09:00:00Z', expiresAt: '2027-01-31T00:00:00Z', minVersion: '1.1.41' },
      { id: 'c-expired', title: '过期公告', body: '已经过期', publishedAt: '2026-12-20T00:00:00Z', expiresAt: '2026-12-29T00:00:00Z' },
      { id: 'd-scheduled', level: 'critical', title: '定时公告', body: '未来才生效', publishedAt: '2026-12-31T00:00:00Z' },
      { id: 'e-info', level: 'info', title: '普通公告', body: '纯文本公告', publishedAt: '2026-12-30T08:00:00Z' },
      { id: 'a-warn', title: '重复 ID', body: '应被去重' },
      { id: 'f-bad-link', title: '坏链接', body: '应整条忽略', link: { label: 'x', url: 'https://evil.example/x' } },
      { id: 'g-bad-date', title: '坏时间', body: '应整条忽略', expiresAt: 'not-a-date' },
      { id: 'h-bad-range', title: '坏范围', body: '应整条忽略', minVersion: '1.2.0', maxVersion: '1.1.0' }
    ]
  };
}

test('announcements: feed parser validates schema, sanitizes text, skips bad items and deduplicates ids', () => {
  const items = parseAnnouncementFeed(fixture());
  assert.deepEqual(items.map((x) => x.id), ['a-warn', 'b-info-future-version', 'c-expired', 'd-scheduled', 'e-info']);
  const a = items[0];
  assert.equal(a.title, '兼容提醒');
  assert.equal(a.body, '第一行\n第二行'); // CRLF -> LF, control/bidi stripped
  assert.equal(a.level, 'warning');
  assert.equal(a.link.url, 'https://github.com/wmrasw/ExtraNCM/releases');
  assert.equal(items[2].level, 'info', '未知/缺省 level 回退 info');
  assert.deepEqual(parseAnnouncementFeed([]), []);
  assert.throws(() => parseAnnouncementFeed({ schemaVersion: 2, announcements: [] }), /schemaVersion/);
  assert.throws(() => parseAnnouncementFeed({ nope: true }), /格式无效/);
  assert.equal(normalizeAnnouncement({ id: 'x', title: 't', body: 'b', link: { url: 'http://github.com/a' } }), null, '非 https 链接整条忽略');
  assert.ok(ALLOWED_LINK_HOSTS.includes('github.com'));
  assert.equal(cleanAnnouncementText('a\u0000b', 10), 'ab');
});

test('announcements: active filter respects publish/expire window and version bounds', () => {
  const items = parseAnnouncementFeed(fixture());
  const byId = Object.fromEntries(items.map((x) => [x.id, x]));
  assert.equal(isAnnouncementActive(byId['a-warn'], { now: NOW, version: '1.1.40' }), true);
  assert.equal(isAnnouncementActive(byId['a-warn'], { now: NOW, version: '1.2.0' }), false);
  assert.equal(isAnnouncementActive(byId['a-warn'], { now: NOW, version: '1.0.0' }), false);
  assert.equal(isAnnouncementActive(byId['b-info-future-version'], { now: NOW, version: '1.1.40' }), false);
  assert.equal(isAnnouncementActive(byId['b-info-future-version'], { now: NOW, version: '1.1.41' }), true);
  assert.equal(isAnnouncementActive(byId['c-expired'], { now: NOW, version: '1.1.40' }), false);
  assert.equal(isAnnouncementActive(byId['d-scheduled'], { now: NOW, version: '1.1.40' }), false);
  assert.equal(isAnnouncementActive(byId['d-scheduled'], { now: Date.parse('2026-12-31T01:00:00Z'), version: '1.1.40' }), true);
  assert.equal(isAnnouncementActive(byId['e-info'], { now: NOW, version: '1.1.40' }), true);
  assert.equal(announcementInactiveReason(byId['a-warn'], { now: NOW, version: '1.2.0' }), 'version');
  assert.equal(announcementInactiveReason(byId['c-expired'], { now: NOW, version: '1.1.40' }), 'expired');
  assert.equal(announcementInactiveReason(byId['d-scheduled'], { now: NOW, version: '1.1.40' }), 'scheduled');
  assert.equal(announcementInactiveReason(byId['e-info'], { now: NOW, version: '1.1.40' }), null);
});

test('announcements: seen ids are validated, deduplicated and capped at 200', () => {
  const ids = ['good-1', '../evil', '', 'good-2', 'good-1', 123];
  assert.deepEqual(normalizeAnnouncementSeen(ids), ['good-1', 'good-2', '123']);
  const many = Array.from({ length: 230 }, (_, i) => 'id-' + i);
  const capped = normalizeAnnouncementSeen(many);
  assert.equal(capped.length, 200);
  assert.equal(capped[0], 'id-30');
  assert.equal(capped[capped.length - 1], 'id-229');
});

test('announcements: service caches feed, filters active/seen, and falls back to disk cache on failure', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'extrancm-announcements-'));
  let current = NOW;
  let netCalls = 0;
  let fail = false;
  let seen = [];
  const feed = fixture();
  const opts = {
    url: 'https://example.test/announcements.json',
    dataDir: dir,
    currentVersion: '1.1.40',
    now: () => current,
    readSeen: () => seen,
    writeSeen: (ids) => { seen = ids; },
    netFetch: async () => { netCalls += 1; if (fail) return { ok: false, status: 503 }; return { ok: true, json: feed }; }
  };
  try {
    const svc = createAnnouncementService(opts);
    let res = await svc.get(false);
    assert.equal(netCalls, 1);
    assert.equal(res.stale, false);
    assert.equal(res.announcements.length, 5);
    // 未生效公告也按级别（critical > warning > info）+ 发布时间倒序排列。
    assert.deepEqual(res.announcements.map((x) => [x.id, x.active]), [['a-warn', true], ['e-info', true], ['d-scheduled', false], ['b-info-future-version', false], ['c-expired', false]]);
    assert.equal(res.announcements.every((x) => x.seen === false), true);
    assert.equal(res.announcements.some((x) => x.active && !x.seen), true);
    assert.deepEqual(Object.fromEntries(res.announcements.map((x) => [x.id, x.inactiveReason])), {
      'a-warn': null, 'b-info-future-version': 'version', 'c-expired': 'expired', 'd-scheduled': 'scheduled', 'e-info': null
    });
    assert.equal(existsSync(join(dir, ANNOUNCEMENTS_CACHE_FILE)), true);
    // mark seen + cache hit (no extra network) + seen item moves behind unseen active
    assert.deepEqual(svc.markSeen(['a-warn', '../bad']), ['a-warn']);
    current = NOW + 60 * 1000;
    res = await svc.get(false);
    assert.equal(netCalls, 1, '6 小时内使用缓存，不重复请求');
    assert.equal(res.cached, true);
    assert.equal(res.announcements.find((x) => x.id === 'a-warn').seen, true);
    assert.deepEqual(res.announcements.filter((x) => x.active).map((x) => x.id), ['e-info', 'a-warn']);
    // refresh failure keeps cache and reports stale, never throws
    fail = true;
    res = await svc.get(true);
    assert.equal(netCalls, 2);
    assert.equal(res.stale, true);
    assert.equal(res.announcements.length, 5);
    // new instance loads disk cache, then failed refresh still serves it
    let calls2 = 0;
    const svc3 = createAnnouncementService(Object.assign({}, opts, { now: () => current + 7 * 60 * 60 * 1000, netFetch: async () => { calls2 += 1; return { ok: false, status: 500 }; } }));
    res = await svc3.get(false);
    assert.equal(calls2, 1);
    assert.equal(res.stale, true);
    assert.equal(res.announcements.length, 5);
    // file feed mode reads local JSON without netFetch
    const feedFile = join(dir, 'local-feed.json');
    writeFileSync(feedFile, JSON.stringify({ schemaVersion: 1, announcements: [{ id: 'local-1', title: '本地', body: '文件公告' }] }));
    const svcFile = createAnnouncementService({ file: feedFile, dataDir: dir, currentVersion: '1.1.40', now: () => NOW, netFetch: async () => { throw new Error('should not fetch'); } });
    res = await svcFile.get(false);
    assert.deepEqual(res.announcements.map((x) => x.id), ['local-1']);
    assert.equal(res.announcements[0].active, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('announcements: host server exposes read-only feed and seen endpoints', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-announcements-server-'));
  const token = 'ann-token';
  const calls = [];
  let host = null;
  try {
    host = await startHost({
      token,
      localDir: root,
      uiDir: root,
      getHijackStatus: () => ({}),
      getAppInfo: () => ({}),
      fs: { configRead: () => null, configWrite: () => true },
      getAnnouncements: async (refresh) => { calls.push(['get', refresh]); return { announcements: [], fetchedAt: null, stale: false, error: '', refresh: refresh }; },
      markAnnouncementsSeen: (ids) => { calls.push(['seen', ids]); return ids; },
      close: () => host.close(),
      shutdownHost: () => {}
    });
    const base = 'http://127.0.0.1:' + host.port;
    const headers = { 'content-type': 'application/json', 'x-extrancm-token': token };
    let r = await fetch(base + '/api/app/announcements?refresh=1', { headers });
    assert.equal(r.status, 200);
    let j = await r.json();
    assert.equal(j.ok, true);
    assert.equal(j.result.refresh, true);
    assert.deepEqual(calls.pop(), ['get', true]);
    r = await fetch(base + '/api/app/announcements/seen', { method: 'POST', headers, body: JSON.stringify({ ids: ['a-warn', 'e-info'] }) });
    j = await r.json();
    assert.equal(r.status, 200);
    assert.equal(j.ok, true);
    assert.deepEqual(calls.pop(), ['seen', ['a-warn', 'e-info']]);
    r = await fetch(base + '/api/app/announcements/seen', { method: 'POST', headers, body: JSON.stringify({ ids: ['../bad'] }) });
    // 路由只校验数组形状与长度；非法 id 由服务层 normalize 忽略（不会写入）；这里仍返回 ok。
    assert.equal(r.status, 200);
    calls.pop();
    r = await fetch(base + '/api/app/announcements/seen', { method: 'POST', headers, body: JSON.stringify({ ids: 'not-array' }) });
    assert.equal(r.status, 400);
  } finally { try { if (host) await host.close(); } catch (e) {} rmSync(root, { recursive: true, force: true }); }
});

test('announcements: UI and manager-host are read-only wired (menu item, auto fetch, event listener)', () => {
  const app = readFileSync(new URL('../ui/src/App.jsx', import.meta.url), 'utf8');
  const host = readFileSync(new URL('../manager-host/ManagerHost.cs', import.meta.url), 'utf8');
  const main = readFileSync(new URL('../src/main.mjs', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../ui/src/style.css', import.meta.url), 'utf8');
  assert.ok(host.includes('new AntdUI.ContextMenuStripItem("收件箱")'));
  assert.ok(host.includes('inboxSvg'));
  assert.ok(host.includes('M20 4H4c-1.1'));
  assert.ok(!host.includes('noticeSvg'));
  assert.ok(host.includes('ID = "announcements"'));
  assert.ok(host.includes('PostWebMessageAsString("open-announcements")'));
  assert.ok(app.includes('/api/app/announcements'));
  assert.ok(app.includes('/api/app/announcements/seen'));
  assert.ok(app.includes("event.data === 'open-announcements'"));
  assert.ok(app.includes('setAnnouncementOpen(true)'));
  assert.ok(app.includes('announcementDetailId'));
  assert.ok(app.includes('返回收件箱'));
  assert.ok(app.includes("selectedAnnouncement ? '公告' : '收件箱'"));
  assert.ok(app.includes('收件箱里暂时没有公告'));
  assert.ok(app.includes('查看详情 →'));
  assert.ok(app.includes("a.level === 'critical'"));
  assert.ok(app.includes("' 条新公告'"));
  assert.ok(app.includes('查看公告'));
  assert.ok(app.includes('ncm-announcement-modal'));
  assert.ok(!app.includes('alignCenter={false}'));
  assert.ok(css.includes('.ncm-announcement-modal .arco-modal-content'));
  assert.ok(css.includes('max-height: calc(100vh - 168px)'));
  assert.ok(css.includes('overflow-y: auto'));
  assert.ok(app.includes('borderRadius: 2'));
  assert.ok(app.includes('ignoreAnnouncementHint'));
  assert.ok(app.includes('showAnnouncementHint'));
  assert.ok(app.includes('markAnnouncementIdsSeen'));
  assert.ok(app.includes('announcementUnseenActive'));
  assert.ok(app.includes('>忽略</Button>'));
  assert.ok(app.includes('setAnnouncementDetailId(important'));
  assert.ok(main.includes('createAnnouncementService('));
  assert.ok(main.includes('getAnnouncements:'));
  assert.ok(main.includes('markAnnouncementsSeen:'));
  assert.ok(existsSync(new URL('../announcements.json', import.meta.url)));
});
