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
  mobileHint: { en: "You'll sign in with this number and a PIN. We never share it.", roman: "Aap is number aur PIN se sign in karenge. Hum yeh number kisi ko nahi dete.", ur: "آپ اس نمبر اور پن سے سائن اِن کریں گے۔ ہم یہ نمبر کسی کو نہیں دیتے۔" },
  mobileBackHint: { en: "The number you joined Bloom 21 with.", roman: "Woh number jis se aap Bloom 21 mein shamil hue.", ur: "وہ نمبر جس سے آپ بلوم 21 میں شامل ہوئے۔" },
  relationship: { en: "Your relationship to the child", roman: "Bachay se aap ka rishta", ur: "بچے سے آپ کا رشتہ" },
  relMother: { en: "Mother", roman: "Ammi", ur: "والدہ" },
  relFather: { en: "Father", roman: "Abbu", ur: "والد" },
  relGrandparent: { en: "Grandparent", roman: "Dada / Nana", ur: "دادا / نانا" },
  relOther: { en: "Other family", roman: "Khandan ka koi aur", ur: "خاندان کا کوئی اور" },
  relWorker: { en: "Health worker", roman: "Health worker", ur: "ہیلتھ ورکر" },
  // Health workers never sign up: the team adds their numbers (lib/staff.ts), then they sign in with the staff password
  workerNote: {
    en: "Added by the Bloom 21 team? Sign in under “I have an account” with your staff password.",
    roman: "Bloom 21 team ne aap ka number shamil kiya hai? “Mera account hai” mein staff password se sign in karein.",
    ur: "کیا بلوم 21 ٹیم نے آپ کا نمبر شامل کیا ہے؟ ”میرا اکاؤنٹ ہے“ میں اسٹاف پاس ورڈ سے سائن اِن کریں۔",
  },
  notWorker: { en: "This number isn't registered as a Bloom 21 health worker.", roman: "Yeh number Bloom 21 mein health worker ke taur par register nahi hai.", ur: "یہ نمبر بلوم 21 میں ہیلتھ ورکر کے طور پر رجسٹر نہیں ہے۔" },
  notWorkerAsk: { en: "Would you like to create a family account?", roman: "Kya aap khandani account banana chahenge?", ur: "کیا آپ خاندانی اکاؤنٹ بنانا چاہیں گے؟" },
  familyAccount: { en: "Create a family account", roman: "Khandani account banayein", ur: "خاندانی اکاؤنٹ بنائیں" },
  errRel: { en: "Choose your relationship to the child.", roman: "Bachay se apna rishta chunein.", ur: "بچے سے اپنا رشتہ چنیں۔" },
  city: { en: "City or town", roman: "Shehar", ur: "شہر" },
  cityHint: { en: "Helps Bloom 21 suggest the nearest hospitals.", roman: "Is se Bloom 21 qareebi hospital bata sakega.", ur: "اس سے بلوم 21 قریبی ہسپتال بتا سکے گا۔" },
  consent: {
    en: "I agree that Bloom 21 keeps my details safe and uses them only to support my child's care.",
    roman: "Main razi hoon ke Bloom 21 meri maloomat mehfooz rakhe aur sirf mere bachay ki dekhbhaal ke liye istemal kare.",
    ur: "میں راضی ہوں کہ بلوم 21 میری معلومات محفوظ رکھے اور صرف میرے بچے کی دیکھ بھال کے لیے استعمال کرے۔",
  },
  next: { en: "Continue", roman: "Aage barhein", ur: "آگے بڑھیں" },
  back: { en: "Back", roman: "Wapas", ur: "واپس" },
  stepOf: { en: "Step {n} of 3", roman: "Qadam {n} (3 mein se)", ur: "مرحلہ {n} (3 میں سے)" },
  signIn: { en: "Sign in", roman: "Sign in karein", ur: "سائن اِن کریں" },
  changeLanguage: { en: "Change language", roman: "Zaban badlein", ur: "زبان بدلیں" },
  rememberNote: {
    en: "You'll stay signed in on this device.",
    roman: "Aap is device par sign in rahenge.",
    ur: "آپ اس ڈیوائس پر سائن اِن رہیں گے۔",
  },
  errPhoneTaken: {
    en: "This number already has a Bloom 21 account. Choose “I have an account” to sign in.",
    roman: "Is number ka Bloom 21 account pehle se hai. Sign in ke liye “Mera account hai” chunein.",
    ur: "اس نمبر کا بلوم 21 اکاؤنٹ پہلے سے ہے۔ سائن اِن کے لیے «میرا اکاؤنٹ ہے» چنیں۔",
  },
  errWrongLogin: {
    en: "That number and PIN don't match an account. Please check both.",
    roman: "Yeh number aur PIN kisi account se nahi milte. Dono check karein.",
    ur: "یہ نمبر اور پن کسی اکاؤنٹ سے نہیں ملتے۔ دونوں چیک کریں۔",
  },
  staffSwitch: { en: "Staff member? Use your staff password", roman: "Staff member hain? Staff password istemal karein", ur: "اسٹاف ممبر ہیں؟ اسٹاف پاس ورڈ استعمال کریں" },
  familySwitch: { en: "Family? Sign in with your PIN", roman: "Khandan? Apne PIN se sign in karein", ur: "خاندان؟ اپنے پن سے سائن اِن کریں" },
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
  errTooMany: { en: "Too many tries. Please wait 15 minutes and try again.", roman: "Bohat zyada koshishen. 15 minute baad dobara koshish karein.", ur: "بہت زیادہ کوششیں۔ 15 منٹ بعد دوبارہ کوشش کریں۔" },

  // The PIN (families) and staff password (staff): lib/pin.ts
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
  // The recovery email, asked with the PIN (optional; lib/recovery.ts)
  email: { en: "Email", roman: "Email", ur: "ای میل" },
  emailHint: {
    en: "If you ever forget your PIN, we'll email you a link to set a new one. Open the link we send you now to turn this on.",
    roman: "Agar aap kabhi PIN bhool jayein to hum aap ko naya PIN banane ka link email karenge. Ise chalu karne ke liye abhi bheja gaya link kholein.",
    ur: "اگر آپ کبھی پن بھول جائیں تو ہم آپ کو نیا پن بنانے کا لنک ای میل کریں گے۔ اسے چالو کرنے کے لیے ابھی بھیجا گیا لنک کھولیں۔",
  },
  errEmail: {
    en: "Please write a valid email address, or leave it empty.",
    roman: "Sahi email address likhein, ya khana khali chhor dein.",
    ur: "درست ای میل ایڈریس لکھیں، یا خانہ خالی چھوڑ دیں۔",
  },
  errPinFormat: { en: "Use 4 to 6 digits.", roman: "4 se 6 hindse istemal karein.", ur: "4 سے 6 ہندسے استعمال کریں۔" },
  errPinMismatch: { en: "The two PINs are not the same.", roman: "Dono PIN ek jaise nahi hain.", ur: "دونوں پن ایک جیسے نہیں ہیں۔" },
  errWrongPin: { en: "Wrong PIN. {left} tries left.", roman: "Ghalat PIN. {left} koshishen baqi hain.", ur: "غلط پن۔ {left} کوششیں باقی ہیں۔" },
  errPinLocked: {
    en: "Too many wrong tries. Please try again in {minutes} minutes.",
    roman: "Bohat zyada ghalat koshishen. {minutes} minute baad dobara koshish karein.",
    ur: "بہت زیادہ غلط کوششیں۔ {minutes} منٹ بعد دوبارہ کوشش کریں۔",
  },
  pinForgot: { en: "Forgot your PIN?", roman: "PIN bhool gaye?", ur: "پن بھول گئے؟" },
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
