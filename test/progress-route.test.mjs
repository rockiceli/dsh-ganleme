import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Mod from '../index.js';

/* Every plugin instance gets its own history file: the real one learns from live
   sessions, and a shared path would make these assertions depend on this machine. */
const dirs = [];
function isolatedHistoryPath() {
  const dir = mkdtempSync(join(tmpdir(), 'po-route-'));
  dirs.push(dir);
  return join(dir, 'progress-history.json');
}
test.after(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

/** Minimal host context: records event handlers and web routes. */
function makeCtx() {
  const handlers = {};
  const routes = [];
  const ctx = {
    on(name, fn) { (handlers[name] = handlers[name] || []).push(fn); },
    inject(names, cb) { cb({ webServer: { register(route) { routes.push(route); } } }); },
    get() { return undefined; },
    workspaceRegistry: null,
    fs: null,
    llm: null,
    sessions: null,
    sessionProjections: null,
    agentDefaultModel: null,
  };
  return { ctx, handlers, routes };
}

/** Fake node response that keeps whatever the handler writes. */
function makeRes() {
  const out = { status: 0, headers: null, body: '' };
  return {
    out,
    res: {
      writeHead(code, headers) { out.status = code; out.headers = headers; },
      end(body) { out.body = String(body || ''); },
    },
  };
}

test('host half registers the progress route and answers with real numbers', async () => {
  const { ctx, handlers, routes } = makeCtx();
  const plugin = new Mod(ctx, { rateSessions: false, historyPath: isolatedHistoryPath() });
  const route = routes.find((item) => item.path === '/project-organizer/progress');
  assert.ok(route, '应该注册 /project-organizer/progress 路由');

  const emit = (event, id = 'sess-1') => {
    for (const fn of handlers['session/event'] || []) fn({ header: { id } }, event);
  };
  const t0 = Date.now() - 15000;
  emit({ type: 'turn/start', time: t0 });
  emit({ type: 'todo/write', time: t0 + 2000, data: { todos: [
    { content: '读需求', status: 'in_progress' },
    { content: '写码', status: 'pending' },
    { content: '验收', status: 'pending' },
  ] } });
  emit({ type: 'todo/write', time: t0 + 9000, data: { todos: [
    { content: '读需求', status: 'completed' },
    { content: '写码', status: 'in_progress' },
    { content: '验收', status: 'pending' },
  ] } });

  const { out, res } = makeRes();
  route.handler({ method: 'GET', url: '/project-organizer/progress' }, res);
  assert.equal(out.status, 200);
  const payload = JSON.parse(out.body);
  const row = payload.items['sess-1'];
  assert.equal(row.done, 1);
  assert.equal(row.total, 3);
  assert.equal(row.mode, 'active');
  assert.ok(row.progress > 0 && row.progress < 1);
  assert.ok(row.etaMs > 0);
  /* the one finished item took exactly 7s, so the expectation learns it */
  assert.equal(row.expectMs, 7000);
});

test('ids filter narrows the answer instead of leaking every session', async () => {
  const { ctx, handlers, routes } = makeCtx();
  new Mod(ctx, { rateSessions: false, historyPath: isolatedHistoryPath() });
  const route = routes.find((item) => item.path === '/project-organizer/progress');
  const emit = (id, event) => {
    for (const fn of handlers['session/event'] || []) fn({ header: { id } }, event);
  };
  const base = Date.now() - 5000;
  emit('keep-me', { type: 'turn/start', time: base });
  emit('drop-me', { type: 'turn/start', time: base });

  const { out, res } = makeRes();
  route.handler({ method: 'GET', url: '/project-organizer/progress?ids=keep-me' }, res);
  const payload = JSON.parse(out.body);
  assert.deepEqual(Object.keys(payload.items), ['keep-me']);
});

test('a malformed query still answers JSON', async () => {
  const { ctx, routes } = makeCtx();
  new Mod(ctx, { rateSessions: false, historyPath: isolatedHistoryPath() });
  const route = routes.find((item) => item.path === '/project-organizer/progress');
  const { out, res } = makeRes();
  route.handler({ method: 'GET', url: 'not a url at all' }, res);
  assert.equal(out.status, 200);
  const payload = JSON.parse(out.body);
  assert.equal(typeof payload.items, 'object');
});
