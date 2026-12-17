import crypto from "node:crypto";

/**
 * Sealed chats (owner, 2026-12-16: "I should not reach their chats"). Each account has a random chat key. The server
 * stores it only locked:
 *   - with the family's PIN (staff: the staff password) on the account: User.chatSalt + User.chatKey. Signing in
 *     with the PIN opens it; nothing else can;
 *   - with a random key held only in this phone's cookie (CHAT_KEY_COOKIE) on the session: Session.chatKey. So a
 *     signed-in family never types its PIN again to see its chats, and the database alone can't open them.
 * Chat text (Message content, triage, sources, plan, texts, view) is sealed with the chat key, AES-256-GCM, stored
 * as "enc1:<base64 iv|tag|ciphertext>". The shared demo accounts (demo mode only) have no PIN, so no key: their
 * chats stay plain. A forgotten PIN that is reset (email link or team code) can't open the old key: those chats are
 * cleared and a new key starts (lib/chatlock.ts).
 */
export const CHAT_KEY_COOKIE = "b21_ck";
const SEALED = "enc1:";
// scrypt, as for the PIN hash but heavier: ~100 ms on a normal CPU, so guessing PINs offline is slow.
const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 96 * 1024 * 1024 };

export const newChatKey = () => crypto.randomBytes(32);
export const newSalt = () => crypto.randomBytes(16).toString("base64");
export const keyFromSecret = (secret: string, salt: string) => crypto.scryptSync(secret, Buffer.from(salt, "base64"), 32, SCRYPT);

function encrypt(key: Buffer, data: Buffer): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(data), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}
function decrypt(key: Buffer, b64: string): Buffer | null {
  try {
    const buf = Buffer.from(b64, "base64");
    if (buf.length < 28) return null;
    const d = crypto.createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]);
  } catch {
    return null;
  }
}

/** A key locked with another key (the PIN's, or the cookie's). */
export const lockKey = (with_: Buffer, key: Buffer) => encrypt(with_, key);
/** The key inside, or null when this isn't the key that locked it. */
export function unlockKey(with_: Buffer, locked: string | null | undefined): Buffer | null {
  if (!locked) return null;
  const k = decrypt(with_, locked);
  return k && k.length === 32 ? k : null;
}

/** Chat text sealed with the chat key. Without a key (the shared demo accounts) it stays as it is. */
export const seal = (key: Buffer | null, text: string) => (key ? SEALED + encrypt(key, Buffer.from(text, "utf8")) : text);
/** Sealed chat text opened; plain text (older chats, demo accounts) as it is; null when it can't be opened. */
export function unseal(key: Buffer | null, stored: string | null | undefined): string | null {
  if (stored == null) return null;
  if (!stored.startsWith(SEALED)) return stored;
  if (!key) return null;
  const b = decrypt(key, stored.slice(SEALED.length));
  return b ? b.toString("utf8") : null;
}
export const isSealed = (s: string | null | undefined) => !!s && s.startsWith(SEALED);
