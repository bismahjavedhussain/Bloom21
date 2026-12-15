/**
 * Cut text at large text sizes: every screen, in English and Urdu, at the largest text size on a small phone (and the
 * 112% case the owner reported, 2026-12-13: "Automatic" ran under "Light" in Settings → Display). Fails when any visible
 * text spills out of its box, is clipped by a parent, runs off the screen, has a word split across lines (its box is
 * too narrow), or when an input's placeholder or a select's value is wider than the field. A word of 14+ characters
 * ("(ophthalmologist)") may break: at 140% a small phone's line holds about 16, so breaking is the right fallback.
 *   node tests/e2e/textfit.cjs            140% at 360 px (EN, UR) + 112% at 480 px (EN)
 *   node tests/e2e/textfit.cjs --full     125/140% at 360 and 412 px, 112% at 480 px, 100% at 320 px, EN and UR
 * Deliberate snippets carry data-snippet (the community list's two-line message preview) and are skipped.
 */
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const full = process.argv.includes("--full");
const COMBOS = full
  ? [["140", 360], ["125", 360], ["140", 412], ["125", 412], ["112", 480], ["100", 320]].flatMap(([s, w]) => [[s, w, "en"], [s, w, "ur"]])
  : [["140", 360, "en"], ["140", 360, "ur"], ["112", 480, "en"]];

/** Runs in the page: every problem with visible text. */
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
      if (new Set(wr.map((r) => Math.round(r.top / 4))).size > 1 && m[0].length < 14 && !/[-–/]/.test(m[0])) broken.push(m[0]);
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
    let inScroller = false;
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      const cx = cs.overflowX !== "visible", cy = cs.overflowY !== "visible";
      if (!cx && !cy) continue;
      const sx = /auto|scroll/.test(cs.overflowX), sy = /auto|scroll/.test(cs.overflowY);
      const ar = a.getBoundingClientRect();
      if (cx && !sx && !inScroller && (tr.l < ar.left - 1.5 || tr.r > ar.right + 1.5)) add("cut at the side", a);
      if (cy && !sy && (tr.t < ar.top - 3 || tr.b > ar.bottom + 3)) add("cut at the top or bottom", a);
      if (sx) inScroller = true; // a sideways scroller: its text can be scrolled to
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

async function settle(page) {
  try { await page.waitForNetworkIdle({ idleTime: 500, timeout: 15000 }); } catch { /* streaming pages */ }
  await page.evaluate(() => document.fonts?.ready);
  await sleep(700);
}

(async () => {
  const r = reporter("Text fits at large sizes");
  const { browser, close } = await launchBrowser();
  try {
    const probe = await userPage(browser, DEMO.newMother, { width: 412, height: 900 });
    await probe.page.goto(`${BASE}/community`, { waitUntil: "networkidle2", timeout: 120000 });
    const group = await probe.page.$eval('a[href^="/community/"]', (a) => a.getAttribute("href")).catch(() => null);
    await probe.page.goto(`${BASE}/child`, { waitUntil: "networkidle2", timeout: 120000 });
    const child = await probe.page.$$eval('a[href^="/child/"]', (as) => as.map((a) => a.getAttribute("href")).find((h) => /^\/child\/[^/?]+$/.test(h))).catch(() => null);
    await probe.ctx.close();

    const family = ["/sage", "/community", group, "/child", child, child && `${child}?tab=breathing`, child && `${child}?tab=reports`, child && `${child}?tab=appointments`,
      "/child/new", "/doctors", "/emergency", "/settings", "/breathing", "/voice-check", "/privacy", "/delete-account"].filter(Boolean);
    // signed out: also a forgotten PIN and the pages the recovery emails open (lib/recovery.ts)
    const plans = [[DEMO.newMother, family], [null, ["/welcome", "/join", "/forgot-pin", "/reset-pin", "/verify-email"]], [DEMO.admin, ["/admin"]]];

    for (const [size, width, lang] of COMBOS) {
      for (const [phone, paths] of plans) {
        const { ctx, page } = await userPage(browser, phone, { width, height: 860 }, { langs: lang });
        await page.setCookie({ name: "b21_text", value: size, url: BASE });
        for (const p of paths) {
          let issues;
          try {
            await page.goto(`${BASE}${p}`, { waitUntil: "domcontentloaded", timeout: 120000 });
            await settle(page);
            issues = await page.evaluate(scanPage);
            if (p === "/sage") { // the quick settings panel too
              await page.click('[data-testid="account"]');
              await sleep(600);
              issues.push(...(await page.evaluate(scanPage)).map((i) => `quick settings: ${i}`));
              await page.keyboard.press("Escape");
            }
          } catch (e) { issues = [`could not check: ${e.message}`]; }
          const unique = [...new Set(issues)];
          r.check(`${size}% · ${width}px · ${lang} · ${p.replace(/c[a-z0-9]{20,}/, ":id")}: no cut text`, unique.length === 0, unique.slice(0, 4).join(" | ") + (unique.length > 4 ? ` (+${unique.length - 4} more)` : ""));
        }
        await ctx.close();
      }
    }
  } finally {
    await close();
    r.done();
  }
})();
