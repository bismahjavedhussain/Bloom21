/**
 * How the app works, screen by screen, for the Sage helper (the small chat on every screen; user, 2026-12-11).
 * The guide is built from the app's own strings, in the language Sage answers in, so a button is named exactly as
 * the parent sees it and the guide can never drift from the screens. Questions about using the app are answered only from this
 * guide (no medical search, no sources); health questions asked from the helper go through Sage as usual.
 */
import { fmt, type Lang, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";

export const APP_PAGES = ["community", "community-group", "child", "child-new", "child-profile", "doctors", "settings", "other"] as const;
export type AppPage = (typeof APP_PAGES)[number];
export const isAppPage = (x: unknown): x is AppPage => typeof x === "string" && (APP_PAGES as readonly string[]).includes(x);

const C = S.common, D = S.doctors, K = S.child, R = S.reports, M = S.community, T = S.settings, G = S.sage, H = S.heart;

/** The guide in one language: every label written exactly as the parent's screen shows it in that language. */
function build(lang: Lang): { general: string; heart: string; pages: Record<AppPage, string> } {
  const L = (m: Msg) => (lang === "ur" ? `«${m.ur}»` : `"${m[lang]}"`);
const GENERAL = [
  `THE APP: four sections, ${L(C.tabSage)}, ${L(C.tabCommunity)}, ${L(C.tabChild)} and ${L(C.tabDoctors)}. On a phone they are in the bar at the bottom of the screen; on a computer, in the narrow bar on the left.`,
  `The coral ${L(C.sos)} button at the top right of every screen opens emergency help: the danger signs and a button to call 1122. The round button with the parent's initials next to it opens ${L(C.settings)}.`,
  `The round Sage button in the bottom corner opens this small chat on any screen; its arrow button opens the same conversation in the full ${L(C.tabSage)} section, where ${L(G.chats)} lists all past conversations.`,
  `In ${L(C.tabSage)}: type a question, or tap the microphone and speak (choose Urdu or English under the box); ${L(G.attachPhoto)} sends a photo, which is checked and never stored; ${L(G.voiceShort)} turns spoken answers on or off.`,
].join("\n");

// Only when the heart watch is switched on (lib/heart-log.ts), on every screen: people ask about it from anywhere.
const HEART = `${L(H.title)}, for a child under 5: on the child's page, under ${L(K.segBreathing)}. Once a week, film the child asleep for one minute: ${L(H.start)} the first time, then ${L(H.filmNow)}. Bloom 21 counts the breaths by itself, learns what is usual for this child from the first 3 films, and says so when it changes. It can't tell that a heart is well. ${L(H.doctorPage)} there makes one page to print or send. When a doctor has seen the child about a concern, tap ${L(fmt(H.seen, { name: H.yourChild }))} there (the button shows the child's name).`;

const PAGES: Record<AppPage, string> = {
  doctors: [
    `THIS SCREEN: ${L(C.tabDoctors)}. It finds verified hospitals near the family and keeps appointment dates.`,
    // (the same labels as lib/doctors/needs.ts, which can't be imported here: it carries the icons)
    `1. Under ${L(D.needTitle)}, tap the kind of doctor needed, for example ${L({ en: "Child doctor", roman: "Bachon ka doctor", ur: "بچوں کا ڈاکٹر" })} or ${L({ en: "Heart", roman: "Dil", ur: "دل" })}.`,
    `2. Under ${L(D.whereTitle)}, tap ${L(D.useLocation)} (the location stays on the phone) or choose the city from the list.`,
    `3. ${L(D.results)} shows hospitals, nearest first. Each card has ${L(G.call)} and ${L(G.directions)}. Only hospitals whose contact details were checked are listed; call before going because timings change.`,
    `4. After booking by phone or at the OPD, tap ${L(D.saveAppt)} on that hospital's card (or ${L(D.addAppt)} next to ${L(D.yourAppts)}), choose the date and time, and save. Saved dates show under ${L(D.yourAppts)}, on the child's page, and as a reminder in Sage the day before; ${L(D.addToCalendar)} puts it in the phone's calendar with a reminder.`,
    `5. ${L(D.guideTitle)} explains how hospital OPDs work, and ${L(D.bringTitle)} lists the papers to take.`,
  ].join("\n"),
  child: [
    `THIS SCREEN: ${L(C.tabChild)}. It lists the family's registered children, each with the next checkup and how many checkups are done.`,
    `To add a child, tap ${L(K.registerStart)} (or ${L(K.heroTitle)} when no child is registered yet). The form has 5 steps: ${L(K.stepBaby)}, ${L(K.stepPlace)}, ${L(K.stepHealth)}, ${L(K.stepFamily)}, ${L(K.stepConfirm)}. ${L(K.quickTitle)} lets the parent say the details aloud and fills the form.`,
    `Tap a child's card to open their page: checkup plan, breathing checks, reports and appointments.`,
  ].join("\n"),
  "child-new": [
    `THIS SCREEN: registering a child. 5 steps: ${L(K.stepBaby)}, ${L(K.stepPlace)}, ${L(K.stepHealth)}, ${L(K.stepFamily)}, ${L(K.stepConfirm)}; each step says what is missing under the field.`,
    `${L(K.quickTitle)} at the top: speak or type the details in one go and the form fills itself; check every field before saving.`,
    `After saving, the child gets a registry number and a checkup plan for Down syndrome (AAP 2022), shown on the child's page.`,
  ].join("\n"),
  "child-profile": [
    `THIS SCREEN: one child's page, with sections ${L(K.segCare)}, ${L(K.segBreathing)}, ${L(R.seg)} and ${L(K.segAppointments)}.`,
    `${L(K.segCare)}: checkups grouped as ${L(K.overdue)}, ${L(K.comingUp)} and done; ${L(K.important)} marks the ones that matter most. When a checkup is done, tap ${L(K.markDone)}. ${L(K.findDoctor)} opens ${L(C.tabDoctors)} for that checkup.`,
    `${L(K.segBreathing)}: ${L(K.newCheck)} starts a 1-minute breathing check: record a short video of the chest, then count the breaths from the replay. Earlier checks are listed with their counts.`,
    `${L(R.seg)}: ${L(R.add)} adds a photo or PDF of a lab report, or the results typed in. Sage reads it, the parent checks every value against the paper, then saves it. Only the child's parents can see the reports, and they can delete them. Sage uses saved reports when asked about the child.`,
    `${L(K.segAppointments)}: the appointment dates saved for this child.`,
  ].join("\n"),
  community: [
    `THIS SCREEN: ${L(C.tabCommunity)}: parent groups ${L(M.byAge)}, ${L(M.circles)} and ${L(M.byCity)}. Tap a group to open it; the number on a group is how many new messages there are.`,
    `Every message is checked: phone and CNIC numbers are hidden automatically, hurtful messages are not posted, and risky health advice gets a ${L(M.safetyNote)}. Only signed-in members can read the groups.`,
  ].join("\n"),
  "community-group": [
    `THIS SCREEN: one parent group's chat.`,
    `To write: type in the ${L(M.placeholder)} box at the bottom and send. To speak: tap the microphone to ${L(M.record)} (up to 2 minutes), listen to it, then ${L(M.sendVoice)}.`,
    `${L(M.translate)} under someone's message shows it in your languages; ${L(M.showOriginal)} goes back. ${L(M.report)} on a message sends it to the Bloom 21 team, who can hide it.`,
    `Phone and CNIC numbers are hidden automatically, hurtful messages are not posted, and risky health advice gets a ${L(M.safetyNote)}.`,
  ].join("\n"),
  settings: [
    `THIS SCREEN: ${L(C.settings)}.`,
    `${L(T.profile)}: name, city (used to suggest the nearest hospitals) and, for families, the child's sex and birth month, which make the ${L(T.communityTag)} shown next to their name in the community (for example "Mother · Boy, 2 years"; never the date). ${L(T.languages)}: English or Urdu, changed with ${L(T.changeLanguages)}; every screen then shows that language.`,
    `${L(T.display)}: ${L(T.theme)} (${L(T.themeSystem)}, ${L(T.themeLight)}, ${L(T.themeDark)}) and ${L(T.textSize)}; both change at once.`,
    `${L(C.signOut)} at the bottom: use it on a shared phone; the child's record stays safe.`,
  ].join("\n"),
  other: "THIS SCREEN: a Bloom 21 screen not described in detail here.",
};
  return { general: GENERAL, heart: HEART, pages: PAGES };
}

/** The guide for one screen, in the language Sage answers in: how the app is laid out, then this screen (and the heart watch, when it is on). */
export function appGuide(page: AppPage, lang: Lang = "en", heartWatch = false): string {
  const { general, heart, pages } = build(lang);
  return `${general}\n\n${pages[page]}${heartWatch ? `\n\n${heart}` : ""}`;
}

/** The screen's name for the prompt (English; the answer is written in the parent's language). */
export const PAGE_NAME: Record<AppPage, string> = {
  community: "Community", "community-group": "a Community group chat", child: "Child", "child-new": "Register a child",
  "child-profile": "a child's page", doctors: "Doctors", settings: "Settings", other: "Bloom 21",
};

// "How do I / where is / can I / who can see …" in English, Roman Urdu and Urdu …
const HOW = /\b(how (do|can|should|to|does|are|is)|where (do|can|is|are|does)|which button|is there a (way|button)|what happens (after|when|if)|what can (sage|you|bloom)|what does (this|the|that) (button|icon|page|screen|tab|section)|can i (change|turn|delete|remove|edit|add|save|post|send|see|find|hide|share|record|upload|mark|undo|use)|who can see|can (other|others|anyone|people|other parents) see)\b|\b(kaise|kesay|kaisay|kahan|kahaan|kis tarah|kaun sa button|kon sa button|kya hota hai|kis cheez mein madad|kaun .{0,10}dekh sakt|kya .{0,50}dekh sakt)|کیسے|کہاں|کس طرح|کون سا بٹن|کیا ہوتا ہے|کس چیز میں مدد|دیکھ سکت/i;
// … about a part of the app (nouns, not verbs: "how do I add solid food?" is about food) …
const APP_THING = /\b(app|page|screen|tab|button|menu|icon|settings?|languages?|zaban|zabaan|dark mode|light mode|theme|text size|font size|huroof|reminders?|calendar|reports?|groups?|community|chats?|chat history|sign ?in|sign ?out|log ?in|log ?out|account|profile|otp|register|registration|form|records?|appointments?|location|directions|care plan|checkup plan|breathing check|voice notes?|voice messages?|paigham|translate|translation|tarjuma|mic|microphone|photo|private|privacy|phone number|my number|sage|bloom)\b|mark .{0,30}done|ho gaya|بٹن|سیٹنگ|زبان|ڈارک موڈ|حروف|اسکرین|رجسٹر|فارم|ریکارڈ|اپوائنٹمنٹ|گروپ|رپورٹ|تصویر|ایپ|پیغام|ترجمہ|کمیونٹی|فون نمبر|سیج|ہو گیا/i;
// … and not about the child's health (those go to Sage's medical answers, with sources).
const HEALTH = /\b(thyroid|tsh|haemoglobin|hemoglobin|cbc|platelets?|echo|heart|hearing|fever|bukhar|feed|feeding|doodh|milk|breath|breathing|saans|vomit|ulti|diarrh?oea|diarrhea|dast|pain|dard|medicine|dawai|dose|blood|khoon|weight|wazan|sleep|neend|seizure|fits?|jhatke|rash|cough|khansi|food|khana)\b|تھائیرائیڈ|بخار|دودھ|سانس|درد|دوائی|دوا|خون|وزن|نیند|کھانسی|الٹی|دست|جھٹکے|کھانا/i;

/** The heart watch by its name is a part of the app, not a question about the heart. */
const HEART_WATCH = /\bheart ?watch\b|\bdil ki nig(?:a|e)?h?ra{1,2}n[iy]\b|دل کی نگرانی/gi;

/** A question about using the app (only asked of the helper, and only when no danger sign was found). */
export function isAppQuestion(message: string): boolean {
  const m = message.replace(HEART_WATCH, " app ");
  return HOW.test(m) && APP_THING.test(m) && !HEALTH.test(m);
}
