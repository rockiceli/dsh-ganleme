import fs from 'node:fs';
import zlib from 'node:zlib';
import { ProgressTracker } from '../lib/progress-tracker.mjs';

const magic = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);

function readEvents(file) {
  const buf = fs.readFileSync(file);
  const offsets = [0];
  let at = buf.indexOf(magic, 4);
  while (at !== -1) { if (at > offsets[offsets.length - 1]) offsets.push(at); at = buf.indexOf(magic, at + 1); }
  const parts = [];
  for (const off of offsets) { try { parts.push(zlib.zstdDecompressSync(buf.subarray(off)).toString('utf8')); } catch {} }
  return parts.join('').split('\n').filter((l) => l.trim().startsWith('{')).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}

const files = process.argv.slice(2);
const report = [];
for (const file of files) {
  let events;
  try { events = readEvents(file); } catch { continue; }
  const turns = [];
  let cur = null;
  for (const ev of events) {
    if (ev.type === 'turn/start') cur = { start: ev.time, end: null, writes: 0 };
    if (ev.type === 'todo/write' && cur) cur.writes++;
    if (ev.type === 'turn/end' && cur) { cur.end = ev.time; turns.push(cur); cur = null; }
  }
  for (const turn of turns) {
    const duration = turn.end - turn.start;
    if (duration < 60000 || turn.writes < 2) continue;
    const tracker = new ProgressTracker({});
    const subset = events.filter((ev) => ev.time >= turn.start && ev.time <= turn.end);
    let idx = 0;
    const marks = [0.25, 0.5, 0.75, 0.9].map((f) => turn.start + duration * f);
    const out = [];
    let finalDone = 0; let finalTotal = 0;
    for (const t of marks) {
      while (idx < subset.length && subset[idx].time <= t) {
        tracker.observe('t', { type: subset[idx].type, time: subset[idx].time, data: subset[idx].data });
        idx++;
      }
      const snap = tracker.snapshotOne('t', t);
      finalDone = snap.done; finalTotal = snap.total;
      const actualLeft = Math.round((turn.end - t) / 1000);
      const pred = snap.etaMs == null ? null : Math.round(snap.etaMs / 1000);
      out.push(Math.round((t - turn.start) / 1000) + 's ' + snap.mode + ' ' + snap.done + '/' + snap.total + ' ' + Math.round(snap.progress * 100) + '% pred=' + pred + 's act=' + actualLeft + 's');
    }
    report.push('TURN ' + Math.round(duration / 1000) + 's writes=' + turn.writes + ' doneAtEnd=' + finalDone + '/' + finalTotal + '\n  ' + out.join('\n  '));
  }
}
console.log(report.join('\n'));
