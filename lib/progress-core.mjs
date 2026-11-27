/**
 * ETA core for the "干了嘛" board (host + browser share this file).
 *
 * Pure functions only: no fs, no clock, no React. Every number is derived from
 * real event timestamps, so the bar never pretends to know more than it does.
 *
 * 口径（与 dsh-task-progress 一致）：
 *  - 单项期望耗时：本回合已完成项的实测中位数 → 本机历史中位数 → 45 秒先验
 *  - 进度：(Σ已完成实测 + 当前项已花时间，封顶 0.9×期望) / (Σ已完成实测 + 当前期望 + 未开始×期望)
 *  - 每回合单调不回退；>40 秒无活动 → 冻结（waiting），不再倒数
 *  - ETA 平滑 α=0.3；偏离超过 2 倍时直接采纳新值
 */

export const PRIOR_MS = 45000;
export const STALL_MS = 40000;
export const TAIL_MS = 15000;
export const ALPHA = 0.3;
export const ACTIVE_CAP = 0.9;
export const HISTORY_MAX = 60;
/**
 * A single in-turn sample is not trustworthy evidence of "how long one item
 * takes": an item can look slow only because the model spent that time
 * thinking, reading one big file, or waiting on one tool. Trusting it made a
 * 6-item checklist claim "剩余 ≈ 78 分" after one 26-minute item.
 *   LONE_SAMPLE_CAP    a lone sample may be at most this many times the learned
 *                      per-item pace, never less than the 45s prior
 *   LONE_ABS_CAP_MS    and with no learned pace at all, never above 10 minutes
 */
export const LONE_SAMPLE_CAP = 3;
export const LONE_ABS_CAP_MS = 600000;

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function median(list) {
  const values = (Array.isArray(list) ? list : [])
    .filter((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)
    .sort((a, b) => a - b);
  if (!values.length) return null;
  const mid = values.length >> 1;
  return values.length % 2 ? values[mid] : Math.round((values[mid - 1] + values[mid]) / 2);
}

export function formatDuration(ms) {
  const sec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  if (sec < 60) return sec + ' 秒';
  const min = Math.floor(sec / 60);
  const rest = sec % 60;
  if (min < 60) return rest ? min + ' 分 ' + rest + ' 秒' : min + ' 分';
  const hour = Math.floor(min / 60);
  return hour + ' 小时 ' + (min % 60) + ' 分';
}

/**
 * Expected wall time of one checklist item.
 *
 * A checklist mixes quick items with one long reading/analysis item, so a
 * single sample is dangerous: one item that happened to swallow 26 minutes
 * would then make every remaining item look like 26 minutes (visible as
 * "3/8 done, ETA 78 min"). Rule:
 *   - 2+ samples this turn  -> their median (the turn knows its own pace)
 *   - exactly 1 sample      -> half it, half the learned per-item pace
 *   - no samples            -> learned per-item pace, else the 45s prior
 * `history` holds per-item averages (turn duration / item count), never turn
 * totals, so it stays comparable to a sample.
 */
export function expectedMs(turnSamples, history) {
  const samples = (Array.isArray(turnSamples) ? turnSamples : [])
    .filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 500);
  const perItem = median(history);
  let expect;
  if (samples.length >= 2) expect = median(samples);
  else if (samples.length === 1 && perItem != null) {
    /* Cap the lone sample against the learned pace before blending it in. */
    const capped = Math.min(samples[0], perItem * LONE_SAMPLE_CAP);
    expect = (capped + perItem) / 2;
  } else if (samples.length === 1) {
    /* No learned pace yet: still refuse to print an hour for one slow item. */
    expect = Math.min(samples[0], LONE_ABS_CAP_MS);
  }
  else expect = perItem != null ? perItem : PRIOR_MS;
  return Math.max(1000, Math.round(expect));
}

/** Duration of one finished item, or null when we never saw it start. */
export function itemMs(item) {
  if (!item || item.startedAt == null || item.endedAt == null) return null;
  return Math.max(0, item.endedAt - item.startedAt);
}

/**
 * Snapshot one tracked turn.
 * state = { items:[{content,status,startedAt,endedAt}], turnStart, turnEnd,
 *           lastActivity, turnSamples:[ms], history:[ms], lastProgress, lastEta }
 */
export function estimate(state, now) {
  const time = typeof now === 'number' ? now : Date.now();
  const items = Array.isArray(state && state.items) ? state.items : [];
  const turnStart = state && state.turnStart;
  const turnEnd = state && state.turnEnd;
  /* No turn/start seen (host restarted mid-life): elapsed is unknown, not zero. */
  const elapsedMs = turnStart != null ? Math.max(0, (turnEnd != null ? turnEnd : time) - turnStart) : null;
  const total = items.length;
  const done = items.filter((item) => item.status === 'completed').length;
  const base = {
    elapsedMs,
    done,
    total,
    turnStart: turnStart != null ? turnStart : null,
    turnEnd: turnEnd != null ? turnEnd : null,
    durationMs: turnStart != null && turnEnd != null ? Math.max(0, turnEnd - turnStart) : null,
  };

  if (!total) {
    return Object.assign(base, {
      mode: turnEnd ? 'done' : 'untracked',
      progress: turnEnd ? 1 : 0,
      etaMs: turnEnd ? 0 : null,
      current: null,
      basis: 'none',
      expectMs: null,
    });
  }

  const expect = expectedMs(state.turnSamples, state.history);
  const basis = median(state.turnSamples) != null && (state.turnSamples || []).length >= 2 ? 'measured' : 'rough';
  const active = items.find((item) => item.status === 'in_progress') || null;
  const pending = items.filter((item) => item.status === 'pending').length;
  const activeElapsed = active ? Math.max(0, time - (active.startedAt != null ? active.startedAt : time)) : 0;

  /* The bar must agree with the "1/4" printed next to it, so it is counted in
     CHECKLIST UNITS: every finished item is one whole slot, the live item earns
     up to ACTIVE_CAP of its slot as its own clock runs. Time-weighting the bar
     instead made "已完成 1/4" sit beside a 1%-full bar whenever the finished item
     had no measurable duration (it was already done when the list was written),
     and left the bar frozen while one overlong item kept running. */
  const activeShare = active ? clamp(expect > 0 ? activeElapsed / expect : 0, 0, ACTIVE_CAP) : 0;
  let progress = total > 0 ? (done + activeShare) / total : 0;
  if (!active && pending === 0) progress = 1;
  if (state.lastProgress != null) progress = Math.max(progress, state.lastProgress);
  progress = clamp(progress, 0, 1);

  let etaMs = 0;
  if (progress < 1) {
    const rest = active ? Math.max(0, expect - activeElapsed) : 0;
    let eta = rest + pending * expect + Math.min(TAIL_MS, 0.35 * expect);
    if (state.lastEta != null && state.lastEta > 0 && Math.abs(eta - state.lastEta) <= 2 * state.lastEta) {
      eta = ALPHA * eta + (1 - ALPHA) * state.lastEta;
    }
    etaMs = Math.max(0, Math.round(eta));
  }

  /* A long silence is not progress: freeze the numbers already shown. */
  const idleMs = state.lastActivity != null ? Math.max(0, time - state.lastActivity) : 0;
  const stalled = !turnEnd && idleMs > STALL_MS;
  if (stalled) {
    progress = state.lastProgress != null ? state.lastProgress : progress;
    etaMs = state.lastEta != null ? state.lastEta : etaMs;
  }

  const mode = turnEnd || progress >= 1 ? 'done' : (stalled ? 'waiting' : 'active');
  const current = active ? active.content : (items.find((item) => item.status === 'pending') || {}).content || null;
  return Object.assign(base, {
    mode: mode === 'done' && !turnEnd && total ? 'active' : mode,
    progress: Math.round(progress * 1000) / 1000,
    etaMs,
    current: current || null,
    basis,
    expectMs: expect,
    idleMs,
  });
}

/** Fold one finished turn into the learning history (bounded). */
export function pushHistory(history, ms) {
  const list = (Array.isArray(history) ? history : []).filter((n) => typeof n === 'number' && n > 0);
  if (typeof ms === 'number' && ms > 0) list.push(ms);
  return list.slice(-HISTORY_MAX);
}
