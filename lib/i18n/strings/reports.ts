/** The report archive on each child's profile: upload, Sage reads, the parent checks, Sage remembers. */
import type { Msg } from "../index";

export const reports = {
  seg: { en: "Reports", roman: "Reports", ur: "رپورٹس" },
  add: { en: "Add a report", roman: "Report shamil karein", ur: "رپورٹ شامل کریں" },
  introTitle: { en: "Keep every report in one place", roman: "Har report aik jagah rakhein", ur: "ہر رپورٹ ایک جگہ رکھیں" },
  introBody: {
    en: "Take a photo of each test report, or upload the PDF the lab sent. Sage reads the results, you check them, and Sage keeps them in mind when you ask about {name}.",
    roman: "Har test report ki photo lein, ya lab ki bheji hui PDF upload karein. Sage nataij parhti hai, aap unhein check karte hain, aur jab aap {name} ke baare mein poochein to Sage unhein yaad rakhti hai.",
    ur: "ہر ٹیسٹ رپورٹ کی تصویر لیں، یا لیب کی بھیجی ہوئی پی ڈی ایف اپ لوڈ کریں۔ سیج نتائج پڑھتی ہے، آپ انہیں چیک کرتے ہیں، اور جب آپ {name} کے بارے میں پوچھیں تو سیج انہیں یاد رکھتی ہے۔",
  },
  privateNote: { en: "Private: only {name}'s parents can see these reports.", roman: "Raaz: yeh reports sirf {name} ke walidain dekh sakte hain.", ur: "نجی: یہ رپورٹس صرف {name} کے والدین دیکھ سکتے ہیں۔" },

  // What Sage keeps in mind
  keyTitle: { en: "What Sage keeps in mind", roman: "Sage kya yaad rakhti hai", ur: "سیج کیا یاد رکھتی ہے" },
  keyBody: {
    en: "Results the lab marked, or that are outside the range printed on the report. Sage does not judge results by itself.",
    roman: "Woh nataij jin par lab ne nishan lagaya, ya jo report par likhi hui had se bahar hain. Sage khud nataij ka faisla nahi karti.",
    ur: "وہ نتائج جن پر لیب نے نشان لگایا، یا جو رپورٹ پر لکھی ہوئی حد سے باہر ہیں۔ سیج خود نتائج کا فیصلہ نہیں کرتی۔",
  },
  keyNone: {
    en: "No saved result is marked by the lab. This does not mean everything is fine: keep going to the checkups on the plan.",
    roman: "Kisi mehfooz nateeje par lab ka nishan nahi. Iska matlab yeh nahi ke sab theek hai: plan ke checkup jaari rakhein.",
    ur: "کسی محفوظ نتیجے پر لیب کا نشان نہیں۔ اس کا مطلب یہ نہیں کہ سب ٹھیک ہے: پلان کے چیک اپ جاری رکھیں۔",
  },
  // Added by the app (fixed text, never AI) after any Sage answer that used the child's reports.
  onlyDoctor: {
    en: "Only {name}'s doctor can say what these results mean.",
    roman: "Sirf {name} ka doctor bata sakta hai ke in nataij ka kya matlab hai.",
    ur: "صرف {name} کا ڈاکٹر بتا سکتا ہے کہ ان نتائج کا کیا مطلب ہے۔",
  },
  usedInAnswer: { en: "Sage also looked at {name}'s saved reports", roman: "Sage ne {name} ki mehfooz reports bhi dekhin", ur: "سیج نے {name} کی محفوظ رپورٹس بھی دیکھیں" },
  sageUses: { en: "Sage uses your saved reports when you ask about {name}.", roman: "Jab aap {name} ke baare mein poochein to Sage aap ki mehfooz reports istemal karti hai.", ur: "جب آپ {name} کے بارے میں پوچھیں تو سیج آپ کی محفوظ رپورٹس استعمال کرتی ہے۔" },

  // Flags
  flagHigh: { en: "Above the lab's range", roman: "Lab ki had se zyada", ur: "لیب کی حد سے زیادہ" },
  flagLow: { en: "Below the lab's range", roman: "Lab ki had se kam", ur: "لیب کی حد سے کم" },
  flagAbnormal: { en: "Marked by the lab", roman: "Lab ne nishan lagaya", ur: "لیب نے نشان لگایا" },
  markedCount: { en: "Results marked: {n}", roman: "Nishan wale nataij: {n}", ur: "نشان والے نتائج: {n}" },
  noneMarked: { en: "No result marked by the lab", roman: "Lab ka koi nishan nahi", ur: "لیب کا کوئی نشان نہیں" },

  // Status of a report
  needsCheck: { en: "Check what Sage read", roman: "Sage ne jo parha, check karein", ur: "سیج نے جو پڑھا، چیک کریں" },
  checkNow: { en: "Check now", roman: "Abhi check karein", ur: "ابھی چیک کریں" },
  reading: { en: "Sage is reading the report…", roman: "Sage report parh rahi hai…", ur: "سیج رپورٹ پڑھ رہی ہے…" },
  readingSlow: {
    en: "This can take up to a minute. You can close this: the report is already saved.",
    roman: "Is mein aik minute tak lag sakta hai. Aap isay band kar sakte hain: report mehfooz ho chuki hai.",
    ur: "اس میں ایک منٹ تک لگ سکتا ہے۔ آپ اسے بند کر سکتے ہیں: رپورٹ محفوظ ہو چکی ہے۔",
  },
  readFailed: { en: "Sage couldn't read this report. You can type the results yourself.", roman: "Sage yeh report nahi parh saki. Aap nataij khud likh sakte hain.", ur: "سیج یہ رپورٹ نہیں پڑھ سکی۔ آپ نتائج خود لکھ سکتے ہیں۔" },
  scannedPdf: {
    en: "Sage found no text and no readable picture of a page in this PDF. Add a photo or screenshot of the page instead, or type the results.",
    roman: "Sage ko is PDF mein na likhai mili na kisi safhe ki parhne layak tasveer. Is ke bajaye safhe ki photo ya screenshot shamil karein, ya nataij khud likhein.",
    ur: "سیج کو اس پی ڈی ایف میں نہ لکھائی ملی نہ کسی صفحے کی پڑھنے کے قابل تصویر۔ اس کے بجائے صفحے کی تصویر یا اسکرین شاٹ شامل کریں، یا نتائج خود لکھیں۔",
  },
  readingPage: { en: "Reading page {n} of {total}…", roman: "{total} mein se safha {n} parh rahi hai…", ur: "{total} میں سے صفحہ {n} پڑھ رہی ہے…" },
  firstPagesOnly: {
    en: "Sage read the first 3 pages. If later pages have results, add them as another report.",
    roman: "Sage ne pehle 3 safhe parhe. Agar baad ke safhon par nataij hain to unhein alag report ke taur par shamil karein.",
    ur: "سیج نے پہلے 3 صفحے پڑھے۔ اگر بعد کے صفحوں پر نتائج ہیں تو انہیں الگ رپورٹ کے طور پر شامل کریں۔",
  },
  notReport: { en: "This doesn't look like a test report. Check the picture, or type the results.", roman: "Yeh test report nahi lagti. Tasveer check karein, ya nataij khud likhein.", ur: "یہ ٹیسٹ رپورٹ نہیں لگتی۔ تصویر چیک کریں، یا نتائج خود لکھیں۔" },
  typedByYou: { en: "Typed by you", roman: "Aap ne likha", ur: "آپ نے لکھا" },
  readBySage: { en: "Read by Sage, checked by you", roman: "Sage ne parha, aap ne check kiya", ur: "سیج نے پڑھا، آپ نے چیک کیا" },

  // Adding
  takePhoto: { en: "Take a photo", roman: "Photo lein", ur: "تصویر لیں" },
  uploadFile: { en: "Upload a photo or PDF", roman: "Photo ya PDF upload karein", ur: "تصویر یا پی ڈی ایف اپ لوڈ کریں" },
  typeIt: { en: "Type the results myself", roman: "Nataij khud likhoon", ur: "نتائج خود لکھوں" },
  photoTip: {
    en: "Lay the report flat in good light and fit the whole page in the picture.",
    roman: "Report ko seedha rakh kar achi roshni mein poore safhe ki photo lein.",
    ur: "رپورٹ کو سیدھا رکھ کر اچھی روشنی میں پورے صفحے کی تصویر لیں۔",
  },

  // Consent (first report only)
  consentTitle: { en: "Your child's reports stay private", roman: "Aap ke bachay ki reports raaz rehti hain", ur: "آپ کے بچے کی رپورٹس نجی رہتی ہیں" },
  consentOnly: {
    en: "Only you and {name}'s other parents on Bloom 21 can see them: not health workers, not the community.",
    roman: "Inhein sirf aap aur Bloom 21 par {name} ke doosre walidain dekh sakte hain: health worker nahi, community nahi.",
    ur: "انہیں صرف آپ اور بلوم 21 پر {name} کے دوسرے والدین دیکھ سکتے ہیں: ہیلتھ ورکر نہیں، کمیونٹی نہیں۔",
  },
  consentSage: { en: "Sage reads them to give you advice about {name}.", roman: "Sage inhein parh kar aap ko {name} ke baare mein mashwara deti hai.", ur: "سیج انہیں پڑھ کر آپ کو {name} کے بارے میں مشورہ دیتی ہے۔" },
  consentDelete: { en: "You can delete any report at any time.", roman: "Aap koi bhi report kabhi bhi mita sakte hain.", ur: "آپ کوئی بھی رپورٹ کبھی بھی مٹا سکتے ہیں۔" },
  consentLocal: { en: "Reports are read on Bloom 21's own computer.", roman: "Reports Bloom 21 ke apne computer par parhi jaati hain.", ur: "رپورٹس بلوم 21 کے اپنے کمپیوٹر پر پڑھی جاتی ہیں۔" },
  consentCloud: {
    en: "To read a photo, Bloom 21 sends it to an outside AI service.",
    roman: "Photo parhne ke liye Bloom 21 usay aik bahar ki AI service ko bhejta hai.",
    ur: "تصویر پڑھنے کے لیے بلوم 21 اسے ایک باہر کی اے آئی سروس کو بھیجتا ہے۔",
  },
  consentAgree: { en: "I agree", roman: "Mujhe manzoor hai", ur: "مجھے منظور ہے" },

  // Review
  reviewTitle: { en: "Check the results", roman: "Nataij check karein", ur: "نتائج چیک کریں" },
  reviewIntro: {
    en: "Compare each value with the paper and fix anything Sage read wrong. Sage only uses what you save here.",
    roman: "Har value ko kaghaz se milayein aur jo Sage ne ghalat parha ho usay theek karein. Sage sirf wohi istemal karti hai jo aap yahan mehfooz karein.",
    ur: "ہر ویلیو کو کاغذ سے ملائیں اور جو سیج نے غلط پڑھا ہو اسے ٹھیک کریں۔ سیج صرف وہی استعمال کرتی ہے جو آپ یہاں محفوظ کریں۔",
  },
  fieldTitle: { en: "Report name", roman: "Report ka naam", ur: "رپورٹ کا نام" },
  fieldDate: { en: "Date of the test", roman: "Test ki tareekh", ur: "ٹیسٹ کی تاریخ" },
  fieldLab: { en: "Lab or hospital", roman: "Lab ya hospital", ur: "لیب یا ہسپتال" },
  fieldKind: { en: "Type of report", roman: "Report ki qisam", ur: "رپورٹ کی قسم" },
  fieldTask: { en: "Which checkup is this for?", roman: "Yeh kaunsa checkup hai?", ur: "یہ کون سا چیک اپ ہے؟" },
  taskNone: { en: "Not on the checkup plan", roman: "Checkup plan mein nahi", ur: "چیک اپ پلان میں نہیں" },
  taskWillBeDone: { en: "Saving marks this checkup as done.", roman: "Mehfooz karne se yeh checkup mukammal likha jayega.", ur: "محفوظ کرنے سے یہ چیک اپ مکمل لکھا جائے گا۔" },
  fieldImpression: { en: "Comment or conclusion on the report", roman: "Report par likha tabsara ya natija", ur: "رپورٹ پر لکھا تبصرہ یا نتیجہ" },
  results: { en: "Results", roman: "Nataij", ur: "نتائج" },
  colTest: { en: "Test", roman: "Test", ur: "ٹیسٹ" },
  colValue: { en: "Result", roman: "Nateeja", ur: "نتیجہ" },
  colUnit: { en: "Unit", roman: "Unit", ur: "یونٹ" },
  colRange: { en: "Lab's range", roman: "Lab ki had", ur: "لیب کی حد" },
  addResult: { en: "Add a result", roman: "Nateeja shamil karein", ur: "نتیجہ شامل کریں" },
  removeResult: { en: "Remove this result", roman: "Yeh nateeja hata dein", ur: "یہ نتیجہ ہٹا دیں" },
  noResultsYet: { en: "No results yet. Add them from the paper, or save the report with just its comment.", roman: "Abhi koi nateeja nahi. Kaghaz se shamil karein, ya sirf tabsare ke saath report mehfooz karein.", ur: "ابھی کوئی نتیجہ نہیں۔ کاغذ سے شامل کریں، یا صرف تبصرے کے ساتھ رپورٹ محفوظ کریں۔" },
  saveReport: { en: "Save report", roman: "Report mehfooz karein", ur: "رپورٹ محفوظ کریں" },
  savedOk: { en: "Report saved. Sage will keep it in mind.", roman: "Report mehfooz ho gayi. Sage isay yaad rakhegi.", ur: "رپورٹ محفوظ ہو گئی۔ سیج اسے یاد رکھے گی۔" },
  later: { en: "Check later", roman: "Baad mein check karoon", ur: "بعد میں چیک کروں" },
  checkupDone: { en: "Checkup marked done: {task}", roman: "Checkup mukammal likh diya gaya: {task}", ur: "چیک اپ مکمل لکھ دیا گیا: {task}" },
  noDate: { en: "No date", roman: "Tareekh nahi", ur: "تاریخ نہیں" },
  staffNote: {
    en: "Reports are private: only this child's parents can see them.",
    roman: "Reports raaz hain: inhein sirf is bachay ke walidain dekh sakte hain.",
    ur: "رپورٹس نجی ہیں: انہیں صرف اس بچے کے والدین دیکھ سکتے ہیں۔",
  },
  compareTip: { en: "Compare with the paper", roman: "Kaghaz se milayein", ur: "کاغذ سے ملائیں" },
  resultN: { en: "Result {n}", roman: "Nateeja {n}", ur: "نتیجہ {n}" },
  labMarkLabel: { en: "Lab's mark", roman: "Lab ka nishan", ur: "لیب کا نشان" },
  markNone: { en: "No mark", roman: "Koi nishan nahi", ur: "کوئی نشان نہیں" },
  markHigh: { en: "H (high)", roman: "H (zyada)", ur: "H (زیادہ)" },
  markLow: { en: "L (low)", roman: "L (kam)", ur: "L (کم)" },
  markOther: { en: "* or another mark", roman: "* ya koi aur nishan", ur: "* یا کوئی اور نشان" },

  // Viewing
  viewReport: { en: "View report", roman: "Report dekhein", ur: "رپورٹ دیکھیں" },
  openPdf: { en: "Open the PDF", roman: "PDF kholein", ur: "پی ڈی ایف کھولیں" },
  photoAlt: { en: "Photo of the report", roman: "Report ki photo", ur: "رپورٹ کی تصویر" },
  checkupLabel: { en: "Checkup", roman: "Checkup", ur: "چیک اپ" },
  deleteReport: { en: "Delete report", roman: "Report mitayein", ur: "رپورٹ مٹائیں" },
  deleteConfirm: { en: "Delete this report and its results? This can't be undone.", roman: "Yeh report aur iske nataij mita dein? Yeh wapas nahi ho sakta.", ur: "یہ رپورٹ اور اس کے نتائج مٹا دیں؟ یہ واپس نہیں ہو سکتا۔" },
  deletedOk: { en: "Report deleted", roman: "Report mita di gayi", ur: "رپورٹ مٹا دی گئی" },

  // Urgent results (fixed text, never AI)
  alertTodayTitle: { en: "See a doctor today", roman: "Aaj hi doctor ko dikhayein", ur: "آج ہی ڈاکٹر کو دکھائیں" },
  alertToday: {
    en: "{tests}: far outside the usual range. Please call or visit your child's doctor today and take this report. If your child seems unwell, go to the hospital emergency now (Rescue 1122).",
    roman: "{tests}: aam had se bohat bahar. Aaj hi apne bachay ke doctor ko call karein ya unke paas jayein aur yeh report saath le jayein. Agar bacha bimaar lage to abhi hospital emergency jayein (Rescue 1122).",
    ur: "{tests}: عام حد سے بہت باہر۔ آج ہی اپنے بچے کے ڈاکٹر کو کال کریں یا ان کے پاس جائیں اور یہ رپورٹ ساتھ لے جائیں۔ اگر بچہ بیمار لگے تو ابھی ہسپتال ایمرجنسی جائیں (ریسکیو 1122)۔",
  },
  alertSoonTitle: { en: "Show the doctor soon", roman: "Jald doctor ko dikhayein", ur: "جلد ڈاکٹر کو دکھائیں" },
  alertSoon: {
    en: "{tests}: far outside the usual range. Please show this report to your child's doctor within 1–2 days.",
    roman: "{tests}: aam had se bohat bahar. Yeh report 1–2 din ke andar apne bachay ke doctor ko dikhayein.",
    ur: "{tests}: عام حد سے بہت باہر۔ یہ رپورٹ 1–2 دن کے اندر اپنے بچے کے ڈاکٹر کو دکھائیں۔",
  },

  // Errors
  errFile: { en: "This file can't be used. Choose a photo (JPG, PNG, WebP) or a PDF.", roman: "Yeh file istemal nahi ho sakti. Photo (JPG, PNG, WebP) ya PDF chunein.", ur: "یہ فائل استعمال نہیں ہو سکتی۔ تصویر (JPG، PNG، WebP) یا پی ڈی ایف چنیں۔" },
  errTooBig: { en: "This file is too large (up to 10 MB).", roman: "Yeh file bohat bari hai (10 MB tak).", ur: "یہ فائل بہت بڑی ہے (10 MB تک)۔" },
  errTooMany: { en: "Many reports were added in a short time. Please try again in a little while.", roman: "Thore waqt mein bohat reports shamil hui hain. Thori der baad dobara koshish karein.", ur: "تھوڑے وقت میں بہت رپورٹس شامل ہوئی ہیں۔ تھوڑی دیر بعد دوبارہ کوشش کریں۔" },
  errInvalid: { en: "Some values need fixing before saving.", roman: "Mehfooz karne se pehle kuch values theek karein.", ur: "محفوظ کرنے سے پہلے کچھ ویلیوز ٹھیک کریں۔" },
  errNotFound: { en: "This report was not found. It may have been deleted.", roman: "Yeh report nahi mili. Shayad mita di gayi hai.", ur: "یہ رپورٹ نہیں ملی۔ شاید مٹا دی گئی ہے۔" },
  errDate: { en: "Enter the date of the test (not a future date).", roman: "Test ki tareekh likhein (aane wali tareekh nahi).", ur: "ٹیسٹ کی تاریخ لکھیں (آنے والی تاریخ نہیں)۔" },
} satisfies Record<string, Msg>;

/** Report kinds, as the parent sees them. */
export const REPORT_KIND_LABEL: Record<string, Msg> = {
  thyroid: { en: "Thyroid test", roman: "Thyroid test", ur: "تھائیرائیڈ ٹیسٹ" },
  blood: { en: "Blood test", roman: "Khoon ka test", ur: "خون کا ٹیسٹ" },
  heart: { en: "Heart scan", roman: "Dil ka scan", ur: "دل کا اسکین" },
  hearing: { en: "Hearing test", roman: "Sunne ka test", ur: "سماعت کا ٹیسٹ" },
  eyes: { en: "Eye check", roman: "Aankhon ka muaina", ur: "آنکھوں کا معائنہ" },
  genetics: { en: "Chromosome test", roman: "Chromosome test", ur: "کروموسوم ٹیسٹ" },
  sleep: { en: "Sleep study", roman: "Neend ka test", ur: "نیند کا ٹیسٹ" },
  other: { en: "Other report", roman: "Koi aur report", ur: "کوئی اور رپورٹ" },
};
