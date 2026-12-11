import type { Msg } from "../index";

/** /welcome (language picker) and /join (sign up / sign in). */
export const onboarding = {
  // The language screen shows all three, because we don't know the family's language yet.
  chooseTitle: { en: "Choose your language", roman: "Apni zaban chunein", ur: "اپنی زبان چنیں" },
  chooseHint: {
    en: "Bloom 21 will speak to you in this language. With Urdu you can also type to Sage in Roman Urdu.",
    roman: "Bloom 21 aap se isi zaban mein baat karega. Urdu ke saath aap Sage ko Roman Urdu mein bhi likh sakte hain.",
    ur: "بلوم 21 آپ سے اسی زبان میں بات کرے گا۔ اردو کے ساتھ آپ سیج کو رومن اردو میں بھی لکھ سکتے ہیں۔",
  },
  romanExplain: { en: "Urdu written in English letters", roman: "Urdu, English huroof mein", ur: "اردو، انگریزی حروف میں" },
  emergencyHelp: { en: "Emergency? Get help now", roman: "Emergency? Abhi madad lein", ur: "ایمرجنسی؟ ابھی مدد لیں" },

  // /join
  joinTitleNew: { en: "Create your account", roman: "Apna account banayein", ur: "اپنا اکاؤنٹ بنائیں" },
  joinTitleBack: { en: "Welcome back", roman: "Dobara khush aamdeed", ur: "دوبارہ خوش آمدید" },
  joinSubtitle: {
    en: "Your child's care plan, Sage and the community, in one account.",
    roman: "Bachay ka care plan, Sage aur community, sab ek account mein.",
    ur: "بچے کا کیئر پلان، سیج اور کمیونٹی، سب ایک اکاؤنٹ میں۔",
  },
  haveAccount: { en: "I have an account", roman: "Mera account hai", ur: "میرا اکاؤنٹ ہے" },
  newAccount: { en: "New here", roman: "Main naya hoon", ur: "میں نیا ہوں" },
  yourName: { en: "Your name", roman: "Aap ka naam", ur: "آپ کا نام" },
  yourNameHint: { en: "Other parents see this name in the community.", roman: "Community mein doosre walidain yahi naam dekhenge.", ur: "کمیونٹی میں دوسرے والدین یہی نام دیکھیں گے۔" },
  mobile: { en: "Mobile number", roman: "Mobile number", ur: "موبائل نمبر" },
  mobileHint: { en: "We send a 6-digit code to this number. We never share it.", roman: "Is number par 6 hindson ka code bhejenge. Hum yeh number kisi ko nahi dete.", ur: "اس نمبر پر 6 ہندسوں کا کوڈ بھیجیں گے۔ ہم یہ نمبر کسی کو نہیں دیتے۔" },
  relationship: { en: "Your relationship to the child", roman: "Bachay se aap ka rishta", ur: "بچے سے آپ کا رشتہ" },
  relMother: { en: "Mother", roman: "Ammi", ur: "والدہ" },
  relFather: { en: "Father", roman: "Abbu", ur: "والد" },
  relGrandparent: { en: "Grandparent", roman: "Dada / Nana", ur: "دادا / نانا" },
  relOther: { en: "Other family", roman: "Khandan ka koi aur", ur: "خاندان کا کوئی اور" },
  relWorker: { en: "Health worker", roman: "Health worker", ur: "ہیلتھ ورکر" },
  workerNote: {
    en: "Health workers: registry access is set up by your programme team after you join.",
    roman: "Health workers: registry ki ijazat aap ki programme team join karne ke baad degi.",
    ur: "ہیلتھ ورکرز: رجسٹری کی اجازت آپ کی پروگرام ٹیم شمولیت کے بعد دے گی۔",
  },
  city: { en: "City or town", roman: "Shehar", ur: "شہر" },
  cityHint: { en: "Helps Bloom 21 suggest the nearest hospitals.", roman: "Is se Bloom 21 qareebi hospital bata sakega.", ur: "اس سے بلوم 21 قریبی ہسپتال بتا سکے گا۔" },
  consent: {
    en: "I agree that Bloom 21 keeps my details safe and uses them only to support my child's care.",
    roman: "Main razi hoon ke Bloom 21 meri maloomat mehfooz rakhe aur sirf mere bachay ki dekhbhaal ke liye istemal kare.",
    ur: "میں راضی ہوں کہ بلوم 21 میری معلومات محفوظ رکھے اور صرف میرے بچے کی دیکھ بھال کے لیے استعمال کرے۔",
  },
  sendCode: { en: "Send code", roman: "Code bhejein", ur: "کوڈ بھیجیں" },
  codeSent: { en: "We sent a 6-digit code to {phone}.", roman: "Humne {phone} par 6 hindson ka code bheja hai.", ur: "ہم نے {phone} پر 6 ہندسوں کا کوڈ بھیجا ہے۔" },
  code: { en: "6-digit code", roman: "6 hindson ka code", ur: "6 ہندسوں کا کوڈ" },
  verify: { en: "Confirm and continue", roman: "Tasdeeq kar ke aage barhein", ur: "تصدیق کر کے آگے بڑھیں" },
  resend: { en: "Send a new code", roman: "Naya code bhejein", ur: "نیا کوڈ بھیجیں" },
  changeNumber: { en: "Change number", roman: "Number badlein", ur: "نمبر بدلیں" },
  changeLanguage: { en: "Change language", roman: "Zaban badlein", ur: "زبان بدلیں" },
  devCode: { en: "Your sign-in code: {code}", roman: "Aap ka sign-in code: {code}", ur: "آپ کا سائن اِن کوڈ: {code}" },
  needsProfile: {
    en: "This number is new to Bloom 21. Tell us your name to finish creating your account.",
    roman: "Yeh number Bloom 21 par naya hai. Account mukammal karne ke liye apna naam batayein.",
    ur: "یہ نمبر بلوم 21 پر نیا ہے۔ اکاؤنٹ مکمل کرنے کے لیے اپنا نام بتائیں۔",
  },
  rememberNote: {
    en: "You'll stay signed in on this phone, so you won't need a code each time.",
    roman: "Aap is phone par sign in rahenge, har dafa code ki zaroorat nahi hogi.",
    ur: "آپ اس فون پر سائن ان رہیں گے، ہر دفعہ کوڈ کی ضرورت نہیں ہوگی۔",
  },
  errName: { en: "Please write your name.", roman: "Apna naam likhein.", ur: "اپنا نام لکھیں۔" },
  // The child, asked at sign-up for the community tag (lib/community-tag.ts). Not asked of health workers.
  childTitle: { en: "Your child with Down syndrome", roman: "Aap ka Down syndrome wala bacha", ur: "آپ کا ڈاؤن سنڈروم والا بچہ" },
  childBorn: { en: "Born in", roman: "Paidaish", ur: "پیدائش" },
  childMonth: { en: "Month", roman: "Mahina", ur: "مہینہ" },
  childYear: { en: "Year", roman: "Saal", ur: "سال" },
  childTagHint: {
    en: "Shown with your name in the community, like “Mother · Girl, 2 years”. Never the date.",
    roman: "Community mein aap ke naam ke saath dikhaya jata hai, jaise “Ammi · Larki, 2 saal”. Tareekh kabhi nahi.",
    ur: "کمیونٹی میں آپ کے نام کے ساتھ دکھایا جاتا ہے، جیسے «والدہ · لڑکی، 2 سال»۔ تاریخ کبھی نہیں۔",
  },
  errChildSex: { en: "Choose boy or girl.", roman: "Larka ya larki chunein.", ur: "لڑکا یا لڑکی چنیں۔" },
  errChildBorn: { en: "Choose the month and year your child was born.", roman: "Bachay ki paidaish ka mahina aur saal chunein.", ur: "بچے کی پیدائش کا مہینہ اور سال چنیں۔" },
  errPhone: { en: "Enter a Pakistani mobile number, e.g. 0300 1234567.", roman: "Pakistani mobile number likhein, jaise 0300 1234567.", ur: "پاکستانی موبائل نمبر لکھیں، جیسے ⁦0300 1234567⁩۔" }, // isolated: inside Urdu the two groups showed reversed
  errConsent: { en: "Please agree to continue.", roman: "Aage barhne ke liye razamandi dein.", ur: "آگے بڑھنے کے لیے رضامندی دیں۔" },
  errCode: { en: "Enter the 6-digit code.", roman: "6 hindson ka code likhein.", ur: "6 ہندسوں کا کوڈ لکھیں۔" },
  errWrongCode: { en: "That code is not right. Please check it and try again.", roman: "Yeh code durust nahi. Check kar ke dobara likhein.", ur: "یہ کوڈ درست نہیں۔ چیک کر کے دوبارہ لکھیں۔" },
  errExpired: { en: "This code has expired. Please ask for a new one.", roman: "Is code ki muddat khatam ho gayi. Naya code mangwayein.", ur: "اس کوڈ کی مدت ختم ہو گئی۔ نیا کوڈ منگوائیں۔" },
  errTooMany: { en: "Too many tries. Please wait 15 minutes and try again.", roman: "Bohat zyada koshishen. 15 minute baad dobara koshish karein.", ur: "بہت زیادہ کوششیں۔ 15 منٹ بعد دوبارہ کوشش کریں۔" },

  // PIN and staff password after the code (lib/pin.ts)
  pinEnterTitle: { en: "Enter your PIN", roman: "Apna PIN likhein", ur: "اپنا پن درج کریں" },
  pinEnterHint: {
    en: "The 4-digit PIN you chose when you joined Bloom 21.",
    roman: "Woh 4 hindson ka PIN jo aap ne Bloom 21 mein shamil hote waqt chuna tha.",
    ur: "وہ 4 ہندسوں کا پن جو آپ نے بلوم 21 میں شامل ہوتے وقت چنا تھا۔",
  },
  pinCreateTitle: { en: "Create a PIN", roman: "PIN banayein", ur: "پن بنائیں" },
  pinCreateHint: {
    en: "Pick 4 digits only you know. You'll need them each time you sign in.",
    roman: "Aisay 4 hindse chunein jo sirf aap ko maloom hon. Har dafa sign in karte waqt yeh poochay jayenge.",
    ur: "ایسے 4 ہندسے چنیں جو صرف آپ کو معلوم ہوں۔ ہر بار سائن اِن کرتے وقت یہ پوچھے جائیں گے۔",
  },
  pinLabel: { en: "PIN (4 digits)", roman: "PIN (4 hindse)", ur: "پن (4 ہندسے)" },
  pinConfirm: { en: "Type the PIN again", roman: "PIN dobara likhein", ur: "پن دوبارہ لکھیں" },
  errPinFormat: { en: "Use 4 to 6 digits.", roman: "4 se 6 hindse istemal karein.", ur: "4 سے 6 ہندسے استعمال کریں۔" },
  errPinMismatch: { en: "The two PINs are not the same.", roman: "Dono PIN ek jaise nahi hain.", ur: "دونوں پن ایک جیسے نہیں ہیں۔" },
  errWrongPin: { en: "Wrong PIN. {left} tries left.", roman: "Ghalat PIN. {left} koshishen baqi hain.", ur: "غلط پن۔ {left} کوششیں باقی ہیں۔" },
  errPinLocked: {
    en: "Too many wrong tries. Please try again in {minutes} minutes.",
    roman: "Bohat zyada ghalat koshishen. {minutes} minute baad dobara koshish karein.",
    ur: "بہت زیادہ غلط کوششیں۔ {minutes} منٹ بعد دوبارہ کوشش کریں۔",
  },
  pinForgot: {
    en: "Forgot your PIN? Ask the Bloom 21 team to reset it.",
    roman: "PIN bhool gaye? Bloom 21 team se naya karwayein.",
    ur: "پن بھول گئے؟ بلوم 21 ٹیم سے اسے نیا کروائیں۔",
  },
  staffTitle: { en: "Staff password", roman: "Staff password", ur: "اسٹاف پاس ورڈ" },
  staffHint: {
    en: "Staff accounts need the password from your Bloom 21 administrator.",
    roman: "Staff accounts ke liye aap ke Bloom 21 administrator ka diya hua password chahiye.",
    ur: "اسٹاف اکاؤنٹس کے لیے آپ کے بلوم 21 منتظم کا دیا ہوا پاس ورڈ چاہیے۔",
  },
  errStaffNotSetUp: {
    en: "Staff sign-in isn't set up yet. Please contact the Bloom 21 team.",
    roman: "Staff sign in abhi tayyar nahi hai. Bloom 21 team se raabta karein.",
    ur: "اسٹاف سائن اِن ابھی ترتیب نہیں دیا گیا۔ براہ کرم بلوم 21 ٹیم سے رابطہ کریں۔",
  },
} satisfies Record<string, Msg>;
