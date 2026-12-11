/**
 * Claude Code SessionStart hook (startup | resume | clear | compact).
 * Re-orients Claude on the Bloom 21 project (formerly Umeed; folder Bloom21/, named umeed/ until the owner renames it)
 * after a compaction or restart. It works from either folder name (paths come from this file's own place). It prints:
 *   - after a compaction or a resume: a MANDATORY first step, Read the whole CLAUDE.md before anything else
 *     (user, 2026-12-11: "auto-read it after every time this chat gets compacted"; the copy in context can be
 *     older than the file, so it is read every time, not only when it seems missing),
 *   - section 1 "Where we left off" from CLAUDE.md, and when the file was last saved,
 *   - live state: which app ports are listening, and whether Ollama is reachable.
 * It always exits 0 and never throws, so a broken hook can never block a session.
 * Configured in d:\DownSyndrome Project\.claude\settings.json and the project folder's .claude\settings.json.
 * Manual test:  echo '{"source":"compact"}' | node scripts/claude-context.cjs
 */
const fs = require("node:fs");
const path = require("node:path");
const net = require("node:net");
const http = require("node:http");

const FILE = path.resolve(__dirname, "..", "CLAUDE.md");
const FOLDER = path.basename(path.resolve(__dirname, "..")); // "Bloom21" (or "umeed" before the rename)

function readStdin() {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) return resolve("");
    let data = "";
    const timer = setTimeout(() => resolve(data), 400);
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (c) => { data += c; });
    process.stdin.on("end", () => { clearTimeout(timer); resolve(data); });
    process.stdin.on("error", () => { clearTimeout(timer); resolve(data); });
  });
}

function portOpen(port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: "127.0.0.1", port });
    const done = (v) => { s.destroy(); resolve(v); };
    s.setTimeout(400, () => done(false));
    s.once("connect", () => done(true));
    s.once("error", () => done(false));
  });
}

function ollamaModels() {
  return new Promise((resolve) => {
    const req = http.get({ host: "127.0.0.1", port: 11434, path: "/api/tags", timeout: 800 }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (c) => { body += c; });
      res.on("end", () => {
        try { resolve((JSON.parse(body).models || []).map((m) => m.name)); } catch { resolve([]); }
      });
    });
    req.on("timeout", () => { req.destroy(); resolve(null); });
    req.on("error", () => resolve(null));
  });
}

/** Section 1 of CLAUDE.md: from "## 1." up to the next horizontal rule or "## 2.". */
function whereWeLeftOff(md) {
  const start = md.indexOf("## 1.");
  if (start === -1) return null;
  const rest = md.slice(start);
  const end = rest.search(/\n---\s*\n|\n## 2\./);
  return (end === -1 ? rest : rest.slice(0, end)).trim();
}

async function main() {
  let source = "unknown";
  try {
    const raw = await readStdin();
    if (raw.trim()) source = JSON.parse(raw).source || source;
  } catch { /* no or invalid stdin */ }

  const out = [`[Bloom 21 auto-context, SessionStart: ${source}]`];
  let md = "", saved = "";
  try { md = fs.readFileSync(FILE, "utf8"); saved = fs.statSync(FILE).mtime.toISOString(); } catch { /* missing */ }
  if (!md) {
    out.push(`WARNING: project context file not found at ${FILE}. Find and read the project context before working.`);
  } else {
    // After a compaction (or resuming an old session) the copy of CLAUDE.md in context may be older than the file,
    // so the whole file is read again every time, before anything else (user, 2026-12-11).
    const mustRead = source === "compact" || source === "resume";
    out.push(
      mustRead
        ? `MANDATORY FIRST STEP (the conversation was just ${source === "compact" ? "compacted" : "resumed"}): use the Read tool on ${FILE} and read the WHOLE file (all of sections 1-12) before any other tool call or reply, even if a copy of it seems to be in your context: the file may be newer. Then continue the task.`
        : "If its FULL text (sections 2-12: rules, how to run, file map, tests, gotchas, plans) is NOT already visible in your context, Read that file completely before doing anything else.",
      `Project memory file: ${FILE} (${md.length} chars, last saved ${saved}). It loads automatically through d:\\DownSyndrome Project\\CLAUDE.md -> @${FOLDER}/CLAUDE.md.`,
      "Keep it current: update section 1 and the changelog (section 12) at the end of every task.",
    );
    // md.length counts UTF-16 units, the same way Claude Code measures the file for its 40k warning.
    if (md.length > 40000) out.push("WARNING: CLAUDE.md is over 40,000 characters, where Claude Code starts warning. Trim sections 10 and 12 first.");
    const s1 = whereWeLeftOff(md);
    if (s1) out.push("", s1);
  }

  try {
    const [dev, prod, models] = await Promise.all([portOpen(3000), portOpen(3001), ollamaModels()]);
    out.push(
      "",
      "Live state right now:",
      `- Port 3000 (dev server): ${dev ? "LISTENING. Do not start another; reuse it." : "free (start with: npx next dev -p 3000)"}`,
      `- Port 3001 (production/offline test server): ${prod ? "LISTENING" : "free"}`,
      `- Ollama: ${models === null ? "NOT reachable (start Ollama before AI features or tests)" : models.length ? models.join(", ") : "reachable, but no models pulled"}`,
    );
  } catch { /* live checks are best-effort */ }

  process.stdout.write(out.join("\n") + "\n", () => process.exit(0));
}

main().catch(() => process.exit(0));
