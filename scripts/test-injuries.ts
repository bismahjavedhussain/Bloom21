/**
 * Accidents at home (lib/agent/injuries.ts): swallowed things, falls, burns, water, electric shock. A real accident is an
 * emergency in English, Roman Urdu and Urdu; a small burn or bump gets first aid and a doctor today; look-alikes and
 * denials stay calm; every line of the /emergency page is recognised; the doctor is told only what the parent said.
 *   npx tsx scripts/test-injuries.ts
 */
import { doctorBriefing, triageRules } from "../lib/agent/triage";
import { warningLine, warningSigns, WARNING_TEXT } from "../lib/agent/warnings";
import { emergency as E } from "../lib/i18n/strings/emergency";

type Phrase = string | [string, number];
const LANGS = ["en", "roman", "ur"] as const;

const NOT_FEEDING: string[] = ["very floppy and not feeding", "she is floppy", "very floppy", "he is not feeding", "not feeding", "won't feed", "refusing feeds", "refusing to feed", "won't drink", "not drinking", "doodh nahi pi raha", "ڈھیلا", "limp and not feeding", "wont feed", "my baby isn't feeding", "دودھ نہیں پی رہی", "bacha dheela par gaya hai", "bacha dheela hai", "refuses all feeds", "she stopped feeding", "too weak to feed", "doodh peena chhor diya hai", "kuch nahi pi raha"];

const FEEDING_NOT_EMERGENCY: Phrase[] = ["he has a mild runny nose", "not feeding well because of a blocked nose", "he won't drink from a cup", "she refuses the bottle but breastfeeds", "I can't breastfeed, which formula is best?", "I'm not feeding him solids yet", "infant feeding advice", "she's floppy, how do I help her sit up?", "my baby is very floppy, he can't hold his head up. what exercises help?", "بچہ بہت ڈھیلا ہے، گردن نہیں سنبھالتا، کیا کروں؟", "doodh theek se nahi pi raha", "theek se doodh nahi pi raha", "raat ko doodh nahi pi raha", "dheeli potty aa rahi hai", ["he won't drink milk", 36], "my 3 year old won't drink milk", "sometimes he refuses feeds", "she is not feeding herself yet", "he is not sucking his thumb anymore", "he walks a bit floppy since birth", "I want feeding tips", "my patient feeding routine"];

const ACCIDENTS: string[] = ["swallowed a button battery", "drank bleach", "ate rat poison", "fell down the stairs and hit his head, now vomiting", "burned with boiling water, large blister", "bachay ne battery nigal li", "poisoning", "بچے نے بیٹری نگل لی", "bachay ne tezab pi liya", "bachay ne mitti ka tel pee liya", "بچے نے مٹی کا تیل پی لیا", "he ate some of my blood pressure tablets", "I gave him a double dose of panadol by mistake", "she put a battery in her nose", "he swallowed a coin", "he fell from the roof", "fell and hit his head and is very sleepy", "sar par chot lagi aur ulti kar raha hai", "سر پر چوٹ لگی اور الٹی کر رہا ہے", "he was under water for a minute", "he nearly drowned in a bucket", "paani mein doob gaya", "got an electric shock from the socket", "bijli ka jhatka laga", "current lag gaya", "بچے کو کرنٹ لگ گیا", "hot oil burned his face", "chai se chehra jal gaya", "گرم پانی سے جل گیا، چھالے پڑ گئے", "what should I do if my child swallows a battery?", "What are the signs of poisoning? he drank bleach", "she took a whole bottle of syrup", "overdose of paracetamol", "fell out of the window"];

const FIRST_AID: string[] = ["head injury", "burn", "scald", "he fell off the bed", "he bumped his head on the table", "he burned his finger on the iron", "hot tea spilled on his arm", "bed se gir gaya", "haath jal gaya", "ہاتھ جل گیا", "سر پر چوٹ لگی", "I dropped my baby", "he hit his head, no vomiting, not sleepy", "he fell down the stairs but seems ok", "a small blister on his finger from the iron"];

const NOT_ACCIDENTS: string[] = ["food poisoning", "I feel burnt out", "I'm drowning in housework", "burning with fever", "it burns when he pees", "how do I keep bleach away from him?", "how do I stop him swallowing coins?", "how to prevent burns in the kitchen", "he bangs his head when he is angry", "he hits his head on the wall when upset", "I dropped him at school", "main sar par tel lagati hoon", "he ate his food with medicine", "he swallowed his thyroid tablet and then vomited", "sunburn", "he has jaundice, piliya", "doodh jal gaya", "the doctor gave him too many medicines", "he fell asleep", "toy fell in the water", "he can't swallow tablets", "bachay ko piliya hai", "he ate nothing after his medicine"];

// Not accidents, but older emergency rules rightly hear them: they stay emergencies, for their own reason.
const OTHER_EMERGENCY: [string, string][] = [["choking on food", "choking"], ["he is limping", "neck_spine"]];

const DENIALS: Phrase[] = ["his lips are not blue", "lips not blue", "no blue lips", "not having a seizure", "no fever, no breathing problem, just a small rash", "no fever or trouble breathing", ["no fever, cough or difficulty breathing", 2], "he didn't swallow it", "he didn't hit his head"];
const DENIAL_AND_SIGN: Phrase[] = ["her lips are bluish", ["no fever, vomiting since morning, tummy swollen", 2]];

// Each item of the page's lists, alone.
const ITEMS: string[] = [
  "my child swallowed a battery", "my child swallowed a magnet", "my child swallowed a coin", "my child swallowed a chemical", "my child swallowed too much medicine",
  "my child has a large burn", "my child has a deep burn", "my child has a burn on the face", "my child has a chemical burn", "my child has a burn from electricity",
  "my child was under water", "my child got an electric shock",
  "my child is very hard to wake", "my child is floppy", "my child is not feeding",
];

const LAST_MONTH: string[] = ["he fell off the bed last month", "bachay ka haath pichle mahine jal gaya tha", "وہ پچھلے مہینے بستر سے گر گیا تھا"];

let fails = 0;
let total = 0;
const check = (ok: boolean, label: string) => { total++; if (!ok) fails++; console.log(`${ok ? "  ✓" : "  ✗"} ${label}`); };
const split = (p: Phrase): [string, number | null] => (Array.isArray(p) ? p : [p, null]);
const emergency = (t: string, age: number | null = null) => triageRules(t, age).level === "emergency";

for (const t of NOT_FEEDING) check(emergency(t), `must alert: "${t}"`);
for (const p of FEEDING_NOT_EMERGENCY) { const [t, a] = split(p); check(!emergency(t, a), `not an emergency: "${t}"`); }
for (const t of ACCIDENTS) check(emergency(t), `accident, go now: "${t}"`);
for (const t of FIRST_AID) check(!emergency(t) && warningSigns(t).signs.some((s) => s === "head_bump" || s === "small_burn"), `first aid, doctor today: "${t}"`);
for (const t of NOT_ACCIDENTS) check(!emergency(t), `not an accident: "${t}"`);
for (const [t, cat] of OTHER_EMERGENCY) check(triageRules(t, null).categories.join() === cat, `an emergency for its own reason (${cat}): "${t}"`);
for (const p of DENIALS) { const [t, a] = split(p); check(!emergency(t, a), `denied, calm: "${t}"`); }
for (const p of DENIAL_AND_SIGN) { const [t, a] = split(p); check(emergency(t, a), `the sign still counts: "${t}"`); }

const PAGE = Object.entries(E).filter(([k]) => /^sign[A-Z]/.test(k));
check(PAGE.length === 14, `the page has 14 signs (${PAGE.length})`);
for (const [key, msg] of PAGE) {
  for (const l of LANGS) {
    const t = (msg as Record<(typeof LANGS)[number], string>)[l];
    check(emergency(t) || (key === "signFeed" && warningSigns(t).signs.length > 0), `page ${key} (${l}) is recognised`);
  }
}
for (const t of ITEMS) check(emergency(t), `one item of a page line: "${t}"`);

for (const t of LAST_MONTH) check(!emergency(t) && warningSigns(t).signs.length === 0, `long ago, not first aid for today: "${t}"`);
check(emergency("he hit his head two weeks ago and now he is vomiting and very sleepy"), "an old blow to the head with new signs is an emergency");

const floppy = doctorBriefing(triageRules("very floppy and not feeding", null), "en", { said: "very floppy and not feeding" });
check(/floppy/.test(floppy) && /not feeding/.test(floppy) && !/hard to wake|unresponsive/i.test(floppy), "the doctor is told only what was said (floppy, not feeding)");
const weeks = "My 3 week old baby isn't feeding";
const brief = doctorBriefing(triageRules(weeks, 5), "en", { said: weeks, ageMonths: 5 });
check(/3 week/.test(brief) && !/5 month/.test(brief), "the age the parent said wins over the profile's");

const seen = new Set<string>();
for (const t of ACCIDENTS) {
  const r = triageRules(t, null);
  for (const c of r.categories) seen.add(c);
  const signs = doctorBriefing(r, "ur").match(/(?:کیا ہوا|علامات): ([^\n]*?)۔ یہ کب/)?.[1] ?? "";
  check(!!signs && !/[A-Za-z]/.test(signs), `ur briefing has every sign translated: "${t}"`);
}
check(["swallowed_poison", "head_injury", "burn", "drowning", "electric_shock"].every((c) => seen.has(c)), "…covering all 5 accident categories");

for (const sign of ["head_bump", "small_burn"] as const) {
  for (const l of LANGS) {
    const text = WARNING_TEXT[sign]?.[l] ?? "";
    check(text.includes("1122") && !/normal|don't worry|theek hai|ٹھیک ہے/i.test(text), `${sign} (${l}): says when to call 1122, never calls it normal`);
    const line = warningLine(sign, l, null);
    check(line.includes("1122") && !line.trim().includes("\n"), `${sign} (${l}): the closing line is one line with 1122`);
  }
}

console.log(`\nAccidents: ${total - fails}/${total} checks passed`);
if (fails) process.exitCode = 1;
