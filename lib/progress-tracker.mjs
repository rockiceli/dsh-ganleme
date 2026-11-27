/**
 * Per-session progress tracker for the "干了嘛" board.
 *
 * The host half listens to every session event anyway; this class turns that
 * stream into an accurate picture of each turn: which checklist item is live,
 * how long the finished ones really took, and how much wall time is left.
 *
 * No timers, no polling: callers observe() events and snapshot(now).
 */
import { estimate, itemMs, pushHistory, HISTORY_MAX } from './progress-core.mjs';

const KEEP_MS = 3 * 24 * 3600 * 1000;
const MAX_SESSIONS = 80;

export class ProgressTracker {
  constructor(options = {}) {
    /** sessionId -> { items, turnStart, turnEnd, lastActivity, turnSamples, history, lastProgress, lastEta, seenAt } */
    this.sessions = new Map();
    /** learned per-item durations across sessions */
    this.history = Array.isArray(options.history) ? options.history.slice(-HISTORY_MAX) : [];
    this.onLearn = typeof options.onLearn === 'function' ? options.onLearn : null;
  }

  state(id) {
    if (typeof id !== 'string' || !id) return null;
    let entry = this.sessions.get(id);
    if (!entry) {
      entry = {
        items: [],
        turnStart: null,
        turnEnd: null,
        lastActivity: null,
        turnSamples: [],
        history: this.history,
        lastProgress: null,
        lastEta: null,
        seenAt: Date.now(),
      };
      this.sessions.set(id, entry);
      this.prune();
    }
    return entry;
  }

  /** Feed one session event. Safe for unknown / malformed events. */
  observe(sessionId, event) {
    if (!event || typeof event.type !== 'string') return;
    const time = typeof event.time === 'number' ? event.time : Date.now();
    const entry = this.state(sessionId);
    if (!entry) return;
    entry.seenAt = time;

    if (event.type === 'turn/start') {
      /* A new turn forgets the checklist and starts a fresh clock; the learned
         history survives so the first ETA is already informed. */
      entry.items = [];
      entry.turnStart = time;
      entry.turnEnd = null;
      entry.turnSamples = [];
      entry.lastActivity = time;
      entry.lastProgress = null;
      entry.lastEta = null;
      return;
    }

    if (event.type === 'turn/end') {
      entry.turnEnd = time;
      entry.lastActivity = time;
      /* `!= null`, not truthiness: a turn/start at timestamp 0 is legal and a
         falsy check would silently drop the learning sample. */
      if (entry.turnStart != null && time > entry.turnStart) this.learn(entry, time - entry.turnStart);
      return;
    }

    if (event.type === 'todo/write') {
      entry.lastActivity = time;
      const list = event.data && Array.isArray(event.data.todos) ? event.data.todos : [];
      this.syncItems(entry, list, time);
      return;
    }

    /* Everything else is activity: it keeps the board from freezing, but it
       never moves the bar on its own. */
    if (event.type === 'step/start' || event.type === 'step/end'
      || event.type === 'assistant/message' || event.type === 'tool/call'
      || event.type === 'tool/result' || event.type === 'user/message') {
      entry.lastActivity = time;
    }
  }

  syncItems(entry, list, time) {
    const next = [];
    for (const raw of list) {
      if (!raw || typeof raw.content !== 'string') continue;
      const status = raw.status === 'completed' ? 'completed' : raw.status === 'in_progress' ? 'in_progress' : 'pending';
      const prev = entry.items.find((item) => item.content === raw.content);
      const item = {
        content: raw.content,
        status,
        startedAt: prev ? prev.startedAt : null,
        endedAt: prev ? prev.endedAt : null,
      };
      if (status !== 'pending' && item.startedAt == null) item.startedAt = prev && prev.startedAt != null ? prev.startedAt : time;
      if (status === 'completed' && item.startedAt != null && item.endedAt == null) {
        item.endedAt = time;
        const ms = itemMs(item);
        if (ms != null && ms > 500) entry.turnSamples = (entry.turnSamples || []).concat(ms);
      }
      if (status !== 'completed') item.endedAt = null;
      next.push(item);
    }
    entry.items = next;
  }

  learn(entry, totalMs) {
    if (!(totalMs > 5000)) return;
    /* History is a per-ITEM pace, not a per-turn total: dividing by the item
       count keeps it comparable to a single sample, so one 26-minute item
       can never poison the next turn's expectation. */
    const count = Array.isArray(entry.items) && entry.items.length ? entry.items.length : 1;
    const perItem = Math.max(1000, Math.round(totalMs / count));
    this.history = pushHistory(this.history, perItem);
    entry.history = this.history;
    if (this.onLearn) {
      try { this.onLearn(this.history); } catch { /* persistence is best effort */ }
    }
  }

  /** Freeze-on-stall needs the last numbers that were actually shown. */
  snapshotOne(id, now) {
    const entry = this.sessions.get(id);
    if (!entry) return null;
    const snap = estimate(entry, now);
    const active = entry.items.find((item) => item.status === 'in_progress');
    const frozen = snap.mode === 'waiting';
    const shownProgress = frozen && entry.lastProgress != null ? entry.lastProgress : snap.progress;
    const shownEta = frozen && entry.lastEta != null ? entry.lastEta : snap.etaMs;
    entry.lastProgress = shownProgress;
    entry.lastEta = shownEta;
    return {
      mode: snap.mode,
      progress: shownProgress,
      etaMs: shownEta,
      elapsedMs: snap.elapsedMs,
      durationMs: snap.durationMs,
      done: snap.done,
      total: snap.total,
      current: active ? active.content : snap.current,
      basis: snap.basis,
      expectMs: snap.expectMs,
      turnStart: snap.turnStart,
      turnEnd: snap.turnEnd,
    };
  }

  /** All tracked sessions, freshest first; stale entries are pruned. */
  snapshot(now = Date.now(), ids = null) {
    this.prune(now);
    const wanted = Array.isArray(ids) && ids.length ? new Set(ids) : null;
    const items = {};
    const list = [];
    for (const [id, entry] of this.sessions) {
      if (wanted && !wanted.has(id)) continue;
      const snap = this.snapshotOne(id, now);
      if (!snap) continue;
      items[id] = snap;
      list.push({ id, seenAt: entry.seenAt });
    }
    list.sort((a, b) => b.seenAt - a.seenAt);
    return { ts: now, items };
  }

  prune(now = Date.now()) {
    const cutoff = now - KEEP_MS;
    for (const [id, entry] of this.sessions) {
      if ((entry.seenAt || 0) < cutoff) this.sessions.delete(id);
    }
    if (this.sessions.size > MAX_SESSIONS) {
      const ordered = Array.from(this.sessions.entries()).sort((a, b) => (a[1].seenAt || 0) - (b[1].seenAt || 0));
      for (const [id] of ordered.slice(0, this.sessions.size - MAX_SESSIONS)) this.sessions.delete(id);
    }
  }
}

export default ProgressTracker;
