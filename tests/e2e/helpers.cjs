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

/** Sign in as a phone number using the dev OTP shown by the API (separate cookie jar per browser context). */
/**
 * Sign in with the dev code shown in demo mode. A number with no account yet signs up the way /join does
 * (the server answers {needsProfile} first and keeps the code valid), using `profile` (default: "E2E Parent", mother).
 */
/**
 * After the code, accounts need a PIN (families) or the staff password (staff) (lib/pin.ts, 2026-12-11). Tests use
 * TEST_PIN for every family account they sign in to (an account without a PIN gets it on its first sign-in), and
 * STAFF_PASSWORD from the environment or umeed/.env for staff accounts.
 */
const TEST_PIN = "2468";
function staffPassword() {
  if (process.env.STAFF_PASSWORD) return process.env.STAFF_PASSWORD;
  try { return (fs.readFileSync(path.join(__dirname, "..", "..", ".env"), "utf8").match(/^STAFF_PASSWORD=(.*)$/m) || [])[1]?.trim() || ""; } catch { return ""; }
}

async function signIn(page, phone, profile = { name: "E2E Parent", relationship: "mother", childSex: "female", childBorn: "2025-06" }) {
  await page.goto(`${BASE}/join`, { waitUntil: "networkidle0", timeout: 120000 });
  const res = await page.evaluate(async (ph, prof, testPin, staffPw) => {
    const otp = (body) => fetch("/api/auth/otp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
    const a = await otp({ phone: ph });
    if (!a.devCode) return { ok: false, why: "no devCode (is SHOW_DEV_OTP=true?)" };
    let body = { phone: ph, code: a.devCode };
    let v = await otp(body);
    if (v.needsProfile) { body = { ...body, ...prof }; v = await otp(body); }
    if (v.needsNewPin) v = await otp({ ...body, newPin: testPin });
    else if (v.needsPin) v = await otp({ ...body, pin: v.staff ? staffPw : testPin });
    return v;
  }, phone, profile, TEST_PIN, staffPassword());
  if (!res.ok) throw new Error(`sign-in failed for ${phone}: ${res.why || res.error || res.code}`);
  return res;
}

/** Choose the screen languages for this browser context ("en", "en.roman", "ur"…), as the welcome screen does. */
async function setLangs(page, langs = "en") {
  await page.setCookie({ name: "b21_langs", value: langs, url: BASE });
}

/** A page in its own browser context (own cookies), optionally signed in. opts.langs: screen languages (default English). */
async function userPage(browser, phone, viewport = { width: 520, height: 1100 }, opts = {}) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport(viewport);
  page.__errors = [];
  // with the page it happened on, so a failure says where to look
  page.on("pageerror", (e) => { let at = ""; try { at = new URL(page.url()).pathname; } catch { /* about:blank */ } page.__errors.push(`${e.message}${at ? ` (on ${at})` : ""}`); });
  if (opts.langs !== null) await setLangs(page, opts.langs || "en");
  if (phone) await signIn(page, phone);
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

module.exports = { BASE, DEMO, TEST_PIN, staffPassword, launchBrowser, signIn, setLangs, userPage, sleep, reporter };
