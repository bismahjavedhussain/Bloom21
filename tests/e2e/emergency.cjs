/**
 * Emergency help is reachable by anyone, at once: no account, no language choice, no internet.
 *   node tests/e2e/emergency.cjs
 * The "describe what's happening" box runs the same fixed danger-sign rules as Sage, on the phone (no AI).
 */
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const r = reporter("Emergency help");
const tid = (id) => `[data-testid='${id}']`;

(async () => {
  // 1. A brand-new visitor: no cookies at all
  const raw = await fetch(`${BASE}/emergency`, { redirect: "manual" });
  const html = await raw.text();
  r.check("/emergency opens with no account and no language chosen (200, not a redirect)", raw.status === 200, String(raw.status));
  r.check("…and before any language is chosen it speaks all three (1122 in English, Roman Urdu and Urdu)",
    html.includes("Call 1122 now") && html.includes("Abhi 1122 par call karein") && html.includes("ابھی 1122 پر کال کریں"));
  r.check("…with a tel:1122 call button", /href="tel:1122"/.test(html));

  const { browser, close } = await launchBrowser();
  try {
    // 2. Signed out, English chosen: the describe box works without internet
    const v = await userPage(browser, null, { width: 390, height: 844 });
    await v.page.goto(`${BASE}/emergency`, { waitUntil: "networkidle2", timeout: 120000 });
    await sleep(1000);
    r.check("The danger signs are listed", (await v.page.evaluate(() => document.body.innerText)).includes("Go to hospital immediately if your baby"));
    const listed = await v.page.$$eval("section[aria-labelledby='signs-title'] li", (x) => x.length);
    r.check("…all 14 of them, accidents included", listed === 14, String(listed));
    await v.page.setOfflineMode(true);
    await v.page.type(tid("describe-input"), "my baby's lips are blue and he is breathing very fast");
    await v.page.$eval(tid("describe-check"), (b) => b.click());
    const em = await v.page.waitForSelector(tid("describe-emergency"), { timeout: 3000 }).then((e) => e.evaluate((x) => x.innerText)).catch(() => "");
    r.check("Offline, describing blue lips and fast breathing gives the emergency instructions at once", /1122/.test(em), em.replace(/\s+/g, " ").slice(0, 90));
    const describe = async (text) => {
      await v.page.$eval(tid("describe-input"), (e) => { const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set || Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; s.call(e, ""); e.dispatchEvent(new Event("input", { bubbles: true })); });
      await v.page.type(tid("describe-input"), text);
      await v.page.$eval(tid("describe-check"), (b) => b.click());
    };
    await describe("he has a small rash on his arm");
    const nm = await v.page.waitForSelector(tid("describe-nomatch"), { timeout: 3000 }).then((e) => e.evaluate((x) => x.innerText)).catch(() => "");
    r.check("Something that matches no danger sign is never called fine (it says so, and still offers 1122)", /does not mean your child is fine/i.test(nm) && /1122/.test(nm), nm.replace(/\s+/g, " ").slice(0, 90));
    r.check("…and it points back to the danger signs on the page", !!(await v.page.$(`${tid("describe-see-signs")}[href="#signs-title"]`)) && !!(await v.page.$("#signs-title")));
    // A sign that needs a doctor today (lib/agent/warnings.ts, 2026-12-11): shivering got only "no match" before
    await describe("he is shivering");
    const wn = await v.page.waitForSelector(tid("describe-warning"), { timeout: 3000 }).then((e) => e.evaluate((x) => x.innerText)).catch(() => "");
    const wnCall = !!(await v.page.$(`${tid("describe-warning")} a[href="tel:1122"]`));
    r.check("Shivering gets fixed advice, offline too: check for fever, a fit or not, a doctor today, and a 1122 button", /38/.test(wn) && /\bfit\b/i.test(wn) && /doctor today/i.test(wn) && wnCall, wn.replace(/\s+/g, " ").slice(0, 90));
    // Asking whether the breathing is too fast is not an emergency (owner, 2026-12-13): it gets how to count for a
    // minute, the numbers, and when to go now, offline too.
    await describe("Is my baby breathing too fast?");
    const br = await v.page.waitForSelector(tid("describe-warning"), { timeout: 3000 }).then((e) => e.evaluate((x) => x.innerText)).catch(() => "");
    const brEmergency = !!(await v.page.$(tid("describe-emergency")));
    r.check("'Is my baby breathing too fast?' gets help, not the emergency reply: count for one minute, 60 / 50 / 40, when to go now",
      !brEmergency && /one full minute/.test(br) && /60/.test(br) && /50/.test(br) && /40/.test(br) && /1122/.test(br), br.replace(/\s+/g, " ").slice(0, 90));
    await describe("my baby is breathing very fast and his chest is pulling in");
    const em2 = await v.page.waitForSelector(tid("describe-emergency"), { timeout: 3000 }).then((e) => e.evaluate((x) => x.innerText)).catch(() => "");
    r.check("…while very fast breathing with the chest pulling in stays an emergency", /1122/.test(em2), em2.replace(/\s+/g, " ").slice(0, 90));
    // Accidents (2026-12-23)
    const shown = (id) => v.page.waitForSelector(tid(id), { timeout: 3000 }).then(() => true).catch(() => false);
    await describe("swallowed a button battery");
    r.check("A swallowed button battery gets the emergency instructions", await shown("describe-emergency"));
    await describe("his lips are not blue");
    r.check("'His lips are not blue' is not an emergency", (await shown("describe-nomatch")) && !(await v.page.$(tid("describe-emergency"))));
    await describe("he has a fever");
    r.check("A fever (no age is known on this page): the line about babies under 3 months comes first", /under 3 months.*1122/s.test((await shown("describe-fever")) ? await v.page.$eval(tid("describe-fever"), (e) => e.innerText) : ""));
    await describe("he burned his finger on the iron");
    r.check("A small burn gets first aid and a doctor today", await shown("describe-warning"));
    await v.page.setOfflineMode(false);
    r.check("A breathing check is one tap away", !!(await v.page.$(`${tid("emergency-breathing")}[href='/breathing']`)));

    // 3. Signed in: the coral SOS button is on every screen and opens emergency help
    const p = await userPage(browser, DEMO.newMother, { width: 390, height: 844 });
    const missing = [];
    const breathingLinks = {};
    for (const path of ["/sage", "/community", "/community/newborn", "/child", "/doctors", "/settings", "/breathing"]) {
      await p.page.goto(`${BASE}${path}`, { waitUntil: "networkidle2", timeout: 120000 });
      if (!(await p.page.$(`${tid("sos")}[href='/emergency']`))) missing.push(path);
      if (path === "/sage" || path === "/child") breathingLinks[path] = await p.page.$$eval("main a[href='/breathing']", (a) => a.length);
      if (path === "/child") breathingLinks.profile = await p.page.$eval(tid("child-card"), (a) => a.getAttribute("href")).catch(() => null);
    }
    r.check("Every app screen has the SOS button (to /emergency)", missing.length === 0, missing.join(", "));
    // The breathing check belongs to the Child tab; Sage's welcome screen stays about asking questions
    // The breathing check lives on each child's profile (and /emergency): not on Sage's welcome, not on the Child list
    if (breathingLinks.profile) {
      await p.page.goto(`${BASE}${breathingLinks.profile}`, { waitUntil: "networkidle2", timeout: 120000 });
      breathingLinks.profileSection = !!(await p.page.$(`${tid("seg-breathing")}[href$='?tab=breathing']`));
    }
    r.check("The breathing check is on the child's profile, not on Sage's welcome or the Child list",
      breathingLinks.profileSection && breathingLinks["/sage"] === 0 && breathingLinks["/child"] === 0, JSON.stringify(breathingLinks));
    await p.page.goto(`${BASE}/sage`, { waitUntil: "networkidle2" });
    await sleep(800);
    await p.page.$eval(tid("sos"), (a) => a.click());
    await p.page.waitForFunction(() => location.pathname === "/emergency", { polling: 300, timeout: 15000 }).catch(() => null);
    r.check("Tapping SOS opens emergency help", new URL(p.page.url()).pathname === "/emergency");
    r.check("On the emergency screen itself the SOS button steps aside (the call button is the action)", !(await p.page.$(tid("sos"))) && !!(await p.page.$(`${tid("call-1122")}`)));

    // 4. Sage itself (owner, 2026-12-13): help first, the emergency reply only for a real danger sign.
    const askSage = (message) => p.page.evaluate(async (m) => {
      const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: m, langs: ["en"] }) });
      const events = (await res.text()).split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return {}; } });
      return { emergency: events.some((e) => e.type === "emergency"), text: events.filter((e) => e.type === "token").map((e) => e.text).join(""), urgency: events.find((e) => e.type === "meta")?.triage?.level ?? null };
    }, message);
    const q1 = await askSage("Is my baby breathing too fast?");
    r.check("Sage: 'Is my baby breathing too fast?' gets no emergency card", !q1.emergency, `urgency ${q1.urgency}`);
    // Since 2026-12-23 Sage's own help comes first and ONE fixed line closes the answer (lib/agent/warnings.ts warningLine).
    // (The small local model also writes "call 1122" in its own words; the live Gemini model didn't in 4 of 4 tries, 2026-12-24.)
    const last = (t) => t.trim().split(/\n+/).pop() || "";
    r.check("…but real help first: how to count for a full minute", /minute/i.test(q1.text) && /count/i.test(q1.text) && q1.text.length > 400, q1.text.replace(/\s+/g, " ").slice(0, 100));
    r.check("…then one fixed closing line: the numbers and when to go now (1122)", /1122/.test(last(q1.text)) && /\b(60|50|40)\b/.test(last(q1.text)) && q1.text.split(last(q1.text)).length === 2, last(q1.text).slice(0, 140));
    r.check("…and it never calls it normal or says not to worry", !/(?<!not )\bnormal\b|don'?t worry/i.test(q1.text), q1.text.replace(/\s+/g, " ").slice(0, 120));
    const q2 = await askSage("What do infantile spasms look like?");
    r.check("Sage: a question about infantile spasms gets an answer (no emergency card) that closes with 'if this is happening right now… 1122'",
      !q2.emergency && /^If your child has any of these signs right now/.test(last(q2.text)) && q2.text.length > 300, q2.text.replace(/\s+/g, " ").slice(0, 100));
    const q3 = await askSage("my baby's lips are blue");
    r.check("Sage: blue lips still get the emergency card at once", q3.emergency);

    const errs = [v, p].flatMap((x) => x.page.__errors);
    r.check("No page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
  } finally {
    await close();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
