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
  signSwallowed: { en: "Has swallowed a battery, a magnet, a coin, a chemical or too much medicine", roman: "Bachay ne battery, magnet, sikka, koi chemical ya zyada dawai nigal li ho", ur: "بچے نے بیٹری، مقناطیس، سکہ، کوئی کیمیکل یا زیادہ دوا نگل لی ہو" },
  signHead: { en: "Has hit their head and vomits, is very sleepy or confused, or was knocked out", roman: "Sar par chot lagi ho aur ulti kare, bohat ghunoodgi mein ho, uljha hua lage ya behosh hua ho", ur: "سر پر چوٹ لگی ہو اور الٹی کرے، بہت غنودگی میں ہو، الجھا ہوا لگے یا بے ہوش ہوا ہو" },
  signBurn: { en: "Has a large or deep burn, or a burn on the face or from a chemical or electricity", roman: "Bara ya gehra jal gaya ho, chehra jal gaya ho, ya chemical ya bijli se jala ho", ur: "بڑا یا گہرا جل گیا ہو، چہرہ جل گیا ہو، یا کیمیکل یا بجلی سے جلا ہو" },
  signWater: { en: "Was under water or got an electric shock, even if they seem well again", roman: "Paani mein dooba ho ya bijli ka jhatka laga ho, chahe ab theek lag raha ho", ur: "پانی میں ڈوبا ہو یا بجلی کا جھٹکا لگا ہو، چاہے اب ٹھیک لگ رہا ہو" },
  tellDoctor: {
    en: "At the hospital, say your child has Down syndrome, and bring any heart scan (echo) reports.",
    roman: "Hospital mein batayein ke bachay ko Down syndrome hai, aur dil ke scan (Echo) ki report saath le jayein.",
    ur: "ہسپتال میں بتائیں کہ بچے کو ڈاؤن سنڈروم ہے، اور دل کے اسکین (ایکو) کی رپورٹ ساتھ لے جائیں۔",
  },
  describeTitle: { en: "Not sure? Describe what you see", roman: "Yaqeen nahi? Jo dekh rahe hain likhein", ur: "یقین نہیں؟ جو دیکھ رہے ہیں لکھیں" },
  describeHint: {
    en: "Checked on this device against the danger signs. Works offline, no account needed.",
    roman: "Isi device par khatre ki alamaat se milaya jata hai. Internet aur account ke baghair bhi.",
    ur: "اسی ڈیوائس پر خطرے کی علامات سے ملایا جاتا ہے۔ انٹرنیٹ اور اکاؤنٹ کے بغیر بھی۔",
  },
  describePlaceholder: { en: "e.g. his lips look blue and he breathes fast", roman: "jaise: bachay ke hont neelay hain aur saans tez hai", ur: "جیسے: بچے کے ہونٹ نیلے ہیں اور سانس تیز ہے" },
  check: { en: "Check", roman: "Check karein", ur: "چیک کریں" },
  // Nothing matched: point back to the danger signs at the top of the page (not "nothing found" alone; 2026-12-11).
  noMatch: {
    en: "No danger sign found, but that does not mean your child is fine. Check the signs above: if you see one, go to the hospital now or call 1122. Still worried? See a doctor today.",
    roman: "Khatre ki koi alamat nahi mili, lekin iska matlab yeh nahi ke bacha theek hai. Upar di gayi alamaat dekhein: koi bhi ho to abhi hospital jayein ya 1122 par call karein. Phir bhi fikar ho? Aaj hi doctor ko dikhayein.",
    ur: "خطرے کی کوئی علامت نہیں ملی، لیکن اس کا مطلب یہ نہیں کہ بچہ ٹھیک ہے۔ اوپر دی گئی علامات دیکھیں: کوئی بھی ہو تو ابھی ہسپتال جائیں یا 1122 پر کال کریں۔ پھر بھی فکر ہو؟ آج ہی ڈاکٹر کو دکھائیں۔",
  },
  seeSigns: { en: "See the danger signs", roman: "Khatre ki alamaat dekhein", ur: "خطرے کی علامات دیکھیں" },
  // A sign that needs a doctor today (lib/agent/warnings.ts): its fixed text follows this title.
  warnTitle: { en: "Check now, and see a doctor today", roman: "Abhi yeh dekhein, aur aaj hi doctor ko dikhayein", ur: "ابھی یہ دیکھیں، اور آج ہی ڈاکٹر کو دکھائیں" },
  askSage: { en: "Ask Sage for guidance", roman: "Sage se rehnumai lein", ur: "سیج سے رہنمائی لیں" },
  breathingTitle: { en: "Count your baby's breathing", roman: "Bachay ki saans ginein", ur: "بچے کی سانس گنیں" },
  breathingBody: {
    en: "Fast breathing can be the first sign of pneumonia or a heart problem. Counting takes one minute.",
    roman: "Tez saans nimonia ya dil ki takleef ki pehli alamat ho sakti hai. Ginti mein ek minute lagta hai.",
    ur: "تیز سانس نمونیا یا دل کی تکلیف کی پہلی علامت ہو سکتی ہے۔ گنتی میں ایک منٹ لگتا ہے۔",
  },
  findHospital: { en: "Find the nearest hospital", roman: "Qareebi hospital dhoondein", ur: "قریبی ہسپتال ڈھونڈیں" },
} satisfies Record<string, Msg>;
