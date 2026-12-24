/**
 * Shared helpers for Bloom 21's end-to-end tests (headless Edge/Chrome via puppeteer-core).
 * Needs the app running (`npm run dev`) with SHOW_DEV_OTP=true so tests can sign in as the demo users.
 * Every test browser picks English (cookie b21_langs=en) unless a test asks for other languages, so the
 * English text the tests look for is what the screens show.
 */
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const puppeteer = require("puppeteer-core");

const BASE = process.env.E2E_BASE || "http://localhost:3000";
const BROWSERS = [
  process.env.E2E_BROWSER,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);

const DEMO = {
  admin: "03000000000",
  healthWorker: "03001111111",
  mentor: "03002222222", // Ayesha, child Ali (7 y), Lahore
  newMother: "03003333333", // Fatima, baby Hamza (20 days), Lahore
};

function freePort() {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.listen(0, () => { const { port } = srv.address(); srv.close(() => resolve(port)); });
  });
}

/** Launch a headless browser with a fresh profile and connect to it. Extra Chromium flags can be passed. */
/** Start a browser. `profile`: a folder to reuse (kept on close), e.g. to test that sign-in survives a browser restart. */
async function launchBrowser({ args = [], headless = true, profile: keepProfile = null } = {}) {
  const exe = BROWSERS.find((p) => fs.existsSync(p));
  if (!exe) throw new Error("No Edge/Chrome found — set E2E_BROWSER to the browser executable");
  const port = await freePort();
  const profile = keepProfile || fs.mkdtempSync(path.join(os.tmpdir(), "bloom21-e2e-"));
  const proc = spawn(exe, [
    ...(headless ? ["--headless=new"] : []), "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--autoplay-policy=no-user-gesture-required", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    ...args, "about:blank",
  ], { stdio: "ignore", windowsHide: true });
  const url = `http://127.0.0.1:${port}/json/version`;
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(url); if (r.ok) break; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  const browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${port}`, protocolTimeout: 600000 });
  const exited = new Promise((resolve) => proc.once("exit", resolve));
  const close = async () => {
    try { await browser.close(); } catch { /* ignore */ }
    // Let the browser finish shutting down before killing it: it writes its cookies to disk on the way out, and
    // killing it at once (fine with older browsers) lost every cookie, so "still signed in after reopening" failed
    // (Edge/Chrome 158, 2026-12-11).
    await Promise.race([exited, new Promise((r) => setTimeout(r, 10000))]);
    try { proc.kill(); } catch { /* ignore */ }
    if (!keepProfile) setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ } }, 1500);
  };
  return { browser, close };
}

/**
 * Sign in the way /join does: the mobile number and the PIN (lib/pin.ts; there are no sign-in codes since 2026-12-12).
 * Tests use TEST_PIN for every family account (an account without a PIN takes it on its first sign-in; the shared
 * demo families need none in demo mode) and STAFF_PASSWORD (from the environment or .env) for staff accounts.
 * A number with no account yet signs up with the collaboration code (lib/membership.ts), so it's a free member,
 * using `profile` (default: "E2E Parent", mother). Separate cookie jar per browser context.
 */
const TEST_PIN = "2468";
const COLLAB_CODE = "7671";
const STAFF_PHONES = ["03000000000", "03001111111"];
const fromEnv = (key) => {
  if (process.env[key]) return process.env[key];
  try { return (fs.readFileSync(path.join(__dirname, "..", "..", ".env"), "utf8").match(new RegExp(`^${key}=(.*)$`, "m")) || [])[1]?.trim() || ""; } catch { return ""; }
};
// lib/pin.ts: the admin uses ADMIN_PASSWORD when it is set, every other staff account STAFF_PASSWORD.
const staffPassword = (phone) => (phone === "03000000000" && fromEnv("ADMIN_PASSWORD")) || fromEnv("STAFF_PASSWORD");

async function signIn(page, phone, profile = { name: "E2E Parent", relationship: "mother", childSex: "female", childBorn: "2025-06" }) {
  await page.goto(`${BASE}/join`, { waitUntil: "networkidle0", timeout: 120000 });
  const res = await page.evaluate(async (ph, prof, pin, newPin, collab) => {
    const post = (url, body) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) }));
    const v = await post("/api/auth/signin", { phone: ph, pin });
    if (v.ok || v.code !== "wrong_login") return v;
    const s = await post("/api/auth/signup", { phone: ph, ...prof, newPin, collabCode: collab });
    return s.code === "phone_taken" ? v : s; // taken: the account exists with another PIN
  }, phone, profile, STAFF_PHONES.includes(phone) ? staffPassword(phone) : TEST_PIN, TEST_PIN, COLLAB_CODE);
  if (!res.ok) throw new Error(`sign-in failed for ${phone}: ${res.error || res.code}`);
  return res;
}

/** Choose the screen languages for this browser context ("en", "en.roman", "ur"…), as the welcome screen does. */
async function setLangs(page, langs = "en") {
  await page.setCookie({ name: "b21_langs", value: langs, url: BASE });
}

/** A page in its own browser context (own cookies), optionally signed in. opts.langs: screen languages (default English). */
async function userPage(browser, phone, viewport = { width: 520, height: 1100 }, opts = {}) {
  const ctx = await browser.createBrowserContext();
  // Closing a page the moment it has loaded can race with its service worker starting; the page is gone either way.
  const closeCtx = ctx.close.bind(ctx);
  ctx.close = () => closeCtx().catch((e) => { if (!/Session with given id not found/.test(e.message)) throw e; });
  const page = await ctx.newPage();
  await page.setViewport(viewport);
  page.__errors = [];
  // with the page it happened on, so a failure says where to look
  page.on("pageerror", (e) => { let at = ""; try { at = new URL(page.url()).pathname; } catch { /* about:blank */ } page.__errors.push(`${e.message}${at ? ` (on ${at})` : ""}`); });
  if (opts.langs !== null) await setLangs(page, opts.langs || "en");
  if (phone) await signIn(page, phone);
  // Members agree to the community rules once before posting (CommunityRules.tsx). Tests that post would stop at
  // the rules, so agree for them; opts.rules === false leaves it to the test (tests/e2e/play-safety.cjs).
  if (phone && opts.rules !== false) await page.evaluate(() => fetch("/api/community/rules", { method: "POST" })).catch(() => null);
  return { ctx, page };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Tiny test reporter. */
function reporter(name) {
  const results = [];
  return {
    check(label, pass, detail = "") {
      results.push({ label, pass: !!pass, detail });
      console.log(`${pass ? "  ✓" : "  ✗"} ${label}${detail ? ` — ${detail}` : ""}`);
    },
    done() {
      const failed = results.filter((r) => !r.pass);
      console.log(`\n${name}: ${results.length - failed.length}/${results.length} checks passed`);
      if (failed.length) process.exitCode = 1;
      return failed;
    },
  };
}

/** Runs in the page (page.evaluate): every problem with visible text, cut or spilling. See textfit.cjs. */
function scanPage() {
  const issues = [];
  const vw = document.documentElement.clientWidth;
  const hidden = (el) => {
    for (let a = el; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0" || a.hasAttribute("inert") || a.classList.contains("sr-only")) return true;
    }
    return false;
  };
  const describe = (el) => {
    const parts = [];
    for (let a = el; a && a !== document.body && parts.length < 3; a = a.parentElement) {
      const id = a.getAttribute("data-testid");
      parts.unshift(a.tagName.toLowerCase() + (id ? `[${id}]` : "") + (typeof a.className === "string" && a.className ? "." + a.className.trim().split(/\s+/).slice(0, 3).join(".") : ""));
      if (id) break;
    }
    return parts.join(" > ");
  };
  if (document.documentElement.scrollWidth > vw + 1) issues.push(`the page scrolls sideways (${document.documentElement.scrollWidth} > ${vw})`);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.nodeValue.trim() && n.parentElement && !n.parentElement.closest("script,style,noscript,template,select,option,svg,title,[data-snippet]") ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  const seen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (hidden(el)) continue;
    // word by word, so spaces hanging at line ends don't count as overflow
    const rects = [];
    const broken = [];
    const re = /\S+/g;
    let m, k = 0;
    while ((m = re.exec(n.nodeValue)) && k++ < 400) {
      const range = document.createRange();
      range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
      const wr = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
      rects.push(...wr);
      if (new Set(wr.map((r) => Math.round(r.top / 4))).size > 1 && m[0].length < 14 && !/[-–—/]/.test(m[0])) broken.push(m[0]);
    }
    if (!rects.length) continue;
    const tr = { l: Math.min(...rects.map((r) => r.left)), r: Math.max(...rects.map((r) => r.right)), t: Math.min(...rects.map((r) => r.top)), b: Math.max(...rects.map((r) => r.bottom)) };
    const text = n.nodeValue.trim().slice(0, 40);
    const add = (what, at) => { const s = `${what}: "${text}" in ${describe(at)}`; if (!seen.has(s)) { seen.add(s); issues.push(s); } };
    if (broken.length) add(`word split across lines (${broken.slice(0, 2).join(", ")})`, el);
    let box = el;
    while (box && getComputedStyle(box).display === "inline") box = box.parentElement;
    if (box) {
      const br = box.getBoundingClientRect();
      if (tr.l < br.left - 1.5 || tr.r > br.right + 1.5) add("spills out of its box", box);
    }
    let inScroller = false, inList = false; // inside something that scrolls sideways / up and down
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      const cx = cs.overflowX !== "visible", cy = cs.overflowY !== "visible";
      if (!cx && !cy) continue;
      const sx = /auto|scroll/.test(cs.overflowX), sy = /auto|scroll/.test(cs.overflowY);
      const ar = a.getBoundingClientRect();
      if (cx && !sx && !inScroller && (tr.l < ar.left - 1.5 || tr.r > ar.right + 1.5)) add("cut at the side", a);
      if (cy && !sy && !inList && (tr.t < ar.top - 3 || tr.b > ar.bottom + 3)) add("cut at the top or bottom", a);
      if (sx) inScroller = true; // a sideways scroller: its text can be scrolled to
      if (sy && a.scrollHeight > a.clientHeight) inList = true; // a list that scrolls (Sage's chats panel on a PC): the same
    }
    if (!inScroller && (tr.l < -1 || tr.r > vw + 1)) add("runs off the screen", el);
  }
  const ctx = document.createElement("canvas").getContext("2d");
  for (const f of document.querySelectorAll("input[placeholder], select")) {
    if (hidden(f) || f.type === "hidden") continue;
    const cs = getComputedStyle(f);
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const s = f.tagName === "SELECT" ? (f.selectedOptions[0]?.text || "") : f.placeholder;
    if (ctx.measureText(s).width > f.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + 1) issues.push(`${f.tagName === "SELECT" ? "choice" : "placeholder"} wider than its field: "${s.slice(0, 40)}" in ${describe(f)}`);
  }
  return issues;
}

module.exports = { BASE, DEMO, TEST_PIN, COLLAB_CODE, staffPassword, launchBrowser, signIn, setLangs, userPage, sleep, reporter, scanPage };
