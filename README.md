# 干了么 · dsh-ganleme

一个 DeepSeek Harness 插件：**每次会话收工，它替你把这次活记一笔**——一句任务概括、一句点评，再从五档里挑一档。

名字就是「你干了么」的意思。装完侧边栏会多一个入口，点开是「干了嘛」小窗。

## 它解决什么问题

一天跟 AI 干了十几件事，晚上想不起来干了什么。周报写不出来，回头找某次改动只能翻聊天记录。

这个插件不做代码行数统计，它记的是**每一次会话到底干了什么**，并且给一个你一眼能懂的档位。

## 五档

| 档 | 含义 |
| --- | --- |
| 夯 | 做出了一整套东西，体验明显升级 |
| 人上人 | 修掉了硬毛病 / 关键修复 |
| 牛 | 有根因分析，有长期回报 |
| npc | 例行任务，没产出 |
| 拉 | 纯烧时间，问题一个没解决 |

评级由模型读会话内容给出，输出严格为 `{"grade","note","task"}`：`note` ≤ 40 字，`task` ≤ 20 字。

## 功能

- **自动记账**：会话结束自动生成一条（也可事后「补评」，支持批量补）。
- **列表**：按时间倒序列出，带档位徽章、任务概括、点评；「正在干…」表示该会话还在跑。
- **点一下跳回**：点某条直接回到那个会话，接着干，不用翻记录。
- **统计**：一共评过多少条、夯几条、拉几条。
- **不会重复评**：同一条会话只记一次；手工改过的评级保留（`auto:false`）。

数据落在插件目录的 `ratings.json`（本仓库不包含任何用户数据）。

## 安装

这是本地插件（`@local/project-organizer`），没有发布到 npm。装法：

1. 把本仓库内容放进你的 DSH profile 插件目录，例如
   `%USERPROFILE%\.dsh\profiles\<profile>\node_modules\@local\project-organizer\`
   （`package.json` / `index.js` / `client.js` / `cordis.patch.yml` / `locale/` / `icon.svg` 是运行必需）。
2. 在该 profile 的 `package.json` 依赖里加上 `"@local/project-organizer": "file:./node_modules/@local/project-organizer"`，或直接在插件页启用 `project-organizer`。
3. 重启 DSH（或重载 Web 客户端）。

## 目录

```
index.js                    插件后端：会话数据 -> 模型评级 -> 落盘
client.js                   前端：侧边栏入口 / 列表 / 统计 / 补评 / 跳转
lib/progress-core.mjs       进度与额度计算
lib/progress-tracker.mjs    会话进度跟踪
locale/{zh,en}.json         文案
docs/progress.md            设计记录
docs/build-board-preview.mjs  预览页生成脚本
test/                       单元与回放测试（node --test）
```

## 测试

```bash
node --test test/
```

## 说明

- 本仓库是源码仓库，不含打包产物，也不含任何会话记录或个人数据。
- 评级只是模型对一次会话的判断，不是绩效考核。它说「拉」，那就是那一天确实烧时间了。

MIT License.
