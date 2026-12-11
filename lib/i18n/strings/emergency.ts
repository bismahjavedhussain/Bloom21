import type { Msg } from "../index";

/**
 * /emergency: public, works signed out and offline. SAFETY TEXT: written by hand, never machine-translated.
 * Never tells a parent their child is fine or "normal".
 */
export const emergency = {
  title: { en: "Emergency help", roman: "Emergency madad", ur: "ایمرجنسی مدد" },
  subtitle: {
    en: "If your child shows any of these signs, don't wait. Go to the nearest hospital emergency now.",
    roman: "Agar bachay mein in mein se koi alamat ho to intezar na karein. Abhi qareebi hospital ki emergency jayein.",
    ur: "اگر بچے میں ان میں سے کوئی علامت ہو تو انتظار نہ کریں۔ ابھی قریبی ہسپتال کی ایمرجنسی جائیں۔",
  },
  callNow: { en: "Call 1122 now", roman: "Abhi 1122 par call karein", ur: "ابھی 1122 پر کال کریں" },
  callNote: { en: "Rescue 1122 is free and answers 24 hours a day.", roman: "Rescue 1122 muft hai aur 24 ghante jawab deta hai.", ur: "ریسکیو 1122 مفت ہے اور 24 گھنٹے جواب دیتا ہے۔" },
  signsTitle: { en: "Go to hospital immediately if your baby:", roman: "Foran hospital jayein agar bachay ko:", ur: "فوراً ہسپتال جائیں اگر بچے کو:" },
  signBlue: { en: "Has blue or grey lips, or breathes very fast or with difficulty", roman: "Hont neelay ya surmai hon, ya saans bohat tez ya mushkil se aa rahi ho", ur: "ہونٹ نیلے یا سرمئی ہوں، یا سانس بہت تیز یا مشکل سے آ رہی ہو" },
  signFeed: { en: "Sweats or gets very tired while feeding", roman: "Doodh peetay hue paseena aaye ya bohat thak jaye", ur: "دودھ پیتے ہوئے پسینہ آئے یا بہت تھک جائے" },
  signGut: { en: "Has green vomit, a swollen belly, or no stool since birth", roman: "Hari ulti aaye, pait phool jaye, ya paidaish se potty na ki ho", ur: "ہری الٹی آئے، پیٹ پھول جائے، یا پیدائش سے پاخانہ نہ آیا ہو" },
  signFever: { en: "Has any fever under 3 months of age", roman: "3 mahine se kam umar mein koi bhi bukhar ho", ur: "3 ماہ سے کم عمر میں کوئی بھی بخار ہو" },
  signFits: { en: "Has fits: jerking, stiffening or eyes rolling", roman: "Jhatke lagein: jism akar jaye ya aankhein ghoomein", ur: "جھٹکے لگیں: جسم اکڑ جائے یا آنکھیں گھومیں" },
  signWake: { en: "Is very hard to wake, floppy, or not feeding", roman: "Mushkil se jaage, dheela pad jaye, ya doodh na piye", ur: "مشکل سے جاگے، ڈھیلا پڑ جائے، یا دودھ نہ پیئے" },
  signYellow: { en: "Turns yellow on the first day of life", roman: "Paidaish ke pehle din hi peela ho jaye", ur: "پیدائش کے پہلے دن ہی پیلا ہو جائے" },
  signBleed: { en: "Has unusual bruises or bleeding, or looks very pale", roman: "Bila wajah neelay nishan ya khoon aaye, ya rang bohat zard ho", ur: "بلاوجہ نیلے نشان یا خون آئے، یا رنگ بہت زرد ہو" },
  signNeck: { en: "Has neck pain with new weakness or trouble walking", roman: "Gardan mein dard ho aur achanak kamzori ya chalne mein mushkil", ur: "گردن میں درد ہو اور اچانک کمزوری یا چلنے میں مشکل" },
  signChoke: { en: "Is choking, or something is stuck in the throat", roman: "Gala phans jaye ya gale mein kuch atak jaye", ur: "گلا پھنس جائے یا گلے میں کچھ اٹک جائے" },
  tellDoctor: {
    en: "At the hospital, say your child has Down syndrome, and bring any heart scan (echo) reports.",
    roman: "Hospital mein batayein ke bachay ko Down syndrome hai, aur dil ke scan (Echo) ki report saath le jayein.",
    ur: "ہسپتال میں بتائیں کہ بچے کو ڈاؤن سنڈروم ہے، اور دل کے اسکین (ایکو) کی رپورٹ ساتھ لے جائیں۔",
  },
  describeTitle: { en: "Not sure? Describe what you see", roman: "Yaqeen nahi? Jo dekh rahe hain likhein", ur: "یقین نہیں؟ جو دیکھ رہے ہیں لکھیں" },
  describeHint: {
    en: "Bloom 21 checks it against known danger signs on this phone. It works without internet and without an account.",
    roman: "Bloom 21 isay is phone par khatre ki maloom alamaat se milata hai. Yeh internet aur account ke baghair bhi kaam karta hai.",
    ur: "بلوم 21 اسے اسی فون پر خطرے کی معلوم علامات سے ملاتا ہے۔ یہ انٹرنیٹ اور اکاؤنٹ کے بغیر بھی کام کرتا ہے۔",
  },
  describePlaceholder: { en: "e.g. his lips look blue and he breathes fast", roman: "jaise: bachay ke hont neelay hain aur saans tez hai", ur: "جیسے: بچے کے ہونٹ نیلے ہیں اور سانس تیز ہے" },
  check: { en: "Check", roman: "Check karein", ur: "چیک کریں" },
  noMatch: {
    en: "This doesn't match a danger sign Bloom 21 knows. That does not mean your child is fine. If you are worried, call 1122 or go to the hospital.",
    roman: "Yeh Bloom 21 ki maloom khatre ki alamaat se nahi milta. Iska matlab yeh nahi ke bacha theek hai. Agar fikar hai to 1122 par call karein ya hospital jayein.",
    ur: "یہ بلوم 21 کی معلوم خطرے کی علامات سے نہیں ملتا۔ اس کا مطلب یہ نہیں کہ بچہ ٹھیک ہے۔ اگر فکر ہے تو 1122 پر کال کریں یا ہسپتال جائیں۔",
  },
  askSage: { en: "Ask Sage for guidance", roman: "Sage se rehnumai lein", ur: "سیج سے رہنمائی لیں" },
  breathingTitle: { en: "Count your baby's breathing", roman: "Bachay ki saans ginein", ur: "بچے کی سانس گنیں" },
  breathingBody: {
    en: "Fast breathing can be the first sign of pneumonia or a heart problem. Counting takes one minute.",
    roman: "Tez saans nimonia ya dil ki takleef ki pehli alamat ho sakti hai. Ginti mein ek minute lagta hai.",
    ur: "تیز سانس نمونیا یا دل کی تکلیف کی پہلی علامت ہو سکتی ہے۔ گنتی میں ایک منٹ لگتا ہے۔",
  },
  findHospital: { en: "Find the nearest hospital", roman: "Qareebi hospital dhoondein", ur: "قریبی ہسپتال ڈھونڈیں" },
} satisfies Record<string, Msg>;
