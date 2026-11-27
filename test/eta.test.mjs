import test from 'node:test';
import assert from 'node:assert/strict';
import { estimate, median, formatDuration, pushHistory, STALL_MS, LONE_SAMPLE_CAP, LONE_ABS_CAP_MS } from '../lib/progress-core.mjs';
import { ProgressTracker } from '../lib/progress-tracker.mjs';

const item = (content, status, startedAt = null, endedAt = null) => ({ content, status, startedAt, endedAt });

test('median / format / history helpers', () => {
  assert.equal(median([3000, 1000, 2000]), 2000);
  assert.equal(median([]), null);
  assert.equal(median([1000, 2000]), 1500);
  assert.equal(formatDuration(9000), '9 秒');
  assert.equal(formatDuration(125000), '2 分 5 秒');
  assert.equal(pushHistory([1, 2], 3).at(-1), 3);
  assert.equal(pushHistory([], 0).length, 0);
});

test('no checklist while running: untracked, no fake ETA', () => {
  const snap = estimate({ items: [], turnStart: 0, lastActivity: 0 }, 5000);
  assert.equal(snap.mode, 'untracked');
  assert.equal(snap.progress, 0);
  assert.equal(snap.etaMs, null);
  assert.equal(snap.elapsedMs, 5000);
});

test('finished turn: 100% and zero remaining', () => {
  const snap = estimate({ items: [item('a', 'completed', 0, 8000)], turnStart: 0, turnEnd: 9000, lastActivity: 9000 }, 20000);
  assert.equal(snap.mode, 'done');
  assert.equal(snap.progress, 1);
  assert.equal(snap.etaMs, 0);
  assert.equal(snap.durationMs, 9000);
});

test('active turn: real timestamps give a sane bar and ETA', () => {
  const now = 30000;
  const state = {
    items: [item('a', 'completed', 20000, 30000), item('b', 'in_progress', 25000), item('c', 'pending')],
    turnStart: 20000,
    lastActivity: now - 1000,
    turnSamples: [10000],
  };
  const snap = estimate(state, now);
  assert.equal(Math.round(snap.progress * 100) / 100, 0.5);
  assert.equal(snap.etaMs, 18500);
  assert.equal(snap.basis, 'rough');
  assert.equal(snap.current, 'b');
});

test('progress never walks backwards inside one turn', () => {
  const base = {
    items: [item('a', 'completed', 0, 6000), item('b', 'pending'), item('c', 'pending')],
    turnStart: 0, lastActivity: 6000, turnSamples: [6000], lastProgress: 0.9,
  };
  assert.equal(estimate(base, 8000).progress, 0.9);
});

test('silence longer than 40s freezes the numbers instead of lying', () => {
  const tracker = new ProgressTracker();
  const t0 = 1000000;
  tracker.observe('s1', { type: 'turn/start', time: t0 });
  tracker.observe('s1', { type: 'todo/write', time: t0 + 1000, data: { todos: [{ content: 'a', status: 'completed' }, { content: 'b', status: 'in_progress' }, { content: 'c', status: 'pending' }] } });
  const live = tracker.snapshotOne('s1', t0 + 9000);
  assert.equal(live.mode, 'active');
  assert.ok(live.progress > 0 && live.progress < 1);
  assert.ok(live.etaMs > 0);
  const stalled = tracker.snapshotOne('s1', t0 + 9000 + STALL_MS + 5000);
  assert.equal(stalled.mode, 'waiting');
  assert.equal(stalled.etaMs, live.etaMs);
  assert.equal(stalled.progress, live.progress);
});

test('tracker turns a real event stream into per-item timing', () => {
  const tracker = new ProgressTracker();
  const t0 = 5000000;
  tracker.observe('s2', { type: 'turn/start', time: t0 });
  tracker.observe('s2', { type: 'todo/write', time: t0 + 1000, data: { todos: [{ content: '读需求', status: 'in_progress' }, { content: '写码', status: 'pending' }, { content: '验收', status: 'pending' }] } });
  tracker.observe('s2', { type: 'step/start', time: t0 + 4000 });
  tracker.observe('s2', { type: 'todo/write', time: t0 + 14000, data: { todos: [{ content: '读需求', status: 'completed' }, { content: '写码', status: 'in_progress' }, { content: '验收', status: 'pending' }] } });
  const mid = tracker.snapshotOne('s2', t0 + 20000);
  assert.equal(mid.done, 1);
  assert.equal(mid.total, 3);
  assert.equal(mid.mode, 'active');
  assert.equal(mid.basis, 'rough');
  assert.equal(mid.expectMs, 13000);
  tracker.observe('s2', { type: 'turn/end', time: t0 + 40000 });
  const done = tracker.snapshotOne('s2', t0 + 41000);
  assert.equal(done.mode, 'done');
  assert.equal(done.durationMs, 40000);
});

test('learned turn durations survive into the next turn', () => {
  const tracker = new ProgressTracker({ history: [12000, 20000] });
  tracker.observe('s3', { type: 'turn/start', time: 0 });
  tracker.observe('s3', { type: 'todo/write', time: 0, data: { todos: [{ content: 'a', status: 'in_progress' }, { content: 'b', status: 'pending' }] } });
  const snap = tracker.snapshotOne('s3', 3000);
  assert.equal(snap.expectMs, 16000);
  assert.ok(snap.etaMs > 20000 && snap.etaMs < 40000);
});

test('one slow item cannot inflate every remaining item (ETA stays usable)', () => {
  /* The bug this guards: a single 26-minute reading item became the per-item
     expectation, so a 6-item checklist showed "3/6 · 剩余 ≈ 78 分" while the
     real remaining work was a few minutes. */
  const now = 1600000;
  const state = {
    items: [
      item('a', 'completed', 0, 1560000),
      item('b', 'in_progress', 1570000),
      item('c', 'pending'),
      item('d', 'pending'),
    ],
    turnStart: 0,
    lastActivity: now - 1000,
    turnSamples: [1560000],
    history: [159218],
  };
  const snap = estimate(state, now);
  /* the lone 26-minute sample is capped at 3x the learned 159s pace, then
     averaged with it: (477654 + 159218) / 2 */
  const capped = Math.min(1560000, 159218 * LONE_SAMPLE_CAP);
  assert.equal(snap.expectMs, Math.round((capped + 159218) / 2));
  assert.ok(snap.expectMs < 1000000, 'expectMs must not equal the single outlier');
  assert.ok(snap.etaMs < 2000000, 'ETA for 4 items stays near ten minutes, not an hour');
});

test('a lone sample with no learned pace is used as-is', () => {
  const snap = estimate({
    items: [item('a', 'completed', 0, 600000), item('b', 'pending')],
    turnStart: 0, lastActivity: 600000, turnSamples: [600000],
  }, 700000);
  assert.equal(snap.expectMs, 600000);
  assert.equal(snap.basis, 'rough');
});

test('even without a learned pace, a one-hour item cannot print a one-hour ETA', () => {
  const snap = estimate({
    items: [item('a', 'completed', 0, 3600000), item('b', 'pending'), item('c', 'pending')],
    turnStart: 0, lastActivity: 3600000, turnSamples: [3600000],
  }, 3700000);
  assert.equal(snap.expectMs, LONE_ABS_CAP_MS);
  assert.ok(snap.etaMs < 1300000, 'ETA for 2 items stays near 20 minutes');
});

test('two or more samples trust the turn own pace', () => {
  const snap = estimate({
    items: [item('a', 'completed', 0, 4000), item('b', 'completed', 4000, 12000), item('c', 'pending')],
    turnStart: 0, lastActivity: 12000, turnSamples: [4000, 8000], history: [900000],
  }, 14000);
  assert.equal(snap.expectMs, 6000);
  assert.equal(snap.basis, 'measured');
});

test('learned history is per item, so long turns do not poison the next one', () => {
  /* 3-item turn lasting 30 minutes -> ~10 min per item, not 30. */
  const tracker = new ProgressTracker();
  tracker.observe('s4', { type: 'turn/start', time: 0 });
  tracker.observe('s4', { type: 'todo/write', time: 1000, data: { todos: [
    { content: 'a', status: 'completed' }, { content: 'b', status: 'completed' }, { content: 'c', status: 'completed' },
  ] } });
  tracker.observe('s4', { type: 'turn/end', time: 1800000 });
  assert.deepEqual(tracker.history, [600000]);
});

test('average session row is still sane end to end', () => {
  const tracker = new ProgressTracker();
  const t0 = 1000;
  tracker.observe('s5', { type: 'turn/start', time: t0 });
  tracker.observe('s5', { type: 'todo/write', time: t0 + 60000, data: { todos: [
    { content: 'a', status: 'in_progress' }, { content: 'b', status: 'pending' }, { content: 'c', status: 'pending' },
  ] } });
  const live = tracker.snapshotOne('s5', t0 + 90000);
  assert.equal(live.expectMs, 45000, 'prior is the documented 45s');
  assert.ok(live.etaMs > 0 && live.etaMs < 300000, 'ETA for 2.5 remaining items stays under 5 min');
});

test('the bar agrees with the "1/4" printed next to it', () => {
  /* The bug this guards: rows read "1/4 · 剩余 ≈ 10 分" while the bar sat at
     1%, because progress was weighted by measured time and the finished item
     had none (it was already done when the list was first written). */
  const now = 1700000;
  const state = {
    items: [
      item('a', 'completed', null, null),      /* done before we ever saw it start */
      item('b', 'in_progress', now - 600000),
      item('c', 'pending'),
      item('d', 'pending'),
    ],
    turnStart: 0,
    lastActivity: now - 1000,
    turnSamples: [],
    history: [200000],
  };
  const snap = estimate(state, now);
  assert.equal(snap.done, 1);
  assert.equal(snap.total, 4);
  assert.ok(snap.progress >= 0.25, 'one finished item out of four is at least a quarter of the bar');
  assert.ok(snap.progress <= 0.25 + 0.25 * 0.9 + 1e-9, 'and the live item adds at most its own capped share');
});

test('an overlong item still moves progress and keeps a sane ETA', () => {
  const now = 3600000;
  const state = {
    items: [item('read', 'in_progress', 0), item('write', 'pending'), item('verify', 'pending')],
    turnStart: 0, lastActivity: now - 1000, turnSamples: [], history: [60000],
  };
  const snap = estimate(state, now);
  assert.equal(snap.progress, Math.round((0.9 / 3) * 1000) / 1000, 'a one-hour item caps at 0.9 of its slot');
  assert.ok(snap.etaMs > 0, 'and ETA still counts the remaining items');
});

test('unknown sessions answer nothing instead of inventing rows', () => {
  const tracker = new ProgressTracker();
  assert.equal(tracker.snapshotOne('nope', Date.now()), null);
  assert.deepEqual(Object.keys(tracker.snapshot(Date.now()).items), []);
});
