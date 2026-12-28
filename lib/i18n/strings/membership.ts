import type { Msg } from "../index";

/**
 * Paying for Bloom 21 (lib/membership.ts): the payment step of /join, the /membership page, the renewal reminder and
 * the admin's "Payments to check". {amount} is the monthly fee with digit grouping ("2,000").
 */
export const membership = {
  title: { en: "Membership", roman: "Membership", ur: "رکنیت" },
  payTitle: { en: "Pay for your membership", roman: "Membership ki adaigi", ur: "رکنیت کی ادائیگی" },
  fee: { en: "Rs {amount} a month", roman: "Rs {amount} har mahine", ur: "{amount} روپے ماہانہ" },
  feeHint: {
    en: "Bloom 21 is a non-profit app. Your payment only covers the cost of running it, so that more families can join without difficulty. Emergency help is always free.",
    roman: "Bloom 21 ek non-profit app hai. Aap ki adaigi sirf app chalane ke akhrajaat ke liye hai, taake zyada khandan aasani se shamil ho saken. Emergency madad hamesha muft hai.",
    ur: "بلوم 21 ایک غیر منافع بخش ایپ ہے۔ آپ کی ادائیگی صرف ایپ چلانے کے اخراجات کے لیے ہے، تاکہ زیادہ خاندان آسانی سے شامل ہو سکیں۔ ایمرجنسی مدد ہمیشہ مفت ہے۔",
  },

  // the collaboration code (free access)
  hasCode: {
    en: "Do you have a collaboration code for free access?",
    roman: "Kya aap ke paas muft istemal ke liye collaboration code hai?",
    ur: "کیا آپ کے پاس مفت استعمال کے لیے کولیبوریشن کوڈ ہے؟",
  },
  codeLabel: { en: "Collaboration code", roman: "Collaboration code", ur: "کولیبوریشن کوڈ" },
  codeHint: {
    en: "Type the code you were given for free access.",
    roman: "Muft access ke liye jo code aap ko diya gaya hai, woh likhein.",
    ur: "مفت رسائی کے لیے جو کوڈ آپ کو دیا گیا ہے، وہ لکھیں۔",
  },
  // the pilot (PILOT_NOTE, lib/membership.ts pilotNote): free with the code the family was given (never shown here);
  // payment only after the pilot
  pilotTitle: { en: "Free during the pilot", roman: "Pilot ke dauran muft", ur: "آزمائشی دور میں مفت" },
  pilotBody: {
    en: "Enter your code below for free access. Payment starts after the pilot.",
    roman: "Muft istemal ke liye neeche apna code likhein. Adaigi pilot ke baad shuru hogi.",
    ur: "مفت استعمال کے لیے نیچے اپنا کوڈ لکھیں۔ ادائیگی آزمائشی دور کے بعد شروع ہوگی۔",
  },
  errCodeEmpty: { en: "Enter the code.", roman: "Code likhein.", ur: "کوڈ لکھیں۔" },
  errCodeWrong: {
    en: "That code isn't right. Please check it with the organisation that gave it to you.",
    roman: "Yeh code durust nahi. Jis idaare ne diya hai us se check karein.",
    ur: "یہ کوڈ درست نہیں۔ جس ادارے نے دیا ہے اس سے چیک کریں۔",
  },

  // paying
  payHow: { en: "How would you like to pay?", roman: "Aap kaise adaigi karna chahenge?", ur: "آپ کیسے ادائیگی کرنا چاہیں گے؟" },
  card: { en: "Card", roman: "Card", ur: "کارڈ" },
  bank: { en: "Bank transfer", roman: "Bank transfer", ur: "بینک ٹرانسفر" },
  cardIntro: {
    en: "Pay Rs {amount} with a debit or credit card on our payment partner's secure page. Bloom 21 never sees your card number.",
    roman: "Rs {amount} debit ya credit card se hamare payment partner ke mehfooz safhe par ada karein. Bloom 21 aap ka card number kabhi nahi dekhta.",
    ur: "{amount} روپے ڈیبٹ یا کریڈٹ کارڈ سے ہمارے پیمنٹ پارٹنر کے محفوظ صفحے پر ادا کریں۔ بلوم 21 آپ کا کارڈ نمبر کبھی نہیں دیکھتا۔",
  },
  cardButton: { en: "Open the card payment page", roman: "Card payment ka safha kholein", ur: "کارڈ پیمنٹ کا صفحہ کھولیں" },
  cardRef: { en: "Receipt number", roman: "Raseed number", ur: "رسید نمبر" },
  cardRefHint: {
    en: "Shown on the payment page after you pay. Then come back here and write it in.",
    roman: "Adaigi ke baad payment ke safhe par likha hota hai. Phir yahan wapas aa kar likhein.",
    ur: "ادائیگی کے بعد پیمنٹ کے صفحے پر لکھا ہوتا ہے۔ پھر یہاں واپس آ کر لکھیں۔",
  },
  cardSoon: {
    en: "Card payment opens soon. For now, please pay by bank transfer or use a collaboration code.",
    roman: "Card se adaigi jald shuru hogi. Abhi bank transfer se ada karein ya collaboration code istemal karein.",
    ur: "کارڈ سے ادائیگی جلد شروع ہوگی۔ ابھی بینک ٹرانسفر سے ادا کریں یا کولیبوریشن کوڈ استعمال کریں۔",
  },
  bankIntro: {
    en: "Send Rs {amount} to this account from your bank app, JazzCash or Easypaisa.",
    roman: "Apni bank app, JazzCash ya Easypaisa se Rs {amount} is account mein bhejein.",
    ur: "اپنی بینک ایپ، جاز کیش یا ایزی پیسہ سے {amount} روپے اس اکاؤنٹ میں بھیجیں۔",
  },
  bankName: { en: "Bank", roman: "Bank", ur: "بینک" },
  bankTitle: { en: "Account title", roman: "Account title", ur: "اکاؤنٹ ٹائٹل" },
  bankIban: { en: "IBAN / account number", roman: "IBAN / account number", ur: "آئی بی اے این / اکاؤنٹ نمبر" },
  amount: { en: "Amount", roman: "Raqam", ur: "رقم" },
  amountValue: { en: "Rs {amount}", roman: "Rs {amount}", ur: "{amount} روپے" },
  copy: { en: "Copy", roman: "Copy", ur: "کاپی" },
  copied: { en: "Copied", roman: "Copy ho gaya", ur: "کاپی ہو گیا" },
  bankRef: { en: "Transaction ID", roman: "Transaction ID", ur: "ٹرانزیکشن آئی ڈی" },
  bankRefHint: {
    en: "From the receipt your bank or app shows after the transfer.",
    roman: "Transfer ke baad bank ya app ki raseed se.",
    ur: "ٹرانسفر کے بعد بینک یا ایپ کی رسید سے۔",
  },
  bankSoon: {
    en: "Bank transfer opens soon. For now, please pay by card or use a collaboration code.",
    roman: "Bank transfer jald shuru hoga. Abhi card se ada karein ya collaboration code istemal karein.",
    ur: "بینک ٹرانسفر جلد شروع ہوگا۔ ابھی کارڈ سے ادا کریں یا کولیبوریشن کوڈ استعمال کریں۔",
  },
  noMethods: {
    en: "Paying in the app opens soon. If you have a collaboration code, tick the box above.",
    roman: "App mein adaigi jald shuru hogi. Agar aap ke paas collaboration code hai to oopar wala khana tick karein.",
    ur: "ایپ میں ادائیگی جلد شروع ہوگی۔ اگر آپ کے پاس کولیبوریشن کوڈ ہے تو اوپر والا خانہ ٹک کریں۔",
  },
  checkNote: {
    en: "The Bloom 21 team checks each payment by hand. Your account opens as soon as your payment is confirmed.",
    roman: "Bloom 21 team har adaigi khud check karti hai. Adaigi ki tasdeeq hote hi aap ka account khul jayega.",
    ur: "بلوم 21 ٹیم ہر ادائیگی خود چیک کرتی ہے۔ ادائیگی کی تصدیق ہوتے ہی آپ کا اکاؤنٹ کھل جائے گا۔",
  },
  errReference: {
    en: "Write the receipt or transaction number (at least 4 letters or digits).",
    roman: "Raseed ya transaction number likhein (kam az kam 4 huroof ya hindse).",
    ur: "رسید یا ٹرانزیکشن نمبر لکھیں (کم از کم 4 حروف یا ہندسے)۔",
  },
  errUnavailable: {
    en: "This way of paying isn't open yet. Please choose another.",
    roman: "Adaigi ka yeh tareeqa abhi shuru nahi hua. Koi aur chunein.",
    ur: "ادائیگی کا یہ طریقہ ابھی شروع نہیں ہوا۔ کوئی اور چنیں۔",
  },
  submitJoin: { en: "Create account", roman: "Account banayein", ur: "اکاؤنٹ بنائیں" },
  submitPay: { en: "Send payment details", roman: "Adaigi ki tafseel bhejein", ur: "ادائیگی کی تفصیل بھیجیں" },
  submitCode: { en: "Use the code", roman: "Code istemal karein", ur: "کوڈ استعمال کریں" },

  // /membership: where the account stands
  pendingTitle: { en: "We're checking your payment", roman: "Hum aap ki adaigi check kar rahe hain", ur: "ہم آپ کی ادائیگی چیک کر رہے ہیں" },
  pendingBody: {
    en: "Thank you. Your account opens as soon as the Bloom 21 team confirms your payment. Come back to this page to check.",
    roman: "Shukriya. Bloom 21 team ki taraf se adaigi ki tasdeeq hote hi aap ka account khul jayega. Dekhne ke liye is safhe par wapas aayein.",
    ur: "شکریہ۔ بلوم 21 ٹیم کی طرف سے ادائیگی کی تصدیق ہوتے ہی آپ کا اکاؤنٹ کھل جائے گا۔ دیکھنے کے لیے اس صفحے پر واپس آئیں۔",
  },
  paidBy: { en: "Paid by", roman: "Adaigi ka tareeqa", ur: "ادائیگی کا طریقہ" },
  reference: { en: "Reference", roman: "Reference number", ur: "حوالہ نمبر" },
  sentOn: { en: "Sent on", roman: "Bhejne ki tareekh", ur: "بھیجنے کی تاریخ" },
  fixReference: { en: "Typed the number wrong? Send it again", roman: "Number ghalat likha? Dobara bhejein", ur: "نمبر غلط لکھا؟ دوبارہ بھیجیں" },
  rejectedTitle: { en: "We couldn't confirm your payment", roman: "Hum aap ki adaigi ki tasdeeq nahi kar sake", ur: "ہم آپ کی ادائیگی کی تصدیق نہیں کر سکے" },
  rejectedBody: {
    en: "Please check the receipt or transaction number and send it again below, or pay again.",
    roman: "Raseed ya transaction number check kar ke neeche dobara bhejein, ya dobara adaigi karein.",
    ur: "رسید یا ٹرانزیکشن نمبر چیک کر کے نیچے دوبارہ بھیجیں، یا دوبارہ ادائیگی کریں۔",
  },
  unpaidTitle: { en: "Finish joining Bloom 21", roman: "Bloom 21 mein shamil hona mukammal karein", ur: "بلوم 21 میں شامل ہونا مکمل کریں" },
  unpaidBody: {
    en: "Pay for your first month to start using Bloom 21.",
    roman: "Bloom 21 istemal karne ke liye pehle mahine ki adaigi karein.",
    ur: "بلوم 21 استعمال کرنے کے لیے پہلے مہینے کی ادائیگی کریں۔",
  },
  expiredTitle: { en: "Your membership has ended", roman: "Aap ki membership khatam ho gayi hai", ur: "آپ کی رکنیت ختم ہو گئی ہے" },
  expiredBody: {
    en: "It ended on {date}. Renew to keep using Sage, the community and your child's care plan. Nothing has been deleted.",
    roman: "Yeh {date} ko khatam hui. Sage, community aur bachay ka care plan istemal karte rehne ke liye tajdeed karein. Kuch bhi mitaya nahi gaya.",
    ur: "یہ {date} کو ختم ہوئی۔ سیج، کمیونٹی اور بچے کا کیئر پلان استعمال کرتے رہنے کے لیے تجدید کریں۔ کچھ بھی مٹایا نہیں گیا۔",
  },
  activeTitle: { en: "Your membership is active", roman: "Aap ki membership jaari hai", ur: "آپ کی رکنیت جاری ہے" },
  paidUntil: { en: "Paid until {date}", roman: "{date} tak ada shuda", ur: "{date} تک ادا شدہ" },
  graceNote: {
    en: "Your month ended on {date}. Renew by {end} to keep using Bloom 21.",
    roman: "Aap ka mahina {date} ko khatam hua. Bloom 21 istemal karte rehne ke liye {end} tak tajdeed karein.",
    ur: "آپ کا مہینہ {date} کو ختم ہوا۔ بلوم 21 استعمال کرتے رہنے کے لیے {end} تک تجدید کریں۔",
  },
  renewTitle: { en: "Renew", roman: "Tajdeed karein", ur: "تجدید کریں" },
  renewHint: {
    en: "Each payment adds one month after your current month ends.",
    roman: "Har adaigi aap ke maujooda mahine ke baad ek mahina barha deti hai.",
    ur: "ہر ادائیگی آپ کے موجودہ مہینے کے بعد ایک مہینہ بڑھا دیتی ہے۔",
  },
  renewPending: {
    en: "Your renewal payment is being checked.",
    roman: "Aap ki tajdeed ki adaigi check ho rahi hai.",
    ur: "آپ کی تجدید کی ادائیگی چیک ہو رہی ہے۔",
  },
  collabTitle: { en: "Free access with a collaboration code", roman: "Collaboration code ke saath muft istemal", ur: "کولیبوریشن کوڈ کے ساتھ مفت استعمال" },
  collabBody: {
    en: "Bloom 21 is free for you, thanks to the organisation that gave you the code.",
    roman: "Code dene wale idaare ki badolat Bloom 21 aap ke liye muft hai.",
    ur: "کوڈ دینے والے ادارے کی بدولت بلوم 21 آپ کے لیے مفت ہے۔",
  },
  freeTitle: { en: "Free access", roman: "Muft istemal", ur: "مفت استعمال" },
  freeBody: {
    en: "You joined before paid accounts started, so Bloom 21 stays free for you.",
    roman: "Aap paid accounts shuru hone se pehle shamil hue, is liye Bloom 21 aap ke liye muft rahega.",
    ur: "آپ پیڈ اکاؤنٹس شروع ہونے سے پہلے شامل ہوئے، اس لیے بلوم 21 آپ کے لیے مفت رہے گا۔",
  },
  staffBody: { en: "Staff accounts don't need a membership.", roman: "Staff accounts ko membership ki zaroorat nahi.", ur: "اسٹاف اکاؤنٹس کو رکنیت کی ضرورت نہیں۔" },
  openApp: { en: "Open Bloom 21", roman: "Bloom 21 kholein", ur: "بلوم 21 کھولیں" },
  sentThanks: {
    en: "Thank you. We'll check your payment and open your account.",
    roman: "Shukriya. Hum aap ki adaigi check kar ke account khol denge.",
    ur: "شکریہ۔ ہم آپ کی ادائیگی چیک کر کے اکاؤنٹ کھول دیں گے۔",
  },

  // the reminder at the top of the app, and Settings
  renewSoon: { en: "Your membership ends on {date}.", roman: "Aap ki membership {date} ko khatam ho rahi hai.", ur: "آپ کی رکنیت {date} کو ختم ہو رہی ہے۔" },
  renewGrace: {
    en: "Your membership ended on {date}. Renew within a week to keep using Bloom 21.",
    roman: "Aap ki membership {date} ko khatam ho gayi. Bloom 21 istemal karte rehne ke liye ek hafte mein tajdeed karein.",
    ur: "آپ کی رکنیت {date} کو ختم ہو گئی۔ بلوم 21 استعمال کرتے رہنے کے لیے ایک ہفتے میں تجدید کریں۔",
  },
  settingsCollab: { en: "Free (collaboration code)", roman: "Muft (collaboration code)", ur: "مفت (کولیبوریشن کوڈ)" },
  settingsFree: { en: "Free", roman: "Muft", ur: "مفت" },
} satisfies Record<string, Msg>;
