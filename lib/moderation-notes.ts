import type { Msg } from "@/lib/i18n";

/**
 * The fixed safety notes shown under community posts, in all three languages. A plain data module, safe in the browser.
 * Notes saved before Roman Urdu existed (en + ur only) are matched back to these by their English text.
 */
export const MOD_NOTES: Record<string, Msg> = {
  honey: {
    en: "Please don't give honey or ghutti to babies under 1 year — it can cause infant botulism, a serious illness. Breast milk or formula is enough.",
    roman: "Ek saal se chhote bachay ko shehad ya ghutti na dein — is se bachon mein botulism naam ki khatarnak bimari ho sakti hai. Maa ka doodh ya formula kaafi hai.",
    ur: "ایک سال سے چھوٹے بچے کو شہد یا گھٹی نہ دیں — اس سے خطرناک بیماری (بوٹولزم) ہو سکتی ہے۔ ماں کا دودھ کافی ہے۔",
  },
  stop_medicine: {
    en: "Never stop heart or thyroid medicine without the child's doctor — this can be dangerous. Talk to the doctor first.",
    roman: "Dil ya thyroid ki dawai bachay ke doctor se poochay baghair kabhi band na karein — yeh khatarnak ho sakta hai. Pehle doctor se baat karein.",
    ur: "دل یا تھائیرائیڈ کی دوا ڈاکٹر سے پوچھے بغیر کبھی بند نہ کریں — یہ خطرناک ہو سکتا ہے۔",
  },
  cure: {
    en: "There is no medicine, herb or injection that cures Down syndrome. 'Stem cell' or miracle cures are scams that cost families money. Therapy, checkups and love help children do their best.",
    roman: "Down syndrome ka koi ilaaj kisi dawai, jari booti ya injection se nahi hota. 'Stem cell' ya mojzati ilaaj dhoka hain jo khandanon ka paisa zaaya karte hain. Therapy, checkup aur pyaar se bacha behtar seekhta hai.",
    ur: "ڈاؤن سنڈروم کا کوئی علاج دوا، جڑی بوٹی یا انجکشن سے نہیں ہوتا۔ «اسٹیم سیل» یا معجزاتی علاج دھوکہ ہیں۔ تھراپی، باقاعدہ چیک اپ اور پیار سے بچہ بہتر سیکھتا ہے۔",
  },
  replace_care: {
    en: "Prayer and duas can bring comfort, but please don't delay heart surgery or doctor visits — timing matters a lot for children with Down syndrome.",
    roman: "Dua se sukoon milta hai, lekin dil ke operation ya doctor ke paas jaane mein der na karein — Down syndrome wale bachon ke liye waqt bohat aham hai.",
    ur: "دعا سے سکون ملتا ہے، لیکن دل کے آپریشن یا ڈاکٹر کے پاس جانے میں دیر نہ کریں — ڈاؤن سنڈروم والے بچوں کے لیے وقت بہت اہم ہے۔",
  },
  blame: {
    en: "Down syndrome happens by chance when cells divide. It is nobody's fault — not the mother's, not the family's.",
    roman: "Down syndrome cells ke taqseem hone ke waqt ittefaqan hota hai. Yeh kisi ki ghalti nahi — na maa ki, na khandan ki.",
    ur: "ڈاؤن سنڈروم اتفاقاً ہوتا ہے۔ یہ کسی کی غلطی نہیں — نہ ماں کی، نہ خاندان کی، اور نہ کوئی سزا۔",
  },
  abuse: {
    en: "This post was hidden because it contained hurtful words. Please be kind — everyone here is going through a lot.",
    roman: "Yeh paigham takleef deh alfaaz ki wajah se chhupa diya gaya. Narmi se baat karein — yahan har koi mushkil waqt se guzar raha hai.",
    ur: "یہ پیغام سخت الفاظ کی وجہ سے چھپا دیا گیا۔ براہ کرم نرمی سے بات کریں۔",
  },
  emergency: {
    en: "This sounds like it could be an emergency. Please don't wait for replies — go to the nearest hospital emergency or call 1122 now.",
    roman: "Yeh emergency ho sakti hai. Jawab ka intezar na karein — foran qareebi hospital ki emergency jayein ya abhi 1122 par call karein.",
    ur: "یہ ایمرجنسی ہو سکتی ہے۔ جواب کا انتظار نہ کریں — فوراً قریبی ہسپتال کی ایمرجنسی جائیں یا 1122 پر کال کریں۔",
  },
  medicine_check: {
    en: "Please check medicine advice with your child's doctor.",
    roman: "Dawai ke baare mein mashwara apne bachay ke doctor se zaroor poochein.",
    ur: "دوا کے بارے میں اپنے بچے کے ڈاکٹر سے ضرور پوچھیں۔",
  },
  report: {
    en: "A member reported this message. Bloom 21's team will review it. Please check any health advice with your child's doctor.",
    roman: "Ek rukn ne is paigham ki shikayat ki hai. Bloom 21 ki team isay dekhegi. Sehat ka har mashwara apne bachay ke doctor se zaroor poochein.",
    ur: "ایک رکن نے اس پیغام کی شکایت کی ہے۔ بلوم 21 کی ٹیم اسے دیکھے گی۔ صحت سے متعلق ہر مشورہ اپنے بچے کے ڈاکٹر سے ضرور پوچھیں۔",
  },
};

/** Notes stored before the Bloom 21 rename ("Umeed's team", a ⚠️ emoji); match them to the current note. */
const LEGACY_EN: Record<string, string> = {
  "A member reported this message. Umeed's team will review it. Please check any health advice with your child's doctor.": "report",
  "⚠️ This sounds like it could be an emergency. Please don't wait for replies — go to the nearest hospital emergency or call 1122 now.": "emergency",
};

/**
 * A stored note ({code?, kind?, en, ur, roman?}) as a full three-language message.
 * Known notes come from MOD_NOTES (so older notes gain Roman Urdu). Notes written by the AI moderator keep their
 * own text, with English filling in when Roman Urdu is missing.
 */
export function noteMsg(raw: { code?: string; kind?: string; en?: string; ur?: string; roman?: string }): Msg & { code?: string } {
  const code = raw.code || (raw.kind === "report" ? "report" : undefined)
    || Object.entries(MOD_NOTES).find(([, m]) => m.en === raw.en)?.[0] || (raw.en ? LEGACY_EN[raw.en] : undefined);
  if (code && MOD_NOTES[code]) return { ...MOD_NOTES[code], code };
  return { en: raw.en || "", roman: raw.roman || raw.en || "", ur: raw.ur || raw.en || "" };
}
