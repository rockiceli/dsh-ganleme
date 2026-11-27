import fs from 'node:fs';
import zlib from 'node:zlib';
import { ProgressTracker } from '../lib/progress-tracker.mjs';

const file = process.argv[2];
/* Same probe rule as calibrate-real-session.mjs: no session file, nothing to
   replay, so exit clean instead of failing the whole `node --test` run. */
if (!file) {
  console.log('replay-real-session: usage node test/replay-real-session.mjs <session-file> (probe skipped)');
  process.exit(0);
}
const buf = fs.readFileSync(file);
const magic = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);
const offsets = [0];
let at = buf.indexOf(magic, 4);
while (at !== -1) { if (at > offsets[offsets.length - 1]) offsets.push(at); at = buf.indexOf(magic, at + 1); }

const parts = [];
let ok = 0; let bad = 0;
for (const off of offsets) {
  try { parts.push(zlib.zstdDecompressSync(buf.subarray(off)).toString('utf8')); ok++; }
  catch { bad++; }
}
const text = parts.join('');
const lines = text.split('\n').filter((line) => line.trim().startsWith('{'));
const events = lines.map((line) => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean);
console.log('frames', offsets.length, 'ok', ok, 'bad', bad, 'events', events.length);
const kinds = {};
for (const ev of events) kinds[ev.type] = (kinds[ev.type] || 0) + 1;
console.log('kinds', JSON.stringify(kinds));

const tracker = new ProgressTracker({});
for (const ev of events) tracker.observe('real', { type: ev.type, time: ev.time, data: ev.data });
console.log('live snapshot', JSON.stringify(tracker.snapshotOne('real', Date.now())));

let lastTodoIdx = -1;
events.forEach((ev, i) => { if (ev.type === 'todo/write') lastTodoIdx = i; });
if (lastTodoIdx > 0) {
  const t2 = new ProgressTracker({});
  for (const ev of events.slice(0, lastTodoIdx + 1)) t2.observe('real', { type: ev.type, time: ev.time, data: ev.data });
  const at = events[lastTodoIdx].time + 1000;
  console.log('at last todo', new Date(at).toISOString(), JSON.stringify(t2.snapshotOne('real', at)));
}
