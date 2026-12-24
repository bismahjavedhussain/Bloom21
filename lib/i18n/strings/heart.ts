import { fmt, type Msg } from "../index";
import { DANGER_SIGNS } from "../../breathing";
import type { HeartDangerId, HeartLevel, HeartReason, HeartSignId } from "../../heart";

/**
 * The heart watch (lib/heart.ts): a weekly film of the sleeping child, the concern it raises, the page for the heart doctor.
 * SAFETY TEXT: fixed and written by hand, never AI. It never says that the child is fine, and never "normal".
 *
 * {name} is the child's name, or `yourChild`. In Urdu and Roman Urdu it is always followed by a postposition (کا، کی، کو، کے),
 * so "آپ کے بچے" fits, and no verb shows whether the child is a boy or a girl. In English it never starts a sentence.
 */

/** Keeps "38°C (100.4°F)" in reading order inside Urdu text (lib/i18n isolateNumbers does this for phone numbers). */
const LTR = (s: string) => `\u2066${s}\u2069`;

export const heart = {
  title: { en: "Heart watch", roman: "Dil ki nigrani", ur: "دل کی نگرانی" },
  subtitle: { en: "One minute a week, while {name} is asleep", roman: "Hafte mein aik minute, {name} ke sote hue", ur: "ہفتے میں ایک منٹ، {name} کے سوتے ہوئے" },
  yourChild: { en: "your child", roman: "aap ke bachay", ur: "آپ کے بچے" },
  intro: {
    en: "Once a week, film {name} asleep for one minute. Bloom 21 counts the breaths, learns what is usual for this child, and tells you when it changes.",
    roman: "Hafte mein aik baar {name} ke sote hue aik minute ki video banayein. Bloom 21 saansein ginta hai, is bachay ka maamool seekhta hai, aur badle to aap ko batata hai.",
    ur: "ہفتے میں ایک بار {name} کے سوتے ہوئے ایک منٹ کی ویڈیو بنائیں۔ بلوم 21 سانسیں گنتا ہے، اس بچے کا معمول سیکھتا ہے، اور بدلے تو آپ کو بتاتا ہے۔",
  },
  why: {
    en: "A heart that is struggling often makes a child breathe faster, even in sleep.",
    roman: "Dil par zor pare to bachay ki saans aksar tez ho jati hai, neend mein bhi.",
    ur: "دل پر زور پڑے تو بچے کی سانس اکثر تیز ہو جاتی ہے، نیند میں بھی۔",
  },
  plan: {
    en: "The first 3 films are two days apart, to learn the usual. Then one a week.",
    roman: "Pehli 3 videos do do din baad, taake maamool seekha ja sake. Phir hafte mein aik.",
    ur: "پہلی 3 ویڈیوز دو دو دن بعد، تاکہ معمول سیکھا جا سکے۔ پھر ہفتے میں ایک۔",
  },
  never: {
    en: "It can't tell you that the heart is fine. If you're worried, see a doctor.",
    roman: "Yeh nahi bata sakta ke dil theek hai. Fikar ho to doctor ko dikhayein.",
    ur: "یہ نہیں بتا سکتا کہ دل ٹھیک ہے۔ فکر ہو تو ڈاکٹر کو دکھائیں۔",
  },
  trial: {
    en: "On trial: a heart doctor hasn't confirmed its limits yet.",
    roman: "Aazmaishi: dil ke doctor ne abhi is ki hudood ki tasdeeq nahi ki.",
    ur: "آزمائشی: دل کے ڈاکٹر نے ابھی اس کی حدوں کی تصدیق نہیں کی۔",
  },
  start: { en: "Start the first film", roman: "Pehli video shuru karein", ur: "پہلی ویڈیو شروع کریں" },
  filmNow: { en: "New film", roman: "Nayi video", ur: "نئی ویڈیو" },

  // ---- the steps
  stepChanges: { en: "Changes", roman: "Tabdeeliyan", ur: "تبدیلیاں" },
  stepResult: { en: "Result", roman: "Nateeja", ur: "نتیجہ" },
  dangerPaleCold: { en: "Very pale, grey or blotchy skin, or cold and clammy", roman: "Rang bohat ura hua, surmai ya dhabbon wala, ya jism thanda aur chipchipa", ur: "رنگ بہت اڑا ہوا، سرمئی یا دھبوں والا، یا جسم ٹھنڈا اور چپچپا" },
  dangerPuffy: { en: "Very puffy eyes, hands, feet or tummy", roman: "Aankhon, haathon, paon ya pait par bohat soojan", ur: "آنکھوں، ہاتھوں، پاؤں یا پیٹ پر بہت سوجن" },
  dangerFloppy: { en: "Much floppier or weaker than usual, or doesn't respond as usual", roman: "Jism maamool se bohat dheela ya kamzor, ya pehle jaisa radd-e-amal nahi", ur: "جسم معمول سے بہت ڈھیلا یا کمزور، یا پہلے جیسا ردعمل نہیں" },
  changesFirst: { en: "Do you notice any of these now?", roman: "Kya in mein se kuch nazar aata hai?", ur: "کیا ان میں سے کچھ نظر آتا ہے؟" },
  changesTitle: { en: "What is new or worse since last time?", roman: "Pichhli baar ke baad kya naya hai ya barh gaya hai?", ur: "پچھلی بار کے بعد کیا نیا ہے یا بڑھ گیا ہے؟" },
  tires: { en: "Gets tired or breathless in feeds, or feeds take longer", roman: "Doodh peetay hue thakan ya saans phoolna, ya doodh mein zyada waqt lagna", ur: "دودھ پیتے ہوئے تھکن یا سانس پھولنا، یا دودھ میں زیادہ وقت لگنا" },
  tiresOlder: { en: "Gets tired or breathless when eating or playing", roman: "Khaate ya kheltay hue thakan ya saans phoolna", ur: "کھاتے یا کھیلتے ہوئے تھکن یا سانس پھولنا" },
  sweats: { en: "Sweats while feeding", roman: "Doodh peetay hue paseena", ur: "دودھ پیتے ہوئے پسینہ" },
  sweatsOlder: { en: "Sweats while eating or resting", roman: "Khaate ya aaram karte hue paseena", ur: "کھاتے یا آرام کرتے ہوئے پسینہ" },
  lessMilk: { en: "Drinks less milk, keeps vomiting, or has fewer wet nappies", roman: "Doodh kam peena, baar baar ulti, ya geele nappy kam hona", ur: "دودھ کم پینا، بار بار الٹی، یا گیلے نیپی کم ہونا" },
  lessMilkOlder: { en: "Eats or drinks less, or keeps vomiting", roman: "Khana peena kam hona, ya baar baar ulti", ur: "کھانا پینا کم ہونا، یا بار بار الٹی" },
  pale: { en: "Paler than usual, or cool and sweaty hands and feet", roman: "Rang maamool se ura hua, ya haath paon thande aur paseene wale", ur: "رنگ معمول سے اڑا ہوا، یا ہاتھ پاؤں ٹھنڈے اور پسینے والے" },
  sleepy: { en: "Quieter or sleepier than usual, or harder to settle", roman: "Maamool se zyada susti ya neend, ya chup karana mushkil", ur: "معمول سے زیادہ سستی یا نیند، یا چپ کرانا مشکل" },
  cold: { en: "A cold, a cough or noisier breathing", roman: "Nazla, khansi, ya saans mein zyada awaaz", ur: "نزلہ، کھانسی، یا سانس میں زیادہ آواز" },
  worried: { en: "I'm worried, even if I can't say why", roman: "Mujhe fikar hai, chahe wajah na bata sakoon", ur: "مجھے فکر ہے، چاہے وجہ نہ بتا سکوں" },
  fever: { en: "Fever now: 38°C (100.4°F) or more", roman: "Abhi bukhar: 38°C (100.4°F) ya zyada", ur: `ابھی بخار: ${LTR("38°C (100.4°F)")} یا زیادہ` },
  weight: { en: "Weight in kg, if you have a scale", roman: "Wazan (kilo), agar tarazu ho", ur: "وزن (کلو)، اگر ترازو ہو" },
  weightLast: { en: "Last time: {kg} kg ({date})", roman: "Pichhli baar: {kg} kilo ({date})", ur: "پچھلی بار: {kg} کلو ({date})" },
  weightBad: { en: "Write the weight in kg, for example 4.2.", roman: "Wazan kilo mein likhein, maslan 4.2.", ur: "وزن کلو میں لکھیں، مثلاً 4.2۔" },
  weightSure: { en: "Is {kg} kg right? It's very different from last time.", roman: "Kya {kg} kilo durust hai? Yeh pichhli baar se bohat mukhtalif hai.", ur: "کیا {kg} کلو درست ہے؟ یہ پچھلی بار سے بہت مختلف ہے۔" },
  nothingNew: { en: "Nothing new: continue", roman: "Kuch naya nahi: aage chalein", ur: "کچھ نیا نہیں: آگے چلیں" },
  asleepQ: { en: "Is {name} asleep now?", roman: "Kya {name} ko neend aa gayi hai?", ur: "کیا {name} کو نیند آ گئی ہے؟" },
  asleepYes: { en: "Yes, asleep", roman: "Ji, neend mein", ur: "جی، نیند میں" },
  asleepNo: { en: "No, awake", roman: "Nahi, jaagte hue", ur: "نہیں، جاگتے ہوئے" },
  awakeNote: {
    en: "If you can, wait for sleep: only films in sleep are compared with the usual.",
    roman: "Ho sake to neend ka intezar karein: maamool se sirf neend ki videos milayi jati hain.",
    ur: "ہو سکے تو نیند کا انتظار کریں: معمول سے صرف نیند کی ویڈیوز ملائی جاتی ہیں۔",
  },
  filmBody: { en: "Bloom 21 counts the breaths by itself.", roman: "Bloom 21 saansein khud gin leta hai.", ur: "بلوم 21 سانسیں خود گن لیتا ہے۔" },
  tipAfter: { en: "Best about half an hour after falling asleep.", roman: "Neend aane ke taqreeban aadhe ghante baad behtar hai.", ur: "نیند آنے کے تقریباً آدھے گھنٹے بعد بہتر ہے۔" },
  tipLying: { en: "Lying down, not in your arms: your own breathing moves the child.", roman: "Bistar par, god mein nahi: aap ki apni saans se bacha hilta hai.", ur: "بستر پر، گود میں نہیں: آپ کی اپنی سانس سے بچہ ہلتا ہے۔" },
  alreadyToday: {
    en: "What you ticked already means a doctor today. The film helps the doctor, but don't wait for it.",
    roman: "Jo aap ne chuna, us ke liye aaj hi doctor zaroori hai. Video doctor ke kaam aayegi, lekin is ka intezar na karein.",
    ur: "جو آپ نے چنا، اس کے لیے آج ہی ڈاکٹر ضروری ہے۔ ویڈیو ڈاکٹر کے کام آئے گی، لیکن اس کا انتظار نہ کریں۔",
  },
  noFilm: { en: "Can't film now? Save without a count", roman: "Abhi video nahi ban sakti? Baghair ginti save karein", ur: "ابھی ویڈیو نہیں بن سکتی؟ بغیر گنتی محفوظ کریں" },
  counting: { en: "Counting the breaths…", roman: "Saansein gini ja rahi hain…", ur: "سانسیں گنی جا رہی ہیں…" },
  countingBody: { en: "This takes about half a minute. The video is deleted afterwards.", roman: "Is mein taqreeban aadha minute lagta hai. Baad mein video mita di jaati hai.", ur: "اس میں تقریباً آدھا منٹ لگتا ہے۔ بعد میں ویڈیو مٹا دی جاتی ہے۔" },
  unclear: { en: "The video wasn't clear enough to count", roman: "Video ginti ke liye kaafi saaf nahi thi", ur: "ویڈیو گنتی کے لیے کافی صاف نہیں تھی" },
  unclearBody: {
    en: "Film again: more light, chest and tummy uncovered, the phone resting on something. Or count it yourself.",
    roman: "Dobara video banayein: zyada roshni, seena aur pait khule, phone kisi cheez par tika hua. Ya khud ginein.",
    ur: "دوبارہ ویڈیو بنائیں: زیادہ روشنی، سینہ اور پیٹ کھلے، فون کسی چیز پر ٹکا ہوا۔ یا خود گنیں۔",
  },
  failed: { en: "The video couldn't be checked", roman: "Video ki jaanch nahi ho saki", ur: "ویڈیو کی جانچ نہیں ہو سکی" },
  failedBody: {
    en: "There may be no internet, or many people are checking now. Count it yourself from the video, or try again.",
    roman: "Shayad internet nahi, ya is waqt bohat log jaanch kar rahe hain. Video se khud ginein, ya dobara koshish karein.",
    ur: "شاید انٹرنیٹ نہیں، یا اس وقت بہت لوگ جانچ کر رہے ہیں۔ ویڈیو سے خود گنیں، یا دوبارہ کوشش کریں۔",
  },
  filmAgain: { en: "Film again", roman: "Dobara video banayein", ur: "دوبارہ ویڈیو بنائیں" },
  countMyself: { en: "Count it myself", roman: "Khud ginein", ur: "خود گنیں" },

  // ---- the result
  rTodayHeart: { en: "Take {name} to the heart doctor today", roman: "Aaj hi {name} ko dil ke doctor ke paas le jayein", ur: "آج ہی {name} کو دل کے ڈاکٹر کے پاس لے جائیں" },
  rTodayHeartBody: {
    en: "If you can't reach the heart doctor, see any children's doctor or go to a hospital today.",
    roman: "Dil ke doctor na milein to aaj hi bachon ke kisi bhi doctor ko dikhayein ya hospital jayein.",
    ur: "دل کے ڈاکٹر نہ ملیں تو آج ہی بچوں کے کسی بھی ڈاکٹر کو دکھائیں یا ہسپتال جائیں۔",
  },
  rToday: { en: "Take {name} to a children's doctor today", roman: "Aaj hi {name} ko bachon ke doctor ke paas le jayein", ur: "آج ہی {name} کو بچوں کے ڈاکٹر کے پاس لے جائیں" },
  rTodayBody: {
    en: "Ask the doctor to listen to the heart, and whether a heart scan (echo) is needed.",
    roman: "Doctor se kahein ke dil ki dharkan sunein, aur poochein ke kya dil ke scan (echo) ki zaroorat hai.",
    ur: "ڈاکٹر سے کہیں کہ دل کی دھڑکن سنیں، اور پوچھیں کہ کیا دل کے اسکین (ایکو) کی ضرورت ہے۔",
  },
  rIfWorse: {
    en: "Go to the hospital now (1122) if the chest pulls in with each breath, the lips look blue or grey, or {name} won't feed or is hard to wake.",
    roman: "Agar har saans ke saath seena andar jaye, hont neelay ya surmai lagein, doodh ya khana band ho jaye, ya {name} ko jagana mushkil ho, to abhi hospital jayein (1122).",
    ur: "اگر ہر سانس کے ساتھ سینہ اندر جائے، ہونٹ نیلے یا سرمئی لگیں، دودھ یا کھانا بند ہو جائے، یا {name} کو جگانا مشکل ہو، تو ابھی ہسپتال جائیں (1122)۔",
  },
  rSoon: { en: "See a doctor in the next day or two", roman: "Aik do din mein doctor ko dikhayein", ur: "ایک دو دن میں ڈاکٹر کو دکھائیں" },
  rSoonBody: { en: "If anything gets worse, go today.", roman: "Kuch bhi bigre to aaj hi jayein.", ur: "کچھ بھی بگڑے تو آج ہی جائیں۔" },
  rCount: { en: "Count once more, now", roman: "Abhi aik baar aur ginein", ur: "ابھی ایک بار اور گنیں" },
  rCountFast: {
    en: "The video counted {bpm} breaths a minute, which is fast for this age. It sometimes counts double, so your own count decides.",
    roman: "Video ne {bpm} saans fi minute gine, jo is umar ke liye tez hai. Video kabhi kabhi dugna gin leti hai, is liye aap ki ginti faisla karegi.",
    ur: "ویڈیو نے {bpm} سانس فی منٹ گنے، جو اس عمر کے لیے تیز ہے۔ ویڈیو کبھی کبھی دگنا گن لیتی ہے، اس لیے آپ کی گنتی فیصلہ کرے گی۔",
  },
  rCountHigh: {
    en: "The video counted {bpm} breaths a minute, much more than the usual {usual}. It sometimes counts double, so your own count decides.",
    roman: "Video ne {bpm} saans fi minute gine, jo maamool ke {usual} se bohat zyada hai. Video kabhi kabhi dugna gin leti hai, is liye aap ki ginti faisla karegi.",
    ur: "ویڈیو نے {bpm} سانس فی منٹ گنے، جو معمول کے {usual} سے بہت زیادہ ہے۔ ویڈیو کبھی کبھی دگنا گن لیتی ہے، اس لیے آپ کی گنتی فیصلہ کرے گی۔",
  },
  rCantCount: { en: "Can't count? See a doctor today.", roman: "Ginti nahi ho sakti? Aaj hi doctor ko dikhayein.", ur: "گنتی نہیں ہو سکتی؟ آج ہی ڈاکٹر کو دکھائیں۔" },
  rCantCountYoung: { en: "Can't count? Go to the hospital now.", roman: "Ginti nahi ho sakti? Abhi hospital jayein.", ur: "گنتی نہیں ہو سکتی؟ ابھی ہسپتال جائیں۔" },
  rFilm: { en: "Film again in about half an hour", roman: "Taqreeban aadhe ghante baad dobara video banayein", ur: "تقریباً آدھے گھنٹے بعد دوبارہ ویڈیو بنائیں" },
  rFilmBody: {
    en: "{bpm} breaths a minute is faster than usual (about {usual}). One count can be off, so film once more in sleep.",
    roman: "{bpm} saans fi minute maamool (taqreeban {usual}) se tez hai. Aik ginti ghalat ho sakti hai, is liye neend mein aik baar aur video banayein.",
    ur: "{bpm} سانس فی منٹ معمول (تقریباً {usual}) سے تیز ہے۔ ایک گنتی غلط ہو سکتی ہے، اس لیے نیند میں ایک بار اور ویڈیو بنائیں۔",
  },
  rFilmCant: { en: "Can't film again today? Let a doctor check the breathing.", roman: "Aaj dobara video nahi ban sakti? Doctor se saans check karwayein.", ur: "آج دوبارہ ویڈیو نہیں بن سکتی؟ ڈاکٹر سے سانس چیک کروائیں۔" },
  rLearning: { en: "Saved: film {n} of {of}", roman: "Save ho gaya: {of} mein se {n} video", ur: "محفوظ ہو گیا: {of} میں سے {n} ویڈیو" },
  rLearningBody: {
    en: "After {of} films in sleep, Bloom 21 knows what is usual for {name}.",
    roman: "Neend ki {of} videos ke baad Bloom 21 ko {name} ka maamool maloom hoga.",
    ur: "نیند کی {of} ویڈیوز کے بعد بلوم 21 کو {name} کا معمول معلوم ہو گا۔",
  },
  notSaved: {
    en: "This result couldn't be saved. Show this screen to the doctor.",
    roman: "Yeh nateeja save nahi ho saka. Yeh screen doctor ko dikhayein.",
    ur: "یہ نتیجہ محفوظ نہیں ہو سکا۔ یہ اسکرین ڈاکٹر کو دکھائیں۔",
  },
  findHeart: { en: "Find a heart doctor", roman: "Dil ka doctor talash karein", ur: "دل کا ڈاکٹر تلاش کریں" },
  findChild: { en: "Find a children's doctor", roman: "Bachon ka doctor talash karein", ur: "بچوں کا ڈاکٹر تلاش کریں" },
  whyTitle: { en: "Why", roman: "Wajah", ur: "وجہ" },

  // Why: one line for each reason (reasonMsg below)
  whyTwoSigns: { en: "Tiring and sweating together", roman: "Thakan aur paseena aik saath", ur: "تھکن اور پسینہ ایک ساتھ" },
  whyFeverYoung: { en: "Fever under 3 months of age", roman: "3 mahine se kam umar mein bukhar", ur: "3 ماہ سے کم عمر میں بخار" },
  whyFeverHeart: { en: "Fever, with a heart condition", roman: "Bukhar, aur dil ki bimari bhi hai", ur: "بخار، اور دل کی بیماری بھی ہے" },
  whyFast: { en: "Fast for this age: {bpm} breaths a minute ({limit} or more is fast)", roman: "Is umar ke liye tez: {bpm} saans fi minute ({limit} ya zyada tez hai)", ur: "اس عمر کے لیے تیز: {bpm} سانس فی منٹ ({limit} یا زیادہ تیز ہے)" },
  whyFaster: { en: "Faster than usual: {bpm} breaths a minute in sleep, usual about {usual}", roman: "Maamool se tez: neend mein {bpm} saans fi minute, maamool taqreeban {usual}", ur: "معمول سے تیز: نیند میں {bpm} سانس فی منٹ، معمول تقریباً {usual}" },
  whySlower: { en: "Slower than usual: {bpm} breaths a minute in sleep, usual about {usual}", roman: "Maamool se aahista: neend mein {bpm} saans fi minute, maamool taqreeban {usual}", ur: "معمول سے آہستہ: نیند میں {bpm} سانس فی منٹ، معمول تقریباً {usual}" },
  whyFlat: { en: "No weight gained in {days} days", roman: "{days} din mein wazan nahi barha", ur: "{days} دن میں وزن نہیں بڑھا" },
  whyLoss: { en: "Weight went down, from {from} to {to} kg", roman: "Wazan kam hua, {from} se {to} kilo", ur: "وزن کم ہوا، {from} سے {to} کلو" },

  // Notes: said with the result, but not a concern by themselves
  nBitFaster: { en: "A little faster than usual (about {usual}). Film again in {days} days.", roman: "Maamool (taqreeban {usual}) se thora tez. {days} din baad dobara video banayein.", ur: "معمول (تقریباً {usual}) سے تھوڑا تیز۔ {days} دن بعد دوبارہ ویڈیو بنائیں۔" },
  nSlowerOnce: {
    en: "Slower than usual (about {usual}). Film again tomorrow. If {name} is hard to wake or won't feed, go to the hospital now.",
    roman: "Maamool (taqreeban {usual}) se aahista. Kal dobara video banayein. Agar {name} ko jagana mushkil ho ya doodh band ho jaye, to abhi hospital jayein.",
    ur: "معمول (تقریباً {usual}) سے آہستہ۔ کل دوبارہ ویڈیو بنائیں۔ اگر {name} کو جگانا مشکل ہو یا دودھ بند ہو جائے، تو ابھی ہسپتال جائیں۔",
  },
  nAwake: { en: "Awake this time, so it isn't compared with the usual. Next time, film in sleep.", roman: "Is dafa jaagte hue, is liye maamool se nahi milaya gaya. Agli baar neend mein video banayein.", ur: "اس دفعہ جاگتے ہوئے، اس لیے معمول سے نہیں ملایا گیا۔ اگلی بار نیند میں ویڈیو بنائیں۔" },
  nFever: {
    en: "A fever makes breathing faster. See a doctor today if {name} isn't drinking well or seems unwell, or is under 6 months with 39°C (102°F) or more.",
    roman: "Bukhar se saans tez ho jati hai. Doodh ya paani kam ho, tabiyat kharab lage, ya 6 mahine se kam umar mein 39°C (102°F) ya zyada ho, to aaj hi {name} ko doctor ke paas le jayein.",
    ur: `بخار سے سانس تیز ہو جاتی ہے۔ دودھ یا پانی کم ہو، طبیعت خراب لگے، یا 6 ماہ سے کم عمر میں ${LTR("39°C (102°F)")} یا زیادہ ہو، تو آج ہی {name} کو ڈاکٹر کے پاس لے جائیں۔`,
  },
  nCold: { en: "A cold makes breathing faster. Film again when it has passed.", roman: "Nazle se saans tez ho jati hai. Nazla theek hone par dobara video banayein.", ur: "نزلے سے سانس تیز ہو جاتی ہے۔ نزلہ ٹھیک ہونے پر دوبارہ ویڈیو بنائیں۔" },
  nSecondLower: { en: "Lower than the last count. Film again in a few days.", roman: "Pichhli ginti se kam. Chand din baad dobara video banayein.", ur: "پچھلی گنتی سے کم۔ چند دن بعد دوبارہ ویڈیو بنائیں۔" },

  count: { en: "This count", roman: "Is baar ki ginti", ur: "اس بار کی گنتی" },
  lastCount: { en: "Last count", roman: "Aakhri ginti", ur: "آخری گنتی" },
  usualFor: { en: "Usual for {name}", roman: "{name} ka maamool", ur: "{name} کا معمول" },
  usualIs: { en: "about {n} / minute", roman: "taqreeban {n} / minute", ur: "تقریباً {n} / منٹ" },
  usualLearning: { en: "still learning ({n} of {of})", roman: "abhi seekh raha hai ({of} mein se {n})", ur: "ابھی سیکھ رہا ہے ({of} میں سے {n})" },
  nextFilm: { en: "Next film: {date}", roman: "Agli video: {date}", ur: "اگلی ویڈیو: {date}" },
  nextDue: { en: "Time for the next film", roman: "Agli video ka waqt ho gaya hai", ur: "اگلی ویڈیو کا وقت ہو گیا ہے" },
  backTo: { en: "Back to the heart watch", roman: "Dil ki nigrani par wapas", ur: "دل کی نگرانی پر واپس" },
  askToday: {
    en: "The heart watch says a doctor should see my child today. What should I do until then, and what should I tell the doctor?",
    roman: "Dil ki nigrani ke mutabiq aaj hi doctor ko dikhana chahiye. Tab tak kya karoon, aur doctor ko kya bataoon?",
    ur: "دل کی نگرانی کے مطابق آج ہی ڈاکٹر کو دکھانا چاہیے۔ تب تک کیا کروں، اور ڈاکٹر کو کیا بتاؤں؟",
  },
  askSoon: {
    en: "The heart watch says a doctor should see my child in the next day or two. What should I do until then, and what should I tell the doctor?",
    roman: "Dil ki nigrani ke mutabiq aik do din mein doctor ko dikhana chahiye. Tab tak kya karoon, aur doctor ko kya bataoon?",
    ur: "دل کی نگرانی کے مطابق ایک دو دن میں ڈاکٹر کو دکھانا چاہیے۔ تب تک کیا کروں، اور ڈاکٹر کو کیا بتاؤں؟",
  },

  // ---- Sage: fixed lines she can't change or leave out (lib/agent/assistant.ts), and the link under her answer
  sageToday: {
    en: "On {date} the heart watch said {name} needs a doctor the same day. If no doctor has looked since, go today. If the chest pulls in with each breath, or the lips look blue or grey, go to the hospital now (1122).",
    roman: "{date} ko dil ki nigrani ne kaha tha ke {name} ko usi din doctor ki zaroorat hai. Agar ab tak kisi doctor ne nahi dekha to aaj hi jayein. Har saans ke saath seena andar jaye, ya hont neelay ya surmai lagein, to abhi hospital jayein (1122).",
    ur: "{date} کو دل کی نگرانی نے کہا تھا کہ {name} کو اسی دن ڈاکٹر کی ضرورت ہے۔ اگر اب تک کسی ڈاکٹر نے نہیں دیکھا تو آج ہی جائیں۔ ہر سانس کے ساتھ سینہ اندر جائے، یا ہونٹ نیلے یا سرمئی لگیں، تو ابھی ہسپتال جائیں (1122)۔",
  },
  sageNow: {
    en: "On {date} the heart watch said: go to the hospital at once. If no doctor has seen {name} since, go now (1122).",
    roman: "{date} ko dil ki nigrani ne foran hospital jane ko kaha tha. Agar us ke baad kisi doctor ne {name} ko nahi dekha to abhi jayein (1122).",
    ur: "{date} کو دل کی نگرانی نے فوراً ہسپتال جانے کو کہا تھا۔ اگر اس کے بعد کسی ڈاکٹر نے {name} کو نہیں دیکھا تو ابھی جائیں (1122)۔",
  },
  sageLink: { en: "Open the heart watch for {name}", roman: "{name} ki dil ki nigrani kholein", ur: "{name} کی دل کی نگرانی کھولیں" },

  // ---- the panel on the child's Breathing tab
  chartTitle: { en: "Breaths a minute in sleep", roman: "Neend mein saans fi minute", ur: "نیند میں سانس فی منٹ" },
  chartLimit: { en: "Fast for this age: {n}", roman: "Is umar mein tez: {n}", ur: "اس عمر میں تیز: {n}" },
  chartUsual: { en: "Usual: {n}", roman: "Maamool: {n}", ur: "معمول: {n}" },
  chartStood: { en: "Stood out", roman: "Maamool se hat kar", ur: "معمول سے ہٹ کر" },
  chartLabel: { en: "{n} counts in sleep, the latest {bpm} a minute", roman: "Neend ki {n} gintiyan, aakhri {bpm} fi minute", ur: "نیند کی {n} گنتیاں، آخری {bpm} فی منٹ" },
  seen: { en: "A doctor has seen {name}", roman: "Doctor ne {name} ko dekh liya hai", ur: "ڈاکٹر نے {name} کو دیکھ لیا ہے" },
  seenAsk: {
    en: "This closes the concern. If it was about breathing, Bloom 21 learns the usual again from the next {n} films.",
    roman: "Is se yeh fikar band ho jayegi. Agar saans ke baare mein thi, to Bloom 21 agli {n} videos se maamool dobara seekhega.",
    ur: "اس سے یہ فکر بند ہو جائے گی۔ اگر سانس کے بارے میں تھی، تو بلوم 21 اگلی {n} ویڈیوز سے معمول دوبارہ سیکھے گا۔",
  },
  seenYes: { en: "Yes, close it", roman: "Ji, band karein", ur: "جی، بند کریں" },
  history: { en: "Checks so far", roman: "Ab tak ki jaanch", ur: "اب تک کی جانچ" },
  showAll: { en: "Show all {n}", roman: "Tamam {n} dekhein", ur: "تمام {n} دیکھیں" },
  awakeTag: { en: "awake", roman: "jaagte hue", ur: "جاگتے ہوئے" },
  yourCount: { en: "your count", roman: "aap ki ginti", ur: "آپ کی گنتی" },
  kg: { en: "{kg} kg", roman: "{kg} kilo", ur: "{kg} کلو" },
  feverTag: { en: "fever", roman: "bukhar", ur: "بخار" },
  removeAsk: { en: "Remove this check?", roman: "Yeh jaanch mitayein?", ur: "یہ جانچ مٹائیں؟" },
  levelEmergency: { en: "Emergency", roman: "Emergency", ur: "ایمرجنسی" },
  levelToday: { en: "Doctor today", roman: "Aaj hi doctor", ur: "آج ہی ڈاکٹر" },
  levelSoon: { en: "Doctor soon", roman: "Jald doctor", ur: "جلد ڈاکٹر" },
  levelRecheck: { en: "Check again", roman: "Dobara jaanch", ur: "دوبارہ جانچ" },
  levelLearning: { en: "Learning", roman: "Seekh raha hai", ur: "سیکھ رہا ہے" },
  levelNone: { en: "Saved", roman: "Save", ur: "محفوظ" },

  // ---- the page for the doctor (itself in English)
  doctorPage: { en: "Page for the heart doctor", roman: "Dil ke doctor ke liye safha", ur: "دل کے ڈاکٹر کے لیے صفحہ" },
  doctorIntro: {
    en: "Show this page to the doctor, or print it or save it as a PDF.",
    roman: "Yeh safha doctor ko dikhayein, ya print karein ya PDF save karein. Safha doctor ke liye English mein hai.",
    ur: "یہ صفحہ ڈاکٹر کو دکھائیں، یا پرنٹ کریں یا پی ڈی ایف محفوظ کریں۔ صفحہ ڈاکٹر کے لیے انگریزی میں ہے۔",
  },
  doctorPrint: { en: "Print or save as PDF", roman: "Print karein ya PDF save karein", ur: "پرنٹ کریں یا پی ڈی ایف محفوظ کریں" },
  doctorAsk: { en: "You could ask", roman: "Aap yeh pooch sakte hain", ur: "آپ یہ پوچھ سکتے ہیں" },
  qRate: { en: "At what breathing rate in sleep should we come back at once?", roman: "Neend mein fi minute kitni saanson par hum foran wapas aayein?", ur: "نیند میں فی منٹ کتنی سانسوں پر ہم فوراً واپس آئیں؟" },
  qEcho: { en: "Is a heart scan (echo) needed, and when?", roman: "Kya dil ke scan (echo) ki zaroorat hai, aur kab?", ur: "کیا دل کے اسکین (ایکو) کی ضرورت ہے، اور کب؟" },
  qChange: { en: "Should anything change in feeds or medicines?", roman: "Kya doodh, khane ya dawaon mein kuch badalna hai?", ur: "کیا دودھ، کھانے یا دواؤں میں کچھ بدلنا ہے؟" },
  // the parts of the shared text (the text itself is in English)
  incConcern: { en: "The concern", roman: "Fikar ki baat", ur: "فکر کی بات" },
  incNumbers: { en: "Breathing and weight", roman: "Saans aur wazan", ur: "سانس اور وزن" },
  incTicked: { en: "What you noticed", roman: "Jo aap ne dekha", ur: "جو آپ نے دیکھا" },
  incCounts: { en: "Latest counts", roman: "Haaliya gintiyan", ur: "حالیہ گنتیاں" },
  incQuestions: { en: "Questions", roman: "Sawal", ur: "سوال" },
  incNote: { en: "How it works", roman: "Yeh kaise kaam karta hai", ur: "یہ کیسے کام کرتا ہے" },
  doctorFooter: { en: "From the heart watch in Bloom 21. Not a diagnosis.", roman: "Bloom 21 ki dil ki nigrani se. Yeh tashkhees nahi.", ur: "بلوم 21 کی دل کی نگرانی سے۔ یہ تشخیص نہیں۔" },
} satisfies Record<string, Msg>;

const both = (baby: Msg, older: Msg) => (ageMonths: number) => (ageMonths < 12 ? baby : older);
const SIGN: Record<HeartSignId, (ageMonths: number) => Msg> = {
  tires: both(heart.tires, heart.tiresOlder), sweats: both(heart.sweats, heart.sweatsOlder), less_milk: both(heart.lessMilk, heart.lessMilkOlder),
  pale: () => heart.pale, sleepy: () => heart.sleepy, cold: () => heart.cold, worried: () => heart.worried,
};
/** What the parent ticks: feeding words for a baby, eating and playing from the first birthday. */
export const signLabel = (id: HeartSignId, ageMonths: number): Msg => SIGN[id](ageMonths);

export function dangerLabel(id: HeartDangerId): Msg {
  if (id === "pale_cold") return heart.dangerPaleCold;
  if (id === "puffy") return heart.dangerPuffy;
  if (id === "floppy") return heart.dangerFloppy;
  const d = DANGER_SIGNS.find((x) => x.id === id)!;
  return { en: d.en, roman: d.roman, ur: d.ur };
}

export const HEART_LEVEL: Record<HeartLevel, Msg> = {
  emergency: heart.levelEmergency, today: heart.levelToday, soon: heart.levelSoon, recheck: heart.levelRecheck, learning: heart.levelLearning, none: heart.levelNone,
};

/** One reason in words, for the result, the panel, Sage and the doctor's page. */
export function reasonMsg(r: HeartReason, ageMonths: number): Msg {
  switch (r.code) {
    case "danger": return dangerLabel(r.id);
    case "sign": return signLabel(r.id, ageMonths);
    case "fever_young": return heart.whyFeverYoung;
    case "fever_heart": return heart.whyFeverHeart;
    case "two_signs": return heart.whyTwoSigns;
    case "fast": case "fast_once": return fmt(heart.whyFast, { bpm: r.bpm, limit: r.limit });
    case "faster": case "faster_once": case "bit_faster": return fmt(heart.whyFaster, { bpm: r.bpm, usual: Math.round(r.usual) });
    case "slower": case "slower_once": return fmt(heart.whySlower, { bpm: r.bpm, usual: Math.round(r.usual) });
    case "weight_flat": return fmt(heart.whyFlat, { days: r.days });
    case "weight_loss": return fmt(heart.whyLoss, { from: r.from, to: r.to });
  }
}
