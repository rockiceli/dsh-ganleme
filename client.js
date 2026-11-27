/**
 * Client half of @local/project-organizer (UI v2).
 *
 * Pure increments over the shipped sidebar:
 *  1. `sidebar.session.row.hover` — shows the session's project (workspace
 *     title + path) inside the hover card, or "未归类" plus its cwd.
 *  2. `sidebar.panellist` + keyed `main` — the "项目" panel.
 *
 * v2 changes: the panel owns its scrolling area; a row is no longer a giant
 * click target that opens a new draft window — rows expand in place to list
 * their sessions, and jumping stays on explicit buttons.
 */
window.__ModuleLoader__.load({
  id: '@local/project-organizer',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useMemo, useEffect, useRef } = React;
    const NS = 'project-organizer';
    const PANEL_ID = 'project-organizer';

    const zh = {
      'panel.title': '项目',
      'panel.label': '项目',
      'panel.open': '打开',
      'panel.new': '新对话',
      'panel.openSession': '打开',
      'panel.ungrouped': '未归类会话',
      'panel.sessions': '{count} 个会话',
      'panel.empty': '还没有项目工作区。在侧栏「添加工作区」为项目目录创建一个，之后会话会自动归入。',
      'hover.project': '项目',
      'hover.ungrouped': '未归类',
      // v2
      'panel.subtitle': '按工作区分组管理会话：行内展开查看会话，跳转都走按钮。',
      'panel.stat.projects': '{n} 个工作区',
      'panel.stat.sessions': '{n} 个会话',
      'panel.stat.ungrouped': '{n} 条未归类',
      'panel.search': '搜索项目、路径或会话…',
      'panel.showSessions': '展开会话',
      'panel.hideSessions': '收起会话',
      'panel.noSessions': '这个工作区还没有会话。',
      'panel.noMatch': '没有匹配的项目。',
      'panel.ungroupedHint': '这些会话没有归入任何工作区，仍可直接打开。',
      'panel.more': '展开全部 {n} 条',
      'panel.less': '收起',
      'panel.untitled': '未命名会话',
      'panel.emptyProjects': '还没有项目工作区',
      // v3
      'panel.recent': '最近会话',
      'panel.recentHint': '直接接着上次的活儿',
      'panel.matches': '匹配的会话',
      'panel.collapseAll': '全部收起',
      'panel.ungroupedShort': '未归类',
      'panel.openOne': '打开',
      'switch.tab': '开关',
      // v6 干了嘛
      'done.title': '干了嘛',
      'done.newTag': '新',
      'done.open': '打开这个会话',
      'done.dismiss': '从列表移除',
      'done.collapse': '收起',
      'done.expand': '展开',
      'done.stats': '统计',
      'done.statsHint': '看看总共评了多少、夯和拉各多少',
      'done.statsTitle': '一共 {n} 条评过',
      'done.statsFoot': '夯 {top} 条 · 拉 {bad} 条',
      'done.runningNow': '正在干…',
      'done.runningCount': '{n} 个还在跑',
      'done.unrated': '未评',
      'done.noSession': '这个会话不在了，跳不过去',
      'done.dragHint': '按住这里可以拖走',
      'done.hint': '点一下就看；顺手验收，别攒着',
      'done.hintJustNow': '刚收工，热乎的',
      'done.hintRunning': '{n} 个还在跑，别的都收工了',
      'done.rateBtn': '补评',
      'done.rateHint': '让模型把没评的会话补评一遍',
      'done.rateDone': '补评完成：{ok} 成功 / {fail} 没评上',
      'done.rateNone': '没有需要补评的会话',
      'done.rateRow': '补评这条',
      'done.prog': '{done}/{total} · 剩余 ≈ {eta}',
      'done.progWait': '{done}/{total} · 等待中',
      'done.progDone': '已完成 · 用时 {dur}',
      'done.progNoList': '进行中 · 已 {dur}',
      'done.doneOnly': '已完成',
    };
    const en = {
      'panel.title': 'Projects',
      'panel.label': 'Projects',
      'panel.open': 'Open',
      'panel.new': 'New chat',
      'panel.openSession': 'Open',
      'panel.ungrouped': 'Ungrouped sessions',
      'panel.sessions': '{count} sessions',
      'panel.empty': 'No project workspaces yet. Create one for a project directory from the sidebar, and sessions will join it automatically.',
      'hover.project': 'Project',
      'hover.ungrouped': 'Ungrouped',
      'panel.subtitle': 'Sessions grouped by workspace — expand a row to list them; jumps are explicit buttons.',
      'panel.stat.projects': '{n} workspaces',
      'panel.stat.sessions': '{n} sessions',
      'panel.stat.ungrouped': '{n} ungrouped',
      'panel.search': 'Search projects, paths or sessions…',
      'panel.showSessions': 'Show sessions',
      'panel.hideSessions': 'Hide sessions',
      'panel.noSessions': 'No sessions in this workspace yet.',
      'panel.noMatch': 'No matching projects.',
      'panel.ungroupedHint': 'These sessions belong to no workspace; you can still open them.',
      'panel.more': 'Show all {n}',
      'panel.less': 'Collapse',
      'panel.untitled': 'Untitled session',
      'panel.emptyProjects': 'No project workspaces yet',
      // v3
      'panel.recent': 'Recent sessions',
      'panel.recentHint': 'Pick up where you left off',
      'panel.matches': 'Matching sessions',
      'panel.collapseAll': 'Collapse all',
      'panel.ungroupedShort': 'Ungrouped',
      'panel.openOne': 'Open',
      'switch.tab': 'Switches',
      // v6 done board
      'done.title': 'Done!',
      'done.newTag': 'new',
      'done.open': 'Open this Session',
      'done.dismiss': 'Remove from list',
      'done.collapse': 'Collapse',
      'done.expand': 'Expand',
      'done.stats': 'Stats',
      'done.statsHint': 'How many were rated, and how many top vs bottom',
      'done.statsTitle': '{n} rated',
      'done.statsFoot': '{top} top · {bad} bottom',
      'done.runningNow': 'working…',
      'done.runningCount': '{n} still running',
      'done.unrated': 'unrated',
      'done.noSession': 'That session is gone, cannot jump',
      'done.dragHint': 'Hold here to drag me around',
      'done.hint': 'One click opens it; review while it is warm',
      'done.hintJustNow': 'Freshly finished',
      'done.hintRunning': '{n} still running; the rest are done',
      'done.rateBtn': 'Rate',
      'done.rateHint': 'Ask the model to rate the unrated sessions',
      'done.rateDone': 'Rated: {ok} ok / {fail} failed',
      'done.rateNone': 'Nothing unrated',
      'done.rateRow': 'Rate this one',
      'done.prog': '{done}/{total} · ~{eta} left',
      'done.progWait': '{done}/{total} · waiting',
      'done.progDone': 'done · took {dur}',
      'done.progNoList': 'running · {dur} in',
      'done.doneOnly': 'done',
    };

    function basename(path) {
      const parts = String(path || '').split(/[\\/]+/).filter(Boolean);
      return parts.length > 0 ? parts[parts.length - 1] : path;
    }

    const DEFAULT_TITLES = new Set(['Default workspace', '默认工作区', 'Untitled workspace', 'workspace.defaultName']);
    function displayTitle(workspace) {
      if (workspace.title && !DEFAULT_TITLES.has(workspace.title)) return workspace.title;
      return basename(workspace.path);
    }

    function timeAgo(iso) {
      if (!iso) return '';
      const t = typeof iso === 'number' ? iso : Date.parse(iso);
      if (!t || isNaN(t)) return '';
      const diff = Date.now() - t;
      const min = Math.round(diff / 60000);
      if (min < 1) return '刚刚';
      if (min < 60) return `${min} 分钟前`;
      const hr = Math.round(min / 60);
      if (hr < 24) return `${hr} 小时前`;
      const day = Math.round(hr / 24);
      if (day < 30) return `${day} 天前`;
      const d = new Date(t);
      return `${d.getMonth() + 1}/${d.getDate()}`;
    }

    const B = 'var(--dsw-alias-border-l2,rgba(128,128,128,.22))';
    const CSS = `
.pjo-root{
  flex:1 1 auto;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;
  background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#1f2329);
  font-family:inherit;line-height:1.5;box-sizing:border-box;
}
.pjo-root *{box-sizing:border-box}
.pjo-top{flex:0 0 auto;padding:18px 24px 12px;border-bottom:1px solid ${B};background:var(--dsw-alias-bg-base,#fff)}
.pjo-topline{display:flex;align-items:center;gap:10px;min-width:0}
.pjo-h1{font-size:16px;font-weight:650;letter-spacing:.2px;margin:0}
.pjo-sub{font-size:12px;color:var(--dsw-alias-label-tertiary,rgba(0,0,0,.5));margin-top:3px}
.pjo-stats{margin-left:auto;display:flex;gap:6px;align-items:center;flex:0 0 auto}
.pjo-chip{font-size:11px;padding:2px 8px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.1));
  color:var(--dsw-alias-label-secondary,rgba(0,0,0,.65));white-space:nowrap}
.pjo-chip.warn{color:var(--dsw-alias-state-warn-primary,#b26a00);background:rgba(178,106,0,.1)}
.pjo-tools{display:flex;gap:8px;margin-top:12px}
.pjo-search{flex:1 1 auto;height:28px;padding:0 10px;font-size:12px;border-radius:8px;border:1px solid ${B};
  background:var(--dsw-alias-bg-layer-1,transparent);color:inherit;outline:none}
.pjo-search:focus{border-color:var(--dsw-alias-brand-primary,#4f8cff)}
.pjo-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:16px 24px 40px}
.pjo-body::-webkit-scrollbar{width:10px}
.pjo-body::-webkit-scrollbar-thumb{background:var(--dsw-alias-scrollbar-bg-l1,rgba(128,128,128,.35));border-radius:6px;
  border:3px solid transparent;background-clip:content-box}
.pjo-list{display:flex;flex-direction:column;gap:8px;max-width:920px}
.pjo-row{border:1px solid ${B};border-radius:12px;background:var(--dsw-alias-bg-layer-1,transparent);overflow:hidden;
  transition:border-color .15s ease,box-shadow .15s ease}
.pjo-row:hover{border-color:var(--dsw-alias-border-l3,rgba(128,128,128,.4));box-shadow:0 1px 3px rgba(0,0,0,.05)}
.pjo-row.open{border-color:var(--dsw-alias-border-l3,rgba(128,128,128,.45))}
.pjo-main{display:flex;align-items:center;gap:10px;padding:10px 12px;min-width:0;cursor:pointer;user-select:none}
.pjo-ico{width:18px;height:18px;flex:0 0 auto;color:var(--dsw-alias-brand-primary,#4f8cff);opacity:.9}
.pjo-texts{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:1px}
.pjo-t{font-size:13px;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pjo-p{font-size:11px;color:var(--dsw-alias-label-caption,rgba(0,0,0,.42));overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pjo-c{font-size:11px;color:var(--dsw-alias-label-caption,rgba(0,0,0,.45));white-space:nowrap;flex:0 0 auto}
.pjo-acts{display:flex;gap:6px;flex:0 0 auto;opacity:.72;transition:opacity .15s ease}
.pjo-row:hover .pjo-acts,.pjo-row.open .pjo-acts,.pjo-acts:focus-within{opacity:1}
.pjo-btn{font-size:11px;height:24px;padding:0 9px;border-radius:7px;border:1px solid ${B};
  background:var(--dsw-alias-bg-layer-1,transparent);color:var(--dsw-alias-label-secondary,rgba(0,0,0,.7));cursor:pointer;white-space:nowrap}
.pjo-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.1));color:var(--dsw-alias-label-primary,#1f2329)}
.pjo-btn.primary{border-color:var(--dsw-alias-brand-primary,#4f8cff);color:var(--dsw-alias-brand-text,#2f6fe4);
  background:var(--dsw-alias-bg-layer-1,transparent)}
.pjo-btn.primary:hover{background:var(--dsw-alias-interactive-bg-hover-accent,rgba(79,140,255,.12));
  color:var(--dsw-alias-brand-text,#2f6fe4)}
.pjo-btn.link{border-color:transparent;background:transparent;color:var(--dsw-alias-link,#3b6fe0);padding:0 4px}
.pjo-caret{width:12px;flex:0 0 auto;color:var(--dsw-alias-label-caption,rgba(0,0,0,.4));transition:transform .15s}
.pjo-caret.open{transform:rotate(90deg)}
.pjo-sess{border-top:1px dashed ${B};padding:6px 12px 10px 40px;display:flex;flex-direction:column;gap:2px}
.pjo-sessRow{display:flex;align-items:center;gap:8px;padding:4px 6px;border-radius:6px;min-width:0}
.pjo-sessRow:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.08))}
.pjo-sessT{font-size:12px;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  color:var(--dsw-alias-label-secondary,rgba(0,0,0,.7))}
.pjo-sessW{font-size:10.5px;color:var(--dsw-alias-label-caption,rgba(0,0,0,.42));white-space:nowrap;flex:0 0 auto}
.pjo-note{font-size:11.5px;color:var(--dsw-alias-label-caption,rgba(0,0,0,.45));padding:2px 6px 6px}
.pjo-fold{margin-top:20px;max-width:920px}
.pjo-foldHead{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--dsw-alias-label-secondary,rgba(0,0,0,.62));
  cursor:pointer;user-select:none;padding:6px 2px;border-radius:8px}
.pjo-foldHead:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.08))}
.pjo-ugGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:6px;margin-top:8px}
.pjo-ugRow{display:flex;align-items:center;gap:8px;padding:6px 9px;border-radius:8px;border:1px solid ${B};
  background:var(--dsw-alias-bg-layer-1,transparent);min-width:0}
.pjo-ugRow:hover{border-color:var(--dsw-alias-border-l3,rgba(128,128,128,.4))}
.pjo-ugT{font-size:12px;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pjo-ugW{font-size:10.5px;color:var(--dsw-alias-label-caption,rgba(0,0,0,.42));white-space:nowrap}
.pjo-empty{padding:40px 8px;text-align:center}
.pjo-emptyT{font-size:13px;font-weight:600;margin-bottom:6px}
.pjo-emptyB{font-size:12px;color:var(--dsw-alias-label-tertiary,rgba(0,0,0,.5));line-height:1.7;max-width:520px;margin:0 auto}
.pjo-hover{display:flex;flex-direction:column;gap:2px;font-size:12px;line-height:16px;min-width:0}
.pjo-hover>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* v3：最近会话 / 匹配会话 */
.pjo-sec{max-width:920px;margin:0 0 20px}
.pjo-secHead{display:flex;align-items:baseline;gap:8px;margin:0 2px 8px;font-size:12.5px;font-weight:650;
  color:var(--dsw-alias-label-secondary,rgba(0,0,0,.72))}
.pjo-secHint{font-weight:400;font-size:11px;color:var(--dsw-alias-label-caption,rgba(0,0,0,.42))}
.pjo-secCount{margin-left:auto;font-size:11px;font-weight:400;color:var(--dsw-alias-label-caption,rgba(0,0,0,.42))}
.pjo-recentGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:6px}
.pjo-rcRow{display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:8px;border:1px solid ${B};
  background:var(--dsw-alias-bg-layer-1,transparent);min-width:0}
.pjo-rcRow:hover{border-color:var(--dsw-alias-border-l3,rgba(128,128,128,.4));
  background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.06))}
.pjo-rcT{font-size:12px;font-weight:600;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;
  white-space:nowrap;color:var(--dsw-alias-label-primary,#1f2329)}
.pjo-rcW{font-size:10.5px;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  color:var(--dsw-alias-brand-text,#2f6fe4);flex:0 0 auto}
.pjo-rcTime{font-size:10.5px;color:var(--dsw-alias-label-caption,rgba(0,0,0,.42));white-space:nowrap;flex:0 0 auto}
.pjo-rcBtn{opacity:0;transition:opacity .12s ease}
.pjo-rcRow:hover .pjo-rcBtn,.pjo-rcRow:focus-within .pjo-rcBtn{opacity:1}
@media (hover:none){.pjo-rcBtn{opacity:1}}
`;

    /* Global sidebar density: the shipped rows are 32/34px tall, which makes a
       long Workspace list scroll past the fold. Shave a few pixels per row so
       more Sessions fit; selectors use the shipped CSS-module suffix and simply
       stop matching if a future build renames them. */
    const SIDEBAR_CSS = `
html [class*="wnFoaW_sessionRow"]{height:27px}
html [class*="wnFoaW_projectRow"]{height:30px}
html [class*="wnFoaW_sessionRow"] [class*="wnFoaW_title"]{font-size:12.5px;line-height:17px}
html [class*="wnFoaW_projectRow"] [class*="wnFoaW_title"]{font-size:13px;line-height:18px}
html [class*="wnFoaW_sessionRow"] [class*="wnFoaW_time"]{font-size:9px;line-height:12px}
`;

    function FolderIcon() {
      return h('svg', { className: 'pjo-ico', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7 },
        h('path', { d: 'M3 7a2 2 0 0 1 2-2h3.5l2 2H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z' }),
        h('path', { d: 'M3 10h18' })
      );
    }

    function sessionTitle(summary) {
      if (!summary) return '';
      return summary.title || summary.name || summary.id || '';
    }
    function sessionWhen(summary) {
      if (!summary) return '';
      return timeAgo(summary.updatedAt || summary.lastActiveAt || summary.createdAt || summary.at);
    }
    /** Sortable timestamp for a Session summary (0 when unknown). */
    function sessionTime(summary) {
      if (!summary) return 0;
      const raw = summary.updatedAt || summary.lastActiveAt || summary.createdAt || summary.at;
      if (!raw) return 0;
      const t = typeof raw === 'number' ? raw : Date.parse(raw);
      return t && !isNaN(t) ? t : 0;
    }
    /** Newest Session timestamp in a Workspace; 0 when it has none. */
    function workspaceTime(workspace, sessions) {
      let max = 0;
      for (const id of workspace.sessionIds || []) {
        const t = sessionTime((sessions.byId || {})[id]);
        if (t > max) max = t;
      }
      return max;
    }

    // ── v6：干了嘛（shell.overlay 常驻完工/评级列表，可拖动）────────────────
    /* Frame-wide board: shows what just finished and what is still running.
       The whale mark is DeepSeek's own logo; running rows swim, finished rows
       wear their verdict. Verdicts come from `ratings.json` through one
       read-only route the host half registers, so no click / copy-paste is
       needed to see a grade: the assistant writes the file, the board polls. */
    const DONE_LOG_KEY = 'pjo.done.log';
    const DONE_COLLAPSED_KEY = 'pjo.done.collapsed';
    const DONE_POS_KEY = 'pjo.done.pos2';
    const DONE_MAX = 20;
    const DONE_KEEP_MS = 3 * 24 * 3600 * 1000;
    const DONE_RUNNING_MAX = 3;

    /** DeepSeek whale mark (simple-icons "deepseek", 24x24). */
    const WHALE_PATH = 'M23.748 4.651c-.254-.124-.364.113-.512.233-.051.04-.094.09-.137.137-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.155-.708-.311-.955-.65-.172-.24-.219-.509-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.094.172.187.129.323-.082.28-.18.553-.266.833-.055.179-.137.218-.328.14a5.5 5.5 0 0 1-1.737-1.179c-.857-.828-1.631-1.743-2.597-2.46a12 12 0 0 0-.689-.47c-.985-.957.13-1.743.387-1.836.27-.098.094-.433-.778-.428-.872.003-1.67.295-2.687.685a3 3 0 0 1-.465.136 9.6 9.6 0 0 0-2.883-.101c-1.885.21-3.39 1.1-4.497 2.622C.082 8.776-.231 10.854.152 13.02c.403 2.284 1.568 4.175 3.36 5.653 1.857 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.132-.284 4.994-1.86.47.234.962.328 1.78.398.629.058 1.235-.031 1.705-.129.735-.155.684-.836.418-.961-2.155-1.004-1.682-.595-2.112-.926 1.095-1.295 2.768-3.598 3.284-6.733.05-.346.115-.834.108-1.114-.004-.171.035-.238.23-.257a4.2 4.2 0 0 0 1.545-.475c1.397-.763 1.96-2.016 2.093-3.517.02-.23-.004-.467-.247-.588M11.58 18.168c-2.088-1.642-3.101-2.183-3.52-2.16-.39.024-.32.472-.234.763.09.288.207.487.371.74.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.168-1.361-.801-2.5-1.86-3.301-3.306-.775-1.393-1.225-2.888-1.299-4.482-.02-.385.094-.522.477-.592a4.7 4.7 0 0 1 1.53-.038c2.131.311 3.946 1.264 5.467 2.774.868.86 1.525 1.887 2.202 2.89.72 1.066 1.494 2.082 2.48 2.915.348.291.626.513.892.677-.802.09-2.14.109-3.055-.615zm1.001-6.44a.306.306 0 0 1 .415-.287.3.3 0 0 1 .113.074.3.3 0 0 1 .086.214c0 .17-.136.307-.308.307a.303.303 0 0 1-.306-.307m3.11 1.596c-.2.081-.4.151-.591.16a1.25 1.25 0 0 1-.798-.254c-.274-.23-.47-.358-.551-.758a1.7 1.7 0 0 1 .015-.588c.07-.327-.007-.537-.238-.727-.188-.156-.426-.199-.689-.199a.6.6 0 0 1-.254-.078.253.253 0 0 1-.114-.358 1 1 0 0 1 .192-.21c.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.392.451.462.576.685.915.176.264.336.536.446.848.066.194-.02.353-.25.45';

    /* 夯 → 拉. Each verdict keeps its own colour so a glance is enough. */
    const GRADES = [
      { key: '夯', color: '#ff5a1f', bg: 'rgba(255,90,31,.12)', grad: 'linear-gradient(92deg,#ffb020 0%,#ff6a00 42%,#ff2d55 100%)' },
      { key: '人上人', color: '#8b5cf6', bg: 'rgba(139,92,246,.13)' },
      { key: '牛', color: '#0ea5e9', bg: 'rgba(14,165,233,.13)' },
      { key: 'npc', color: '#8a94a6', bg: 'rgba(138,148,166,.16)' },
      { key: '拉', color: '#a16207', bg: 'rgba(161,98,7,.13)' },
    ];
    const GRADE_MAP = {};
    for (const item of GRADES) GRADE_MAP[item.key] = item;

    /* Baked-in copy of ratings.json so the board still shows verdicts when the
       host route is not live yet (the host half needs a restart to register). */
    const RATINGS_FALLBACK = {
  "updated": "2026-11-12T09:06:00+08:00",
  "grades": ["夯", "人上人", "牛", "npc", "拉"],
  "ratings": [
    {
      "title": "优化对话管理与人设修复",
      "grade": "夯",
      "at": "2026-11-12T09:06:00+08:00",
      "note": "会话管理、插件商店、插件开关、人设补丁、完工浮层一整套都落地了，绕了远路但真的把体验抬了一档。"
    },
    {
      "title": "归档后会话仍可打开对话",
      "grade": "人上人",
      "at": "2026-11-12T06:40:00+08:00",
      "note": "把「归档后打不开、还被弹回新会话」的硬毛病修了，顺手补了离线用例。"
    },
    {
      "title": "缓存命中率优化问题排查",
      "grade": "牛",
      "at": "2026-11-11T22:10:00+08:00",
      "note": "顺着命中率异常查到根因，给了能直接改的方案。"
    },
    {
      "title": "整理 skill 并复盘节省 token",
      "grade": "牛",
      "at": "2026-11-11T20:30:00+08:00",
      "note": "把技能库理干净、去掉重复入口，长期省 token，属于慢功夫但有回报。"
    },
    {
      "title": "每日 token 复盘",
      "grade": "npc",
      "at": "2026-11-11T22:45:00+08:00",
      "note": "例行公事，数字报了一遍，没有得出能改的结论。"
    },
    {
      "title": "你是本机统一技能库的审计员",
      "grade": "npc",
      "at": "2026-11-12T02:20:00+08:00",
      "note": "审计跑完没有落地动作，价值停在「知道」。"
    },
    {
      "title": "鱼搭子插件电话功能数据",
      "grade": "npc",
      "at": "2026-11-12T01:10:00+08:00",
      "note": "看了看数据，没改任何东西。"
    },
    {
      "title": "鱼搭子插件下载",
      "grade": "拉",
      "at": "2026-11-11T21:22:00+08:00",
      "note": "下载折腾半天没解决问题，纯烧 token 和时间。"
    },
    {
      "title": "你在 Windows 工作目录",
      "grade": "npc",
      "at": "2026-11-11T23:10:00+08:00",
      "note": "问得比较泛，答得也泛，基本没产生可复用成果。"
    }
  ]
};

    const DONE_CSS = `
.pjo-done{position:fixed;right:16px;bottom:150px;z-index:2147482900;display:flex;flex-direction:column;align-items:flex-end;
  gap:6px;pointer-events:none;font-family:inherit;color:var(--dsw-alias-label-primary,#1f2329)}
.pjo-done-card{pointer-events:auto;user-select:none;touch-action:none;-webkit-app-region:no-drag;width:304px;max-width:calc(100vw - 40px);max-height:min(56vh,470px);display:flex;flex-direction:column;
  border-radius:16px;overflow:hidden;background:var(--dsw-alias-bg-layer-2,rgba(252,252,253,.95));
  -webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.24));
  box-shadow:0 12px 34px rgba(0,0,0,.17),0 1px 3px rgba(0,0,0,.06)}
.pjo-done-card.pjo-done-collapsed{width:auto;min-width:176px}
.pjo-done-head{display:flex;align-items:center;gap:7px;padding:8px 10px;cursor:grab;user-select:none;-webkit-app-region:no-drag}
.pjo-done-head:active{cursor:grabbing}
.pjo-done-head:hover{background:rgba(128,128,128,.07)}
.pjo-done-whale{width:17px;height:17px;flex:0 0 auto;color:#4c6ef5}
.pjo-whale-run{animation:pjoWhaleBob 1.5s ease-in-out infinite;transform-origin:50% 60%}
.pjo-whale-done{color:#9aa4b2}
@keyframes pjoWhaleBob{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-2px) rotate(-7deg)}}
.pjo-bubble{animation:pjoBubble 1.9s ease-in-out infinite}
@keyframes pjoBubble{0%{opacity:0;transform:translateY(1.5px)}35%{opacity:.85}100%{opacity:0;transform:translateY(-2.5px)}}
.pjo-done-title{font-size:12.5px;font-weight:700;letter-spacing:.3px}
.pjo-done-badge{font-size:10px;line-height:16px;padding:0 6px;border-radius:999px;background:rgba(46,160,67,.15);color:#2ea043;font-weight:650}
.pjo-done-spacer{margin-left:auto}
.pjo-done-statbtn{font-size:10px;line-height:16px;border:none;background:rgba(128,128,128,.12);color:inherit;padding:0 7px;
  border-radius:999px;cursor:pointer;font-family:inherit;opacity:.85}
.pjo-done-statbtn:hover{background:rgba(128,128,128,.22)}
.pjo-done-chev{font-size:10px;opacity:.45}
.pjo-done-body{overflow-y:auto;overscroll-behavior:contain;padding:0 6px 5px;display:flex;flex-direction:column;gap:1px}
.pjo-done-row{display:flex;align-items:center;gap:8px;padding:6px;border-radius:10px;cursor:pointer;min-width:0}
.pjo-done-row:hover{background:rgba(128,128,128,.1)}
.pjo-done-texts{min-width:0;flex:1 1 auto;display:flex;flex-direction:column;gap:1px}
.pjo-done-name{font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pjo-run-row .pjo-done-name{color:#4c6ef5}
.pjo-done-meta{font-size:10.5px;color:var(--dsw-alias-label-tertiary,rgba(0,0,0,.5));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pjo-running-meta{animation:pjoBlink 1.5s ease-in-out infinite}
@keyframes pjoBlink{0%,100%{opacity:.45}50%{opacity:1}}
.pjo-done-new{font-size:9.5px;line-height:14px;padding:0 5px;margin-left:5px;border-radius:999px;background:rgba(76,110,245,.13);
  color:#4c6ef5;font-weight:650;white-space:nowrap}
.pjo-grade{font-size:9.5px;line-height:15px;padding:0 6px;border-radius:999px;font-weight:800;white-space:nowrap;
  border:1px solid transparent;flex:0 0 auto;cursor:default}
.pjo-grade-top{font-size:11.5px;line-height:17px;padding:0 7px;font-weight:900;letter-spacing:.6px;cursor:pointer;
  background:linear-gradient(92deg,#ffb020 0%,#ff6a00 45%,#ff2d55 100%);-webkit-background-clip:text;background-clip:text;
  color:transparent;border-color:rgba(255,120,40,.4);filter:drop-shadow(0 1px 5px rgba(255,90,31,.4))}
.pjo-grade-empty{font-size:9.5px;color:var(--dsw-alias-label-tertiary,rgba(0,0,0,.38));border-color:rgba(128,128,128,.3);
  background:transparent;font-weight:500}
.pjo-done-act{flex:0 0 auto;border:none;background:transparent;color:var(--dsw-alias-label-tertiary,rgba(0,0,0,.4));font-size:11px;
  padding:2px 5px;border-radius:6px;cursor:pointer;opacity:0;font-family:inherit}
.pjo-done-row:hover .pjo-done-act{opacity:1}
.pjo-done-act:hover{background:rgba(128,128,128,.16);color:inherit}
.pjo-note{margin:-2px 6px 5px 30px;font-size:10.5px;line-height:1.5;color:var(--dsw-alias-label-secondary,rgba(0,0,0,.6));
  background:rgba(128,128,128,.07);border-left:2px solid rgba(255,120,40,.55);padding:4px 8px;border-radius:0 8px 8px 0}
.pjo-stats{border-top:1px solid rgba(128,128,128,.16);padding:7px 10px 8px;display:flex;flex-direction:column;gap:3px}
.pjo-stats-title{font-size:10px;opacity:.55;margin-bottom:1px}
.pjo-stats-row{display:flex;align-items:center;gap:6px;font-size:10.5px;cursor:pointer;border-radius:6px;padding:1px 2px}
.pjo-stats-row:hover{background:rgba(128,128,128,.09)}
.pjo-stats-chev{width:9px;font-size:8px;opacity:.45;flex:0 0 auto;transition:transform .15s ease}
.pjo-stats-row.pjo-open .pjo-stats-chev{transform:rotate(90deg)}
.pjo-stats-sublist{display:flex;flex-direction:column;gap:1px;margin:1px 0 3px 16px;animation:pjoSlideIn .16s ease-out}
@keyframes pjoSlideIn{from{opacity:0;transform:translateY(-3px)}to{opacity:1;transform:none}}
.pjo-stats-sub{display:flex;flex-direction:column;gap:1px;text-align:left;border:none;background:transparent;color:inherit;
  font-family:inherit;padding:3px 6px;border-radius:7px;cursor:pointer;min-width:0}
.pjo-stats-sub:hover{background:rgba(128,128,128,.12)}
.pjo-stats-sub-name{font-size:11px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pjo-stats-sub-note{font-size:9.5px;opacity:.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* ── sidebar nav: compact rows, 收纳, live badges ── */
html[data-pjo-navfold="1"] [data-pjo-nav] button[aria-label="星汐"],
html[data-pjo-navfold="1"] [data-pjo-nav] button[aria-label="上下文洞察"],
html[data-pjo-navfold="1"] [data-pjo-nav] button[aria-label="项目洞察"]{display:none!important}
[data-pjo-nav] button[aria-label]{min-height:26px}
[data-pjo-nav] button[aria-label]>span:last-child{font-size:12.5px}
/* leave a small band under the nav for the floating fold toggle */
html[data-pjo-side="1"] [class*="regionArea"]{padding-top:26px}
[data-pjo-nav] button.pjo-nav-live{position:relative;border-radius:8px;box-shadow:inset 0 0 0 1px rgba(76,110,245,.25)}
[data-pjo-nav] button.pjo-nav-live::after{content:"";position:absolute;left:4px;right:4px;bottom:2px;height:2px;border-radius:2px;
  background:linear-gradient(90deg,rgba(76,110,245,0),rgba(76,110,245,.85),rgba(76,110,245,0));
  background-size:200% 100%;animation:pjoNavSweep 1.8s linear infinite;pointer-events:none}
@keyframes pjoNavSweep{0%{background-position:200% 0}100%{background-position:-200% 0}}
/* overlay-painted counters: fixed layer, nothing injected into React's DOM */
.pjo-side-marks{position:fixed;inset:0;pointer-events:none;z-index:2147482000;font-family:inherit}
.pjo-side-badge{position:absolute;min-width:15px;height:15px;padding:0 4px;border-radius:999px;background:rgba(76,110,245,.16);
  color:#4c6ef5;font-size:9.5px;font-weight:800;line-height:15px;text-align:center;font-variant-numeric:tabular-nums;
  animation:pjoBadgePop .28s cubic-bezier(.2,1.6,.4,1)}
.pjo-side-badge-new{background:linear-gradient(92deg,#ffb020,#ff5a1f);color:#fff;box-shadow:0 1px 6px rgba(255,90,31,.45)}
@keyframes pjoBadgePop{0%{transform:scale(.5);opacity:0}100%{transform:scale(1);opacity:1}}
.pjo-side-count{position:absolute;pointer-events:none;font-size:10px;font-weight:700;line-height:14px;padding:1px 6px;border-radius:999px;
  background:rgba(128,128,128,.10);color:var(--dsw-alias-label-tertiary,rgba(0,0,0,.42));
  font-variant-numeric:tabular-nums;opacity:.9;transition:opacity .14s ease}
.pjo-side-count[data-hover="1"]{opacity:0}
.pjo-nav-toggle{position:absolute;pointer-events:auto;padding:3px 8px;border:1px dashed rgba(128,128,128,.32);border-radius:7px;
  background:var(--dsw-alias-bg-layer-2,rgba(252,252,253,.92));color:var(--dsw-alias-label-secondary,rgba(0,0,0,.62));
  font-family:inherit;font-size:10.5px;opacity:.72;cursor:pointer;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.06)}
.pjo-nav-toggle:hover{opacity:1;background:rgba(128,128,128,.08)}

.pjo-stats-bar{flex:1 1 auto;height:5px;border-radius:999px;background:rgba(128,128,128,.14);overflow:hidden}
.pjo-stats-fill{display:block;height:100%;border-radius:999px}
.pjo-stats-num{width:18px;text-align:right;font-variant-numeric:tabular-nums;font-weight:700}
.pjo-stats-pct{width:30px;text-align:right;opacity:.5;font-variant-numeric:tabular-nums}
.pjo-stats-foot{font-size:10px;opacity:.55;margin-top:2px}
.pjo-done-hint{font-size:10px;color:var(--dsw-alias-label-tertiary,rgba(0,0,0,.42));padding:3px 9px 5px}
.pjo-done-run{pointer-events:auto;-webkit-app-region:no-drag;display:flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;font-size:11px;
  background:var(--dsw-alias-bg-layer-2,rgba(252,252,253,.94));border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.24));
  box-shadow:0 3px 14px rgba(0,0,0,.1);color:var(--dsw-alias-label-secondary,rgba(0,0,0,.62))}
.pjo-done-pulse{width:7px;height:7px;border-radius:50%;background:#4c6ef5;flex:0 0 auto;animation:pjoPulse 1.6s ease-out infinite}
@keyframes pjoPulse{0%{box-shadow:0 0 0 0 rgba(76,110,245,.5)}70%{box-shadow:0 0 0 7px rgba(76,110,245,0)}100%{box-shadow:0 0 0 0 rgba(76,110,245,0)}}
.pjo-done-toast{pointer-events:auto;font-size:11px;padding:4px 11px;border-radius:999px;background:rgba(31,35,41,.92);color:#fff}
/* v9 每任务进度条：细、安静，只在需要时说话 */
.pjo-prog{display:flex;align-items:center;gap:6px;margin-top:3px;min-width:0}
.pjo-prog-bar{flex:1 1 auto;height:4px;border-radius:999px;background:rgba(128,128,128,.18);overflow:hidden;position:relative;min-width:40px}
.pjo-prog-fill{display:block;height:100%;width:0;border-radius:999px;
  background:linear-gradient(90deg,#4c6ef5,#7b96ff);transition:width .55s cubic-bezier(.22,1,.36,1)}
.pjo-prog-fill.pjo-prog-wait{background:linear-gradient(90deg,#e8b23a,#d9930f)}
.pjo-prog-fill.pjo-prog-done{background:linear-gradient(90deg,#3fb950,#2ea043)}
.pjo-prog-bar.pjo-prog-indet .pjo-prog-fill{width:38%;animation:pjoProgSlide 1.5s cubic-bezier(.45,0,.25,1) infinite}
@keyframes pjoProgSlide{0%{transform:translateX(-105%)}100%{transform:translateX(275%)}}
.pjo-prog-text{font-size:9.5px;line-height:11px;color:var(--dsw-alias-label-tertiary,rgba(0,0,0,.45));
  white-space:nowrap;font-variant-numeric:tabular-nums;flex:0 0 auto}
.pjo-run-row .pjo-prog-text{color:rgba(76,110,245,.85)}
@media (prefers-reduced-motion: reduce){
  .pjo-prog-fill{transition:none}
  .pjo-prog-bar.pjo-prog-indet .pjo-prog-fill{animation:none;width:100%;opacity:.5}
}
`;

    function readDoneLog() {
      try {
        const raw = JSON.parse(localStorage.getItem(DONE_LOG_KEY) || '{}');
        return raw && typeof raw === 'object' ? raw : {};
      } catch (err) { return {}; }
    }
    function writeDoneLog(value) {
      try { localStorage.setItem(DONE_LOG_KEY, JSON.stringify(value)); } catch (err) { /* quota / private mode */ }
    }
    function readDoneCollapsed() {
      try { return localStorage.getItem(DONE_COLLAPSED_KEY) === '1'; } catch (err) { return false; }
    }
    function writeDoneCollapsed(value) {
      try { localStorage.setItem(DONE_COLLAPSED_KEY, value ? '1' : '0'); } catch (err) { /* ignore */ }
    }
    /* Keep the card out of the window's top draggable strip (the menu bar
       swallows pointer events there) and inside the viewport. */
    function safeDonePos(value) {
      if (!value || typeof value.left !== 'number' || typeof value.top !== 'number') return null;
      const vw = window.innerWidth || 1200;
      const vh = window.innerHeight || 800;
      if (value.top < 48 || value.left < 0) return null;
      return {
        left: Math.min(value.left, Math.max(0, vw - 320)),
        top: Math.min(value.top, Math.max(48, vh - 120)),
      };
    }
    function readDonePos() {
      try {
        const raw = JSON.parse(localStorage.getItem(DONE_POS_KEY) || 'null');
        return safeDonePos(raw);
      } catch (err) { /* ignore */ }
      return null;
    }
    function writeDonePos(value) {
      try {
        if (value) localStorage.setItem(DONE_POS_KEY, JSON.stringify(value));
        else localStorage.removeItem(DONE_POS_KEY);
      } catch (err) { /* ignore */ }
    }

    /** DeepSeek whale: swimming while work runs, plain when it is done. */
    function WhaleIcon({ running }) {
      return h('svg', {
        className: 'pjo-done-whale ' + (running ? 'pjo-whale-run' : 'pjo-whale-done'),
        viewBox: '0 0 24 24',
        'aria-hidden': 'true',
        focusable: 'false',
      },
        running ? h('g', null,
          h('circle', { className: 'pjo-bubble', cx: 7.4, cy: 4.1, r: 0.85, fill: '#7aa7ff' }),
          h('circle', { className: 'pjo-bubble', cx: 9.6, cy: 2.4, r: 0.6, fill: '#9ec1ff', style: { animationDelay: '.5s' } })) : null,
        h('path', { d: WHALE_PATH, fill: 'currentColor' }));
    }

    /** Frame-wide completion board; drag it anywhere, grades are precomputed. */
    function DoneBoard({ useSessions, useWorkspaces, useSessionStatus, onOpenSession, getRatings, rateSessions, t }) {
      const sessions = useSessions((state) => state);
      const workspaces = useWorkspaces((state) => state.items);
      const statuses = useSessionStatus((state) => state);
      const [log, setLog] = useState(readDoneLog);
      const [collapsed, setCollapsed] = useState(readDoneCollapsed);
      const [statsOpen, setStatsOpen] = useState(false);
      const [expandedGrade, setExpandedGrade] = useState('');
      const [pos, setPos] = useState(readDonePos);
      const dragRef = useRef(null);
      const [ratings, setRatings] = useState(RATINGS_FALLBACK);
      const [openNote, setOpenNote] = useState('');
      const [toast, setToast] = useState('');
      const [ratingBusy, setRatingBusy] = useState(false);
      /* v9: per-session progress snapshots from the host (real event times). */
      const [progMap, setProgMap] = useState(null);
      const logRef = useRef(log);
      logRef.current = log;
      const prevRunning = useRef(null);
      const seeded = useRef(false);
      const cardRef = useRef(null);
      const movedRef = useRef(false);
      const suppressClickRef = useRef(false);

      const byId = (sessions && sessions.byId) || {};
      const ids = (sessions && sessions.ids) || [];

      const stamp = (entries) => {
        const next = Object.assign({}, entries);
        const cutoff = Date.now() - DONE_KEEP_MS;
        const kept = Object.keys(next)
          .filter((id) => next[id] && next[id].at > cutoff)
          .sort((a, b) => next[b].at - next[a].at)
          .slice(0, DONE_MAX);
        const pruned = {};
        for (const id of kept) pruned[id] = next[id];
        return pruned;
      };

      /* Verdicts come from the host route; poll so a freshly written rating
         shows up without reloading the page. */
      useEffect(() => {
        let alive = true;
        const load = () => {
          try {
            const pending = typeof getRatings === 'function' ? getRatings() : null;
            Promise.resolve(pending)
              .then((data) => { if (alive && data && Array.isArray(data.ratings)) setRatings(data); })
              .catch(() => {});
          } catch (err) { /* older host without the route */ }
        };
        load();
        const timer = setInterval(load, 20000);
        return () => { alive = false; clearInterval(timer); };
      }, []);

      /* v9: the board polls one read-only route; the host answers with a bar +
         ETA per session computed from real event timestamps. Polling beats a
         local timer because only the host knows when an item really finished. */
      useEffect(() => {
        let alive = true;
        const load = () => {
          try {
            const pending = fetch('/project-organizer/progress', { cache: 'no-store' });
            Promise.resolve(pending)
              .then((res) => (res && typeof res.json === 'function' ? res.json() : null))
              .then((data) => { if (alive && data && data.items) setProgMap(data); })
              .catch(() => {});
          } catch (err) { /* older host: rows keep the indeterminate bar */ }
        };
        load();
        const timer = setInterval(load, 1500);
        return () => { alive = false; clearInterval(timer); };
      }, []);

      /* Drag: the header is the handle, the position persists locally.
         Plain window listeners (no pointer capture) keep a plain click event
         intact, so fold/unfold still fires reliably; a moved press sets a
         suppress flag so it does not count as a click. */
      const endDrag = () => {
        if (!dragRef.current) return;
        dragRef.current = null;
        setPos((value) => { writeDonePos(value); return value; });
        if (movedRef.current) {
          suppressClickRef.current = true;
          window.setTimeout(() => { suppressClickRef.current = false; }, 400);
        }
      };
      const moveDrag = (event) => {
        const state = dragRef.current;
        if (!state) return;
        const card = cardRef.current;
        const width = (card && card.offsetWidth) || 300;
        const height = (card && card.offsetHeight) || 200;
        const maxLeft = Math.max(0, (window.innerWidth || 1200) - width - 6);
        const maxTop = Math.max(0, (window.innerHeight || 800) - height - 6);
        const left = Math.min(Math.max(0, state.left + event.clientX - state.startX), maxLeft);
        const top = Math.min(Math.max(48, state.top + event.clientY - state.startY), maxTop);
        if (Math.abs(left - state.left) + Math.abs(top - state.top) > 2) movedRef.current = true;
        setPos({ left, top });
      };

      /* Window-level listeners finish the drag even when the pointer leaves the
         card or the window loses focus mid-drag. */
      useEffect(() => {
        const onUp = () => endDrag();
        window.addEventListener('pointermove', moveDrag);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        window.addEventListener('blur', onUp);
        return () => {
          window.removeEventListener('pointermove', moveDrag);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          window.removeEventListener('blur', onUp);
        };
      }, []);

      /* Seed once from recent Session activity so the board is not empty until
         the first running -> idle flip in this window. */
      useEffect(() => {
        if (seeded.current) return;
        seeded.current = true;
        const fresh = Object.assign({}, logRef.current);
        const now = Date.now();
        for (const id of ids) {
          const session = byId[id];
          if (!session || session.blank || session.archived) continue;
          if (fresh[id]) continue;
          const at = sessionTime(session);
          if (at && now - at < DONE_KEEP_MS) fresh[id] = { at };
        }
        const next = stamp(fresh);
        if (Object.keys(next).length !== Object.keys(logRef.current).length) {
          setLog(next);
          writeDoneLog(next);
        }
      }, [ids.length]);

      /* Track running -> idle transitions as real finishing times. */
      useEffect(() => {
        const running = new Set();
        let changed = false;
        const next = Object.assign({}, logRef.current);
        for (const id of ids) {
          const session = byId[id];
          if (!session || session.blank || session.archived || session.origin === 'subagent') continue;
          const status = statuses && statuses.get ? statuses.get(id) : undefined;
          const isRunning = status ? status.running === true : session.running === true;
          if (isRunning) running.add(id);
          else if (prevRunning.current && prevRunning.current.has(id)) {
            next[id] = { at: Date.now() };
            changed = true;
          }
        }
        prevRunning.current = running;
        if (changed) {
          const stamped = stamp(next);
          setLog(stamped);
          writeDoneLog(stamped);
        }
      }, [sessions, statuses]);

      useEffect(() => {
        if (!toast) return undefined;
        const timer = setTimeout(() => setToast(''), 2200);
        return () => clearTimeout(timer);
      }, [toast]);

      /* v8 补评: ask the host to rate one id, or every unrated when id is
         omitted. Results refresh the polled sheet a beat later. */
      const requestRate = (id) => {
        if (ratingBusy || typeof rateSessions !== 'function') return;
        setRatingBusy(true);
        Promise.resolve(rateSessions(id))
          .then((data) => {
            const results = (data && data.results) || [];
            const ok = results.filter((r) => r && r.ok).length;
            const fail = results.length - ok;
            setToast(results.length
              ? t('done.rateDone', { ok, fail })
              : t('done.rateNone'));
            if (typeof getRatings === 'function') {
              Promise.resolve(getRatings())
                .then((fresh) => { if (fresh && Array.isArray(fresh.ratings)) setRatings(fresh); })
                .catch(() => {});
            }
          })
          .catch(() => setToast(t('done.rateNone')))
          .finally(() => setRatingBusy(false));
      };

      const runningIds = ids
        .filter((id) => {
          const session = byId[id];
          if (!session || session.blank || session.archived || session.origin === 'subagent') return false;
          const status = statuses && statuses.get ? statuses.get(id) : undefined;
          const isRunning = status ? status.running === true : session.running === true;
          const waiting = !!(status && status.pendingInteraction !== undefined);
          return isRunning || waiting;
        })
        .slice(0, DONE_RUNNING_MAX);
      const runningCount = runningIds.length;

      const now = Date.now();
      const finishedAt = (id) => (log[id] && log[id].at) || sessionTime(byId[id]);
      const rows = ids
        .filter((id) => {
          const session = byId[id];
          return session && !session.blank && !session.archived && log[id] && runningIds.indexOf(id) < 0;
        })
        .sort((a, b) => finishedAt(b) - finishedAt(a))
        .slice(0, 5);
      const unread = (id) => {
        const status = statuses && statuses.get ? statuses.get(id) : undefined;
        return !!(status && status.completionUnread === true);
      };

      const allRatings = (ratings && Array.isArray(ratings.ratings)) ? ratings.ratings : [];
      const normTitle = (value) => String(value || '')
        .replace(/[\s"'“”‘’「」『』:：·.,，。!！?？\-—_()（）\[\]【】]/g, '')
        .toLowerCase();
      const ratingFor = (id) => {
        const title = normTitle(sessionTitle(byId[id]));
        for (const item of allRatings) {
          if (!item || !item.grade) continue;
          if (item.id && item.id === id) return item;
          const wanted = normTitle(item.title);
          if (!wanted || !title) continue;
          if (title === wanted || title.indexOf(wanted) === 0 || wanted.indexOf(title) === 0) return item;
        }
        return null;
      };
      const counts = {};
      for (const item of allRatings) {
        if (item && item.grade) counts[item.grade] = (counts[item.grade] || 0) + 1;
      }
      const totalRated = Object.keys(counts).reduce((sum, key) => sum + counts[key], 0);

      /* v9 每任务进度：一行一条细进度条 + 剩余时间。数字来自宿主用真实事件
         时间算的快照；宿主没起来时只画不定式流动条，绝不瞎报 ETA。 */
      const progFor = (id) => {
        const all = progMap && progMap.items ? progMap.items : null;
        return all ? all[id] || null : null;
      };
      const fmtDur = (ms) => {
        const sec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
        if (sec < 60) return sec + ' 秒';
        const min = Math.floor(sec / 60);
        const rest = sec % 60;
        return rest ? min + ' 分 ' + rest + ' 秒' : min + ' 分';
      };
      /* `isRunning` matters for one honest case: a turn that started before the
         host last reloaded has no turn/start in the tracker, so its elapsed time
         is unknown. Borrowing the "done" wording for a row that is visibly still
         running printed 已完成 next to a live whale — say it is running instead. */
      const progLine = (id, isRunning) => {
        const info = progFor(id);
        /* 没有宿主数据就不画条：旧会话（重启前就结束的）不该被硬说成「正在干」。 */
        if (!info) return null;
        const mode = info.mode;
        const total = info.total || 0;
        const done = info.done || 0;
        const indeterminate = mode === 'untracked';
        const pct = indeterminate ? null : Math.max(3, Math.min(100, Math.round((info.progress || 0) * 100)));
        let label;
        if (mode === 'active') label = t('done.prog', { done, total, eta: fmtDur(info.etaMs) });
        else if (mode === 'waiting') label = t('done.progWait', { done, total });
        else if (mode === 'done') {
          /* 没观测到 turn/start 时用时未知，只写「已完成」，不编 0 秒。 */
          label = info.durationMs != null ? t('done.progDone', { dur: fmtDur(info.durationMs) }) : t('done.doneOnly');
        } else if (mode === 'untracked') {
          label = info.elapsedMs != null
            ? t('done.progNoList', { dur: fmtDur(info.elapsedMs) })
            : t(isRunning === false ? 'done.doneOnly' : 'done.runningNow');
        } else label = t('done.runningNow');
        return h('span', { className: 'pjo-prog' },
          h('span', { className: 'pjo-prog-bar' + (indeterminate ? ' pjo-prog-indet' : '') },
            h('span', {
              className: 'pjo-prog-fill'
                + (mode === 'waiting' ? ' pjo-prog-wait' : '')
                + (mode === 'done' ? ' pjo-prog-done' : ''),
              style: indeterminate ? null : { width: pct + '%' },
            })),
          h('span', { className: 'pjo-prog-text' }, label));
      };

      if (!rows.length && runningCount === 0) return null;

      const workspaceOf = (id) => workspaces.find((workspace) => (workspace.sessionIds || []).includes(id));
      const dismiss = (id) => {
        const next = Object.assign({}, logRef.current);
        delete next[id];
        setLog(next);
        writeDoneLog(next);
      };
      const toggleCollapsed = () => {
        const value = !collapsed;
        setCollapsed(value);
        writeDoneCollapsed(value);
      };
      const hint = runningCount > 0
        ? t('done.hintRunning', { n: runningCount })
        : (now - finishedAt(rows[0] || '') < 5 * 60000 ? t('done.hintJustNow') : t('done.hint'));

      const containerStyle = safeDonePos(pos)
        ? { left: safeDonePos(pos).left + 'px', top: safeDonePos(pos).top + 'px', right: 'auto', bottom: 'auto', alignItems: 'flex-start' }
        : null;

      const gradeChip = (grade, onClick) => h('span', {
        key: 'grade',
        className: 'pjo-grade' + (grade.key === '夯' ? ' pjo-grade-top' : ''),
        style: grade.key === '夯' ? null : { color: grade.color, background: grade.bg },
        onClick: onClick ? (event) => { event.stopPropagation(); onClick(); } : null,
      }, grade.key);

      const jumpToRating = (item) => {
        const wanted = normTitle(item.title);
        if (wanted) {
          for (const id of ids) {
            const title = normTitle(sessionTitle(byId[id]));
            if (title && (title === wanted || title.indexOf(wanted) === 0 || wanted.indexOf(title) === 0)) {
              onOpenSession(id);
              return;
            }
          }
        }
        setToast(t('done.noSession'));
      };

      const stats = statsOpen ? h('div', { className: 'pjo-stats' },
        h('div', { className: 'pjo-stats-title' }, t('done.statsTitle', { n: totalRated })),
        GRADES.map((grade) => {
          const n = counts[grade.key] || 0;
          const pct = totalRated ? Math.round((n / totalRated) * 100) : 0;
          const open = expandedGrade === grade.key;
          const items = allRatings.filter((item) => item && item.grade === grade.key);
          return h('div', { key: grade.key },
            h('div', {
              className: 'pjo-stats-row' + (open ? ' pjo-open' : ''),
              onClick: () => setExpandedGrade(open ? '' : grade.key),
            },
              h('span', { className: 'pjo-stats-chev' }, '▸'),
              gradeChip(grade),
              h('span', { className: 'pjo-stats-bar' },
                h('span', {
                  className: 'pjo-stats-fill',
                  style: { width: pct + '%', background: grade.key === '夯' ? grade.grad : grade.color },
                })),
              h('span', { className: 'pjo-stats-num' }, String(n)),
              h('span', { className: 'pjo-stats-pct' }, pct + '%')),
            open ? h('div', { className: 'pjo-stats-sublist' },
              items.length ? items.map((item, index) => h('button', {
                key: grade.key + '-' + index,
                type: 'button',
                className: 'pjo-stats-sub',
                title: t('done.open'),
                onClick: (event) => { event.stopPropagation(); jumpToRating(item); },
              },
                h('span', { className: 'pjo-stats-sub-name' }, item.title),
                item.note ? h('span', { className: 'pjo-stats-sub-note' }, item.note) : null)) :
                h('span', { className: 'pjo-stats-sub-note' }, t('done.unrated'))) : null);
        }),
        h('div', { className: 'pjo-stats-foot' },
          t('done.statsFoot', { top: counts['夯'] || 0, bad: counts['拉'] || 0 }))) : null;

      return h('div', { className: 'pjo-done', 'data-project-organizer': 'done-board', style: containerStyle },
        h('style', null, DONE_CSS),
        toast ? h('div', { className: 'pjo-done-toast' }, toast) : null,
        h('div', { className: 'pjo-done-card' + (collapsed ? ' pjo-done-collapsed' : ''), ref: cardRef },
          h('div', {
            className: 'pjo-done-head',
            title: t('done.dragHint'),
            onPointerDown: (event) => {
              if (event.button !== 0) return;
              const card = cardRef.current;
              if (!card) return;
              const rect = card.getBoundingClientRect();
              movedRef.current = false;
              dragRef.current = { startX: event.clientX, startY: event.clientY, left: rect.left, top: rect.top };
              setPos({ left: rect.left, top: rect.top });
            },
            onClick: () => {
              if (suppressClickRef.current) { suppressClickRef.current = false; return; }
              toggleCollapsed();
            },
          },
            h(WhaleIcon, { running: runningCount > 0 }),
            h('span', { className: 'pjo-done-title' }, t('done.title')),
            h('span', { className: 'pjo-done-badge' }, String(rows.length)),
            h('span', { className: 'pjo-done-spacer' }),
            h('button', {
              type: 'button',
              className: 'pjo-done-statbtn',
              title: t('done.rateHint'),
              disabled: ratingBusy,
              onPointerDown: (event) => { event.stopPropagation(); },
              onClick: (event) => { event.stopPropagation(); requestRate(undefined); },
            }, ratingBusy ? '…' : t('done.rateBtn')),
            h('button', {
              type: 'button',
              className: 'pjo-done-statbtn',
              title: t('done.statsHint'),
              onPointerDown: (event) => { event.stopPropagation(); },
              onClick: (event) => { event.stopPropagation(); setStatsOpen((value) => !value); },
            }, t('done.stats')),
            h('span', { className: 'pjo-done-chev' }, collapsed ? '▸' : '▾')),
          collapsed ? null : h('div', { className: 'pjo-done-body' },
            runningIds.map((id) => {
              const session = byId[id];
              const workspace = workspaceOf(id);
              return h('div', {
                key: 'run-' + id,
                className: 'pjo-done-row pjo-run-row',
                title: t('done.open'),
                onClick: () => onOpenSession(id),
              },
                h(WhaleIcon, { running: true }),
                h('span', { className: 'pjo-done-texts' },
                  h('span', { className: 'pjo-done-name' }, sessionTitle(session) || t('panel.untitled')),
                  h('span', { className: 'pjo-done-meta pjo-running-meta' },
                    (workspace ? displayTitle(workspace) : t('panel.ungroupedShort')) + ' · ' + t('done.runningNow')),
                  progLine(id, true)));
            }),
            rows.map((id) => {
              const session = byId[id];
              const workspace = workspaceOf(id);
              const isNew = unread(id);
              const rating = ratingFor(id);
              const grade = rating && GRADE_MAP[rating.grade] ? GRADE_MAP[rating.grade] : null;
              const shown = (rating && rating.task) || sessionTitle(session) || t('panel.untitled');
              const row = h('div', {
                key: id,
                className: 'pjo-done-row',
                title: t('done.open'),
                onClick: () => onOpenSession(id),
              },
                h(WhaleIcon, { running: false }),
                h('span', { className: 'pjo-done-texts' },
                  h('span', { className: 'pjo-done-name' },
                    shown,
                    isNew ? h('span', { className: 'pjo-done-new' }, t('done.newTag')) : null),
                  h('span', { className: 'pjo-done-meta' },
                    (workspace ? displayTitle(workspace) : t('panel.ungroupedShort'))
                    + ' · ' + timeAgo(new Date(finishedAt(id)).toISOString())),
                  progLine(id, false)),
                grade
                  ? gradeChip(grade, () => setOpenNote(openNote === id ? '' : id))
                  : h('span', {
                      className: 'pjo-grade pjo-grade-empty',
                      title: t('done.rateRow'),
                      onClick: (event) => { event.stopPropagation(); requestRate(id); },
                    }, ratingBusy ? '…' : t('done.unrated')),
                h('button', {
                  type: 'button',
                  className: 'pjo-done-act',
                  title: t('done.dismiss'),
                  onClick: (event) => { event.stopPropagation(); dismiss(id); },
                }, '×'));
              /* v8: current session row shows the task summary, not the title */
              return h('div', { key: 'row-' + id }, row,
                (openNote === id && rating && rating.note)
                  ? h('div', { className: 'pjo-note' }, rating.note)
                  : null);
            }),
            h('div', { className: 'pjo-done-hint' }, hint)),
          collapsed ? null : stats),
        runningCount > 0
          ? h('div', { className: 'pjo-done-run' },
              h('span', { className: 'pjo-done-pulse' }),
              h('span', null, t('done.runningCount', { n: runningCount })))
          : null);
    }

    /** Hover-card section: project membership for one session row. */
    function SessionProjectHover({ sessionId, useWorkspaces, useSessions, t }) {
      const items = useWorkspaces((state) => state.items);
      const projections = useSessions((state) => state.projectionsBySession[sessionId]);
      const workspace = items.find((item) => item.sessionIds.includes(sessionId));
      const values = projections && projections.values;
      const cwd = (values && (values.workingDirectory || values.cwd)) || null;
      if (!workspace && !cwd) return null;
      return h('div', { className: 'pjo-hover', 'data-project-organizer-hover': '' },
        h('style', null, CSS),
        h('span', { style: { fontWeight: 600 } },
          workspace ? `${t('hover.project')} · ${displayTitle(workspace)}` : t('hover.ungrouped')),
        h('span', { style: { opacity: 0.65 } }, workspace ? workspace.path : cwd));
    }

    /** Global panel icon in the sidebar list. */
    function ProjectsPanelIcon({ size, active, t }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true, style: { display: 'block' },
      },
        h('path', {
          d: 'M3 7a2 2 0 0 1 2-2h3.5l2 2H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z',
          fill: 'none', stroke: 'currentColor', strokeWidth: 1.7,
        }),
        h('path', { d: 'M3 10h18', stroke: 'currentColor', strokeWidth: 1.7, fill: 'none' }),
        h('circle', { cx: 8, cy: 13, r: 1.1, fill: 'currentColor' }));
    }

    function WorkspaceRow({ workspace, sessions, t, open, onToggle, onOpenWorkspace, onNewSession, onOpenSession }) {
      const ids = useMemo(
        () => (workspace.sessionIds || []).slice().sort((a, b) =>
          sessionTime((sessions.byId || {})[b]) - sessionTime((sessions.byId || {})[a])),
        [workspace.sessionIds, sessions]
      );
      const title = displayTitle(workspace);
      const newest = ids.length ? sessionWhen((sessions.byId || {})[ids[0]]) : '';
      return h('div', { className: 'pjo-row' + (open ? ' open' : '') },
        h('div', {
          className: 'pjo-main',
          onClick: onToggle,
          role: 'button',
          tabIndex: 0,
          'aria-expanded': open ? 'true' : 'false',
          onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(); } },
        },
          h('span', { className: 'pjo-caret' + (open ? ' open' : '') }, '▶'),
          h(FolderIcon, null),
          h('div', { className: 'pjo-texts' },
            h('span', { className: 'pjo-t', title: title }, title),
            h('span', { className: 'pjo-p', title: workspace.path }, workspace.path)),
          h('span', { className: 'pjo-c' }, t('panel.sessions', { count: ids.length })
            + (newest ? ' · ' + newest : '')),
          h('div', { className: 'pjo-acts' },
            h('button', {
              className: 'pjo-btn',
              title: t('panel.new'),
              onClick: (e) => { e.stopPropagation(); onNewSession(workspace.workspaceId); },
            }, t('panel.new')),
            h('button', {
              className: 'pjo-btn primary',
              title: t('panel.open'),
              onClick: (e) => { e.stopPropagation(); onOpenWorkspace(workspace.workspaceId); },
            }, t('panel.open')))
        ),
        open
          ? h('div', { className: 'pjo-sess' },
              ids.length === 0
                ? h('div', { className: 'pjo-note' }, t('panel.noSessions'))
                : ids.map((id) => {
                    const s = (sessions.byId || {})[id];
                    const label = sessionTitle(s) || id;
                    return h('div', { key: id, className: 'pjo-sessRow' },
                      h('span', { className: 'pjo-sessT', title: label }, label),
                      h('span', { className: 'pjo-sessW' }, sessionWhen(s)),
                      h('button', {
                        className: 'pjo-btn link',
                        onClick: () => onOpenSession(id),
                      }, t('panel.openSession')));
                  }))
          : null
      );
    }

    /** Flat list of the most recently active Sessions across all Workspaces. */
    function RecentSessions({ sessions, workspaces, t, onOpenSession, limit }) {
      const rows = useMemo(() => {
        const owner = new Map();
        for (const w of workspaces) for (const id of w.sessionIds || []) owner.set(id, w);
        return (sessions.ids || [])
          .map((id) => ({ id, s: (sessions.byId || {})[id], w: owner.get(id) }))
          .filter((r) => r.s)
          .sort((a, b) => sessionTime(b.s) - sessionTime(a.s))
          .slice(0, limit || 10);
      }, [sessions, workspaces, limit]);
      if (!rows.length) return null;
      return h('section', { className: 'pjo-sec' },
        h('div', { className: 'pjo-secHead' },
          h('span', null, t('panel.recent')),
          h('span', { className: 'pjo-secHint' }, t('panel.recentHint'))),
        h('div', { className: 'pjo-recentGrid' },
          rows.map(({ id, s, w }) => {
            const label = sessionTitle(s) || id;
            return h('div', { key: id, className: 'pjo-rcRow' },
              h('span', { className: 'pjo-rcT', title: label }, label),
              h('span', { className: 'pjo-rcW', title: w ? w.path : '' },
                w ? displayTitle(w) : t('panel.ungroupedShort')),
              h('span', { className: 'pjo-rcTime' }, sessionWhen(s)),
              h('button', {
                className: 'pjo-btn link pjo-rcBtn',
                onClick: () => onOpenSession(id),
              }, t('panel.openOne')));
          })));
    }

    /** Flat list of Sessions whose title or id matches the panel query. */
    function MatchedSessions({ ids, sessions, workspaces, t, onOpenSession }) {
      const owner = useMemo(() => {
        const map = new Map();
        for (const w of workspaces) for (const id of w.sessionIds || []) map.set(id, w);
        return map;
      }, [workspaces]);
      if (!ids.length) return null;
      return h('section', { className: 'pjo-sec' },
        h('div', { className: 'pjo-secHead' },
          h('span', null, t('panel.matches')),
          h('span', { className: 'pjo-secCount' }, ids.length)),
        h('div', { className: 'pjo-recentGrid' },
          ids.map((id) => {
            const s = (sessions.byId || {})[id];
            const w = owner.get(id);
            const label = sessionTitle(s) || id;
            return h('div', { key: id, className: 'pjo-rcRow' },
              h('span', { className: 'pjo-rcT', title: label }, label),
              h('span', { className: 'pjo-rcW', title: w ? w.path : '' },
                w ? displayTitle(w) : t('panel.ungroupedShort')),
              h('span', { className: 'pjo-rcTime' }, sessionWhen(s)),
              h('button', {
                className: 'pjo-btn link pjo-rcBtn',
                onClick: () => onOpenSession(id),
              }, t('panel.openOne')));
          })));
    }

    function UngroupedBlock({ ids, sessions, t, onOpenSession }) {
      const [open, setOpen] = useState(false);
      const [showAll, setShowAll] = useState(false);
      if (!ids.length) return null;
      const rows = showAll ? ids : ids.slice(0, 18);
      return h('div', { className: 'pjo-fold' },
        h('div', { className: 'pjo-foldHead', onClick: () => setOpen(!open), role: 'button', tabIndex: 0,
          onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(!open); } } },
          h('span', { className: 'pjo-caret' + (open ? ' open' : '') }, '▶'),
          h('span', null, t('panel.ungrouped')),
          h('span', { style: { color: 'var(--dsw-alias-label-caption,rgba(0,0,0,.45))' } }, ' ' + ids.length)),
        open
          ? h('div', null,
              h('div', { style: { fontSize: 11.5, color: 'var(--dsw-alias-label-caption,rgba(0,0,0,.45))', marginTop: 6 } },
                t('panel.ungroupedHint')),
              h('div', { className: 'pjo-ugGrid' },
                rows.map((id) => {
                  const s = (sessions.byId || {})[id];
                  const label = sessionTitle(s) || id;
                  return h('div', { key: id, className: 'pjo-ugRow' },
                    h('span', { className: 'pjo-ugT', title: label }, label),
                    h('span', { className: 'pjo-ugW' }, sessionWhen(s)),
                    h('button', { className: 'pjo-btn link', onClick: () => onOpenSession(id) }, t('panel.openSession')));
                })),
              ids.length > 18
                ? h('div', { style: { marginTop: 8 } },
                    h('button', { className: 'pjo-btn', onClick: () => setShowAll(!showAll) },
                      showAll ? t('panel.less') : t('panel.more', { n: ids.length })))
                : null)
          : null);
    }

    /** The Projects panel body (keyed `main` entry). */
    function ProjectsPanel({ useWorkspaces, useSessions, t, onOpenWorkspace, onNewSession, onOpenSession }) {
      const items = useWorkspaces((state) => state.items);
      const list = useSessions((state) => state);
      const [q, setQ] = useState('');
      const [openIds, setOpenIds] = useState(() => new Set());

      const toggle = (workspaceId) => setOpenIds((prev) => {
        const next = new Set(prev);
        if (next.has(workspaceId)) next.delete(workspaceId);
        else next.add(workspaceId);
        return next;
      });

      const accounted = useMemo(() => {
        const set = new Set();
        for (const workspace of items) for (const id of workspace.sessionIds) set.add(id);
        return set;
      }, [items]);

      const ungrouped = useMemo(
        () => (list.ids || []).filter((id) => list.byId[id] && !accounted.has(id)),
        [list, accounted]
      );

      const stats = useMemo(() => {
        let sessions = 0;
        for (const w of items) sessions += (w.sessionIds || []).length;
        return { projects: items.length, sessions, ungrouped: ungrouped.length };
      }, [items, ungrouped]);

      /** Workspaces ordered by their newest Session, so active projects sit on top. */
      const ordered = useMemo(
        () => items.slice().sort((a, b) => workspaceTime(b, list) - workspaceTime(a, list)),
        [items, list]
      );

      const needle = q.trim().toLowerCase();

      const visible = useMemo(() => {
        if (!needle) return ordered;
        return ordered.filter((w) => {
          const sessionText = (w.sessionIds || [])
            .map((id) => sessionTitle((list.byId || {})[id]) || '')
            .join(' ');
          return `${displayTitle(w)} ${w.path || ''} ${sessionText}`.toLowerCase().indexOf(needle) >= 0;
        });
      }, [ordered, needle, list]);

      /** Session titles/ids that match the query, newest first. */
      const matchedIds = useMemo(() => {
        if (!needle) return [];
        return (list.ids || [])
          .filter((id) => {
            const s = (list.byId || {})[id];
            if (!s) return false;
            return (sessionTitle(s).toLowerCase().indexOf(needle) >= 0)
              || (String(id).toLowerCase().indexOf(needle) >= 0);
          })
          .sort((a, b) => sessionTime((list.byId || {})[b]) - sessionTime((list.byId || {})[a]))
          .slice(0, 30);
      }, [needle, list]);

      const header = h('div', { className: 'pjo-top' },
        h('div', { className: 'pjo-topline' },
          h('h1', { className: 'pjo-h1' }, t('panel.title')),
          h('div', { className: 'pjo-stats' },
            h('span', { className: 'pjo-chip' }, t('panel.stat.projects', { n: stats.projects })),
            h('span', { className: 'pjo-chip' }, t('panel.stat.sessions', { n: stats.sessions })),
            stats.ungrouped
              ? h('span', { className: 'pjo-chip warn' }, t('panel.stat.ungrouped', { n: stats.ungrouped }))
              : null)),
        h('div', { className: 'pjo-sub' }, t('panel.subtitle')),
        h('div', { className: 'pjo-tools' },
          h('input', {
            className: 'pjo-search',
            type: 'search',
            value: q,
            placeholder: t('panel.search'),
            onChange: (e) => setQ(e.target.value),
          }),
          openIds.size > 0
            ? h('button', {
                className: 'pjo-btn',
                title: t('panel.collapseAll'),
                onClick: () => setOpenIds(new Set()),
              }, t('panel.collapseAll'))
            : null));

      if (!items.length && ungrouped.length === 0) {
        return h('div', { className: 'pjo-root' },
          h('style', null, CSS),
          header,
          h('div', { className: 'pjo-body' },
            h('div', { className: 'pjo-empty' },
              h('div', { className: 'pjo-emptyT' }, t('panel.emptyProjects')),
              h('p', { className: 'pjo-emptyB' }, t('panel.empty')))));
      }

      return h('div', { className: 'pjo-root' },
        h('style', null, CSS),
        header,
        h('div', { className: 'pjo-body' },
          !needle
            ? h(RecentSessions, { sessions: list, workspaces: items, t, onOpenSession, limit: 10 })
            : null,
          needle && matchedIds.length
            ? h(MatchedSessions, { ids: matchedIds, sessions: list, workspaces: items, t, onOpenSession })
            : null,
          h('div', { className: 'pjo-list' },
            visible.length === 0 && q
              ? h('div', { className: 'pjo-note' }, t('panel.noMatch'))
              : visible.map((workspace) =>
                  h(WorkspaceRow, {
                    key: workspace.workspaceId,
                    workspace,
                    sessions: list,
                    t,
                    open: openIds.has(workspace.workspaceId),
                    onToggle: () => toggle(workspace.workspaceId),
                    onOpenWorkspace,
                    onNewSession,
                    onOpenSession,
                  }))),
          h(UngroupedBlock, { ids: ungrouped, sessions: list, t, onOpenSession })));
    }

    // ── v4：插件总开关（插件页新增「开关」tab）────────────────────────────
    const SWITCH_CSS = [
      '.pjo-sw{display:flex;flex-direction:column;gap:10px;font-size:13px;color:var(--dsw-alias-text-primary,#222);padding:2px 2px 16px}',
      '.pjo-sw-head{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
      '.pjo-sw-search{flex:1 1 220px;min-width:150px;padding:6px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border,#ddd);background:transparent;font-size:13px;color:inherit}',
      '.pjo-sw-tabs{display:flex;gap:6px;flex-wrap:wrap}',
      '.pjo-sw-tab{padding:4px 12px;border-radius:999px;border:1px solid var(--dsw-alias-border,#ddd);background:transparent;cursor:pointer;font-size:12px;color:inherit}',
      '.pjo-sw-tab[data-on="1"]{background:#4c6ef5;color:#fff;border-color:transparent}',
      '.pjo-sw-note{font-size:12px;line-height:1.6;color:var(--dsw-alias-text-secondary,#777);background:var(--dsw-alias-fill-secondary,#f6f6f6);border-radius:8px;padding:8px 10px}',
      '.pjo-sw-err{font-size:12px;line-height:1.6;color:#c0392b}',
      '.pjo-sw-list{display:flex;flex-direction:column;gap:6px}',
      '.pjo-sw-row{display:flex;align-items:center;gap:10px;padding:8px 10px;border:1px solid var(--dsw-alias-border,#e8e8e8);border-radius:10px}',
      '.pjo-sw-main{flex:1;min-width:0}',
      '.pjo-sw-name{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.pjo-sw-desc{font-size:12px;color:var(--dsw-alias-text-secondary,#888);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.pjo-sw-tag{font-size:11px;padding:1px 6px;border-radius:6px;background:var(--dsw-alias-fill-secondary,#f0f0f0);color:var(--dsw-alias-text-secondary,#777);margin-left:6px;white-space:nowrap}',
      '.pjo-sw-toggle{position:relative;width:36px;height:20px;border-radius:999px;border:none;background:#ccc;cursor:pointer;flex:0 0 auto;padding:0}',
      '.pjo-sw-toggle[data-on="1"]{background:#4c6ef5}',
      '.pjo-sw-toggle::after{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#fff;transition:left .15s}',
      '.pjo-sw-toggle[data-on="1"]::after{left:18px}',
      '.pjo-sw-toggle[disabled]{opacity:.4;cursor:not-allowed}',
      '.pjo-sw-empty{padding:22px;text-align:center;color:#999}',
      '.pjo-sw-count{font-size:12px;color:var(--dsw-alias-text-secondary,#888);margin-left:auto}',
    ].join('\n');

    function remoteError(error) {
      if (error === undefined || error === null) return '未知错误';
      if (typeof error === 'string') return error;
      return String(error.message || error.code || error.reason || JSON.stringify(error));
    }

    function unwrapRemote(result) {
      if (result && typeof result === 'object' && result.ok === false) throw new Error(remoteError(result.error));
      if (result && typeof result === 'object' && result.ok === true) return result.value;
      return result;
    }

    const HIDDEN_CORE = new Set([
      '@deepseek-ai/dsh-base',
      '@deepseek-ai/dsh-web-app',
      '@deepseek-ai/dsh-headless',
      '@deepseek-ai/dsh-sdk-app',
      '@deepseek-ai/dsh-acp-app',
      '@deepseek-ai/dsh-sdk-minimal',
      '@deepseek-ai/dsh-experimental-terminal-bundle',
      '@deepseek-ai/dsh-experimental-tool-worktree',
    ]);

    function Toggle({ on, disabled, title, onToggle }) {
      return h('button', {
        type: 'button',
        className: 'pjo-sw-toggle',
        'data-on': on ? '1' : '0',
        disabled: !!disabled,
        title: title || (on ? '已启用，点击停用' : '已停用，点击启用'),
        'aria-label': on ? '停用' : '启用',
        onClick: (event) => {
          event.stopPropagation();
          if (!disabled) onToggle();
        },
      });
    }

    function SwitchTab(props) {
      const [kind, setKind] = useState('bundles');
      const [q, setQ] = useState('');
      const [bundles, setBundles] = useState([]);
      const [plugins, setPlugins] = useState([]);
      const [loading, setLoading] = useState(true);
      const [busy, setBusy] = useState('');
      const [error, setError] = useState('');
      const [note, setNote] = useState('');
      const manager = () => (typeof props.getManager === 'function' ? props.getManager() : props.getManager);

      const load = async () => {
        const mgr = manager();
        if (!mgr) {
          setLoading(false);
          setError('插件管理器的远程服务没挂上（remote.pluginManager 不可用），先看「已安装」页是否正常。');
          return;
        }
        setLoading(true);
        setError('');
        try {
          const nextBundles = await Promise.all([
            (mgr.listBundles ? mgr.listBundles() : Promise.resolve([])).then(unwrapRemote),
            (mgr.listPlugins ? mgr.listPlugins() : Promise.resolve([])).then(unwrapRemote).catch(() => []),
          ]);
          setBundles(Array.isArray(nextBundles[0]) ? nextBundles[0] : []);
          setPlugins(Array.isArray(nextBundles[1]) ? nextBundles[1] : []);
        } catch (err) {
          setError(remoteError(err));
        } finally {
          setLoading(false);
        }
      };

      useEffect(() => { void load(); }, []);

      const flip = async (target) => {
        const mgr = manager();
        if (!mgr) return;
        const on = !target.enabled;
        const key = `${target.rowKind}:${target.key}`;
        setBusy(key);
        setError('');
        setNote('');
        try {
          const result = unwrapRemote(
            target.rowKind === 'bundle'
              ? await mgr.setBundleEnabled(target.name, on)
              : await mgr.setPluginEnabled(target.entryId, on),
          );
          void result;
          setNote(target.rowKind === 'bundle'
            ? `${target.name} 已${on ? '启用' : '停用'}${result && result.application === 'restart-required' ? '，重启后完全生效' : ''}。`
            : `${target.moduleName || target.entryId} 已${on ? '启用' : '停用'}${result && result.application === 'restart-required' ? '，重启后完全生效' : ''}。`);
          await load();
        } catch (err) {
          setError(remoteError(err));
          await load();
        } finally {
          setBusy('');
        }
      };

      const needle = q.trim().toLowerCase();
      const bundleRows = bundles
        .filter((pkg) => !HIDDEN_CORE.has(pkg.name))
        .filter((pkg) => !needle || `${pkg.name} ${pkg.description || ''}`.toLowerCase().includes(needle))
        .sort((a, b) => Number(!!b.enabled) - Number(!!a.enabled) || String(a.name).localeCompare(String(b.name)));
      const pluginRows = plugins
        .filter((row) => !needle || `${row.moduleName || ''} ${row.entryId || ''}`.toLowerCase().includes(needle))
        .sort((a, b) => Number(!!b.enabled) - Number(!!a.enabled) || String(a.moduleName || a.entryId).localeCompare(String(b.moduleName || b.entryId)));
      const bundleReady = bundles.filter((pkg) => pkg.enabled && !HIDDEN_CORE.has(pkg.name)).length;
      const pluginReady = plugins.filter((row) => row.enabled).length;
      const rows = kind === 'bundles' ? bundleRows : pluginRows;

      const head = h('div', { className: 'pjo-sw-head' },
        h('div', { className: 'pjo-sw-tabs' },
          h('button', {
            type: 'button', className: 'pjo-sw-tab', 'data-on': kind === 'bundles' ? '1' : '0',
            onClick: () => setKind('bundles'),
          }, `插件包 ${bundleReady}/${bundles.filter((pkg) => !HIDDEN_CORE.has(pkg.name)).length}`),
          h('button', {
            type: 'button', className: 'pjo-sw-tab', 'data-on': kind === 'plugins' ? '1' : '0',
            onClick: () => setKind('plugins'),
          }, `内核插件 ${pluginReady}/${plugins.length}`)),
        h('input', {
          className: 'pjo-sw-search',
          placeholder: kind === 'bundles' ? '搜插件包名或描述…' : '搜模块名或 entry…',
          value: q,
          onChange: (event) => setQ(event.target.value),
        }),
        h('button', { type: 'button', className: 'pjo-btn', onClick: () => { void load(); }, disabled: loading }, loading ? '读取中…' : '刷新'));

      let list;
      if (loading) {
        list = h('div', { className: 'pjo-sw-empty' }, '正在读取插件清单…');
      } else if (rows.length === 0) {
        list = h('div', { className: 'pjo-sw-empty' }, needle ? '没有匹配项。' : '这里还没有可显示的插件。');
      } else if (kind === 'bundles') {
        list = h('div', { className: 'pjo-sw-list' }, bundleRows.map((pkg) => {
          const missing = pkg.availability === 'missing' && !pkg.installed;
          const locked = !!pkg.readOnlyReason || missing;
          return h('div', { className: 'pjo-sw-row', key: pkg.name },
            h('div', { className: 'pjo-sw-main' },
              h('div', { className: 'pjo-sw-name' },
                String(pkg.name).replace(/^@[^/]+\//, ''),
                pkg.official ? h('span', { className: 'pjo-sw-tag' }, '官方') : null,
                pkg.version ? h('span', { className: 'pjo-sw-tag' }, String(pkg.version)) : null,
                locked ? h('span', { className: 'pjo-sw-tag' }, pkg.readOnlyReason ? '只读' : '未安装') : null),
              h('div', { className: 'pjo-sw-desc' }, pkg.description || pkg.error?.code || pkg.name)),
            h(Toggle, {
              on: !!pkg.enabled,
              disabled: locked || busy === `bundle:${pkg.name}`,
              onToggle: () => flip({ rowKind: 'bundle', key: pkg.name, name: pkg.name, enabled: !!pkg.enabled }),
            }));
        }));
      } else {
        list = h('div', { className: 'pjo-sw-list' }, pluginRows.map((row) => {
          const key = row.entryId || row.moduleName || row.rowId || 'row';
          const locked = !!row.readOnlyReason;
          return h('div', { className: 'pjo-sw-row', key },
            h('div', { className: 'pjo-sw-main' },
              h('div', { className: 'pjo-sw-name' },
                String(row.moduleName || row.entryId || '(未命名)').replace(/^@[^/]+\//, ''),
                row.fiberPhase ? h('span', { className: 'pjo-sw-tag' }, String(row.fiberPhase)) : null,
                locked ? h('span', { className: 'pjo-sw-tag' }, '只读') : null),
              h('div', { className: 'pjo-sw-desc' }, row.entryId || row.moduleName || '')),
            h(Toggle, {
              on: !!row.enabled,
              disabled: locked || busy === `plugin:${key}`,
              onToggle: () => flip({ rowKind: 'plugin', key, entryId: row.entryId, moduleName: row.moduleName, enabled: !!row.enabled }),
            }));
        }));
      }

      return h('div', { className: 'pjo-sw' },
        h('style', null, SWITCH_CSS),
        h('div', { className: 'pjo-sw-note' },
          '每个插件一个开关。插件包停用只是从 profile 的启用列表里摘掉，重启用还在；内核插件行改的是 patch 行，个别核心行只读。'),
        head,
        error ? h('div', { className: 'pjo-sw-err' }, error) : null,
        note ? h('div', { className: 'pjo-sw-note' }, note) : null,
        list,
        rows.length ? h('div', { className: 'pjo-sw-count' }, kind === 'bundles' ? `${bundleRows.length} 个包` : `${pluginRows.length} 行`) : null);
    }

    const NAV_FOLD_KEY = 'pjo.nav.fold';
    const NAV_HIDE_LABELS = ['星汐', '上下文洞察', '项目洞察'];

    function readNavFold() {
      try { return localStorage.getItem(NAV_FOLD_KEY) !== '0'; } catch (err) { return true; }
    }
    function writeNavFold(value) {
      try { localStorage.setItem(NAV_FOLD_KEY, value ? '1' : '0'); } catch (err) { /* ignore */ }
    }
    function findNav() {
      const tagged = document.querySelector('nav[data-pjo-nav]');
      if (tagged) return tagged;
      const probe = document.querySelector('button[aria-label="插件"]');
      const nav = probe && probe.closest ? probe.closest('nav') : null;
      if (nav) nav.setAttribute('data-pjo-nav', '1');
      return nav;
    }

    /** Sidebar decoration: fold the noisy tools away and paint QQ-style counters. */
    function SidebarDecor({ useSessions, useSessionStatus, useWorkspaces }) {
      const sessions = useSessions((state) => state);
      const statuses = useSessionStatus((state) => state);
      const workspaces = useWorkspaces((state) => state.items);
      const ids = (sessions && sessions.ids) || [];
      const byId = (sessions && sessions.byId) || {};
      let running = 0;
      let unread = 0;
      for (const id of ids) {
        const session = byId[id];
        if (!session || session.origin === 'subagent') continue;
        const status = statuses && statuses.get ? statuses.get(id) : undefined;
        const isRunning = status ? status.running === true : session.running === true;
        const waiting = !!(status && status.pendingInteraction !== undefined);
        if (isRunning || waiting) running += 1;
        else if (status && status.completionUnread === true) unread += 1;
      }

      const wsCounts = new Map();
      const covered = new Set();
      for (const workspace of workspaces || []) {
        let count = 0;
        for (const id of workspace.sessionIds || []) {
          covered.add(id);
          const session = byId[id];
          if (session && session.origin !== 'subagent') count += 1;
        }
        wsCounts.set(displayTitle(workspace), count);
      }
      let ungroupedCount = 0;
      for (const id of ids) {
        const session = byId[id];
        if (!session || session.origin === 'subagent' || covered.has(id)) continue;
        ungroupedCount += 1;
      }

      /* Everything below renders into the overlay instead of the sidebar's
         React-owned DOM: we only read rects, never mutate their children. */
      const measure = () => {
        let running = 0;
        let unread = 0;
        for (const id of ids) {
          const session = byId[id];
          if (!session || session.origin === 'subagent') continue;
          const status = statuses && statuses.get ? statuses.get(id) : undefined;
          const isRunning = status ? status.running === true : session.running === true;
          const waiting = !!(status && status.pendingInteraction !== undefined);
          if (isRunning || waiting) running += 1;
          else if (status && status.completionUnread === true) unread += 1;
        }
        const wsCounts = new Map();
        const covered = new Set();
        for (const workspace of workspaces || []) {
          let count = 0;
          for (const id of workspace.sessionIds || []) {
            covered.add(id);
            const session = byId[id];
            if (session && session.origin !== 'subagent') count += 1;
          }
          wsCounts.set(displayTitle(workspace), count);
        }
        let ungroupedCount = 0;
        for (const id of ids) {
          const session = byId[id];
          if (!session || session.origin === 'subagent' || covered.has(id)) continue;
          ungroupedCount += 1;
        }

        const nav = findNav();
        const badges = [];
        if (nav) {
          const place = (label, count, mode) => {
            const btn = nav.querySelector('button[aria-label="' + label + '"]');
            if (!btn || count <= 0) return;
            const rect = btn.getBoundingClientRect();
            if (!rect.width) return;
            badges.push({
              key: label,
              text: count > 99 ? '99+' : String(count),
              mode,
              left: Math.round(rect.right - 20),
              top: Math.round(rect.top + rect.height / 2 - 8),
            });
          };
          place('运行中', running, 'live');
          place('项目', unread, 'new');
        }

        const wsMarks = [];
        /* Rows below the sidebar's scroll fold still report real rects, and our
           overlay is not clipped by that container — so a mark for an off-screen
           row would float over 余额/今日. Keep only rows whose centre is inside
           the scrolling list viewport. */
        const clipRectOf = (el) => {
          let node = el.parentElement;
          while (node && node !== document.body) {
            const style = getComputedStyle(node);
            if (/(auto|scroll|overlay)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 4) {
              return node.getBoundingClientRect();
            }
            node = node.parentElement;
          }
          return null;
        };
        for (const row of document.querySelectorAll('[data-row-key^="workspace:"]')) {
          const key = row.getAttribute('data-row-key') || '';
          const titleEl = row.querySelector('span[class*="title"]');
          const label = titleEl ? String(titleEl.textContent || '').trim() : '';
          let count = null;
          if (key === 'workspace:ungrouped') count = ungroupedCount;
          else if (label) {
            for (const [title, n] of wsCounts) {
              if (!title) continue;
              if (label === title || label.indexOf(title) === 0 || title.indexOf(label) === 0) { count = n; break; }
            }
          }
          if (!count) continue;
          const rect = row.getBoundingClientRect();
          if (!rect.width) continue;
          const centreY = rect.top + rect.height / 2;
          const clip = clipRectOf(row);
          if (clip && (centreY < clip.top + 2 || centreY > clip.bottom - 2)) continue;
          if (centreY < 0 || centreY > window.innerHeight) continue;
          wsMarks.push({
            key: key || label,
            text: String(count),
            left: Math.round(rect.right - 34),
            top: Math.round(centreY - 8),
          });
        }

        let toggle = null;
        if (nav) {
          const navRect = nav.getBoundingClientRect();
          const more = nav.querySelector('button[aria-label="更多"]');
          const base = more ? more.getBoundingClientRect() : navRect;
          if (navRect.width) {
            toggle = {
              left: Math.round(navRect.left + 6),
              top: Math.round(base.bottom + 8),
              width: Math.max(96, Math.round(navRect.width - 12)),
            };
          }
        }
        return { badges, wsMarks, toggle };
      };

      const [marks, setMarks] = useState(null);
      const [fold, setFold] = useState(readNavFold);
      useEffect(() => {
        document.documentElement.setAttribute('data-pjo-side', '1');
        /* older builds injected child nodes into React-owned rows/buttons; if a
           hot-swap left any behind, clear them so counts don't double up. */
        for (const legacy of document.querySelectorAll('.pjo-ws-count,.pjo-nav-badge')) {
          if (legacy.parentNode) legacy.parentNode.removeChild(legacy);
        }
        return () => document.documentElement.removeAttribute('data-pjo-side');
      }, []);
      useEffect(() => {
        const update = () => setMarks(measure());
        update();
        const timer = window.setInterval(update, 1200);
        window.addEventListener('resize', update);
        return () => { window.clearInterval(timer); window.removeEventListener('resize', update); };
      }, [sessions, workspaces, statuses]);
      useEffect(() => {
        document.documentElement.setAttribute('data-pjo-navfold', fold ? '1' : '0');
      }, [fold]);
      /* Hovering a workspace row reveals its own +/menu buttons at the right
         edge; clear our count there so the two never stack. The mark is
         pointer-events:none, so the buttons always win the click. */
      useEffect(() => {
        const onMove = (event) => {
          const target = event.target;
          const row = target && target.closest ? target.closest('[data-row-key^="workspace:"]') : null;
          const key = row ? row.getAttribute('data-row-key') : '';
          for (const el of document.querySelectorAll('.pjo-side-count')) {
            el.setAttribute('data-hover', key && el.getAttribute('data-pjo-row') === key ? '1' : '0');
          }
        };
        window.addEventListener('pointermove', onMove, { passive: true });
        return () => window.removeEventListener('pointermove', onMove);
      }, []);
      if (!marks) return null;
      return h('div', { className: 'pjo-side-marks' },
        marks.badges.map((badge) => h('span', {
          key: 'b-' + badge.key,
          className: 'pjo-side-badge' + (badge.mode === 'new' ? ' pjo-side-badge-new' : ''),
          style: { left: badge.left + 'px', top: badge.top + 'px' },
        }, badge.text)),
        marks.wsMarks.map((mark) => h('span', {
          key: 'w-' + mark.key,
          className: 'pjo-side-count',
          'data-pjo-row': mark.key,
          style: { left: mark.left + 'px', top: mark.top + 'px' },
        }, mark.text)),
        marks.toggle ? h('button', {
          type: 'button',
          className: 'pjo-nav-toggle',
          style: { left: marks.toggle.left + 'px', top: marks.toggle.top + 'px', width: marks.toggle.width + 'px' },
          onClick: () => { const next = !fold; writeNavFold(next); setFold(next); },
        }, fold ? '展开 ' + NAV_HIDE_LABELS.length + ' 个工具' : '收起工具') : null);
    }

    return {
      inject: ['slots', 'locale', 'uiWorkspace', 'remote', 'remote.pluginManager'],
      apply(ctx) {
        ctx.effect(() => {
          const tag = document.createElement('style');
          tag.dataset.plugin = '@local/project-organizer';
          tag.dataset.pluginCss = 'sidebar-density';
          tag.textContent = SIDEBAR_CSS;
          document.head.appendChild(tag);
          return () => { if (tag.parentNode) tag.parentNode.removeChild(tag); };
        }, 'project-organizer: sidebar density');
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'project-organizer: dictionaries');
        const t = ctx.locale.bind(NS);
        const ui = {
          onOpenWorkspace: (workspaceId) => ctx.uiWorkspace.openWorkspace(workspaceId),
          onNewSession: (workspaceId) => ctx.uiWorkspace.startSession(workspaceId),
          onOpenSession: (sessionId) => ctx.uiWorkspace.openSession(sessionId),
        };
        ctx.slots.inject('sidebar.session.row.hover', () => ctx.slots.register({
          name: 'sidebar.session.row.hover',
          id: 'project-organizer-hover',
          order: 5,
          locale: NS,
          inject: () => ({}),
        }, SessionProjectHover));
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 20,
          locale: NS,
          label: () => t('panel.label'),
        }, ProjectsPanelIcon));
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
          inject: () => ui,
        }, ProjectsPanel));
        try {
          ctx.slots.inject('shell.overlay', () => ctx.slots.register({
            name: 'shell.overlay',
            id: 'done-board',
            order: 90,
            locale: NS,
            inject: () => ({
              onOpenSession: (sessionId) => ctx.uiWorkspace.openSession(sessionId),
              /* verdict sheet served by our own host half; polling is cheap */
              getRatings: () => fetch('/project-organizer/ratings', { cache: 'no-store' })
                .then((res) => (res && res.ok ? res.json() : null))
                .catch(() => null),
              /* v8 补评: POST one id (or all unrated when id is undefined) */
              rateSessions: (id) => fetch('/project-organizer/rate', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify(id === undefined ? {} : { id }),
              }).then((res) => (res && res.ok ? res.json() : null)).catch(() => null),
            }),
          }, DoneBoard));
        } catch (err) {
          console.warn('project-organizer: shell.overlay 注册失败', err);
        }
        try {
          ctx.slots.inject('shell.overlay', () => ctx.slots.register({
            name: 'shell.overlay',
            id: 'sidebar-decor',
            order: 80,
            locale: NS,
            inject: () => ({}),
          }, SidebarDecor));
        } catch (err) {
          console.warn('project-organizer: sidebar-decor 注册失败', err);
        }
        try {
          ctx.slots.inject('plugins.tab', () => ctx.slots.register({
            name: 'plugins.tab',
            id: 'switches',
            order: 30,
            locale: NS,
            label: () => t('switch.tab'),
            inject: () => ({
              getManager: () => {
                try {
                  return ctx.remote && ctx.remote.pluginManager;
                } catch (err) {
                  console.warn('project-organizer: pluginManager 不可用', err);
                  return undefined;
                }
              },
            }),
          }, SwitchTab));
        } catch (err) {
          console.warn('project-organizer: plugins.tab 注册失败', err);
        }
      },
    };
  },
});
