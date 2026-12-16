import { fmt, joinMsg, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";

/**
 * Community tags (user, 2026-12-11: "like WhatsApp"): next to each name in the group chats, who the member is, e.g.
 * "Mother · Boy, 7 years". Built from the sign-up answers (the child's sex and birth month), else from a child the
 * family registered. Only the relationship, the sex and a rough age ever leave the server: never the birth month, and
 * a baby under one month is just "newborn". Staff show their role; a self-described "health worker" gets no label
 * (only the registry team can make someone staff, so nobody can pose as one in the groups).
 */
export interface CommunityTag {
  rel: "mother" | "father" | "grandparent" | "other" | null;
  sex: "male" | "female" | null;
  months: number | null;
  staff: "admin" | "health_worker" | null;
}

/** What communityTag needs about a member (the Prisma select is POST_AUTHOR in lib/community.ts). */
export type TagUser = {
  role: string;
  relationship: string | null;
  childSex: string | null;
  childBorn: string | null;
  guardianOf?: { relationship: string; child: { dateOfBirth: Date; sex: string } }[];
};

const BORN_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const FAMILY = ["mother", "father", "grandparent", "other"] as const;

/** A real birth month as "YYYY-MM": not in the future, not before 1950. Anything else is null. */
export function parseBornMonth(v: unknown, now = new Date()): string | null {
  const m = typeof v === "string" ? v.trim().match(BORN_RE) : null;
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]);
  if (y < 1950 || y * 12 + mo > now.getUTCFullYear() * 12 + now.getUTCMonth() + 1) return null;
  return `${m[1]}-${m[2]}`;
}

/** Whole calendar months from a "YYYY-MM" birth month to now (0 in the month of birth). */
export function monthsSince(born: string, now = new Date()): number | null {
  const m = born.match(BORN_RE);
  if (!m) return null;
  return Math.max(0, now.getUTCFullYear() * 12 + now.getUTCMonth() + 1 - (Number(m[1]) * 12 + Number(m[2])));
}

/** Whole months from an exact date of birth (a registered child) to now. */
function monthsFrom(dob: Date, now: Date): number {
  const months = (now.getUTCFullYear() - dob.getUTCFullYear()) * 12 + now.getUTCMonth() - dob.getUTCMonth() - (now.getUTCDate() < dob.getUTCDate() ? 1 : 0);
  return Math.max(0, months);
}

/** A member's tag, or null when there is nothing to show. */
export function communityTag(u: TagUser | null | undefined, now = new Date()): CommunityTag | null {
  if (!u) return null;
  if (u.role === "admin" || u.role === "health_worker") return { rel: null, sex: null, months: null, staff: u.role };
  if (u.role === "partner_worker") return { rel: null, sex: null, months: null, staff: "health_worker" }; // a partner's health worker
  const reg = u.guardianOf?.[0]; // the family's registered child, if any: fills what sign-up didn't say
  const relRaw = u.relationship && u.relationship !== "health_worker" ? u.relationship : reg?.relationship ?? null;
  const rel = (FAMILY as readonly string[]).includes(relRaw ?? "") ? (relRaw as CommunityTag["rel"]) : null;
  const sexRaw = u.childSex || reg?.child.sex || null;
  const sex = sexRaw === "male" || sexRaw === "female" ? sexRaw : null;
  const months = u.childBorn ? monthsSince(u.childBorn, now) : reg ? monthsFrom(reg.child.dateOfBirth, now) : null;
  // A self-described health worker without a child: no tag (see above).
  if (u.relationship === "health_worker" && !u.childSex && !u.childBorn) return null;
  if (!rel && !sex && months == null) return null;
  return { rel, sex, months, staff: null };
}

const C = S.community;
const REL: Record<NonNullable<CommunityTag["rel"]>, Msg> = {
  mother: S.onboarding.relMother, father: S.onboarding.relFather, grandparent: S.onboarding.relGrandparent, other: C.tagFamily,
};

/** A rough age: "newborn" (under a month), months up to 2 years, then years. */
export function tagAge(months: number): Msg {
  if (months < 1) return C.tagNewborn;
  if (months < 24) return months === 1 ? C.tagMonth : fmt(C.tagMonths, { n: months });
  const y = Math.floor(months / 12);
  return fmt(C.tagYears, { n: y });
}

/** The tag's words in every language, e.g. "Mother · Boy, 7 years" / "والدہ · لڑکا، 7 سال". */
export function tagMsg(t: CommunityTag): Msg {
  if (t.staff) return t.staff === "admin" ? C.tagTeam : C.tagWorker;
  const sex = t.sex ? (t.sex === "male" ? S.child.boy : S.child.girl) : null;
  const age = t.months == null ? null : tagAge(t.months);
  const child = sex && age ? fmt(C.tagChild, { sex, age }) : sex || age;
  return joinMsg([t.rel ? REL[t.rel] : null, child]);
}
