/**
 * Host half of @local/project-organizer.
 *
 * Auto-attach sessions to Workspaces by their working directory (cwd):
 *  - on `session/created` the session's header.cwd (its creation cwd) is
 *    resolved against the workspace registry and the session is attached to
 *    the matching workspace (idempotent), creating it first when configured.
 *  - on `working-directory/change` events only a missing workspace for the
 *    new directory is created (no attach: attachSession validates the
 *    immutable header.cwd, so a moved session can never pass the check).
 *
 * The shipped WorkspaceRegistry only indexes headers at startup; it never
 * listens to session lifecycle events, so sessions created at runtime stay
 * ungrouped. This plugin closes that gap without touching the registry.
 *
 * Zero-dependency by design: a plain class with `static inject`. The loader
 * reads `plugin.inject` / `plugin.Config` from the class itself, resolves the
 * declared services through the context proxy, and constructs the class with
 * `(ctx, config)`. No @deepseek-ai/* imports needed.
 */
import { basename, dirname, isAbsolute, join } from "node:path";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ProgressTracker } from "./lib/progress-tracker.mjs";

/** Directory this plugin is loaded from (the linked checkout). */
function pluginDir() {
  try {
    return dirname(fileURLToPath(import.meta.url));
  } catch {
    return process.cwd();
  }
}

export default class ProjectOrganizer {
  static inject = ["workspaceRegistry", "fs", "llm", "sessions", "sessionProjections", "agentDefaultModel"];

  /** 五档评级，模型只允许从中选一个。 */
  static GRADES = ["夯", "人上人", "牛", "npc", "拉"];

  constructor(ctx, config = {}) {
    this.ctx = ctx;
    this.config = {
      autoAttach: config.autoAttach ?? true,
      autoCreateWorkspaces: config.autoCreateWorkspaces ?? true,
      attachSubagents: config.attachSubagents ?? false,
      /* Where learned per-item durations live. Overridable so a test never reads
         or writes the real file: with a shared path, whatever a live session
         learned on this machine leaks into the next test run. */
      historyPath: config.historyPath ?? join(pluginDir(), "progress-history.json"),
    };
    this.tail = Promise.resolve();
    /** sessionIds already rated (kept in memory; the sheet itself stays on disk). */
    this.ratedIds = new Set();

    /* v9 每任务进度：真实事件时间 → 进度条 + 剩余时间，供「干了嘛」每一行渲染。
       完成过多久会被记住，所以刷新/重启后第一条 ETA 也不是硬编码的 45 秒。 */
    this.progress = new ProgressTracker({ history: this.readProgressHistory() });
    this.progress.onLearn = (list) => this.writeProgressHistory(list);

    ctx.on("session/created", (session) => {
      this.enqueue(session);
    });
    ctx.on("session/event", (session, event) => {
      /* v9: every event feeds the per-session ETA engine (turns, checklist
         snapshots, activity). It must never break session handling. */
      try {
        const id = session?.header?.id || session?.id;
        if (id) this.progress.observe(id, event);
      } catch {
        /* progress is best effort, sessions are not */
      }
      if (event?.type !== "working-directory/change") return;
      this.enqueue(session, event.data?.cwd);
    });

    ctx.on("session/disposed", (session) => {
      // v7: rate every finished session with a cheap model pass, so the
      // "干了嘛" board has no more 未评 holes. Fire-and-forget, never throws.
      this.rateSession(session).catch(() => {});
    });

    // v8: the board's 补评 button asks the host to rate one session (or every
    // still-unrated known session) on demand. Returns per-id results.
    try {
      ctx.inject(["webServer"], (hostCtx) => {
        this.mountRoute(hostCtx, {
            kind: "exact",
            path: "/project-organizer/rate",
            handler: async (req, res) => {
              const send = (code, payload) => {
                res.writeHead(code, {
                  "content-type": "application/json; charset=utf-8",
                  "cache-control": "no-store",
                });
                res.end(JSON.stringify(payload));
              };
              if (req.method !== "POST") {
                send(405, { ok: false, error: "POST only" });
                return;
              }
              let body = "";
              try {
                for await (const chunk of req) body += chunk;
              } catch { /* ignore read errors */ }
              let wanted = null;
              try {
                const parsed = JSON.parse(body || "{}");
                if (typeof parsed.id === "string") wanted = parsed.id;
              } catch { /* treat as rate-all */ }
              const results = await this.rateMissing(wanted);
              send(200, { ok: true, results });
            },
        });
      });
    } catch {
      /* headless hosts have no webServer */
    }

    // v6: the "干了嘛" overlay reads the verdict sheet from one read-only JSON
    // route, so the assistant can write a rating without restarting the app.
    try {
      ctx.inject(["webServer"], (hostCtx) => {
        this.mountRoute(hostCtx, {
            kind: "exact",
            path: "/project-organizer/ratings",
            handler: (req, res) => {
              let body = '{"ratings":[]}';
              try {
                body = readFileSync(join(pluginDir(), "ratings.json"), "utf8");
              } catch {
                /* no ratings yet: answer an empty sheet */
              }
              res.writeHead(200, {
                "content-type": "application/json; charset=utf-8",
                "cache-control": "no-store",
              });
              res.end(body);
            },
        });
      });
    } catch {
      /* headless hosts have no webServer; the overlay just shows no verdicts */
    }

    // v9: the board polls this one read-only route to paint a bar + ETA on
    // EVERY row. Numbers come from real session event times, so no guessing.
    try {
      ctx.inject(["webServer"], (hostCtx) => {
        this.mountRoute(hostCtx, {
            kind: "exact",
            path: "/project-organizer/progress",
            handler: (req, res) => {
              let payload = { ts: Date.now(), items: {} };
              try {
                const url = new URL(req.url || "/", "http://127.0.0.1");
                const ids = (url.searchParams.get("ids") || "")
                  .split(",")
                  .map((id) => id.trim())
                  .filter(Boolean);
                payload = this.progress.snapshot(Date.now(), ids);
              } catch {
                /* malformed query: answer with everything we track */
                try {
                  payload = this.progress.snapshot(Date.now());
                } catch { /* keep the empty sheet */ }
              }
              res.writeHead(200, {
                "content-type": "application/json; charset=utf-8",
                "cache-control": "no-store",
              });
              res.end(JSON.stringify(payload));
            },
        });
      });
    } catch {
      /* headless hosts have no webServer; rows fall back to client timing */
    }
  }

  /**
   * Mount one read-only web route for exactly as long as this plugin instance
   * lives.
   *
   * `webServer.register` writes into a process-global table keyed by
   * (kind, path) and THROWS on a duplicate. Registered bare, a plugin reload
   * (the refresh button) leaves the previous instance's route in the table: the
   * new instance throws from inside a swallowed try/catch, so its handler never
   * takes over, and the board keeps polling a closure frozen at the moment of
   * the earlier reload. That is exactly the "done but still says 1/4 · 等待中"
   * symptom — the frozen snapshot keeps ageing while nobody updates it.
   *
   * `ctx.effect` gives the host the disposer, so dispose() unhooks the route and
   * the next instance mounts fresh numbers instead of stacking behind a ghost.
   */
  mountRoute(hostCtx, route) {
    const webServer = hostCtx?.webServer;
    if (!webServer || typeof webServer.register !== "function") return;
    this.evictGhost(webServer, route);
    const ctx = this.ctx;
    if (typeof ctx?.effect === "function") {
      ctx.effect(() => webServer.register(route));
      return;
    }
    try {
      webServer.register(route);
    } catch {
      /* nothing to mount onto: the web half stays dark, the tools still work */
    }
  }

  /**
   * Clear a route left behind by an instance that never disposed.
   *
   * The host keeps exact routes in a public `exact` map, so an orphan is
   * reachable and removable by path. Only our own namespace is ever touched.
   * Without this, the ghost registered before the fix would keep answering
   * forever: every new instance would throw on the duplicate and swallow it.
   */
  evictGhost(webServer, route) {
    const table = route.kind === "exact" ? webServer.exact : webServer.prefixes;
    if (!table || typeof table.delete !== "function" || typeof table.has !== "function") return;
    if (!table.has(route.path)) return;
    try {
      table.delete(route.path);
    } catch {
      /* frozen table: fall through, register() reports the collision itself */
    }
  }

  /**
   * Learned per-ITEM durations survive restarts: one small json next to ratings.
   * Older files stored whole-turn totals, which are 3-6x larger and would make
   * every ETA absurd; `unit` marks the scale, so stale files are ignored once
   * instead of poisoning the estimate.
   */
  readProgressHistory() {
    try {
      const raw = JSON.parse(readFileSync(this.config.historyPath, "utf8"));
      if (!raw || raw.unit !== "item") return [];
      const list = raw && Array.isArray(raw.history) ? raw.history : [];
      return list.filter((n) => typeof n === "number" && n > 0);
    } catch {
      return [];
    }
  }

  writeProgressHistory(list) {
    try {
      writeFileSync(
        this.config.historyPath,
        JSON.stringify({ unit: "item", updated: new Date().toISOString(), history: list }, null, 1),
        "utf8",
      );
    } catch {
      /* read-only install: the ETA just falls back to this run's samples */
    }
  }

  /**
   * v7 auto-rating: on session disposal, ask the (cheap) currently routed
   * model to grade the session on the five-tier scale, then merge the result
   * into ratings.json. Failures are silent — the board just keeps 未评.
   */
  async rateSession(session) {
    let header;
    try {
      header = session.header;
    } catch {
      return;
    }
    // Subagents and headless internals are not "干了嘛" material.
    if (header.origin === "subagent") return;
    if (this.config.rateSessions === false) return;
    return this.rateOne(session, header);
  }

  /**
   * v8: rate a single session now. Also serves the board's 补评 button via
   * rateMissing(). Writes an `id` field so the client matches exactly, and a
   * `task` summary (model-written one-liner of what the session did) shown
   * on the current-session row instead of the raw title.
   */
  async rateOne(session, header, trace = []) {
    const dbg = (msg) => {
      trace.push(msg);
      try { appendFileSync(join(pluginDir(), "rate-debug.log"), new Date().toISOString() + " [" + (header?.id || "?") + "] " + msg + "\n", "utf8"); } catch {}
    };
    // Gather title + a bounded turn outline as grading evidence.
    let title = "";
    let evidence = "";
    try {
      const projections = this.ctx.sessionProjections;
      if (projections) {
        const snap = projections.snapshot(session, ["title", "turnOutline"]);
        const values = snap?.values ?? {};
        title = typeof values.title === "string" ? values.title : "";
        const turns = Array.isArray(values.turnOutline) ? values.turnOutline : [];
        evidence = turns
          .slice(-12)
          .map((t) => `用户: ${String(t.prompt || "").slice(0, 200)}\n回复: ${String(t.response || "").slice(0, 200)}`)
          .join("\n")
          .slice(0, 6000);
      }
    } catch {
      /* evidence is best effort */
    }
    if (!title && !evidence) { dbg("no title/evidence, bail"); return null; }

    const grades = ProjectOrganizer.GRADES.join("、");
    const prompt =
      `给下面这个已结束的 AI 会话评级。档位只能选一个：${grades}。\n` +
      `标准：夯=做成了一大套东西体验明显升级；人上人=修掉了硬毛病/关键修复；牛=有根因分析或长期回报；npc=例行/没产出；拉=纯烧时间没解决问题。\n` +
      `只输出 JSON：{"grade":"档位","note":"≤40字中文点评","task":"≤20字的任务概括（它到底干了嘛，不要照抄标题）"}，不要其他文字。\n\n` +
      `会话标题：${title || header.id}\n会话内容概要：\n${evidence || "（无概要，按标题判断）"}`;

    let text = "";
    try {
      const llm = this.ctx.get("llm");
      if (!llm) { dbg("llm service missing"); return null; }
      // GenerateOptions requires an explicit route; borrow the agent default
      // (cheap current selection). No `purpose` — undeclared purposes are
      // rejected by the purpose map validation.
      const sel = this.ctx.get("agentDefaultModel")?.currentSelection?.() ?? {};
      dbg("route=" + JSON.stringify(sel));
      /* Undefined provider/model must be OMITTED, not passed as undefined keys:
         an explicit-but-empty route fails validation instead of falling back to
         the configured default pair. */
      const request = { messages: [{ role: "user", content: [{ type: "text", text: prompt }] }] };
      if (sel.provider && sel.model) { request.provider = sel.provider; request.model = sel.model; }
      const stream = llm.stream(request);
      for await (const chunk of stream) {
        const delta = typeof chunk === "string" ? chunk : chunk?.delta ?? chunk?.text ?? chunk?.content ?? "";
        if (typeof delta === "string") text += delta;
        else if (delta && typeof delta.text === "string") text += delta.text;
        if (text.length > 4000) break;
      }
    } catch (error) {
      dbg("rate error: " + (error?.stack || error?.message || String(error)));
      return null; // no adapter / model down: leave unrated
    }
    dbg("raw text len=" + text.length + " head=" + JSON.stringify(text.slice(0, 200)));
    if (!text) dbg("stream finished with empty text");

    const parsed = this.parseVerdict(text);
    if (!parsed) { dbg("parseVerdict failed"); return null; }
    const entry = {
      id: header.id,
      title: title || header.id,
      grade: parsed.grade,
      at: new Date().toISOString(),
      note: parsed.note,
      task: parsed.task || "",
      auto: false,
    };
    this.ratedIds.add(header.id);
    this.mergeRating(entry);
    return entry;
  }

  /** Rate one session id, or (when id is omitted) every known unrated one. */
  async rateMissing(wantedId) {
    const results = [];
    const targets = [];
    const sessions = this.ctx.get("sessions");
    const known = sessions && typeof sessions.list === "function" ? sessions.list() : [];
    for (const session of known) {
      let header;
      try {
        header = session.header;
      } catch {
        continue;
      }
      if (header.origin === "subagent") continue;
      if (wantedId !== null && wantedId !== undefined && header.id !== wantedId) continue;
      targets.push({ session, header });
    }
    for (const { session, header } of targets) {
      if (wantedId === undefined && this.ratedIds.has(header.id)) continue;
      const trace = [];
      try {
        const entry = await this.rateOne(session, header, trace);
        results.push({ id: header.id, ok: !!entry, grade: entry?.grade ?? null, trace: trace.slice(-6) });
      } catch (error) {
        trace.push("throw: " + (error?.message || String(error)));
        results.push({ id: header.id, ok: false, grade: null, trace: trace.slice(-6) });
      }
    }
    return results;
  }

  /** Tolerant JSON extraction from a chatty model answer. */
  parseVerdict(text) {
    if (!text) return null;
    const match = text.match(/\{[^{}]*"grade"[^{}]*\}/) ?? text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      const obj = JSON.parse(match[0]);
      const grade = String(obj.grade ?? "").trim();
      if (!ProjectOrganizer.GRADES.includes(grade)) return null;
      const note = String(obj.note ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
      const task = String(obj.task ?? "").replace(/\s+/g, " ").trim().slice(0, 30);
      return { grade, note, task };
    } catch {
      return null;
    }
  }

  /** Merge a rating into ratings.json: dedupe by title, newest first, cap 200. */
  mergeRating(entry) {
    const file = join(pluginDir(), "ratings.json");
    let sheet = { updated: "", grades: ProjectOrganizer.GRADES.slice(), ratings: [] };
    try {
      const prev = JSON.parse(readFileSync(file, "utf8"));
      if (prev && Array.isArray(prev.ratings)) sheet.ratings = prev.ratings;
    } catch {
      /* start fresh */
    }
    sheet.ratings = sheet.ratings.filter((r) => r && r.title !== entry.title);
    sheet.ratings.unshift(entry);
    if (sheet.ratings.length > 200) sheet.ratings.length = 200;
    sheet.updated = entry.at;
    try {
      writeFileSync(file, `${JSON.stringify(sheet, null, 2)}\n`, "utf8");
    } catch {
      /* best effort */
    }
  }

  /** Serialize consideration without ever throwing synchronously
   * (a synchronous throw in `session/created` observers vetoes creation). */
  enqueue(session, cwdOverride) {
    let header;
    try {
      header = session.header;
    } catch {
      return;
    }
    this.tail = this.tail
      .then(() => this.consider(header, cwdOverride))
      .catch(() => {});
  }

  async consider(header, cwdOverride) {
    const cfg = this.config;
    if (!cfg.autoAttach) return;
    if (!cfg.attachSubagents && header.origin === "subagent") return;
    const registry = this.ctx.workspaceRegistry;

    // A runtime cwd move (`working-directory/change`) can never re-anchor a
    // session: attachSession validates the immutable header.cwd, so a moved
    // session can never satisfy the new workspace's path check. We only make
    // sure a workspace exists for the new directory, leaving the session in
    // its current workspace; the user can move it manually from the panel.
    if (cwdOverride !== undefined && cwdOverride !== header.cwd) {
      if (!cfg.autoCreateWorkspaces) return;
      const cwd = cwdOverride;
      if (!cwd || !isAbsolute(cwd)) return;
      try {
        const target = await this.ctx.fs.resolve(cwd);
        const info = await this.ctx.fs.stat(target);
        if (!info || info.type !== "directory") return;
        const existing = await registry.resolveByPath(cwd);
        if (!existing && this.mayCreate(cwd)) {
          await registry.create(cwd, basename(cwd));
        }
      } catch {
        // Never veto a session event; skip quietly.
      }
      return;
    }

    const cwd = header.cwd;
    if (!cwd || !isAbsolute(cwd)) return;
    try {
      const target = await this.ctx.fs.resolve(cwd);
      const info = await this.ctx.fs.stat(target);
      if (!info || info.type !== "directory") return;

      let workspace = await registry.resolveByPath(cwd);
      if (!workspace && cfg.autoCreateWorkspaces && this.mayCreate(cwd)) {
        workspace = await registry.create(cwd, basename(cwd));
      }
      if (!workspace) return;

      // Capture any previous membership *before* attaching: attachSession
      // re-indexes the session's path, after which list() filters it out of
      // the old workspace. Detach only after a successful attach, so a failed
      // attach never orphans the session.
      const previous = registry
        .list()
        .find(
          (item) =>
            item.id !== workspace.id && item.sessionIds.includes(header.id),
        );
      await workspace.attachSession(header.id);
      if (previous) previous.detachSession(header.id);
    } catch {
      // attachSession validates cwd against the record; skip quietly on mismatch.
    }
  }

  /** Avoid junk workspaces: shallow paths, the harness install dir, profile data. */
  mayCreate(cwd) {
    const depth = cwd.split(/[\\/]+/).filter(Boolean).length;
    if (depth < 2) return false;
    const lower = cwd.toLowerCase();
    const exeDir = dirname(process.execPath).toLowerCase();
    if (lower.startsWith(exeDir)) return false;
    if (/(^|[\\/])\.dsh([\\/]|$)/.test(lower)) return false;
    return true;
  }
}
