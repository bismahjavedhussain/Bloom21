/**
 * Health-supervision schedule for children with Down syndrome.
 * Based on: Bull MJ, Trotter T, Santoro SL, et al. "Health Supervision for Children and
 * Adolescents With Down Syndrome." Pediatrics. 2022;149(5):e2022057010 (AAP Clinical Report).
 * Simplified for parents; a clinician should individualise it.
 * Plain module (no database): screens render titles from here by code, in all three languages.
 */
import type { Msg } from "@/lib/i18n";

export interface ScheduleItem {
  code: string;
  title: string;
  titleRoman: string;
  titleUr: string;
  specialist: string | null;
  dueDays: number; // days after birth
  critical?: boolean; // missing it is dangerous (heart, thyroid, gut, eyes)
}

const DAY = 1, MONTH = 30, YEAR = 365;

const BASE: ScheduleItem[] = [
  { code: "karyotype", title: "Chromosome test (karyotype) to confirm diagnosis + genetic counselling", titleRoman: "Tashkhees pakki karne ke liye chromosome test (karyotype) aur genetic counselling", titleUr: "تشخیص کی تصدیق کے لیے کروموسوم ٹیسٹ (کیریوٹائپ) اور جینیاتی مشورہ", specialist: "genetics", dueDays: 14 * DAY },
  { code: "echo_newborn", title: "Heart scan (echocardiogram) by a pediatric cardiologist — even if no murmur", titleRoman: "Bachon ke dil ke doctor se dil ka scan (echocardiogram) — chahe koi alamat na ho", titleUr: "بچوں کے دل کے ڈاکٹر سے دل کا اسکین (ایکو کارڈیوگرام) — چاہے کوئی علامت نہ ہو", specialist: "pediatric_cardiology", dueDays: 7 * DAY, critical: true },
  { code: "cbc_newborn", title: "Complete blood count (CBC) — checks for blood problems like TAM", titleRoman: "Khoon ka mukammal test (CBC) — khoon ke masail ki jaanch", titleUr: "خون کا مکمل ٹیسٹ (سی بی سی) — خون کے مسائل کی جانچ", specialist: "pediatrics", dueDays: 3 * DAY, critical: true },
  { code: "tsh_newborn", title: "Thyroid test (TSH) — newborn screening", titleRoman: "Thyroid test (TSH) — paidaish ke waqt", titleUr: "تھائیرائیڈ ٹیسٹ (ٹی ایس ایچ) — پیدائش کے وقت", specialist: "pediatrics", dueDays: 5 * DAY, critical: true },
  { code: "hearing_newborn", title: "Newborn hearing screening", titleRoman: "Naye bachay ki sunne ki jaanch", titleUr: "نومولود کی سماعت کی جانچ", specialist: "ent", dueDays: 30 * DAY },
  { code: "red_reflex", title: "Eye check at birth for cataract (red reflex)", titleRoman: "Motiya ke liye paidaish par aankhon ka muaina (red reflex)", titleUr: "موتیا کے لیے پیدائش پر آنکھوں کا معائنہ (ریڈ ریفلیکس)", specialist: "ophthalmology", dueDays: 7 * DAY, critical: true },
  { code: "feeding_check", title: "Feeding and weight check (stool passed? gaining weight?)", titleRoman: "Doodh pilane aur wazan ki jaanch (pakhana aaya? wazan barh raha hai?)", titleUr: "دودھ پلانے اور وزن کی جانچ (پاخانہ آیا؟ وزن بڑھ رہا ہے؟)", specialist: "pediatrics", dueDays: 7 * DAY, critical: true },
  { code: "early_intervention", title: "Start early intervention: physiotherapy & development stimulation", titleRoman: "Ibtidai madad shuru karein: physiotherapy aur nashonuma ki mashqein", titleUr: "ابتدائی مدد شروع کریں: فزیوتھراپی اور نشوونما کی مشقیں", specialist: "physiotherapy", dueDays: 1 * MONTH },
  { code: "tsh_6m", title: "Thyroid test (TSH) at 6 months", titleRoman: "6 mahine par thyroid test (TSH)", titleUr: "چھ ماہ پر تھائیرائیڈ ٹیسٹ", specialist: "pediatrics", dueDays: 6 * MONTH, critical: true },
  { code: "hearing_6m", title: "Hearing test (audiology) at 6 months", titleRoman: "6 mahine par sunne ka test (audiology)", titleUr: "چھ ماہ پر سماعت کا ٹیسٹ", specialist: "ent", dueDays: 6 * MONTH },
  { code: "eye_6m", title: "Eye specialist (ophthalmologist) exam by 6 months", titleRoman: "6 mahine tak aankhon ke mahir (ophthalmologist) se muaina", titleUr: "چھ ماہ تک آنکھوں کے ماہر سے معائنہ", specialist: "ophthalmology", dueDays: 6 * MONTH },
  { code: "flu_6m", title: "Flu vaccine from 6 months (every year)", titleRoman: "6 mahine se flu ki vaccine (har saal)", titleUr: "چھ ماہ سے فلو کی ویکسین (ہر سال)", specialist: "pediatrics", dueDays: 6 * MONTH },
  { code: "tsh_12m", title: "Thyroid test (TSH) at 12 months", titleRoman: "12 mahine par thyroid test (TSH)", titleUr: "بارہ ماہ پر تھائیرائیڈ ٹیسٹ", specialist: "pediatrics", dueDays: 12 * MONTH, critical: true },
  { code: "hb_12m", title: "Hemoglobin / iron check at 1 year", titleRoman: "1 saal par khoon ki kami (hemoglobin / iron) ka test", titleUr: "ایک سال پر خون کی کمی (ہیموگلوبن/آئرن) کا ٹیسٹ", specialist: "pediatrics", dueDays: 12 * MONTH },
  { code: "speech_12m", title: "Speech & language therapy assessment", titleRoman: "Bolne ki therapy (speech therapy) ka jaiza", titleUr: "بولنے کی تھراپی کا جائزہ", specialist: "speech_therapy", dueDays: 12 * MONTH },
  { code: "sleep_study", title: "Sleep study (for sleep apnea) by age 4", titleRoman: "4 saal ki umar tak neend ka test (sleep apnea ke liye)", titleUr: "چار سال کی عمر تک نیند کا ٹیسٹ (سلیپ اپنیا)", specialist: "ent", dueDays: 4 * YEAR },
];

/** Yearly repeats from age 2 to 6. */
function yearly(): ScheduleItem[] {
  const out: ScheduleItem[] = [];
  for (let y = 2; y <= 6; y++) {
    out.push({ code: `tsh_${y}y`, title: `Yearly thyroid test (age ${y})`, titleRoman: `Salana thyroid test (umar ${y} saal)`, titleUr: `سالانہ تھائیرائیڈ ٹیسٹ (عمر ${y} سال)`, specialist: "pediatrics", dueDays: y * YEAR, critical: true });
    if (y <= 5) out.push({ code: `eye_${y}y`, title: `Yearly eye exam (age ${y})`, titleRoman: `Salana aankhon ka muaina (umar ${y} saal)`, titleUr: `سالانہ آنکھوں کا معائنہ (عمر ${y} سال)`, specialist: "ophthalmology", dueDays: y * YEAR });
    out.push({ code: `hearing_${y}y`, title: `Yearly hearing test (age ${y})`, titleRoman: `Salana sunne ka test (umar ${y} saal)`, titleUr: `سالانہ سماعت کا ٹیسٹ (عمر ${y} سال)`, specialist: "ent", dueDays: y * YEAR });
    out.push({ code: `hb_${y}y`, title: `Yearly hemoglobin / iron check (age ${y})`, titleRoman: `Salana khoon ki kami ka test (umar ${y} saal)`, titleUr: `سالانہ خون کی کمی کا ٹیسٹ (عمر ${y} سال)`, specialist: "pediatrics", dueDays: y * YEAR });
  }
  return out;
}

export const SCHEDULE: ScheduleItem[] = [...BASE, ...yearly()];
const BY_CODE = new Map(SCHEDULE.map((s) => [s.code, s]));

export function ageInMonths(dob: Date, now = new Date()): number {
  return Math.max(0, (now.getTime() - dob.getTime()) / (1000 * 60 * 60 * 24 * 30.44));
}

export function formatAge(dob: Date, lang: "en" | "ur" | "roman" = "en"): string {
  const days = Math.floor((Date.now() - dob.getTime()) / 86400000);
  const m = Math.floor(days / 30.44);
  const y = Math.floor(m / 12);
  if (lang === "ur") {
    if (days < 31) return `${days} دن`;
    if (m < 24) return m === 1 ? "1 مہینہ" : `${m} مہینے`;
    return `${y} سال`;
  }
  if (lang === "roman") {
    if (days < 31) return `${days} din`;
    if (m < 24) return m === 1 ? "1 mahina" : `${m} mahine`;
    return `${y} saal`;
  }
  if (days < 31) return days === 1 ? "1 day" : `${days} days`;
  if (m < 24) return m === 1 ? "1 month" : `${m} months`;
  return `${y} years`;
}

/** A child's age in every language ("20 days" · "20 din" · «20 دن»). */
export function ageMsg(dob: Date): Msg {
  return { en: formatAge(dob, "en"), roman: formatAge(dob, "roman"), ur: formatAge(dob, "ur") };
}

/** A checkup's title in all three languages, by its code. Tasks not in the schedule keep their stored text. */
export function taskTitle(t: { code: string; title: string; titleUr: string }): Msg {
  const s = BY_CODE.get(t.code);
  return s ? { en: s.title, roman: s.titleRoman, ur: s.titleUr } : { en: t.title, roman: t.title, ur: t.titleUr };
}

/** The short form for reminders and cards: "Heart scan (echocardiogram)" without the explanation after the dash. */
export function shortTitle(m: Msg): Msg {
  const cut = (s: string) => s.split(" — ")[0];
  return { en: cut(m.en), roman: cut(m.roman), ur: cut(m.ur) };
}

/** Tasks to create for a newly registered child (all items; past-due ones become "overdue"). */
export function tasksForChild(dob: Date) {
  return SCHEDULE.map((s) => ({
    code: s.code,
    title: s.title,
    titleUr: s.titleUr,
    specialist: s.specialist,
    dueDate: new Date(dob.getTime() + s.dueDays * 86400000),
  }));
}

export function isCritical(code: string) {
  return BY_CODE.get(code)?.critical ?? false;
}
