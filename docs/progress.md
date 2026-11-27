# 干了嘛 · 每行任务的进度与剩余时间

结论：面板里每个会话行都能显示进度条 + 剩余时间；数字全部由真实事件时间戳算出，不猜。宿主半（index.js）改动需要重启 DSH 桌面端一次才生效。

## 数据从哪来
- 宿主订阅 session/event：turn/start、todo/write（清单与每项状态）、turn/end、其余任意事件都算活动。
- 每个会话的观测状态由 lib/progress-tracker.mjs 维护：turn/start 清清单、todo/write 记每项 startedAt/endedAt、turn/end 记总时长。
- 浏览器每 1.5s 拉一次 GET /project-organizer/progress（可带 ?ids=a,b 只取当前面板里的会话），拿到每会话的 {mode, progress, etaMs, elapsedMs, done, total, current, basis}。

## 口径（lib/progress-core.mjs estimate）
- 单项期望耗时（`expectedMs`）：本回合**≥2 个**实测样本取中位数；**只有 1 个**样本时不直接信它（一个长阅读项会让全表炸成「剩余 78 分」），而是 `min(样本, 3×历史中位)` 再与历史中位取平均；这 1 个样本且无历史时 `min(样本, 10 分)`；无样本用历史中位 → 45 秒先验。
- 历史口径（`learn`）：只存**每项均时**（回合总时 ÷ 清单项数，且带 `unit: "item"` 标记；旧的无标记文件一次性作废），避免一个 30 分钟 3 项回合把「每项 30 分钟」写进历史污染后续所有 ETA。
- 进度：按**清单格数**算，不是按秒数加权 —— `(已完成项数 + min(当前项已花/期望, 0.9)) / 总项数`，每回合单调不回退。按时间加权会有两个可见错误：① 已完成项若「列表写下来时就已经是完成态」，没有 startedAt/endedAt，实测时长算不出来，于是它贡献 0 秒 → 文字写「1/4」而进度条只走 1%；② 一条超长项（比如读一份大文件 20 分钟）会把当前项贡献封在 0.9×期望，进度条长时间不动。按格数算之后，文字与进度条永远一致。
- ETA：当前项剩余 + 未开始×期望 + 少量收尾（≤15s）；α=0.3 平滑，偏差超过 2 倍直接采纳。
- >40s 没有新事件 → 冻结数字，标为「等待中」，不假装还在推进。
- basis=实测 只在够 2 个实测样本时出现，否则是 粗略。

## 实测标定（本机真实会话，test/calibrate-many.mjs）
- 清单状态更新正常的回合（182s，5 项）：25%/50%/75% 处预测剩余 203s/200s/199s，真实 137s/91s/46s —— 偏保守，越到后面越贴近。
- 状态从不更新的长回合（573s / 1092s）：预测冻结在 200-285s，真实剩余最多 819s —— 这是数据缺失，不是算法假装知道。
- 结论：数字的准确性上限由「agent 是否更新清单状态」决定；不更新时面板会冻结数字而不是乱跳。

## 视觉
- preview/build-board-preview.mjs 直接从 client.js 抽 DONE_CSS 生成 preview/board.html，Edge headless 截图 preview/board.png（深/浅两套）。
- 进行中：蓝色条 + 「2/5 · 剩余 ≈ 38 秒」；等待中：琥珀色 + 冻结；已完成：绿色满条 + 「已完成 · 用时 X」；无清单：不定式滑动条 + 已用时间。

## 生效与回滚
- client.js：刷新页面即生效（profile 里是 SymbolicLink，指回本目录）。
- index.js：必须重启 DSH 桌面端。**但路由注册现在挂在 `ctx.effect` 上，刷新按钮（热重载）就能换代码，不需要重启。**
- 回滚：git checkout dsh-project-organizer（或删掉 lib/progress-*.mjs 与 index.js 里两处 patch）。
- 测试：`node --test test/*.test.mjs`（24 例全过）。含四条锁住面板"看起来算错"实际根因的回归：①「进度条必须与 1/4 文字一致」②「超长项仍然推进进度」③「重载必须接管路由，不能继续服务旧闭包」④「十次重载三条路由都不堆积」。测试用 `new Mod(ctx, { historyPath })` 指到临时目录，绝不读写真机学习文件（否则本机跑过的真实会话会把断言搞红）。

## 崩溃过的一次：面板数字永久冻结（2026-11-15 修）
症状：明明这一轮早就收工了，面板那一行永远写「1/4 · 等待中」，`elapsedMs` 在涨（它是 `now - turnStart` 现算的），但 `mode/progress/etaMs/done/total` 逐字节不动，`turnEnd` 永远是 null。

根因不在算法，在路由：三条路由原来是裸调 `hostCtx.webServer.register({...})`，没有 `ctx.effect` 包；而 `dsh-host-webserver` 的实现是进程级 `(kind,path)` 表，**重复注册会 `throw new Error('webserver: duplicate exact route "..."')`**，返回的 disposer 才是唯一摘除手段。于是每次点刷新（热重载）：
1. 旧实例的路由没人摘，继续服务它自己被冻结的闭包（那一刻的 tracker 快照）；
2. 新实例 `register()` 抛 duplicate，被 `try{}/catch{}` 吞掉，新 tracker 再健康也没人问；
3. 面板 1.5s 轮询读到的是几十分钟前的快照，看起来像"算错了"，其实是"根本没在算"。

修法（`index.js`）：三条路由改走 `this.mountRoute(hostCtx, route)` —— 内部 `ctx.effect(() => webServer.register(route))`（让宿主在 dispose/重载时摘路由），并且先用 `evictGhost()` 遍历 `webServer.exact` / `webServer.prefixes` 把**修复前留下的孤儿**按 path 删掉（否则新实例永远撞 duplicate，僵尸永驻）。只碰自己的 `/project-organizer/*` 命名空间。

顺带修掉同一面板上第二个谎：重载后当前回合的 `turn/start` 丢了 → `elapsedMs=null`，而那一行明明还在跑，却借用了"已完成"的措辞打印「已完成」。现在 `progLine(id, isRunning)` 在多一个参数：运行中的行没有用时信息时说「正在干…」，只有确实不跑的行才说「已完成」。

验证：`GET /project-organizer/progress?ids=...` 连查两次，`progress` 0.570 → 0.574、`etaMs` 402395 → 390115（改前是 0.3 与 473939 一直不动）。