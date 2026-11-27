import fs from 'node:fs';
const asar = 'F:\\Users\\Administrator\\AppData\\Local\\Programs\\DeepSeek Harness\\resources\\app.asar';
const buf = fs.readFileSync(asar);
const text = buf.toString('latin1');
for (const needle of ['currentSelection', 'agentDefaultModel', 'getDefaultModel']) {
  let at = text.indexOf(needle); let n = 0;
  console.log('=== ' + needle + ' hits=' + (at === -1 ? 0 : 'many'));
  while (at !== -1 && n < 3) {
    console.log(JSON.stringify(text.slice(Math.max(0, at - 160), at + 160)).slice(0, 420));
    at = text.indexOf(needle, at + 1); n++;
  }
}
