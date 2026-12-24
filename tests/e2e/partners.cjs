/**
 * Partner organisations (lib/partners.ts), end to end: a partner's families join free with its code and are linked to
 * it; its health worker signs in with the partner's own password and sees only that partner's children, call-backs
 * and registry page; never other families, moderation, the care scan, payments or PIN resets.
 * Needs the dev server with the made-up partner in .env (PARTNER_TESTNGO_CODES, PARTNER_TESTNGO_PASSWORD).
 *   node tests/e2e/partners.cjs
 * Deletes only what it created (accounts and children under its own 0396… numbers).
 */
const fs = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, TEST_PIN, launchBrowser, userPage, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Partner organisations");
const fromEnv = (k) => {
  if (process.env[k]) return process.env[k];
  try { return (fs.readFileSync(path.join(__dirname, "..", "..", ".env"), "utf8").match(new RegExp(`^${k}=(.*)$`, "m")) || [])[1]?.trim() || ""; } catch { return ""; }
};
const CODE = fromEnv("PARTNER_TESTNGO_CODES").split(",")[0].trim();
const PW = fromEnv("PARTNER_TESTNGO_PASSWORD");
const STAMP = String(Date.now()).slice(-6);
const num = (n) => `0396${n}${STAMP}`;
const FAM_P = num(1), FAM_O = num(2), FAM_L = num(3), GUARD_D = num(4), WORKER = num(5), FAM_M = num(6);
const PHONES = [FAM_P, FAM_O, FAM_L, GUARD_D, WORKER, FAM_M];
const DOB = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);

const api = (page, url, body, method = "POST") => page.evaluate(async (u, b, m) => {
  const res = await fetch(u, { method: m, headers: { "Content-Type": "application/json" }, ...(b === undefined ? {} : { body: JSON.stringify(b) }) });
  return { status: res.status, ...(await res.json().catch(() => ({}))) };
}, url, body, method);
const get = (page, url) => page.evaluate(async (u) => { const res = await fetch(u, { redirect: "manual" }); return { status: res.status, text: await res.text() }; }, url);
const signup = (page, phone, extra) => api(page, "/api/auth/signup", {
  phone, name: `Partner Test ${phone.slice(-2)}`, relationship: "mother", childSex: "female", childBorn: "2026-06", newPin: TEST_PIN, ...extra,
});
const register = (page, guardianPhone, mother = `Mother ${guardianPhone.slice(-3)}`) => api(page, "/api/register", {
  childName: `Baby ${guardianPhone.slice(-3)}`, dateOfBirth: DOB, sex: "female", city: "Lahore", district: "Lahore", province: "Punjab",
  diagnosisStatus: "suspected", knownConditions: [], motherName: mother, guardianName: mother, guardianPhone, relationship: "mother",
  literacy: "reads", consent: true,
});
async function anon(browser) { const u = await userPage(browser, null); await u.page.goto(`${BASE}/privacy`, { waitUntil: "networkidle2", timeout: 120000 }); return u; }

async function cleanup() {
  const users = await prisma.user.findMany({ where: { phone: { in: PHONES } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  const kids = await prisma.child.findMany({ where: { OR: [{ guardians: { some: { phone: { in: PHONES } } } }, { registeredById: { in: ids } }] }, select: { id: true } });
  const kidIds = kids.map((k) => k.id);
  await prisma.callback.deleteMany({ where: { OR: [{ childId: { in: kidIds } }, { userId: { in: ids } }, { phone: { in: PHONES } }] } });
  await prisma.appointment.deleteMany({ where: { OR: [{ childId: { in: kidIds } }, { userId: { in: ids } }] } });
  await prisma.child.deleteMany({ where: { id: { in: kidIds } } });
  await prisma.guardian.updateMany({ where: { userId: { in: ids } }, data: { userId: null } });
  for (const t of ["payment", "session", "conversation", "accountToken", "accountEvent"]) await prisma[t].deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

(async () => {
  const { browser, close } = await launchBrowser();
  try {
    await cleanup();
    r.check("The made-up test partner is set up in .env", !!CODE && PW.length >= 8, CODE ? "" : "add PARTNER_TESTNGO_CODES / _PASSWORD to .env");

    // ---------- families: a partner code links the family to the partner; a plain code doesn't ----------
    const A = await anon(browser);
    const sP = await signup(A.page, FAM_P, { collabCode: CODE });
    const uP = await prisma.user.findUnique({ where: { phone: FAM_P } });
    r.check("A family joins free with the partner's code", sP.ok && uP?.plan === "collab", JSON.stringify(sP).slice(0, 80));
    r.check("…and is linked to the partner", uP?.partner === "testngo", String(uP?.partner));
    const kidA = await register(A.page, FAM_P, "Partner Mother");
    const cA = await prisma.child.findUnique({ where: { id: kidA.id || "" } });
    r.check("A child the partner's family registers is the partner's", kidA.ok && cA?.partner === "testngo", JSON.stringify(kidA).slice(0, 80));

    const B = await anon(browser);
    const sO = await signup(B.page, FAM_O, { collabCode: "7671" });
    r.check("A family with Bloom 21's own code isn't linked to any partner", sO.ok && (await prisma.user.findUnique({ where: { phone: FAM_O } }))?.partner === null);
    const kidB = await register(B.page, FAM_O, "Other Mother");
    r.check("(setup) the other family registers its child", kidB.ok);

    // A Bloom 21 health worker registers a baby for a family that joins with the partner's code afterwards
    const HW = await userPage(browser, DEMO.healthWorker);
    const kidC = await register(HW.page, FAM_L, "Later Mother");
    const L = await anon(browser);
    const sL = await signup(L.page, FAM_L, { collabCode: CODE });
    r.check("(setup) a baby registered by Bloom 21's health worker; the family then joins with the partner's code", kidC.ok && sL.ok);

    // A family that started paying, then types the partner's code on /membership
    const M = await anon(browser);
    const sM = await signup(M.page, FAM_M, { method: "bank", reference: "TESTREF123" });
    const mM = sM.ok ? await api(M.page, "/api/membership", { collabCode: CODE }) : { ok: false };
    const uM = await prisma.user.findUnique({ where: { phone: FAM_M } });
    r.check("A code typed later on /membership also links the family to the partner", mM.ok && uM?.plan === "collab" && uM?.partner === "testngo", JSON.stringify(mM).slice(0, 80));

    // ---------- the partner's health worker ----------
    // (on a server, PARTNER_TESTNGO_WORKERS does this at start-up: lib/staff.ts, tested in scripts/test-partners.ts)
    await prisma.user.create({ data: { phone: WORKER, name: "Partner Test Worker", role: "partner_worker", partner: "testngo", language: "en" } });
    const W = await anon(browser);
    const staffPw = fromEnv("STAFF_PASSWORD");
    const wrong = await api(W.page, "/api/auth/signin", { phone: WORKER, pin: staffPw || "not-the-password" });
    r.check("The partner's health worker can't sign in with Bloom 21's STAFF_PASSWORD", wrong.status === 401, String(wrong.status));
    const ok = await api(W.page, "/api/auth/signin", { phone: WORKER, pin: PW });
    r.check("…signs in with the partner's own password", ok.ok && ok.role === "partner_worker", JSON.stringify(ok).slice(0, 80));

    const list = await get(W.page, "/child");
    r.check("Sees the partner family's child", list.text.includes(`/child/${kidA.id}`));
    r.check("Sees the child of a family that joined with the partner's code (registered by someone else)", list.text.includes(`/child/${kidC.id}`));
    r.check("Doesn't see other families' children", !list.text.includes(`/child/${kidB.id}`));
    r.check("Opens the partner's child", (await get(W.page, `/child/${kidA.id}`)).status === 200);
    r.check("Another family's child: not found", (await get(W.page, `/child/${kidB.id}`)).status === 404);

    const admin = await get(W.page, "/admin");
    r.check("Its registry page opens, named for the partner", admin.status === 200 && admin.text.includes("Test NGO health worker"));
    r.check("…shows the partner's children only", admin.text.includes(`/child/${kidA.id}`) && !admin.text.includes(`/child/${kidB.id}`));
    r.check("…with no community moderation, payments or care scan", !admin.text.includes('id="moderation"') && !admin.text.includes('data-testid="payments"') && !admin.text.includes('data-testid="run-navigator"'));
    r.check("…and no list of new sign-ups", !admin.text.includes('data-testid="signups"') && !admin.text.includes('id="sign-ups"'));

    const post = await prisma.post.findFirst({ select: { id: true } });
    if (post) r.check("Can't moderate the community", (await api(W.page, `/api/admin/post/${post.id}`, { action: "keep" })).status === 403);
    r.check("Can't run the care scan over the whole registry", (await api(W.page, "/api/admin/care-scan", {})).status === 403);
    r.check("Can't make PIN-reset codes", (await api(W.page, "/api/admin/reset-code", { phone: FAM_P, action: "find" })).status === 403);
    const cbB = await prisma.callback.findFirst({ where: { childId: kidB.id, status: "open" } });
    const cbA = await prisma.callback.findFirst({ where: { childId: kidA.id, status: "open" } });
    if (cbB) r.check("Can't close another family's call-back", (await api(W.page, `/api/admin/callback/${cbB.id}`, {})).status === 403);
    if (cbA) {
      const done = await api(W.page, `/api/admin/callback/${cbA.id}`, {});
      r.check("Closes its own family's call-back", done.ok && (await prisma.callback.findUnique({ where: { id: cbA.id } }))?.status === "done");
    }

    const kidD = await register(W.page, GUARD_D, "Partner Registered Mother");
    const cD = await prisma.child.findUnique({ where: { id: kidD.id || "" } });
    r.check("A baby it registers belongs to the partner", kidD.ok && cD?.partner === "testngo" && cD?.registeredByRole === "partner_worker");
    const dup = await register(W.page, FAM_O, "Other Mother");
    r.check("A duplicate of another family's child isn't identified to it", dup.status === 409 && dup.duplicate?.hidden === true, JSON.stringify(dup).slice(0, 90));

    // ---------- Bloom 21's own team still sees everything ----------
    r.check("Bloom 21's health worker opens the partner's children too", (await get(HW.page, `/child/${kidA.id}`)).status === 200 && (await get(HW.page, `/child/${kidD.id}`)).status === 200);

    // ---------- what families are told ----------
    const privacy = await get(A.page, "/privacy");
    // Owner, 2026-12-16: no partner is confirmed yet, so families aren't told about partners until one is.
    r.check("The privacy policy doesn't mention partner organisations (none confirmed yet)", !/partner organisation/i.test(privacy.text));
    r.check("…and says chats are locked with the family's PIN", privacy.text.includes("only your PIN opens"));

    for (const u of [A, B, HW, L, M, W]) await u.ctx.close();
  } finally {
    await cleanup().catch((e) => console.error("cleanup failed:", e.message));
    console.log("(cleaned up the test accounts and children)");
    await prisma.$disconnect();
    await close();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
