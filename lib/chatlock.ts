import { prisma } from "@/lib/db";
import { isDemoFamily } from "@/lib/pin";
import { isSealed, keyFromSecret, lockKey, newChatKey, newSalt, seal, unlockKey } from "@/lib/chatkey";

/**
 * The chat key at sign-in, PIN change and reset (lib/chatkey.ts explains the sealing).
 * Never logs chat text, keys or PINs.
 */
type KeyOwner = { id: string; phone: string; chatSalt: string | null; chatKey: string | null };

/**
 * Sign-in or sign-up with the PIN (staff: the staff password) just checked: the account's chat key, opened with it.
 * The first time (a new account, or one from before sealed chats), a key is made and the account's older plain chats
 * are sealed with it. A key the secret can't open (a staff password the owner changed): its chats can't be read by
 * anyone, so they are cleared and a new key starts. The shared demo accounts: null (their chats stay plain).
 */
export async function openChatKey(user: KeyOwner, secret: string): Promise<Buffer | null> {
  if (isDemoFamily(user.phone)) return null;
  if (user.chatSalt && user.chatKey) {
    const k = unlockKey(keyFromSecret(secret, user.chatSalt), user.chatKey);
    if (k) return k;
    console.warn("[chats] an account's chat key couldn't be opened with its new secret; its old chats are cleared");
    await prisma.conversation.deleteMany({ where: { userId: user.id } });
  }
  const key = newChatKey();
  const salt = newSalt();
  // Only if no other phone set one at the same moment; else open that one.
  const set = await prisma.user.updateMany({
    where: { id: user.id, chatKey: user.chatKey ?? null },
    data: { chatSalt: salt, chatKey: lockKey(keyFromSecret(secret, salt), key) },
  });
  if (!set.count) {
    const now = await prisma.user.findUnique({ where: { id: user.id }, select: { chatSalt: true, chatKey: true } });
    const k = now?.chatSalt && now.chatKey ? unlockKey(keyFromSecret(secret, now.chatSalt), now.chatKey) : null;
    if (k) return k;
  }
  await sealOldChats(user.id, key);
  return key;
}

/** A new PIN chosen with the old one known (Settings → change PIN): the same chat key, locked with the new PIN. */
export async function relockChatKey(userId: string, key: Buffer, newSecret: string) {
  const salt = newSalt();
  await prisma.user.update({ where: { id: userId }, data: { chatSalt: salt, chatKey: lockKey(keyFromSecret(newSecret, salt), key) } });
}

/**
 * A forgotten PIN reset (email link or the team's code): the old key can't be opened without the old PIN, so the
 * account's chats are cleared and a new key starts, locked with the new PIN. Nobody, the team included, can bring the
 * old chats back: that is what keeps them private. Returns the new key (null for the demo accounts).
 */
export async function restartChatKey(userId: string, newSecret: string): Promise<Buffer | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { phone: true } });
  if (!user || isDemoFamily(user.phone)) return null;
  await prisma.conversation.deleteMany({ where: { userId } });
  const key = newChatKey();
  const salt = newSalt();
  await prisma.user.update({ where: { id: userId }, data: { chatSalt: salt, chatKey: lockKey(keyFromSecret(newSecret, salt), key) } });
  return key;
}

const levelOf = (triage: string | null) => {
  try { const l = (JSON.parse(triage || "null") as { level?: string } | null)?.level; return l === "emergency" || l === "urgent" ? l : "none"; } catch { return null; }
};

/** Chats saved before sealing (or while the account had no key): sealed now with the account's key. */
export async function sealOldChats(userId: string, key: Buffer) {
  const old = await prisma.message.findMany({ where: { conversation: { userId }, NOT: { content: { startsWith: "enc1:" } } } });
  for (const m of old) {
    const s = (v: string | null) => (v == null || isSealed(v) ? v : seal(key, v));
    await prisma.message.update({
      where: { id: m.id },
      data: { content: seal(key, m.content), triage: s(m.triage), sources: s(m.sources), plan: s(m.plan), texts: s(m.texts), view: s(m.view), ...(m.role === "assistant" && !m.level ? { level: levelOf(m.triage) } : {}) },
    });
  }
}
