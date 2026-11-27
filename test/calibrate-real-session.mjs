import fs from 'node:fs';
import zlib from 'node:zlib';
import { ProgressTracker } from '../lib/progress-tracker.mjs';

const file = process.argv[2];
/* A probe, not an assertion: without a session file there is nothing to
   measure, and `node --test` runs every *.mjs here — crash-loudly would show
   up as a failing test and hide real regressions. */
if (!file) {
  console.log('calibrate-real-session: usage node test/calibrate-real-session.mjs <session-file> (probe skipped)');
  process.exit(0);
}
const buf = fs.readFileSync(file);
const magic = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);
const offsets = [0];
let at = buf.indexOf(magic, 4);
while (at !== -1) { if (at > offsets[offsets.length - 1]) offsets.push(at); at = buf.indexOf(magic, at + 1); }
const parts = [];
for (const off of offsets) { try { parts.push(zlib.zstdDecompressSync(buf.subarray(off)).toString('utf8')); } catch {} }
const events = parts.join('').split('\n').filter((l) => l.trim().startsWith('{')).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);

// find completed turns
const turns = [];
let cur = null;
for (const ev of events) {
  if (ev.type === 'turn/start') cur = { start: ev.time, end: null, todos: 0 };
  if (ev.type === 'turn/end' && cur) { cur.end = ev.time; turns.push(cur); cur = null; }
}
console.log('completed turns', turns.map((t) => Math.round((t.end - t.start) / 1000) + 's'));

const lines = [];
for (const turn of turns) {
  if (!Number.isFinite(turn.start) || !turn.end) continue;
  const tracker = new ProgressTracker({});
  let idx = 0;
  const subset = events.filter((ev) => ev.time >= turn.start && ev.time <= turn.end);
  const duration = turn.end - turn.start;
  for (let t = turn.start; t <= turn.end; t += 15000) {
    while (idx < subset.length && subset[idx].time <= t) {
      tracker.observe('t', { type: subset[idx].type, time: subset[idx].time, data: subset[idx].data });
      idx++;
    }
    const snap = tracker.snapshotOne('t', t);
    const actualLeft = (turn.end - t) / 1000;
    if (snap.mode !== 'untracked' || t - turn.start < 30000) {
      lines.push([Math.round((t - turn.start) / 1000) + 's', snap.mode, snap.total ? snap.done + '/' + snap.total : '-', Math.round(snap.progress * 100) + '%', snap.etaMs == null ? 'null' : Math.round(snap.etaMs / 1000) + 's', 'actual ' + Math.round(actualLeft) + 's'].join('  '));
    }
  }
  lines.push('turn length ' + Math.round(duration / 1000) + 's');
}
console.log(lines.join('\n'));
