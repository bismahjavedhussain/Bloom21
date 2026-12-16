/**
 * /privacy (the privacy policy Google Play links to), /delete-account and Settings → Delete account.
 * Keep every sentence true to the code: what is stored (prisma/schema.prisma), what is never stored (photos,
 * breathing videos, voice-typing audio), which outside services receive what (lib/llm, app/api/tts, lib/stt.ts)
 * and what deleting removes (lib/account.ts). Change the date in `updated` when the content changes.
 * English is the authoritative version; Urdu and Roman Urdu await a native speaker's review.
 */
export const legal = {
  // ---------- privacy policy ----------
  privacyTitle: { en: "Privacy policy", roman: "Privacy policy", ur: "رازداری کی پالیسی" },
  updated: { en: "Last updated: 16 December 2026", roman: "Aakhri tabdeeli: 16 December 2026", ur: "آخری تبدیلی: 16 دسمبر 2026" },
  intro: {
    en: "Bloom 21 supports families of children with Down syndrome in Pakistan. This page explains what information the app keeps, why, who else sees it, and how to delete it.",
    roman: "Bloom 21 Pakistan mein Down syndrome wale bachon ke khandanon ki madad karta hai. Is safhe par likha hai ke app kaun si maloomat rakhti hai, kyun, aur kaun dekhta hai, aur aap use kaise mita sakte hain.",
    ur: "بلوم 21 پاکستان میں ڈاؤن سنڈروم والے بچوں کے خاندانوں کی مدد کرتا ہے۔ اس صفحے پر لکھا ہے کہ ایپ کون سی معلومات رکھتی ہے، کیوں، اور کون دیکھتا ہے، اور آپ اسے کیسے مٹا سکتے ہیں۔",
  },
  demoNote: {
    // Demo deployments (SHOW_DEV_OTP): the shared demo accounts open without a PIN, said plainly.
    en: "This is a test version: the demo accounts are shared by everyone, so never type real family details into them. Your own account is protected by your PIN, so keep it private.",
    roman: "Yeh test version hai: demo accounts sab ke liye mushtarka hain, is liye un mein kabhi asal khandani maloomat na likhein. Aap ka apna account aap ke PIN se mehfooz hai, is liye isay kisi ko na batayein.",
    ur: "یہ ٹیسٹ ورژن ہے: ڈیمو اکاؤنٹس سب کے لیے مشترکہ ہیں، اس لیے ان میں کبھی اصل خاندانی معلومات نہ لکھیں۔ آپ کا اپنا اکاؤنٹ آپ کے پن سے محفوظ ہے، اس لیے اسے کسی کو نہ بتائیں۔",
  },

  collectH: { en: "What the app keeps", roman: "App kya rakhti hai", ur: "ایپ کیا رکھتی ہے" },
  collectAccount: {
    en: "Your account: mobile number, name, how you are related to the child, city, the languages you chose, and your PIN (only in a scrambled form that can't be read back). If you add a recovery email, we keep it only to send you a link when you forget your PIN. We also keep a short record of account changes (for example when the PIN was changed), which you can see in Settings.",
    roman: "Aap ka account: mobile number, naam, bachay se aap ka rishta, shehar, aap ki chuni hui zabanein, aur aap ka PIN (sirf aisi badli hui shakal mein jo wapas parhi na ja sake). Agar aap recovery email shamil karein to hum use sirf is liye rakhte hain ke PIN bhoolne par aap ko link bhej sakein. Hum account ki tabdeeliyon ka mukhtasar record bhi rakhte hain (maslan PIN kab badla gaya), jo aap Settings mein dekh sakte hain.",
    ur: "آپ کا اکاؤنٹ: موبائل نمبر، نام، بچے سے آپ کا رشتہ، شہر، آپ کی چنی ہوئی زبانیں، اور آپ کا پن (صرف ایسی بدلی ہوئی شکل میں جو واپس پڑھی نہ جا سکے)۔ اگر آپ ریکوری ای میل شامل کریں تو ہم اسے صرف اس لیے رکھتے ہیں کہ پن بھولنے پر آپ کو لنک بھیج سکیں۔ ہم اکاؤنٹ کی تبدیلیوں کا مختصر ریکارڈ بھی رکھتے ہیں (مثلاً پن کب بدلا گیا)، جو آپ ترتیبات میں دیکھ سکتے ہیں۔",
  },
  collectPayments: {
    en: "Membership payments: how you paid, the amount, the receipt or transaction number you typed, and whether the Bloom 21 team confirmed it. Card numbers never reach Bloom 21: card payments happen on our payment partner's own page.",
    roman: "Membership ki adaigiyan: aap ne kaise ada kiya, raqam, aap ka likha hua raseed ya transaction number, aur kya Bloom 21 team ne us ki tasdeeq ki. Card number kabhi Bloom 21 tak nahi pohanchte: card ki adaigi hamare payment partner ke apne safhe par hoti hai.",
    ur: "رکنیت کی ادائیگیاں: آپ نے کیسے ادا کیا، رقم، آپ کا لکھا ہوا رسید یا ٹرانزیکشن نمبر، اور کیا بلوم 21 ٹیم نے اس کی تصدیق کی۔ کارڈ نمبر کبھی بلوم 21 تک نہیں پہنچتے: کارڈ کی ادائیگی ہمارے پیمنٹ پارٹنر کے اپنے صفحے پر ہوتی ہے۔",
  },
  collectChild: {
    en: "Your child's record, if you register one: date of birth, sex, city, district and province, birth hospital, diagnosis and known health conditions, the mother's and guardian's names and the guardian's mobile number. Also the checkup plan and which checkups are done.",
    roman: "Aap ke bachay ka record, agar aap register karein: tareekh-e-paidaish, jins, shehar, zila aur soobah, paidaish ka hospital, tashkhees aur maloom sehat ke masail, maa aur sarparast ke naam aur sarparast ka mobile number. Saath checkup plan aur kaun se checkup ho chuke hain.",
    ur: "آپ کے بچے کا ریکارڈ، اگر آپ رجسٹر کریں: تاریخِ پیدائش، جنس، شہر، ضلع اور صوبہ، پیدائش کا ہسپتال، تشخیص اور معلوم صحت کے مسائل، ماں اور سرپرست کے نام اور سرپرست کا موبائل نمبر۔ ساتھ چیک اپ پلان اور کون سے چیک اپ ہو چکے ہیں۔",
  },
  collectChats: {
    en: "Your questions to Sage and Sage's answers, so you can return to them. Only you can see your chats in the app: not the Bloom 21 team, health workers or partner organisations. A photo you attach is looked at to answer and is not saved. If you report an answer, a copy of it, your question and your note go to Bloom 21's registry admins to check.",
    roman: "Sage se aap ke sawal aur Sage ke jawab, taake aap dobara dekh sakein. App mein aap ki chats sirf aap dekh sakte hain: Bloom 21 ki team, health workers ya partner idaray nahi. Jo tasveer aap lagayein woh jawab ke liye dekhi jaati hai aur mehfooz nahi hoti. Agar aap kisi jawab ki shikayat karein to us ki copy, aap ka sawal aur note Bloom 21 ke registry admins ke paas jaanch ke liye jaate hain.",
    ur: "سیج سے آپ کے سوال اور سیج کے جواب، تاکہ آپ دوبارہ دیکھ سکیں۔ ایپ میں آپ کی چیٹس صرف آپ دیکھ سکتے ہیں: بلوم 21 کی ٹیم، ہیلتھ ورکرز یا شراکت دار ادارے نہیں۔ جو تصویر آپ لگائیں وہ جواب کے لیے دیکھی جاتی ہے اور محفوظ نہیں ہوتی۔ اگر آپ کسی جواب کی شکایت کریں تو اس کی نقل، آپ کا سوال اور نوٹ بلوم 21 کے رجسٹری ایڈمنز کے پاس جانچ کے لیے جاتے ہیں۔",
  },
  collectBreathing: {
    en: "Breathing checks: your count, the result and the app's estimate. The video is analysed on our server and deleted straight away.",
    roman: "Saans ki jaanch: aap ki ginti, nateeja aur app ka andaza. Video hamare server par dekhi jaati hai aur foran mita di jaati hai.",
    ur: "سانس کی جانچ: آپ کی گنتی، نتیجہ اور ایپ کا اندازہ۔ ویڈیو ہمارے سرور پر دیکھی جاتی ہے اور فوراً مٹا دی جاتی ہے۔",
  },
  collectReports: {
    en: "Test reports, only if you choose to save them after agreeing: the file and the values you checked. Only the child's parents can see them in the app (not the Bloom 21 team, health workers or partner organisations), and you can delete each one.",
    roman: "Test reports, sirf agar aap raza-mandi de kar unhein mehfooz karein: file aur woh values jo aap ne check ki. App mein inhein sirf bachay ke walidain dekh sakte hain (Bloom 21 ki team, health workers ya partner idaray nahi), aur aap har ek ko mita sakte hain.",
    ur: "ٹیسٹ رپورٹس، صرف اگر آپ رضامندی دے کر انہیں محفوظ کریں: فائل اور وہ ویلیوز جو آپ نے چیک کیں۔ ایپ میں انہیں صرف بچے کے والدین دیکھ سکتے ہیں (بلوم 21 کی ٹیم، ہیلتھ ورکرز یا شراکت دار ادارے نہیں)، اور آپ ہر ایک کو مٹا سکتے ہیں۔",
  },
  collectCommunity: {
    en: "Community posts and voice notes, which other members see. Phone and CNIC numbers in posts are hidden automatically. If you block a member, the app remembers it so you don't see their messages.",
    roman: "Community ki posts aur voice notes, jo doosre members dekhte hain. Posts mein phone aur CNIC number khud-ba-khud chhupa diye jaate hain. Agar aap kisi member ko block karein to app yaad rakhti hai taake aap ko un ke paigham nazar na aayein.",
    ur: "کمیونٹی کی پوسٹس اور وائس نوٹس، جو دوسرے ممبرز دیکھتے ہیں۔ پوسٹس میں فون اور شناختی کارڈ نمبر خود بخود چھپا دیے جاتے ہیں۔ اگر آپ کسی ممبر کو بلاک کریں تو ایپ یہ یاد رکھتی ہے تاکہ آپ کو ان کے پیغام نظر نہ آئیں۔",
  },
  collectOther: {
    en: "Appointments you save, and small settings stored on your phone (sign-in, languages, colours, text size). No advertising or tracking cookies.",
    roman: "Aap ki mehfooz ki hui appointments, aur aap ke phone par rakhi chhoti settings (sign-in, zabanein, rang, huroof ka size). Koi ishtehari ya tracking cookies nahi.",
    ur: "آپ کی محفوظ کی ہوئی اپوائنٹمنٹس، اور آپ کے فون پر رکھی چھوٹی سیٹنگز (سائن اِن، زبانیں، رنگ، حروف کا سائز)۔ کوئی اشتہاری یا ٹریکنگ کوکیز نہیں۔",
  },

  useH: { en: "Why", roman: "Kyun", ur: "کیوں" },
  useBody: {
    en: "To answer your questions, plan your child's checkups, suggest hospitals near your city and run the community. The Bloom 21 team (registry staff and health workers) can see registry records and callback requests, to call families who may need help, for example after an emergency answer. If you joined with a partner organisation's code (for example a hospital or an NGO), or its health workers registered your child, that partner's health workers can also see your child's registry record and your callback requests, to follow up with you. As with any online service, the people who run Bloom 21's servers could technically reach stored information; we don't look at your chats or reports unless you report an answer, ask us to fix a problem, or the law requires it. We never sell your information or show ads.",
    roman: "Aap ke sawalon ke jawab dene, bachay ke checkup plan karne, aap ke shehar ke qareeb hospital batane aur community chalane ke liye. Bloom 21 ki team (registry staff aur health workers) registry records aur callback ki darkhwastein dekh sakti hai, taake madad ki zaroorat wale khandanon ko call kar sake, maslan emergency jawab ke baad. Agar aap ne kisi partner idaray (maslan hospital ya NGO) ke code se account banaya, ya us ke health workers ne aap ke bachay ko register kiya, to us partner ke health workers bhi aap ke bachay ka registry record aur aap ki callback darkhwastein dekh sakte hain, taake aap se rabta rakh sakein. Har online service ki tarah, Bloom 21 ke server chalane wale log technically mehfooz maloomat tak pohanch sakte hain; hum aap ki chats ya reports nahi dekhte, siwaye is ke ke aap kisi jawab ki shikayat karein, hum se koi masla theek karwane ko kahein, ya qanoon is ka taqaza kare. Hum aap ki maloomat kabhi nahi bechte aur ishtehar nahi dikhate.",
    ur: "آپ کے سوالوں کے جواب دینے، بچے کے چیک اپ پلان کرنے، آپ کے شہر کے قریب ہسپتال بتانے اور کمیونٹی چلانے کے لیے۔ بلوم 21 کی ٹیم (رجسٹری اسٹاف اور ہیلتھ ورکرز) رجسٹری ریکارڈ اور کال بیک کی درخواستیں دیکھ سکتی ہے، تاکہ مدد کی ضرورت والے خاندانوں کو کال کر سکے، مثلاً ایمرجنسی جواب کے بعد۔ اگر آپ نے کسی شراکت دار ادارے (مثلاً ہسپتال یا این جی او) کے کوڈ سے اکاؤنٹ بنایا، یا اس کے ہیلتھ ورکرز نے آپ کے بچے کو رجسٹر کیا، تو اس ادارے کے ہیلتھ ورکرز بھی آپ کے بچے کا رجسٹری ریکارڈ اور آپ کی کال بیک کی درخواستیں دیکھ سکتے ہیں، تاکہ آپ سے رابطہ رکھ سکیں۔ ہر آن لائن سروس کی طرح، بلوم 21 کے سرور چلانے والے لوگ تکنیکی طور پر محفوظ معلومات تک پہنچ سکتے ہیں؛ ہم آپ کی چیٹس یا رپورٹس نہیں دیکھتے، سوائے اس کے کہ آپ کسی جواب کی شکایت کریں، ہم سے کوئی مسئلہ ٹھیک کروانے کو کہیں، یا قانون اس کا تقاضا کرے۔ ہم آپ کی معلومات کبھی نہیں بیچتے اور اشتہار نہیں دکھاتے۔",
  },

  sharedH: { en: "Services that process it for us", roman: "Woh services jo hamare liye kaam karti hain", ur: "وہ سروسز جو ہمارے لیے کام کرتی ہیں" },
  sharedAi: {
    en: "Google (Gemini AI): your questions with the recent chat, photos you attach, report files you upload, your voice when your browser can't type speech, and community posts (checked for safety, and translated when someone asks), so the AI can answer, read or check them.",
    roman: "Google (Gemini AI): aap ke sawal haaliya chat ke saath, aap ki lagayi tasveerein, aap ki upload ki hui report files, aap ki awaz jab aap ka browser bol kar likh na sake, aur community posts (hifazat ke liye jaanchi jaati hain, aur koi kahe to tarjuma hoti hain), taake AI jawab de, parh sake ya jaanch sake.",
    ur: "گوگل (Gemini AI): آپ کے سوال حالیہ چیٹ کے ساتھ، آپ کی لگائی تصویریں، آپ کی اپ لوڈ کی ہوئی رپورٹ فائلیں، آپ کی آواز جب آپ کا براؤزر بول کر لکھ نہ سکے، اور کمیونٹی پوسٹس (حفاظت کے لیے جانچی جاتی ہیں، اور کوئی کہے تو ترجمہ ہوتی ہیں)، تاکہ AI جواب دے، پڑھ سکے یا جانچ سکے۔",
  },
  // The sentence after sharedAi, by GEMINI_BILLING (app/(app)/privacy/page.tsx): keep it true to the key in use.
  sharedAiFree: {
    en: "During this test phase we use Gemini's free service, under which Google may use what is sent to improve its products.",
    roman: "Is test ke dauran hum Gemini ki muft service istemal karte hain, jis ke tehat Google bheji gayi cheezon ko apni products behtar karne ke liye istemal kar sakta hai.",
    ur: "اس ٹیسٹ کے دوران ہم Gemini کی مفت سروس استعمال کرتے ہیں، جس کے تحت گوگل بھیجی گئی چیزوں کو اپنی پروڈکٹس بہتر کرنے کے لیے استعمال کر سکتا ہے۔",
  },
  sharedAiPaid: {
    en: "We use Gemini's paid service: Google does not use what is sent to improve its products, and keeps it only for a limited time to detect misuse.",
    roman: "Hum Gemini ki paid service istemal karte hain: Google bheji gayi cheezon ko apni products behtar karne ke liye istemal nahi karta, aur unhein sirf kuch arse ke liye ghalat istemal pakarne ke liye rakhta hai.",
    ur: "ہم Gemini کی ادا شدہ سروس استعمال کرتے ہیں: گوگل بھیجی گئی چیزوں کو اپنی پروڈکٹس بہتر کرنے کے لیے استعمال نہیں کرتا، اور انہیں صرف کچھ عرصے کے لیے غلط استعمال پکڑنے کے لیے رکھتا ہے۔",
  },
  sharedVoice: {
    en: "Microsoft: the text of answers read aloud, when your phone has no Urdu voice of its own, to make the spoken voice. Your browser: when you type by voice, your speech goes to your browser's speech service (for Chrome, Google).",
    roman: "Microsoft: parh kar sunaye jaane wale jawabon ka text, jab aap ke phone mein apni Urdu awaz na ho, awaz banane ke liye. Aap ka browser: jab aap bol kar likhein, aap ki awaz browser ki speech service ko jaati hai (Chrome ke liye Google).",
    ur: "مائیکروسافٹ: پڑھ کر سنائے جانے والے جوابوں کا متن، جب آپ کے فون میں اپنی اردو آواز نہ ہو، آواز بنانے کے لیے۔ آپ کا براؤزر: جب آپ بول کر لکھیں، آپ کی آواز براؤزر کی اسپیچ سروس کو جاتی ہے (کروم کے لیے گوگل)۔",
  },
  sharedHosting: {
    en: "Hosting: the app and its database run on servers rented from Render and Neon, in Singapore.",
    roman: "Hosting: app aur us ka database Render aur Neon se kiraye par liye gaye servers par, Singapore mein, chalte hain.",
    ur: "ہوسٹنگ: ایپ اور اس کا ڈیٹابیس Render اور Neon سے کرائے پر لیے گئے سرورز پر، سنگاپور میں، چلتے ہیں۔",
  },
  // Shown only while email is set up on the server (lib/email.ts emailService): keep it true to the service in use.
  sharedEmail: {
    en: "Email: Resend sends the emails for your account (a link to confirm your recovery email, or to set a new PIN), so it receives your email address and those messages.",
    roman: "Email: Resend aap ke account ki emails bhejta hai (recovery email ki tasdeeq ka link, ya naya PIN banane ka link), is liye use aap ka email address aur yeh paigham milte hain.",
    ur: "ای میل: Resend آپ کے اکاؤنٹ کی ای میلز بھیجتا ہے (ریکوری ای میل کی تصدیق کا لنک، یا نیا پن بنانے کا لنک)، اس لیے اسے آپ کا ای میل ایڈریس اور یہ پیغامات ملتے ہیں۔",
  },
  sharedPayments: {
    en: "Payments: if you pay by card, our payment partner handles the card on its own page; a bank transfer goes through your bank or app. Each follows its own privacy policy.",
    roman: "Adaigiyan: agar aap card se ada karein to card hamara payment partner apne safhe par sambhalta hai; bank transfer aap ke bank ya app ke zariye hota hai. Har ek apni privacy policy ke mutabiq chalta hai.",
    ur: "ادائیگیاں: اگر آپ کارڈ سے ادا کریں تو کارڈ ہمارا پیمنٹ پارٹنر اپنے صفحے پر سنبھالتا ہے؛ بینک ٹرانسفر آپ کے بینک یا ایپ کے ذریعے ہوتا ہے۔ ہر ایک اپنی پرائیویسی پالیسی کے مطابق چلتا ہے۔",
  },

  deleteH: { en: "Keeping and deleting", roman: "Rakhna aur mitana", ur: "رکھنا اور مٹانا" },
  deleteBody: {
    en: "Your information is kept until you delete it. Settings → Delete account removes your account (with its recovery email and record of account changes), chats and the answers you reported, community posts and voice notes, the members you blocked, appointments, the reports and breathing checks you saved, your membership payment records, and callback requests for your number. A child you registered yourself is deleted with all their records. A child registered by a health worker stays in the national registry, and your account is removed from it.",
    roman: "Aap ki maloomat tab tak rehti hai jab tak aap use na mitayein. Settings → Account mitayein se aap ka account (recovery email aur account ki tabdeeliyon ke record samet), chats aur aap ki jawabon ki shikayatein, community posts aur voice notes, aap ke block kiye members, appointments, aap ki mehfooz reports aur saans ki jaanchein, membership ki adaigiyon ka record, aur aap ke number ki callback darkhwastein mit jaati hain. Jo bacha aap ne khud register kiya woh apne tamaam records ke saath mit jaata hai. Jo bacha kisi health worker ne register kiya woh qaumi registry mein rehta hai, aur aap ka account us se hata diya jaata hai.",
    ur: "آپ کی معلومات تب تک رہتی ہے جب تک آپ اسے نہ مٹائیں۔ ترتیبات ← اکاؤنٹ مٹائیں سے آپ کا اکاؤنٹ (ریکوری ای میل اور اکاؤنٹ کی تبدیلیوں کے ریکارڈ سمیت)، چیٹس اور جوابوں کی آپ کی شکایتیں، کمیونٹی پوسٹس اور وائس نوٹس، آپ کے بلاک کیے ممبر، اپوائنٹمنٹس، آپ کی محفوظ رپورٹس اور سانس کی جانچیں، رکنیت کی ادائیگیوں کا ریکارڈ، اور آپ کے نمبر کی کال بیک درخواستیں مٹ جاتی ہیں۔ جو بچہ آپ نے خود رجسٹر کیا وہ اپنے تمام ریکارڈز کے ساتھ مٹ جاتا ہے۔ جو بچہ کسی ہیلتھ ورکر نے رجسٹر کیا وہ قومی رجسٹری میں رہتا ہے، اور آپ کا اکاؤنٹ اس سے ہٹا دیا جاتا ہے۔",
  },
  deleteLinkLead: { en: "You can also start from this page:", roman: "Aap is safhe se bhi shuru kar sakte hain:", ur: "آپ اس صفحے سے بھی شروع کر سکتے ہیں:" },

  childrenH: { en: "Children", roman: "Bachay", ur: "بچے" },
  childrenBody: {
    en: "Bloom 21 is for parents, caregivers and health workers, not for children to use. It holds information about a child only as their parent or health worker enters it.",
    roman: "Bloom 21 walidain, dekhbhaal karne walon aur health workers ke liye hai, bachon ke istemal ke liye nahi. Is mein bachay ki maloomat sirf wohi hoti hai jo us ke walidain ya health worker likhein.",
    ur: "بلوم 21 والدین، دیکھ بھال کرنے والوں اور ہیلتھ ورکرز کے لیے ہے، بچوں کے استعمال کے لیے نہیں۔ اس میں بچے کی معلومات صرف وہی ہوتی ہے جو اس کے والدین یا ہیلتھ ورکر لکھیں۔",
  },
  securityH: { en: "Keeping it safe", roman: "Hifazat", ur: "حفاظت" },
  securityBody: {
    en: "The connection is encrypted (https), signing in needs your mobile number and your PIN (staff: a staff password), five wrong tries lock the account for 30 minutes, and each person sees only what their role allows. A link or code to set a new PIN works once and only for a short time, and a new PIN signs out every other phone. On a shared phone, sign out in Settings when you're done. No system is perfectly secure; tell us at once if you think something is wrong.",
    roman: "Connection encrypted hai (https), sign in ke liye aap ka mobile number aur PIN chahiye (staff: staff password), paanch ghalat koshishon par account 30 minute ke liye band ho jata hai, aur har shakhs sirf wohi dekhta hai jis ki us ke kirdar mein ijazat hai. Naya PIN banane ka link ya code sirf ek dafa aur thore waqt ke liye kaam karta hai, aur naya PIN har doosre phone ko sign out kar deta hai. Mushtarka phone par kaam khatam kar ke Settings mein sign out karein. Koi nizam mukammal mehfooz nahi hota; agar kuch ghalat lage to foran humein batayein.",
    ur: "کنکشن انکرپٹڈ ہے (https)، سائن اِن کے لیے آپ کا موبائل نمبر اور پن چاہیے (عملہ: اسٹاف پاس ورڈ)، پانچ غلط کوششوں پر اکاؤنٹ 30 منٹ کے لیے بند ہو جاتا ہے، اور ہر شخص صرف وہی دیکھتا ہے جس کی اس کے کردار میں اجازت ہے۔ نیا پن بنانے کا لنک یا کوڈ صرف ایک بار اور تھوڑے وقت کے لیے کام کرتا ہے، اور نیا پن ہر دوسرے فون کو سائن آؤٹ کر دیتا ہے۔ مشترکہ فون پر کام ختم کر کے ترتیبات میں سائن آؤٹ کریں۔ کوئی نظام مکمل محفوظ نہیں ہوتا؛ اگر کچھ غلط لگے تو فوراً ہمیں بتائیں۔",
  },
  changesH: { en: "Changes and contact", roman: "Tabdeeliyan aur raabta", ur: "تبدیلیاں اور رابطہ" },
  changesBody: {
    en: "If this policy changes, the date at the top changes. Questions or requests:",
    roman: "Agar yeh policy badle to oopar ki tareekh badal jaayegi. Sawalat ya darkhwastein:",
    ur: "اگر یہ پالیسی بدلے تو اوپر کی تاریخ بدل جائے گی۔ سوالات یا درخواستیں:",
  },
  contactFallback: {
    en: "the email address on Bloom 21's Google Play page.",
    roman: "Google Play par Bloom 21 ke safhe par diya gaya email.",
    ur: "گوگل پلے پر بلوم 21 کے صفحے پر دیا گیا ای میل۔",
  },
  englishRules: {
    en: "The English version of this policy is the one that applies.",
    roman: "Is policy ka English version hi laagu hota hai.",
    ur: "اس پالیسی کا انگریزی ورژن ہی لاگو ہوتا ہے۔",
  },
  back: { en: "Back", roman: "Wapas", ur: "واپس" },

  // ---------- delete account ----------
  deleteTitle: { en: "Delete account", roman: "Account mitayein", ur: "اکاؤنٹ مٹائیں" },
  deleteIntro: {
    en: "This deletes your Bloom 21 account and your information. It can't be undone.",
    roman: "Is se aap ka Bloom 21 account aur aap ki maloomat mit jaayegi. Yeh wapas nahi ho sakta.",
    ur: "اس سے آپ کا بلوم 21 اکاؤنٹ اور آپ کی معلومات مٹ جائے گی۔ یہ واپس نہیں ہو سکتا۔",
  },
  deleteGone: { en: "Deleted", roman: "Mit jaayega", ur: "مٹ جائے گا" },
  deleteGoneList: {
    en: "Your account (with its recovery email and record of account changes), Sage chats and the answers you reported, community posts and voice notes, the members you blocked, appointments, the reports and breathing checks you saved, your membership payment records, and children you registered yourself, with their records.",
    roman: "Aap ka account (recovery email aur account ki tabdeeliyon ke record samet), Sage chats aur aap ki jawabon ki shikayatein, community posts aur voice notes, aap ke block kiye members, appointments, aap ki mehfooz reports aur saans ki jaanchein, membership ki adaigiyon ka record, aur woh bachay jo aap ne khud register kiye, un ke records samet.",
    ur: "آپ کا اکاؤنٹ (ریکوری ای میل اور اکاؤنٹ کی تبدیلیوں کے ریکارڈ سمیت)، سیج چیٹس اور جوابوں کی آپ کی شکایتیں، کمیونٹی پوسٹس اور وائس نوٹس، آپ کے بلاک کیے ممبر، اپوائنٹمنٹس، آپ کی محفوظ رپورٹس اور سانس کی جانچیں، رکنیت کی ادائیگیوں کا ریکارڈ، اور وہ بچے جو آپ نے خود رجسٹر کیے، ان کے ریکارڈز سمیت۔",
  },
  deleteKept: { en: "Kept", roman: "Rahega", ur: "رہے گا" },
  deleteKeptList: {
    en: "A child registered by a health worker stays in the national registry; your account is removed from it.",
    roman: "Health worker ka register kiya hua bacha qaumi registry mein rehta hai; aap ka account us se hata diya jaata hai.",
    ur: "ہیلتھ ورکر کا رجسٹر کیا ہوا بچہ قومی رجسٹری میں رہتا ہے؛ آپ کا اکاؤنٹ اس سے ہٹا دیا جاتا ہے۔",
  },
  deleteConfirmLabel: {
    en: "I understand that this deletes my account and can't be undone.",
    roman: "Main samajhta/samajhti hoon ke is se mera account mit jaayega aur yeh wapas nahi ho sakta.",
    ur: "میں سمجھتا/سمجھتی ہوں کہ اس سے میرا اکاؤنٹ مٹ جائے گا اور یہ واپس نہیں ہو سکتا۔",
  },
  deleteButton: { en: "Delete my account", roman: "Mera account mitayein", ur: "میرا اکاؤنٹ مٹائیں" },
  deleteCancel: { en: "Keep my account", roman: "Account rehne dein", ur: "اکاؤنٹ رہنے دیں" },
  deleteDemo: {
    en: "This is a shared demo account, so it can't be deleted. Create your own account to try deleting.",
    roman: "Yeh mushtarka demo account hai, is liye mitaya nahi ja sakta. Mitane ki koshish ke liye apna account banayein.",
    ur: "یہ مشترکہ ڈیمو اکاؤنٹ ہے، اس لیے مٹایا نہیں جا سکتا۔ مٹانے کی کوشش کے لیے اپنا اکاؤنٹ بنائیں۔",
  },
  deleteFailed: {
    en: "The account couldn't be deleted. Check your connection and try again.",
    roman: "Account mitaya nahi ja saka. Internet check kar ke dobara koshish karein.",
    ur: "اکاؤنٹ مٹایا نہیں جا سکا۔ انٹرنیٹ چیک کر کے دوبارہ کوشش کریں۔",
  },
  deleteDone: {
    en: "Your account has been deleted.",
    roman: "Aap ka account mita diya gaya hai.",
    ur: "آپ کا اکاؤنٹ مٹا دیا گیا ہے۔",
  },
  deletePageIntro: {
    en: "To delete your Bloom 21 account and its information, sign in with your mobile number, then confirm below. In the app it's also in Settings → Delete account.",
    roman: "Apna Bloom 21 account aur us ki maloomat mitane ke liye apne mobile number se sign in karein, phir neeche tasdeeq karein. App mein yeh Settings → Account mitayein mein bhi hai.",
    ur: "اپنا بلوم 21 اکاؤنٹ اور اس کی معلومات مٹانے کے لیے اپنے موبائل نمبر سے سائن اِن کریں، پھر نیچے تصدیق کریں۔ ایپ میں یہ ترتیبات ← اکاؤنٹ مٹائیں میں بھی ہے۔",
  },
  signInToDelete: { en: "Sign in to continue", roman: "Aage barhne ke liye sign in karein", ur: "آگے بڑھنے کے لیے سائن اِن کریں" },
  privacyLink: { en: "Privacy policy", roman: "Privacy policy", ur: "رازداری کی پالیسی" },
  readPrivacy: { en: "Read the privacy policy", roman: "Privacy policy parhein", ur: "رازداری کی پالیسی پڑھیں" },
};
