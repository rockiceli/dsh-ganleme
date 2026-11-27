import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Mod from '../index.js';

/* Same isolation rule as progress-route.test.mjs: the real history file learns
   from live sessions on this machine, so every test points at its own temp dir. */
const dirs = [];
function isolatedHistoryPath() {
  const dir = mkdtempSync(join(tmpdir(), 'po-ghost-'));
  dirs.push(dir);
  return join(dir, 'progress-history.json');
}
test.after(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

/**
 * A host webserver that behaves like the real one: a process-global table
 * keyed by path that REFUSES duplicates. `live` is shared across plugin
 * instances on purpose — that is what a reload sees.
 */
function makeHost() {
  const live = { exact: new Map(), prefixes: new Map() };
  return {
    live,
    webServer: {
      exact: live.exact,
      prefixes: live.prefixes,
      register(route) {
        const table = route.kind === 'exact' ? live.exact : live.prefixes;
        if (table.has(route.path)) throw new Error(`webserver: duplicate ${route.kind} route "${route.path}"`);
        table.set(route.path, route);
        return () => { table.delete(route.path); };
      },
    },
  };
}

/** Host ctx where `effect` behaves like the real one: dispose() runs every mounted disposer. */
function makeCtx(webServer) {
  const disposers = [];
  const handlers = {};
  const ctx = {
    on(name, fn) { (handlers[name] = handlers[name] || []).push(fn); },
    inject(names, cb) { cb({ webServer }); },
    effect(fn) {
      const dispose = fn();
      disposers.push(dispose);
      return () => {
        if (typeof dispose === 'function') dispose();
      };
    },
    get() { return undefined; },
    workspaceRegistry: null, fs: null, llm: null, sessions: null,
    sessionProjections: null, agentDefaultModel: null,
  };
  return { ctx, handlers, disposeAll() { while (disposers.length) disposers.pop()(); } };
}

function makeRes() {
  const out = { status: 0, body: '' };
  return {
    out,
    res: { writeHead(code) { out.status = code; }, end(body) { out.body = String(body || ''); } },
  };
}

test('a reload takes over the progress route instead of losing to a ghost', () => {
  const host = makeHost();

  const first = makeCtx(host.webServer);
  new Mod(first.ctx, { rateSessions: false, historyPath: isolatedHistoryPath() });
  const ghost = host.live.exact.get('/project-organizer/progress');

  /* Reload without disposing — the case that froze the board. */
  const second = makeCtx(host.webServer);
  new Mod(second.ctx, { rateSessions: false, historyPath: isolatedHistoryPath() });

  const current = host.live.exact.get('/project-organizer/progress');
  assert.ok(current, 'reload 后路由必须还在');
  assert.notEqual(current, ghost, '新实例必须接管，不能继续服务旧闭包');

  /* The new instance's tracker is what answers. */
  for (const fn of second.handlers['session/event'] || []) fn({ header: { id: 'sess-new' } }, { type: 'turn/start', time: Date.now() - 1000 });
  const { out, res } = makeRes();
  current.handler({ method: 'GET', url: '/project-organizer/progress' }, res);
  const payload = JSON.parse(out.body);
  assert.ok(payload.items['sess-new'], '回答必须来自新实例的 tracker');
});

test('a proper dispose removes the route so the next mount is clean', () => {
  const host = makeHost();
  const one = makeCtx(host.webServer);
  new Mod(one.ctx, { rateSessions: false, historyPath: isolatedHistoryPath() });
  assert.ok(host.live.exact.has('/project-organizer/progress'));

  one.disposeAll();
  assert.equal(host.live.exact.has('/project-organizer/progress'), false, 'dispose 必须摘掉路由');

  const two = makeCtx(host.webServer);
  new Mod(two.ctx, { rateSessions: false, historyPath: isolatedHistoryPath() });
  assert.ok(host.live.exact.has('/project-organizer/progress'));
});

test('all three routes survive ten reloads without stacking', () => {
  const host = makeHost();
  for (let i = 0; i < 10; i += 1) {
    const c = makeCtx(host.webServer);
    new Mod(c.ctx, { rateSessions: false, historyPath: isolatedHistoryPath() });
  }
  for (const path of ['/project-organizer/progress', '/project-organizer/ratings', '/project-organizer/rate']) {
    assert.ok(host.live.exact.has(path), `${path} 必须只留一条`);
  }
  assert.equal(host.live.exact.size, 3, '不能越重载越多');
});

test('a host without effect still mounts, and never throws on a duplicate', () => {
  const host = makeHost();
  const bare = {
    on() {}, inject(names, cb) { cb({ webServer: host.webServer }); }, get() { return undefined; },
    workspaceRegistry: null, fs: null, llm: null, sessions: null,
    sessionProjections: null, agentDefaultModel: null,
  };
  assert.doesNotThrow(() => new Mod(bare, { rateSessions: false, historyPath: isolatedHistoryPath() }));
  assert.doesNotThrow(() => new Mod(bare, { rateSessions: false, historyPath: isolatedHistoryPath() }));
  assert.ok(host.live.exact.has('/project-organizer/progress'));
});