/**
 * Static visual check for the "干了嘛" board rows.
 * Keeps the real CSS (extracted from client.js) so what you see here is what
 * the overlay paints; the markup mirrors the React tree (same class names).
 *
 *   node preview/build-board-preview.mjs  ->  preview/board.html
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const source = readFileSync(join(root, 'client.js'), 'utf8');

const cssStart = source.indexOf('const DONE_CSS = `');
if (cssStart < 0) throw new Error('DONE_CSS not found in client.js');
const cssEnd = source.indexOf('`;', cssStart);
if (cssEnd < 0) throw new Error('DONE_CSS tail not found in client.js');
const boardCss = source.slice(cssStart + 'const DONE_CSS = `'.length, cssEnd);
const whale = (source.match(/const WHALE_PATH = '([^']+)'/) || [])[1] || '';

const icon = (running) => `<svg class="pjo-done-whale ${running ? 'pjo-whale-run' : 'pjo-whale-done'}" viewBox="0 0 24 24" aria-hidden="true"><path d="${whale}" fill="currentColor"/></svg>`;

const bar = ({ pct, tone, text, indet }) => `<span class="pjo-prog"><span class="pjo-prog-bar${indet ? ' pjo-prog-indet' : ''}"><span class="pjo-prog-fill${tone ? ' ' + tone : ''}"${indet ? '' : ` style="width:${pct}%"`}></span></span><span class="pjo-prog-text">${text}</span></span>`;

const runningRow = ({ title, meta, prog }) => `<div class="pjo-done-row pjo-run-row">${icon(true)}<span class="pjo-done-texts"><span class="pjo-done-name">${title}</span><span class="pjo-done-meta pjo-running-meta">${meta}</span>${prog}</span></div>`;

const doneRow = ({ title, meta, grade, prog, note }) => `<div class="pjo-done-row">${icon(false)}<span class="pjo-done-texts"><span class="pjo-done-name">${title}${grade === '未评' ? '' : ''}</span><span class="pjo-done-meta">${meta}</span>${prog}</span><span class="pjo-grade ${grade === '未评' ? 'pjo-grade-empty' : grade === '夯' ? 'pjo-grade-top' : ''}"${grade === '夯' ? ` style="background:linear-gradient(92deg,#ffb020 0%,#ff6a00 45%,#ff2d55 100%);-webkit-background-clip:text;background-clip:text;color:transparent;border-color:rgba(255,120,40,.4)"` : grade === '拉' ? ' style="color:#a16207;border-color:rgba(161,98,7,.3);background:rgba(161,98,7,.13)"' : grade === '牛' ? ' style="color:#0ea5e9;border-color:rgba(14,165,233,.3);background:rgba(14,165,233,.13)"' : ''}>${grade}</span><button class="pjo-done-act">×</button></div>${note ? `<div class="pjo-note">${note}</div>` : ''}`;

const card = (theme) => `
<div class="pjo-done" data-theme="${theme}">
  <div class="pjo-done-card">
    <div class="pjo-done-head">
      ${icon(true)}
      <span class="pjo-done-title">干了嘛</span>
      <span class="pjo-done-badge">5</span>
      <span class="pjo-done-spacer"></span>
      <button class="pjo-done-statbtn">补评</button>
      <button class="pjo-done-statbtn">统计</button>
      <span class="pjo-done-chev">▾</span>
    </div>
    <div class="pjo-done-body">
      ${runningRow({ title: '实现任务实时进度条', meta: 'harness project · 正在干…', prog: bar({ pct: 47, text: '2/5 · 剩余 ≈ 38 秒' }) })}
      ${runningRow({ title: '拾星·任务进度条验收', meta: '未归类 · 正在干…', prog: bar({ pct: 63, tone: 'pjo-prog-wait', text: '1/3 · 等待中' }) })}
      ${runningRow({ title: '检查并修复问题', meta: 'harness project · 正在干…', prog: bar({ indet: true, text: '进行中 · 已 12 秒' }) })}
      ${doneRow({ title: '搭UP主赚钱思维学习与每日跟踪', meta: 'dsh-learning · 2 分钟前', grade: '夯', prog: bar({ pct: 100, tone: 'pjo-prog-done', text: '已完成 · 用时 4 分 12 秒' }) })}
      ${doneRow({ title: '修复插件装备界面同步更新', meta: 'harness project · 35 分钟前', grade: '拉', prog: bar({ pct: 100, tone: 'pjo-prog-done', text: '已完成 · 用时 1 分 08 秒' }), note: '面板与真实插件清单对不上，改完能一眼看全 39 个。' })}
      ${doneRow({ title: '缓存命中率排查', meta: '未归类 · 今天 09:10', grade: '牛', prog: bar({ pct: 100, tone: 'pjo-prog-done', text: '已完成 · 用时 2 分 31 秒' }) })}
      <div class="pjo-done-hint">2 个还在跑，别的都收工了</div>
    </div>
  </div>
</div>`;

const page = `<!doctype html><html><head><meta charset="utf-8"><title>干了嘛 · 每任务进度</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;padding:26px;display:flex;gap:26px;flex-wrap:wrap;justify-content:center;
    font-family:"Microsoft YaHei UI","Segoe UI",system-ui,sans-serif}
  [data-theme="dark"]{color-scheme:dark;
    --dsw-alias-label-primary:#f2f4f8;--dsw-alias-label-secondary:rgba(255,255,255,.72);
    --dsw-alias-label-tertiary:rgba(255,255,255,.5);--dsw-alias-bg-layer-2:#1d2027;
    --dsw-alias-border-l2:rgba(255,255,255,.14);color:#f2f4f8}
  [data-theme="light"]{color-scheme:light;
    --dsw-alias-label-primary:#1f2329;--dsw-alias-label-secondary:rgba(0,0,0,.66);
    --dsw-alias-label-tertiary:rgba(0,0,0,.45);--dsw-alias-bg-layer-2:#fcfcfd;
    --dsw-alias-border-l2:rgba(0,0,0,.16);color:#1f2329}
  .wrap{display:flex;flex-direction:column;gap:8px;align-items:center}
  .wrap > span{font-size:11px;opacity:.55}
  .pjo-done{position:static!important;right:auto!important;bottom:auto!important}
  ${boardCss}
</style></head><body>
  <div class="wrap"><span>dark</span>${card('dark')}</div>
  <div class="wrap"><span>light</span>${card('light')}</div>
</body></html>`;

mkdirSync(here, { recursive: true });
writeFileSync(join(here, 'board.html'), page, 'utf8');
console.log('wrote preview/board.html', page.length, 'bytes; css', boardCss.length);
