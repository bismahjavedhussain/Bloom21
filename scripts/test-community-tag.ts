/**
 * Community tags (lib/community-tag.ts): "Mother · Boy, 7 years" next to each name in the group chats.
 * Checks the birth-month rules, the ages, the fallback to a registered child, staff and self-described health
 * workers, both languages, and that a post never carries the birth month itself.
 *   npx tsx scripts/test-community-tag.ts
 */
import { communityTag, monthsSince, parseBornMonth, tagMsg, type TagUser } from "../lib/community-tag";
import { publicPost } from "../lib/community";

let fails = 0;
let total = 0;
const check = (ok: boolean, label: string, detail = "") => { total++; if (!ok) fails++; console.log(`${ok ? "  ✓" : "  ✗"} ${label}${detail ? ` — ${detail}` : ""}`); };
const NOW = new Date(Date.UTC(2026, 11, 11)); // 11 December 2026
const parent = (o: Partial<TagUser>): TagUser => ({ role: "parent", relationship: "mother", childSex: null, childBorn: null, ...o });
const en = (u: TagUser) => { const t = communityTag(u, NOW); return t ? tagMsg(t).en : null; };
const ur = (u: TagUser) => { const t = communityTag(u, NOW); return t ? tagMsg(t).ur : null; };

// Birth months
check(parseBornMonth("2024-03", NOW) === "2024-03", "a real month is kept");
check(parseBornMonth("2026-12", NOW) === "2026-12" && parseBornMonth("2027-01", NOW) === null, "this month is fine, a future one is refused");
for (const bad of ["2024-13", "2024-3", "1949-12", "march 2024", "", null, 202403]) check(parseBornMonth(bad, NOW) === null, `refused: ${JSON.stringify(bad)}`);
check(monthsSince("2026-12", NOW) === 0 && monthsSince("2025-12", NOW) === 12 && monthsSince("2019-06", NOW) === 90, "months since birth");

// The words
check(en(parent({ childSex: "male", childBorn: "2019-06" })) === "Mother · Boy, 7 years", "Mother · Boy, 7 years", String(en(parent({ childSex: "male", childBorn: "2019-06" }))));
check(ur(parent({ childSex: "male", childBorn: "2019-06" })) === "والدہ · لڑکا، 7 سال", "…in Urdu: والدہ · لڑکا، 7 سال", String(ur(parent({ childSex: "male", childBorn: "2019-06" }))));
check(en(parent({ relationship: "father", childSex: "female", childBorn: "2026-04" })) === "Father · Girl, 8 months", "Father · Girl, 8 months");
check(en(parent({ childSex: "female", childBorn: "2026-12" })) === "Mother · Girl, newborn", "a baby born this month is just 'newborn' (no days)");
check(en(parent({ childSex: "male", childBorn: "2026-11" })) === "Mother · Boy, 1 month", "1 month (singular)");
check(en(parent({ childSex: "male", childBorn: "2024-12" })) === "Mother · Boy, 2 years", "two years and up count in years");
check(en(parent({ relationship: "other", childSex: "female", childBorn: "2023-01" })) === "Family · Girl, 3 years", "'other family' reads 'Family'");

// A family that registered a child before tags existed: the registered child fills in the tag
const ali = { relationship: "mother", child: { dateOfBirth: new Date(Date.UTC(2019, 2, 20)), sex: "male" } };
check(en(parent({ relationship: null, guardianOf: [ali] })) === "Mother · Boy, 7 years", "no sign-up answers: from the registered child (and the guardian relationship)");
check(en(parent({ childSex: "female", childBorn: "2025-01", guardianOf: [ali] })) === "Mother · Girl, 23 months", "the family's own answers come first");

// Staff and health workers
check(en({ role: "admin", relationship: null, childSex: null, childBorn: null }) === "Bloom 21 team", "the registry team: 'Bloom 21 team'");
check(en({ role: "health_worker", relationship: "health_worker", childSex: null, childBorn: null }) === "Health worker", "a real health worker (staff role): 'Health worker'");
check(en(parent({ relationship: "health_worker" })) === null, "someone who only *says* they're a health worker gets no label");
check(en(parent({ relationship: null })) === null, "nothing known: no tag");

// What leaves the server: the tag, never the birth month
const post = publicPost({
  id: "p1", authorName: "Ayesha", content: "hi", status: "ok", modNote: null, createdAt: NOW, isBot: false, userId: "u1",
  user: parent({ childSex: "male", childBorn: "2019-06" }),
});
check(!JSON.stringify(post).includes("2019") && post.tag?.months === 90 && post.tag?.sex === "male", "a post carries the tag (sex, months), never the birth month", JSON.stringify(post.tag));
check(publicPost({ id: "p2", authorName: "Bloom 21", content: "note", status: "ok", modNote: null, createdAt: NOW, isBot: true, userId: null }).tag === null, "Bloom 21's own notes have no tag");

console.log(`\nCommunity tags: ${total - fails}/${total} checks passed`);
if (fails) process.exitCode = 1;
