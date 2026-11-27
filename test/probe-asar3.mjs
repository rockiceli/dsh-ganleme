import fs from 'node:fs';
const text = fs.readFileSync('F:\\Users\\Administrator\\AppData\\Local\\Programs\\DeepSeek Harness\\resources\\app.asar').toString('latin1');
for (const needle of ['text-delta', 'reasoning-delta']) {
  let at = text.indexOf(needle, 0); let n = 0;
  while (at !== -1 && n < 3) { console.log('=== ' + needle); console.log(JSON.stringify(text.slice(at - 420, at + 260))); at = text.indexOf(needle, at + 1); n++; }
}