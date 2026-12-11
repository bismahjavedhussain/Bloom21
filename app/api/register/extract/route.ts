import { NextRequest, NextResponse } from "next/server";
import { chatJSON } from "@/lib/llm/provider";
import { normalizeCity } from "@/lib/agent/tools";
import { getSessionUser, normalizePhone } from "@/lib/auth";
import { cityInfo } from "@/lib/geo";
import type { Msg } from "@/lib/i18n";

export const runtime = "nodejs";

/**
 * Registration intake agent: turns a spoken/typed description (Urdu, Roman Urdu or English)
 * into structured registry fields. The LLM only EXTRACTS; this route then validates every field,
 * normalises cities/provinces, computes what is still missing and asks a templated follow-up
 * question (Urdu + English). A human always reviews the form before saving.
 */
const today = () => new Date().toISOString().slice(0, 10);

const SYSTEM = () => `You extract birth-registration details for a Down syndrome registry in Pakistan from a health worker's or parent's description (Urdu, Roman Urdu or English). Today is ${today()}.
Return ONLY JSON:
{"childName":string|null,"dateOfBirth":"YYYY-MM-DD"|null,"sex":"male"|"female"|null,"birthFacility":string|null,"city":string|null,"district":string|null,"motherName":string|null,"guardianName":string|null,"guardianPhone":string|null,"relationship":"mother"|"father"|"other"|null,"knownConditions":string[]}
Rules: Convert relative dates ("aaj"/"آج" = today, "kal"/"کل" = yesterday, "3 din pehle", "2 hafte pehle") into a date. A baby girl (بچی، بیٹی، لڑکی، beti, bachi) is "female"; a baby boy (بیٹا، لڑکا، beta, larka) is "male". If the father is named, guardianName is the father and relationship "father"; otherwise use the mother. knownConditions may include: heart_defect, gut_problem, hypothyroidism, feeding_difficulty, premature. Never invent a phone number. Use null for anything not stated.`;

const PROVINCE_OF: Record<string, string> = {
  Karachi: "Sindh", Hyderabad: "Sindh", Sukkur: "Sindh", Larkana: "Sindh",
  Lahore: "Punjab", Rawalpindi: "Punjab", Multan: "Punjab", Faisalabad: "Punjab", Bahawalpur: "Punjab", Gujranwala: "Punjab", Sialkot: "Punjab",
  Peshawar: "Khyber Pakhtunkhwa", Abbottabad: "Khyber Pakhtunkhwa",
  Quetta: "Balochistan", Islamabad: "Islamabad Capital Territory",
};
/** A condition is accepted only if the description actually mentions it (small models invent conditions). */
const CONDITION_EVIDENCE: Record<string, RegExp> = {
  heart_defect: /(heart|cardiac|murmur|echo|\bdil\b|surakh|sooraakh|دل|سوراخ|ایکو)/i,
  gut_problem: /(bowel|intestin|gut|stomach|aant|aanton|\bpet\b|آنت|انتڑی|پیٹ|پاخانہ)/i,
  hypothyroidism: /(thyroid|tsh|تھائیرائیڈ|تھائی رائیڈ)/i,
  feeding_difficulty: /(feed|feeding|suck|doodh nahi|dudh nahi|doodh kam|دودھ نہیں|دودھ کم|چوس)/i,
  premature: /(premature|preterm|early birth|qabl az waqt|waqt se pehle|time se pehle|قبل از وقت|وقت سے پہلے|سات مہینے|آٹھ مہینے|7 mahine|8 mahine)/i,
};
/** Clear phrases that add a condition even if the model missed it (heart defects matter most for follow-up). */
const CONDITION_DETECT: Record<string, RegExp> = {
  heart_defect: /((\bdil\b|heart|دل).{0,20}(surakh|sooraakh|hole|defect|problem|masla|masle|bimari|kharabi|سوراخ|مسئلہ|مسئلے|بیماری|خرابی))|((surakh|hole|defect|سوراخ).{0,20}(\bdil\b|heart|دل))/i,
  premature: /(premature|preterm|qabl az waqt|waqt se pehle|قبل از وقت|وقت سے پہلے)/i,
};
const PROVINCES = new Set(["Punjab", "Sindh", "Khyber Pakhtunkhwa", "Balochistan", "Islamabad Capital Territory", "Gilgit-Baltistan", "Azad Kashmir"]);
const PROVINCE_ALIASES: [RegExp, string][] = [
  [/^(punjab|پنجاب)$/i, "Punjab"], [/^(sindh|سندھ)$/i, "Sindh"], [/^(kpk|kp|khyber.*|خیبر.*|سرحد)$/i, "Khyber Pakhtunkhwa"],
  [/^(balochistan|baluchistan|بلوچستان)$/i, "Balochistan"], [/^(islamabad capital territory|ict)$/i, "Islamabad Capital Territory"],
  [/^(gilgit.*|گلگت.*)$/i, "Gilgit-Baltistan"], [/^(azad kashmir|ajk|آزاد کشمیر)$/i, "Azad Kashmir"],
];
const asProvince = (v: string | null) => (v ? PROVINCE_ALIASES.find(([re]) => re.test(v.trim()))?.[1] || (PROVINCES.has(v) ? v : null) : null);
const REQUIRED = ["dateOfBirth", "sex", "district", "province", "motherName", "guardianName", "guardianPhone"] as const;

/** The follow-up question for the first missing detail: fixed text in all three languages, never model-written. */
const FOLLOW_UP: Record<(typeof REQUIRED)[number], Msg> = {
  dateOfBirth: { en: "On what date was the baby born?", roman: "Bacha kis tareekh ko paida hua?", ur: "بچہ کس تاریخ کو پیدا ہوا؟" },
  sex: { en: "Is the baby a boy or a girl?", roman: "Bacha larka hai ya larki?", ur: "بچہ لڑکا ہے یا لڑکی؟" },
  district: { en: "Which city or district does the family live in?", roman: "Khandan kis shehar ya zile mein rehta hai?", ur: "خاندان کس شہر یا ضلع میں رہتا ہے؟" },
  province: { en: "Which province is that in?", roman: "Yeh kis sobay mein hai?", ur: "یہ کس صوبے میں ہے؟" },
  motherName: { en: "What is the mother's name?", roman: "Bachay ki maa ka naam kya hai?", ur: "بچے کی ماں کا نام کیا ہے؟" },
  guardianName: { en: "Whose name should we write as the contact person?", roman: "Rabte ke liye kis ka naam likhein?", ur: "رابطے کے لیے کس کا نام لکھیں؟" },
  guardianPhone: { en: "What mobile number can we call?", roman: "Rabte ke liye mobile number kya hai?", ur: "رابطے کے لیے موبائل نمبر کیا ہے؟" },
};

function detectSex(text: string): "male" | "female" | null {
  if (/(بچی|بیٹی|لڑکی|\bbeti\b|\bbachi\b|\blarki\b|\bgirl\b|\bdaughter\b)/i.test(text)) return "female";
  if (/(بیٹا|لڑکا|\bbeta\b|\blarka\b|\bboy\b|\bson\b)/i.test(text)) return "male";
  return null;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() && v.trim().toLowerCase() !== "null" ? v.trim() : null);

export async function POST(req: NextRequest) {
  if (!(await getSessionUser())) return NextResponse.json({ error: "Please sign in", code: "signin" }, { status: 401 });
  const { text } = await req.json().catch(() => ({}));
  const input = String(text || "").slice(0, 2000);
  if (input.length < 5) return NextResponse.json({ error: "Please describe the baby's details", code: "too_short" }, { status: 400 });

  const raw = await chatJSON<Record<string, unknown>>([{ role: "system", content: SYSTEM() }, { role: "user", content: input }], { maxTokens: 500 });
  if (!raw) return NextResponse.json({ error: "Could not understand. Please fill the form manually.", code: "not_understood" }, { status: 502 });

  // ---- validate & normalise every field ----
  const dob = str(raw.dateOfBirth);
  const dobOk = dob && /^\d{4}-\d{2}-\d{2}$/.test(dob) && !isNaN(Date.parse(dob)) && dob <= today() ? dob : null;
  const sexRaw = str(raw.sex);
  const sex = sexRaw === "male" || sexRaw === "female" ? sexRaw : detectSex(input);
  const city = normalizeCity(str(raw.city));
  // The model sometimes puts the province (e.g. "سندھ") in the district field — never accept a province as a district.
  const rawDistrict = str(raw.district);
  const districtIsProvince = !!asProvince(rawDistrict);
  const district = (!districtIsProvince && normalizeCity(rawDistrict)) || city;
  const province = cityInfo(district)?.province || cityInfo(city)?.province || PROVINCE_OF[district || ""] || PROVINCE_OF[city || ""] || asProvince(rawDistrict) || asProvince(str(raw.province)) || null;
  const phone = str(raw.guardianPhone) ? normalizePhone(String(raw.guardianPhone)) : null;
  const rel = str(raw.relationship);
  const relationship = rel === "mother" || rel === "father" || rel === "other" ? rel : null;
  const fromModel = Array.isArray(raw.knownConditions) ? raw.knownConditions.map(String).filter((c) => CONDITION_EVIDENCE[c]?.test(input)) : [];
  const detected = Object.entries(CONDITION_DETECT).filter(([, re]) => re.test(input)).map(([c]) => c);
  const conditions = [...new Set([...fromModel, ...detected])];

  const fields = {
    childName: str(raw.childName),
    dateOfBirth: dobOk,
    sex,
    birthFacility: str(raw.birthFacility),
    city,
    district,
    province,
    motherName: str(raw.motherName),
    guardianName: str(raw.guardianName) || str(raw.motherName),
    guardianPhone: phone,
    relationship: relationship || (str(raw.guardianName) ? null : str(raw.motherName) ? "mother" : null),
    knownConditions: conditions,
  };
  const missing = REQUIRED.filter((k) => !fields[k]);
  const first = missing[0];
  return NextResponse.json({
    fields,
    missing,
    followUp: first ? FOLLOW_UP[first] : null,
    followUpUr: first ? FOLLOW_UP[first].ur : "",
    followUpEn: first ? FOLLOW_UP[first].en : "",
  });
}
