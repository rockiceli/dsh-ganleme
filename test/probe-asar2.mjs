import fs from 'node:fs';
const buf = fs.readFileSync('F:\\Users\\Administrator\\AppData\\Local\\Programs\\DeepSeek Harness\\resources\\app.asar');
const text = buf.toString('latin1');
for (const needle of ['llm.stream(', 'for await (const chunk']) {
  let at = text.indexOf(needle, 0); let n = 0;
  while (at !== -1 && n < 4) {
    console.log('=== ' + needle + ' @' + at);
    console.log(JSON.stringify(text.slice(at - 300, at + 500)));
    at = text.indexOf(needle, at + 1); n++;
  }
}