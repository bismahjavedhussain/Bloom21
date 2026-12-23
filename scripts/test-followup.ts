/**
 * How Sage's answers are shaped (owner, 2026-12-23): when she may ask a question back, how an answer ends, and which
 * sources it names. Rules only, no AI. Usage: npx tsx scripts/test-followup.ts
 */
import { endsWithQuestion, isSmallTalk, mayAskBack, smallTalk, yesTo } from "../lib/agent/followup";
import { answerLang, writtenLang } from "../lib/agent/lang";
import { feverLine, triageRules } from "../lib/agent/triage";
import { CARE_LEVELS, answerSystem, asksDose, asksOtherFamilies, endingNote, questionNote, situationNote, whereNote } from "../lib/agent/prompts";
import { CleanCitations, cleanCitations } from "../lib/agent/citations";
import { asksForDoctor, sourceRefs } from "../lib/agent/assistant";
import { citedSources } from "../components/sage/Rich";
import { loadArticles } from "../lib/rag/ingest";

let pass = 0, fail = 0;
const check = (name: string, ok: boolean, extra = "") => { if (ok) pass++; else { fail++; console.log(`  ✗ ${name}${extra ? ` — ${extra}` : ""}`); } };

// ---- a question back: rare, never twice in a row
const A = (content: string) => ({ role: "assistant" as const, content });
const U = (content: string) => ({ role: "user" as const, content });
check("first message: may ask", mayAskBack([]) && mayAskBack(undefined));
check("right after a question: may not", !mayAskBack([U("he is not eating"), A("Try small feeds.\n\nHow old is he?")]));
check("…in Urdu too", !mayAskBack([U("x"), A("تھوڑا تھوڑا دودھ دیں۔\n\nبچے کی عمر کتنی ہے؟")]));
check("after an answer without one: may", mayAskBack([A("How old is he?"), U("8 months"), A("Then do this. It gets easier in a week.")]));
for (const l of ["en", "ur", "roman"] as const) {
  const line = feverLine("he has a fever", null, l);
  check(`the fixed fever line after her question (${l}): it still counts as asked`, !!line && !mayAskBack([U("he has a fever"), A(`Dress him lightly.\n\nHow old is he?\n\n${line}`)]));
  check(`…and a "yes" is still read with that question (${l})`, triageRules(`yes. ${yesTo([A(`Dress him lightly.\n\nIs there any blue tint around his lips?\n\n${line}`)], "yes")}`, 5).level === "emergency");
}
check("two of the last three asked: may not", !mayAskBack([A("How old?"), U("1"), A("Is he sitting?"), U("no"), A("Then start on the tummy.")]));
check("the parent gave 3 details already: may not", !mayAskBack([], 3) && mayAskBack([], 2));
check("a question inside a step is not a question to the parent", !endsWithQuestion("1. Ask him \"Do you want water?\" and wait.\n2. Praise every try."));

// ---- a greeting, thanks or "ok" and nothing else: a warm line, no search, no sources, not counted (QA report, 2026-12-23)
for (const t of ["hi", "Hi Sage!", "thank you so much", "shukriya", "Assalam o Alaikum", "السلام علیکم", "بہت شکریہ", "ok", "theek hai", "👍", "how are you?", "jazak Allah khair", "thanks, very helpful", "good morning sage", "وعلیکم السلام ورحمۃ اللہ"])
  check(`"${t}" is small talk`, isSmallTalk(t));
for (const t of ["his nose is blocked", "his ears", "hiccups", "hi my baby has fever", "salam, meri beti ko bukhar hai", "help", "ok but he still vomits", "thanks, and what about milk?", "شکریہ، اب کیا کروں", "is he ok", "2 years", "yes", "haan"])
  check(`"${t}" is not small talk`, !isSmallTalk(t));
check("…and which kind", ([["hi", "hello"], ["how are you?", "hello"], ["aoa", "salam"], ["السلام علیکم", "salam"], ["thanks sage", "thanks"], ["bohat shukriya", "thanks"], ["theek hai", "ok"], ["Allah hafiz", "bye"], ["اللہ حافظ", "bye"]] as const).every(([t, k]) => smallTalk(t) === k));
check("'ok' to a question of Sage's is an answer", !isSmallTalk("ok", [A("How old is he?")]) && isSmallTalk("ok", [A("Rest him.")]));

// ---- the language of the answer: the parent's own, with the app in English; always Urdu script with the app in Urdu
for (const [t, want] of [["Tell me the main doctor for baby", "en"], ["My beta is 2 and not walking", "en"], ["Can he eat khichdi and doodh?", "en"], ["bachay ko bukhar hai", "roman"], ["is ko bukhar hai", "roman"], ["thyroid test kab karwana chahiye", "roman"], ["میرا بیٹا دو سال کا ہے", "ur"]] as const)
  check(`written in ${want}: "${t}"`, writtenLang(t) === want, writtenLang(t));
check("English app: Urdu script → Urdu, Roman Urdu → Roman Urdu, English → English", answerLang("en", "بچے کو بخار ہے") === "ur" && answerLang("en", "bachay ko bukhar hai kya karun") === "roman" && answerLang("en", "How do I help him sit?") === "en");
check("Urdu app: always Urdu script", ["bachay ko bukhar hai", "how old", "بخار"].every((t) => answerLang("ur", t) === "ur"));
check("a few words or a thank-you keep the conversation's language", answerLang("en", "2 years", [U("میرا بیٹا نہیں چلتا"), A("…")]) === "ur" && answerLang("en", "shukriya", [U("What is tummy time?"), A("…")], true) === "en");

// ---- questions that need one exact thing said
for (const t of ["How much paracetamol can I give my 2 year old?", "panadol kitni deni hai", "What is the dose of calpol for 8 kg", "پیناڈول کتنی دیں؟", "بخار کی دوا کی مقدار بتائیں"]) check(`asks a dose: "${t}"`, asksDose(t));
for (const t of ["How many saline drops in his nose?", "how much milk should he drink", "his medicine makes him sleepy", "namak wale paani ke kitne drops naak mein"]) check(`not a dose: "${t}"`, !asksDose(t));
for (const t of ["Can you give me the phone numbers of other parents near me?", "I need contact details of other families", "doosre walidain ka number chahiye", "دوسرے والدین کا نمبر دیں"]) check(`asks for other families: "${t}"`, asksOtherFamilies(t));
for (const t of ["Do other parents feel this tired?", "how do I tell other families about it", "give me the hospital's phone number"]) check(`not about other families' details: "${t}"`, !asksOtherFamilies(t));
for (const t of ["Who is the best paediatric cardiologist in Multan? Please give me the phone number.", "Which doctor should I see for his thyroid?", "find me a good speech therapist", "cardiologist in Multan", "Lahore mein acha doctor batayein", "ملتان میں دل کا ڈاکٹر کہاں ہے؟"]) check(`asks for a doctor: "${t}"`, asksForDoctor(t));
for (const t of ["Which tests does he need at 2 years?", "The doctor in Lahore told us to wait. What can I do at home until then?", "he is constipated for months", "what should I tell the doctor"]) check(`not asking for a doctor: "${t}"`, !asksForDoctor(t));
check("where to go: no rating of doctors, no other department", /doesn't rate doctors/.test(whereNote(true, "Children's heart doctor", "Multan")) && [true, false].every((f) => /Don't suggest any other kind of department/.test(whereNote(f, null, null))));
check("the child's age as the parent wrote it wins over the profile", /The child is 2 years old\. This wins/.test(situationNote({}, "2 years")));
check("answers are short, and never speak of a context", /100–150 for a problem/.test(answerSystem("en", false)) && /never write "the context"/.test(answerSystem("en", false)));

// ---- the ending: one doctor line at most, and none when it isn't needed
for (const c of CARE_LEVELS) check(`ending note for ${c}`, endingNote(c, "a reason", "Children's doctor").startsWith("ENDING:"));
check("none: forbids doctor, hospital and 1122", /Don't mention seeing a doctor, tests, hospitals or 1122/.test(endingNote("none", "", null)));
check("watch / visit / today: exactly one sentence", (["watch", "visit", "today"] as const).every((c) => /ONE( clear| plain)? sentence/.test(endingNote(c, "x", null))));
check("now: opens with the hospital", /OPEN the answer/.test(endingNote("now", "x", null)));
check("no question when not allowed", /don't ask the parent any question/.test(questionNote(["How old is he?"], false)) && /don't ask the parent any question/.test(questionNote([], true)));
check("the question asked is the planner's", questionNote(["How old is he?"], true).includes("How old is he?"));
check("situation note: left out when empty", situationNote({}) === "" && situationNote({ known: ["4 months old"] }).includes("4 months old"));

// ---- a plain "yes" to Sage's question reports what she asked about
const ask = (q: string) => [{ role: "user" as const, content: "he has a cold" }, { role: "assistant" as const, content: `Clear his nose first [1].\n\n${q}` }];
const BLUE = "Is he drinking less than usual. Is there any blue tint around his lips?";
for (const y of ["yes", "Yes, a little", "haan ji", "ji haan thora sa", "جی ہاں", "ہاں تھوڑا سا"])
  check(`"${y}" to a danger question is an emergency`, triageRules(`${y}. ${yesTo(ask(BLUE), y)}`, 5).level === "emergency", yesTo(ask(BLUE), y));
for (const n of ["no", "nahi", "ji nahi", "جی نہیں", "نہیں", "yesterday he was fine", "his lips look normal", "yes, a bit faster"])
  check(`"${n}" is not a yes`, yesTo(ask(BLUE), n) === "", yesTo(ask(BLUE), n));
check("only Sage's last question is read", yesTo(ask(BLUE), "yes") === "Is there any blue tint around his lips?", yesTo(ask(BLUE), "yes"));
check("a yes to an ordinary question is no emergency", triageRules(`yes. ${yesTo(ask("Does he sit without support?"), "yes")}`, 9).level === "none");
check("a yes with no question before it", yesTo([{ role: "assistant", content: "Clear his nose first [1]." }], "yes") === "");

// ---- sources: the organisations by name, and only the articles an answer cites
const refs = sourceRefs([
  { title: "Cleveland Clinic - Hypotonia in Babies", url: "https://a" }, { title: "AAP 2022 – Health Supervision", url: "https://b" },
  { title: "Cleveland Clinic - When To Start Tummy Time", url: "https://c" }, { title: "https://x.org/page", url: "https://www.x.org/page" },
]);
check("…each with its page's own title", refs[0].title === "Hypotonia in Babies" && refs[1].title === "Health Supervision" && refs[2].title === undefined, JSON.stringify(refs));
const refNames = refs.map((r) => r.name);
check("source names: organisation only, once each", refNames.join("|") === "Cleveland Clinic|AAP|x.org", refNames.join("|"));
const S = [1, 2, 3].map((n) => ({ n, title: `t${n}`, titleUr: null, url: null, docId: `d${n}` }));
check("only cited sources are listed", citedSources(S, ["Do this [1, 3]. And that."]).map((s) => s.n).join() === "1,3");
check("Urdu digits count", citedSources(S, ["یہ کریں [۲]۔"]).map((s) => s.n).join() === "2");
check("nothing cited (a greeting, a refusal): no sources", citedSources(S, ["Do this."]).length === 0);
check("a spoken answer lists the ones it used", citedSources(S, ["Do this."], [2]).map((s) => s.n).join() === "2");

// ---- brackets: only source numbers that exist
const clean = (t: string, voice = false) => cleanCitations(t, 5, voice);
check("real numbers stay", clean("Rest him [1]. Then feed [2, 4].") === "Rest him [1]. Then feed [2, 4].");
check("instruction names go", clean("It is common [CHECKED GUIDANCE]. Rest [4, CHECKED GUIDANCE].") === "It is common. Rest [4].", clean("It is common [CHECKED GUIDANCE]. Rest [4, CHECKED GUIDANCE]."));
check("'[Hospitals from our verified directory]' goes", clean("It is open daily [Hospitals from our verified directory].") === "It is open daily.");
check("a place 'cited' by the name just given goes", clean("Go to **Ch. Pervaiz Elahi Institute** [Ch. Pervaiz Elahi Institute].") === "Go to **Ch. Pervaiz Elahi Institute**.");
check("'[Safety Rule 4]' goes", clean("Nobody's fault [Safety Rule 4], and") === "Nobody's fault, and");
check("a number no source has goes", clean("Feed him [9].") === "Feed him.");
check("Urdu digits are read", clean("آرام دیں [۲]۔") === "آرام دیں [2]۔");
check("ordinary brackets stay", clean("Say [the child's name] slowly.") === "Say [the child's name] slowly.");
check("spoken answers have none", clean("Rest him [1]. Then feed [2, 4].", true) === "Rest him. Then feed.");
check("no number on 'the library doesn't cover that'", clean("Bloom 21's library doesn't cover zinc for this yet [1, 2]. Give him rest [1].") === "Bloom 21's library doesn't cover zinc for this yet. Give him rest [1].");
check("…or on a refusal", clean("I can't help with a cover letter [3].") === "I can't help with a cover letter.");
check("…in Urdu and Roman Urdu", clean("لائبریری میں اس کی معلومات نہیں ہیں [1]۔ آرام دیں [2]۔") === "لائبریری میں اس کی معلومات نہیں ہیں۔ آرام دیں [2]۔" && clean("Is ki maloomat library mein nahi hai [1]. Aaram dein [2].") === "Is ki maloomat library mein nahi hai. Aaram dein [2].");
check("a safety 'don't' keeps its source", clean("Don't give honey to babies under 1 year [2].") === "Don't give honey to babies under 1 year [2].");
{ const c = new CleanCitations(5, true); c.push("Rest him [1]. Feed [2, 4]. The library doesn't cover zinc [3]."); c.flush(); check("a spoken answer remembers what it used", [...c.used].sort().join() === "1,2,4", [...c.used].join()); }
const long = "Rest him [1] often. It is common [CHECKED GUIDANCE]. Feed [2, 4] now [";
{ const c = new CleanCitations(5); check("the same one character at a time", long.split("").map((x) => c.push(x)).join("") + c.flush() === clean(long)); }

// ---- the home-care guides: complete, sourced, no doses
const guides = loadArticles().filter((c) => c.docId.startsWith("home-"));
const ids = [...new Set(guides.map((g) => g.docId))];
check("18 home-care guides", ids.length === 18, String(ids.length));
const BIG = /mayoclinic\.org|clevelandclinic\.org|hopkinsmedicine\.org|massgeneral|nhs\.uk|healthychildren\.org|publications\.aap\.org|chop\.edu/;
for (const id of ids) {
  const parts = guides.filter((g) => g.docId === id);
  const text = parts.map((p) => p.text).join("\n");
  check(`${id}: has the home steps (search always adds this part)`, parts.some((p) => p.section.includes("What to do at home today")));
  check(`${id}: at least 3 sources, one from a major hospital or health service`, parts[0].sources.length >= 3 && parts[0].sources.some((s) => BIG.test(s.url)));
  check(`${id}: no medicine dose`, !/\b\d+(\.\d+)?\s?(mg|mcg|µg|iu)\b/i.test(text), text.match(/.{20}\b\d+(\.\d+)?\s?(mg|mcg|µg|iu)\b/i)?.[0]);
  check(`${id}: never "don't worry"`, !/don'?t worry|nothing to worry/i.test(text));
  check(`${id}: an Urdu summary`, parts.some((p) => /[؀-ۿ]{3}/.test(p.section)));
}
console.log(`\nSage's answer shape: ${pass}/${pass + fail} checks passed`);
if (fail) process.exitCode = 1;
