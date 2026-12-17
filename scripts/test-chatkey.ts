/**
 * Sealed chats (lib/chatkey.ts, lib/chatlock.ts): the chat key, locked with the PIN; sealing and opening chat text;
 * a PIN change keeps the chats, a forgotten-PIN reset clears them; chats from before are sealed at the next sign-in.
 * Runs against a new, empty database in the temp folder, never dev.db.
 *   npx tsx scripts/test-chatkey.ts
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let pass = 0, fail = 0;
function check(label: string, ok: boolean, detail = "") {
  if (ok) pass++; else fail++;
  console.log(`${ok ? "  ✓" : "  ✗"} ${label}${detail ? " — " + detail : ""}`);
}

const dbFile = path.join(os.tmpdir(), `b21-chatkey-test-${process.pid}.db`).replace(/\\/g, "/");
process.env.DATABASE_URL = `file:${dbFile}`; // before lib/db is loaded (dynamic imports below)

async function main() {
  const push = spawnSync("npx prisma db push --skip-generate", { env: process.env, encoding: "utf8", shell: true });
  if (push.status !== 0) throw new Error(`could not create the test database: ${push.stderr || push.stdout}`);
  const { prisma } = await import("../lib/db");
  const K = await import("../lib/chatkey");
  const L = await import("../lib/chatlock");
  const quiet = async <T>(f: () => Promise<T>) => { const w = console.warn; console.warn = () => {}; try { return await f(); } finally { console.warn = w; } };

  // --- sealing
  const key = K.newChatKey(), other = K.newChatKey();
  const text = "میرے بچے کو بخار ہے — my baby has a fever";
  const sealed = K.seal(key, text);
  check("Sealed text starts enc1: and doesn't contain the words", sealed.startsWith("enc1:") && !sealed.includes("fever") && !sealed.includes("بخار"));
  check("The right key opens it, in any script", K.unseal(key, sealed) === text);
  check("Another key can't", K.unseal(other, sealed) === null && K.unseal(null, sealed) === null);
  check("Sealing twice gives different text (nothing to compare between chats)", K.seal(key, text) !== sealed);
  check("Plain text (older chats, demo accounts) passes through", K.unseal(key, "plain") === "plain" && K.seal(null, "plain") === "plain");
  const salt = K.newSalt();
  const locked = K.lockKey(K.keyFromSecret("2468", salt), key);
  check("The key locked with the PIN opens with that PIN", K.unlockKey(K.keyFromSecret("2468", salt), locked)?.equals(key) === true);
  check("…and not with another PIN", K.unlockKey(K.keyFromSecret("2469", salt), locked) === null);

  // --- an account from before sealed chats: its plain chats are sealed at its next sign-in
  const u = await prisma.user.create({ data: { phone: "03215550301", name: "Fam" } });
  const conv = await prisma.conversation.create({ data: { userId: u.id } });
  await prisma.message.create({ data: { conversationId: conv.id, role: "user", content: "old question about feeding" } });
  await prisma.message.create({ data: { conversationId: conv.id, role: "assistant", content: "old answer", triage: JSON.stringify({ level: "emergency", matched: ["blue lips"] }), view: "{}" } });
  const k1 = await L.openChatKey({ ...u }, "2468");
  const after = await prisma.message.findMany({ where: { conversationId: conv.id }, orderBy: { createdAt: "asc" } });
  check("Signing in makes the account's chat key", !!k1 && !!(await prisma.user.findUnique({ where: { id: u.id } }))?.chatKey);
  check("…and seals its older chats", after.every((m) => K.isSealed(m.content)) && after.every((m) => !m.triage || K.isSealed(m.triage)));
  check("…which still open with the key", K.unseal(k1, after[0].content) === "old question about feeding");
  check("…keeping a plain level for the counts", after[1].level === "emergency");
  check("Nothing in the database reads 'feeding' any more", (await prisma.message.count({ where: { content: { contains: "feeding" } } })) === 0);

  const fresh = (await prisma.user.findUnique({ where: { id: u.id } }))!;
  const k2 = await L.openChatKey(fresh, "2468");
  check("The next sign-in with the PIN opens the same key", !!k2 && k2.equals(k1!));

  // --- PIN change: same key, new lock
  await L.relockChatKey(u.id, k1!, "1357");
  const u2 = (await prisma.user.findUnique({ where: { id: u.id } }))!;
  check("After a PIN change the new PIN opens the same key", K.unlockKey(K.keyFromSecret("1357", u2.chatSalt!), u2.chatKey)?.equals(k1!) === true);
  check("…and the old PIN no longer does", K.unlockKey(K.keyFromSecret("2468", u2.chatSalt!), u2.chatKey) === null);
  check("…so the chats are kept", (await prisma.message.count({ where: { conversationId: conv.id } })) === 2);

  // --- forgotten PIN reset: nobody can open the old key, so the chats go and a new key starts
  const k3 = await L.restartChatKey(u.id, "9753");
  check("A forgotten-PIN reset clears the chats (they can't be opened)", (await prisma.conversation.count({ where: { userId: u.id } })) === 0);
  check("…and starts a new key that the new PIN opens", !!k3 && !k3.equals(k1!) && K.unlockKey(K.keyFromSecret("9753", (await prisma.user.findUnique({ where: { id: u.id } }))!.chatSalt!), (await prisma.user.findUnique({ where: { id: u.id } }))!.chatKey)?.equals(k3) === true);

  // --- a key its secret can't open (a staff password the owner changed): cleared, new key
  const s = await prisma.user.create({ data: { phone: "03215550302", name: "Staff", role: "health_worker" } });
  const ks = await L.openChatKey({ ...s }, "old-staff-password");
  const sc = await prisma.conversation.create({ data: { userId: s.id, messages: { create: { role: "user", content: K.seal(ks, "x") } } } });
  const sNow = (await prisma.user.findUnique({ where: { id: s.id } }))!;
  const ks2 = await quiet(() => L.openChatKey(sNow, "new-staff-password"));
  check("A changed staff password can't open the old key: its chats are cleared, a new key starts", !!ks2 && !ks2.equals(ks!) && !(await prisma.conversation.findUnique({ where: { id: sc.id } })));

  // --- the shared demo accounts (demo mode only): no key, plain chats
  process.env.SHOW_DEV_OTP = "true";
  const demo = await prisma.user.create({ data: { phone: "03003333333", name: "Demo" } });
  check("The shared demo accounts have no key (demo mode)", (await L.openChatKey({ ...demo }, "")) === null);
  process.env.SHOW_DEV_OTP = "false";
  check("…but outside demo mode they get one like everyone", !!(await L.openChatKey({ ...demo }, "1111")));

  await prisma.$disconnect();
}

main()
  .catch((e) => { fail++; console.error("test crashed:", e); })
  .finally(() => {
    for (const f of [dbFile, `${dbFile}-journal`]) try { fs.rmSync(f, { force: true }); } catch { /* ignore */ }
    console.log(`\nSealed chats: ${pass}/${pass + fail} checks passed`);
    if (fail) process.exitCode = 1;
  });
