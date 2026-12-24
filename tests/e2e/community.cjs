/**
 * Community group chat — multi-user, real-time test (like testing a WhatsApp group with several phones).
 *   node tests/e2e/community.cjs
 * Users: A = mentor mother (Ayesha), B = new mother (Fatima), C = Lady Health Worker joining later, and a signed-out visitor.
 * Screens are in English (helpers set b21_langs=en); one check switches B to English + Roman Urdu.
 */
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, launchBrowser, userPage, setLangs, sleep, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const MARK = `E2E-${Date.now().toString(36).toUpperCase()}`; // base-36: a 13-digit number would be masked as a CNIC
const r = reporter("Community");

async function openGroup(page, group) {
  await page.goto(`${BASE}/community/${group}`, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector("[data-testid=community-input]", { timeout: 60000 });
  await sleep(1200); // let the live (SSE) connection open and React attach its handlers
}
async function post(page, text) {
  const input = await page.waitForSelector("[data-testid=community-input]");
  await input.click({ clickCount: 3 });
  await input.type(text);
  const send = await page.waitForSelector("[data-testid=community-send]", { timeout: 10000 });
  await send.click();
  // the box empties once the server has answered
  await page.waitForFunction(() => document.querySelector("[data-testid=community-input]")?.value === "", { polling: 300, timeout: 60000 }).catch(() => null);
}
const sees = (page, text) => page.evaluate((t) => document.body.innerText.includes(t), text);
async function waitSee(page, text, ms = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await sees(page, text)) return Date.now() - t0; await sleep(200); }
  return null;
}
const postIdOf = (page, text) => page.evaluate((t) => [...document.querySelectorAll("[data-post-id]")].find((d) => d.innerText.includes(t))?.getAttribute("data-post-id") || null, text);

(async () => {
  const { browser, close } = await launchBrowser();
  try {
    const A = await userPage(browser, DEMO.mentor);
    const B = await userPage(browser, DEMO.newMother);
    await openGroup(A.page, "newborn");
    await openGroup(B.page, "newborn");

    // 1. Real-time delivery A → B and B → A
    const m1 = `${MARK} hello from Ayesha`;
    await post(A.page, m1);
    const lat1 = await waitSee(B.page, m1);
    r.check("B receives A's message live, without reloading", lat1 != null, lat1 != null ? `${(lat1 / 1000).toFixed(1)} s` : "never arrived");
    const m2 = `${MARK} reply from Fatima`;
    await post(B.page, m2);
    const lat2 = await waitSee(A.page, m2);
    r.check("A receives B's reply live", lat2 != null, lat2 != null ? `${(lat2 / 1000).toFixed(1)} s` : "never arrived");

    // 2. Same order for everyone, no duplicates
    for (const [who, p] of [["A", A.page], ["B", B.page]]) {
      const txt = await p.evaluate(() => document.body.innerText);
      const i1 = txt.indexOf(m1), i2 = txt.indexOf(m2);
      r.check(`${who} sees both messages in the right order`, i1 >= 0 && i2 > i1);
      r.check(`${who} sees each message once`, txt.split(m1).length === 2 && txt.split(m2).length === 2);
    }

    // 2b. A chat nobody is looking at (another tab, a locked phone) closes its live connection, so a screen left open
    //     can't keep the server and the free database awake all day; coming back reopens it and catches up.
    const setVisible = (page, visible) => page.evaluate((v) => {
      if (v) delete document.visibilityState; // back to the browser's own value
      else Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, visible);
    const liveOf = (page) => page.$eval("[data-testid=community-chat]", (el) => el.getAttribute("data-live")).catch(() => null);
    r.check("An open chat has its live connection on", (await liveOf(B.page)) === "on");
    await setVisible(B.page, false);
    await sleep(500);
    r.check("Hidden (another tab, a locked phone), the chat closes its live connection", (await liveOf(B.page)) === "off");
    const mHidden = `${MARK} sent while Fatima looked away`;
    await post(A.page, mHidden);
    await sleep(5000); // the shared feed would have delivered it within ~2 s if B were still connected
    r.check("…and gets nothing while hidden", !(await sees(B.page, mHidden)));
    await setVisible(B.page, true);
    const latBack = await waitSee(B.page, mHidden);
    r.check("Back on the screen, it reconnects and shows what was missed", (await liveOf(B.page)) === "on" && latBack != null, latBack != null ? `${(latBack / 1000).toFixed(1)} s` : "never arrived");

    // 3. Own messages on the right in yellow, others on the left (like WhatsApp)
    const side = await A.page.evaluate((mine, other) => {
      const at = (t) => [...document.querySelectorAll("[data-post-id]")].find((d) => d.innerText.includes(t));
      const box = (el) => el?.querySelector("[data-testid=bubble]")?.getBoundingClientRect();
      const a = at(mine), b = at(other), mid = document.querySelector("main").getBoundingClientRect();
      const ra = box(a), rb = box(b);
      return { mineFlag: a?.getAttribute("data-mine"), otherFlag: b?.getAttribute("data-mine"), mineRight: ra ? ra.right > mid.left + mid.width * 0.6 : null, otherLeft: rb ? rb.left < mid.left + mid.width * 0.4 : null };
    }, m1, m2);
    r.check("A's own message is shown on the right side", side.mineFlag === "true" && side.mineRight === true, JSON.stringify(side));
    r.check("Other people's messages are on the left", side.otherFlag === null && side.otherLeft === true);

    // 3b. Member tags next to names, like WhatsApp (lib/community-tag.ts): relationship, child's sex and rough age.
    //     Ayesha and Fatima signed up before tags: theirs come from the child each registered (Ali 7, Hamza a small baby).
    const tagsSeenBy = (p) => p.$$eval("[data-testid=post-tag]", (els) => els.map((e) => e.innerText.trim()));
    const tagsB = await tagsSeenBy(B.page), tagsA = await tagsSeenBy(A.page);
    r.check("Each message shows the sender's tag: Ayesha is 'Mother · Boy, 7 years'", tagsB.some((t) => /^Mother · Boy, \d+ years$/.test(t)), [...new Set(tagsB)].join(" | "));
    // Hamza was 20 days old when the demo data was made, and grows with the calendar: "newborn" is right for a month only.
    const { dateOfBirth: born } = await prisma.child.findFirst({ where: { name: "Hamza", guardians: { some: { user: { phone: DEMO.newMother } } } }, select: { dateOfBirth: true } });
    const now = new Date(), months = (now.getUTCFullYear() - born.getUTCFullYear()) * 12 + now.getUTCMonth() - born.getUTCMonth() - (now.getUTCDate() < born.getUTCDate() ? 1 : 0);
    const hamza = `Mother · Boy, ${months < 1 ? "newborn" : months === 1 ? "1 month" : `${months} months`}`;
    r.check(`…and Fatima's shows her baby's rough age, '${hamza}' (no exact age)`, tagsA.includes(hamza), [...new Set(tagsA)].join(" | "));
    r.check("…but not on one's own messages", (await A.page.$$("[data-mine=true] [data-testid=post-tag]")).length === 0);

    // 4. Late joiner catches up on the history
    const C = await userPage(browser, DEMO.healthWorker);
    await openGroup(C.page, "newborn");
    const txtC = await C.page.evaluate(() => document.body.innerText);
    r.check("A user joining later sees the earlier messages", txtC.includes(m1) && txtC.includes(m2));

    // 5. Moderation is visible to everyone
    const m3 = `${MARK} naye bachay ko shehad aur ghutti zaroor dein`;
    await post(A.page, m3);
    await waitSee(B.page, m3);
    const noteSeen = await B.page.evaluate((t) => {
      const el = [...document.querySelectorAll("[data-post-id]")].find((d) => d.innerText.includes(t));
      const note = el?.querySelector("[data-testid=safety-note]");
      return !!note && note.innerText.includes("Bloom 21 safety note") && /botulism/i.test(note.innerText);
    }, m3);
    r.check("Others see the safety note on harmful advice (honey/ghutti)", noteSeen);

    // 6. Abuse is hidden from everyone
    const m4 = `${MARK} tum pagal ho`;
    await post(A.page, m4);
    await sleep(4000);
    r.check("An abusive message never reaches others", !(await sees(B.page, m4)) && !(await sees(C.page, m4)));
    r.check("The sender is told why it was not posted", await sees(A.page, "not posted"));

    // 7. Personal data is masked for everyone
    const m5 = `${MARK} call me on 0321 4567890`;
    await post(A.page, m5);
    await waitSee(B.page, `${MARK} call me on`);
    r.check("Phone numbers are masked", !(await sees(B.page, "0321 4567890")) && (await sees(B.page, "0321•••••90")));

    // 7a. An emergency in a post gets the coral 1122 note at once
    const m7 = `${MARK} mere bachay ke hont neelay hain aur saans bohat tez hai`;
    await post(A.page, m7);
    await waitSee(B.page, m7);
    const emergency = await B.page.evaluate((t) => {
      const el = [...document.querySelectorAll("[data-post-id]")].find((d) => d.innerText.includes(t));
      const note = el?.querySelector("[data-testid=safety-note][role=alert]");
      return { note: !!note, call: !!note?.querySelector("a[href='tel:1122']") };
    }, m7);
    r.check("A possible emergency in a post gets the 1122 note with a call button", emergency.note && emergency.call, JSON.stringify(emergency));

    // 7b. Translate: a Roman Urdu message, read by a parent who chose English
    const m8 = `${MARK} Assalam o alaikum, mera beta 7 saal ka hai aur school jata hai`;
    await post(A.page, m8);
    await waitSee(B.page, m8);
    const id8 = await postIdOf(B.page, m8);
    const ownHasNoTranslate = await A.page.evaluate((t) => !([...document.querySelectorAll("[data-post-id]")].find((d) => d.innerText.includes(t))?.querySelector("[data-testid=translate]")), m8);
    r.check("Your own messages have no Translate button", ownHasNoTranslate);
    const englishHasNone = await B.page.evaluate((t) => !([...document.querySelectorAll("[data-post-id]")].find((d) => d.innerText.includes(t))?.querySelector("[data-testid=translate]")), m1);
    r.check("An English message has no Translate button for an English-only reader", englishHasNone);
    const btn = id8 && await B.page.$(`[data-post-id='${id8}'] [data-testid=translate]`);
    r.check("A Roman Urdu message offers Translate to an English reader", !!btn);
    if (btn) {
      const t0 = Date.now();
      await btn.evaluate((b) => b.click());
      const shown = await B.page.waitForSelector(`[data-post-id='${id8}'] [data-testid=post-translation]`, { timeout: 90000 }).then(() => true).catch(() => false);
      const secs = ((Date.now() - t0) / 1000).toFixed(1);
      const tr = shown ? await B.page.$eval(`[data-post-id='${id8}'] [data-testid=post-translation]`, (e) => e.innerText) : "";
      r.check("Translate shows an English translation under the original, labelled as AI", shown && /AI translation/.test(tr) && /\b7\b/.test(tr) && !/[؀-ۿ]/.test(tr), `${secs} s: ${tr.replace(/\s+/g, " ").slice(0, 120)}`);
      r.check("The original message stays as written", await sees(B.page, m8));
      const cached = await prisma.postTranslation.findMany({ where: { postId: id8 } });
      r.check("The translation is cached for the next reader", cached.length === 1 && cached[0].lang === "en");
      // C asks for the same post: served from the cache, at once
      const t1 = Date.now();
      const again = await C.page.evaluate(async (g, id) => (await fetch(`/api/community/${g}/translate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId: id, to: ["en"] }) })).json(), "newborn", id8);
      r.check("The next reader gets the cached translation instantly", again?.translations?.en === cached[0]?.text && Date.now() - t1 < 3000, `${Date.now() - t1} ms`);
      await B.page.$eval(`[data-post-id='${id8}'] [data-testid=translate]`, (b) => b.click());
      await sleep(400);
      r.check("'Show original' hides the translation again", !(await B.page.$(`[data-post-id='${id8}'] [data-testid=post-translation]`)));
    }
    // A parent who reads Urdu is offered Translate on an English message, labelled in Urdu only (one screen
    // language, no Roman Urdu: 2026-12-11)
    await setLangs(B.page, "ur");
    await openGroup(B.page, "newborn");
    const id1 = await postIdOf(B.page, m1);
    r.check("Reading in Urdu, an English message offers Translate", !!(id1 && await B.page.$(`[data-post-id='${id1}'] [data-testid=translate]`)));
    r.check("…labelled in Urdu only (ترجمہ, no 'Tarjuma' or 'Translate')", await sees(B.page, "ترجمہ") && !(await sees(B.page, "Tarjuma")));
    await setLangs(B.page, "en");

    // 7c. WhatsApp-style unread badge on the group list
    await openGroup(B.page, "newborn");               // B has now seen everything
    await B.page.goto(`${BASE}/community`, { waitUntil: "domcontentloaded" });
    const m6 = `${MARK} new message while Fatima is away`;
    await post(A.page, m6);
    await sleep(1500);
    await B.page.reload({ waitUntil: "domcontentloaded" });
    await sleep(1500);
    const badge = await B.page.evaluate(() => {
      const card = [...document.querySelectorAll("a[href='/community/newborn']")][0];
      const b = card && card.querySelector("[aria-label$='new messages']");
      return b ? b.textContent : null;
    });
    r.check("The group list shows an unread badge for a new message", badge === "1", `badge: ${badge}`);
    r.check("The group list previews the latest message", await B.page.evaluate((t) => document.body.innerText.includes(t.slice(0, 40)), m6));
    await openGroup(B.page, "newborn");
    await B.page.goto(`${BASE}/community`, { waitUntil: "domcontentloaded" });
    await sleep(1200);
    const badgeAfter = await B.page.evaluate(() => !!document.querySelector("a[href='/community/newborn'] [aria-label$='new messages']"));
    r.check("The badge clears after opening the group", !badgeAfter);
    r.check("Messages are grouped under a 'Today' label", await A.page.evaluate(() => document.body.innerText.includes("Today")));

    // 8. Groups are separate
    await openGroup(C.page, "mothers");
    r.check("Messages stay in their own group", !(await sees(C.page, m1)));

    // 9. Messages survive a reload
    await openGroup(B.page, "newborn");
    await B.page.reload({ waitUntil: "domcontentloaded" });
    r.check("Messages are still there after reloading", (await waitSee(B.page, m2, 20000)) != null);

    // 10. Members only: a family's messages reveal that their child has Down syndrome
    const anon = await userPage(browser, null);
    await anon.page.goto(`${BASE}/community/newborn`, { waitUntil: "domcontentloaded", timeout: 120000 });
    r.check("A signed-out visitor is sent to sign in, and sees no messages", /\/join/.test(anon.page.url()) && !(await sees(anon.page, m1)), anon.page.url().replace(BASE, ""));
    const api = await anon.page.evaluate(async () => [
      (await fetch("/api/community/newborn")).status,
      (await fetch("/api/community/newborn/stream")).status,
      (await fetch("/api/community/newborn/translate", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status,
    ]);
    r.check("Signed out, the messages, live stream and Translate APIs all refuse (401)", api.every((s) => s === 401), api.join(", "));

    // 11. Busy group: a newcomer must see the LATEST messages, not the oldest 200
    const older = await prisma.group.findUnique({ where: { id: "older" } });
    if (older) {
      const base = new Date("2025-01-01T00:00:00Z").getTime();
      await prisma.post.createMany({ data: Array.from({ length: 205 }, (_, i) => ({ groupId: "older", authorName: "E2E-bulk", content: `${MARK} old message ${i}`, createdAt: new Date(base + i * 60000) })) });
      const newest = `${MARK} newest message in a busy group`;
      await prisma.post.create({ data: { groupId: "older", authorName: "E2E-bulk", content: newest } });
      await openGroup(C.page, "older");
      r.check("In a busy group (200+ messages) a newcomer sees the newest message", await sees(C.page, newest));
    }

    const errs = [A, B, C, anon].flatMap((u) => u.page.__errors);
    r.check("No page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  } finally {
    const del = await prisma.post.deleteMany({ where: { content: { contains: MARK } } }); // translations go with them (cascade)
    console.log(`(cleaned up ${del.count} test messages)`);
    await prisma.$disconnect();
    await close();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
