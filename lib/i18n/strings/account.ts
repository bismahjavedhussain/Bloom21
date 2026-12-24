import type { Msg } from "../index";

/** Account recovery and management (lib/recovery.ts): /forgot-pin, /reset-pin, /verify-email, Settings → Account and security, /admin's reset tool. */
export const account = {
  // ---------- /forgot-pin ----------
  forgotTitle: { en: "Forgot your PIN?", roman: "PIN bhool gaye?", ur: "پن بھول گئے؟" },
  forgotIntro: {
    en: "Write your mobile number, then choose how to set a new PIN.",
    roman: "Apna mobile number likhein, phir chunein ke naya PIN kaise banayein.",
    ur: "اپنا موبائل نمبر لکھیں، پھر چنیں کہ نیا پن کیسے بنائیں۔",
  },
  phoneLabel: { en: "Mobile number", roman: "Mobile number", ur: "موبائل نمبر" },
  emailMe: { en: "Email me a link", roman: "Mujhe email par link bhejein", ur: "مجھے ای میل پر لنک بھیجیں" },
  emailMeHint: {
    en: "If you added a recovery email in Settings.",
    roman: "Agar aap ne Settings mein recovery email shamil ki thi.",
    ur: "اگر آپ نے ترتیبات میں ریکوری ای میل شامل کی تھی۔",
  },
  callMe: { en: "Ask the team to call me", roman: "Team se kahein ke mujhe call kare", ur: "ٹیم سے کہیں کہ مجھے کال کرے" },
  callMeHint: {
    en: "Bloom 21's team calls the number on your account and gives you a one-time code.",
    roman: "Bloom 21 ki team aap ke account wale number par call kar ke aap ko ek dafa ka code degi.",
    ur: "بلوم 21 کی ٹیم آپ کے اکاؤنٹ والے نمبر پر کال کر کے آپ کو ایک بار کا کوڈ دے گی۔",
  },
  emailOff: {
    en: "Email links aren't available yet. Ask the team to call you instead.",
    roman: "Email link abhi dastiyab nahi. Is ke bajaye team se call karwayein.",
    ur: "ای میل لنک ابھی دستیاب نہیں۔ اس کے بجائے ٹیم سے کال کروائیں۔",
  },
  emailSent: {
    en: "If this number has a confirmed recovery email, we've sent a link to it. It works for 30 minutes. Check the spam folder too.",
    roman: "Agar is number ki tasdeeq shuda recovery email hai to hum ne us par link bhej diya hai. Yeh 30 minute tak kaam karega. Spam folder bhi dekhein.",
    ur: "اگر اس نمبر کی تصدیق شدہ ریکوری ای میل ہے تو ہم نے اس پر لنک بھیج دیا ہے۔ یہ 30 منٹ تک کام کرے گا۔ اسپام فولڈر بھی دیکھیں۔",
  },
  callRequested: {
    en: "Thank you. If this number has a Bloom 21 account, the team will call it. When they give you a code, enter it here.",
    roman: "Shukriya. Agar is number ka Bloom 21 account hai to team is par call karegi. Jab woh aap ko code dein to yahan likhein.",
    ur: "شکریہ۔ اگر اس نمبر کا بلوم 21 اکاؤنٹ ہے تو ٹیم اس پر کال کرے گی۔ جب وہ آپ کو کوڈ دیں تو یہاں لکھیں۔",
  },
  haveCode: { en: "I have a code from the team", roman: "Mere paas team ka code hai", ur: "میرے پاس ٹیم کا کوڈ ہے" },
  backToSignIn: { en: "Back to sign in", roman: "Sign in par wapas", ur: "سائن اِن پر واپس" },
  errTooMany: { en: "Too many tries. Please wait a few minutes and try again.", roman: "Bohat koshishein ho gayin. Kuch minute ruk kar dobara koshish karein.", ur: "بہت کوششیں ہو گئیں۔ چند منٹ رک کر دوبارہ کوشش کریں۔" },

  // ---------- /reset-pin ----------
  resetTitle: { en: "Set a new PIN", roman: "Naya PIN banayein", ur: "نیا پن بنائیں" },
  // Sealed chats (lib/chatkey.ts): a forgotten-PIN reset can't open the old chats
  resetClearsChats: {
    en: "A new PIN starts a fresh Sage chat history: your past chats were locked with your old PIN, so they can't be opened. Your account, children and reports stay.",
    roman: "Naya PIN Sage ki nayi chat history shuru karta hai: aap ki purani chats purane PIN se band thin, is liye khul nahi saktin. Aap ka account, bachay aur reports wese hi rehte hain.",
    ur: "نیا پن سیج کی نئی چیٹ ہسٹری شروع کرتا ہے: آپ کی پرانی چیٹس پرانے پن سے بند تھیں، اس لیے کھل نہیں سکتیں۔ آپ کا اکاؤنٹ، بچے اور رپورٹس ویسے ہی رہتے ہیں۔",
  },
  adminResetClearsChats: {
    en: "Tell the family: a reset clears their past Sage chats (they're locked with the old PIN). Their account, children and reports stay.",
    roman: "Khandan ko batayein: reset se un ki purani Sage chats mit jaati hain (woh purane PIN se band hain). Un ka account, bachay aur reports wese hi rehte hain.",
    ur: "خاندان کو بتائیں: ری سیٹ سے ان کی پرانی سیج چیٹس مٹ جاتی ہیں (وہ پرانے پن سے بند ہیں)۔ ان کا اکاؤنٹ، بچے اور رپورٹس ویسے ہی رہتے ہیں۔",
  },
  resetIntroLink: {
    en: "Choose a new PIN of 4 to 6 digits. Any other device signed in to your account will be signed out.",
    roman: "4 se 6 hindson ka naya PIN chunein. Aap ke account mein sign in koi bhi doosri device sign out ho jayegi.",
    ur: "4 سے 6 ہندسوں کا نیا پن چنیں۔ آپ کے اکاؤنٹ میں سائن اِن کوئی بھی دوسری ڈیوائس سائن آؤٹ ہو جائے گی۔",
  },
  resetIntroCode: {
    en: "Write your mobile number, the 6-digit code the team gave you, and a new PIN.",
    roman: "Apna mobile number, team ka diya hua 6 hindson ka code, aur naya PIN likhein.",
    ur: "اپنا موبائل نمبر، ٹیم کا دیا ہوا 6 ہندسوں کا کوڈ، اور نیا پن لکھیں۔",
  },
  codeLabel: { en: "Code from the team", roman: "Team ka code", ur: "ٹیم کا کوڈ" },
  newPin: { en: "New PIN", roman: "Naya PIN", ur: "نیا پن" },
  newPin2: { en: "Type the new PIN again", roman: "Naya PIN dobara likhein", ur: "نیا پن دوبارہ لکھیں" },
  savePin: { en: "Save the new PIN", roman: "Naya PIN mehfooz karein", ur: "نیا پن محفوظ کریں" },
  linkBad: {
    en: "This link has expired or was already used. Ask for a new one.",
    roman: "Is link ka waqt khatam ho gaya ya yeh pehle istemal ho chuka hai. Naya link mangwayein.",
    ur: "اس لنک کا وقت ختم ہو گیا یا یہ پہلے استعمال ہو چکا ہے۔ نیا لنک منگوائیں۔",
  },
  codeBad: {
    en: "That code isn't right, or it has expired. Check the number and the code, or ask the team for a new one.",
    roman: "Yeh code durust nahi ya is ka waqt khatam ho gaya. Number aur code check karein, ya team se naya code mangwayein.",
    ur: "یہ کوڈ درست نہیں یا اس کا وقت ختم ہو گیا۔ نمبر اور کوڈ چیک کریں، یا ٹیم سے نیا کوڈ منگوائیں۔",
  },
  askNew: { en: "Ask for a new link or a call", roman: "Naya link ya call mangwayein", ur: "نیا لنک یا کال منگوائیں" },
  pinSaved: { en: "Your new PIN is saved. You're signed in.", roman: "Aap ka naya PIN mehfooz ho gaya. Aap sign in hain.", ur: "آپ کا نیا پن محفوظ ہو گیا۔ آپ سائن اِن ہیں۔" },

  // ---------- /verify-email ----------
  verifyAskTitle: { en: "Confirm your email", roman: "Apni email ki tasdeeq karein", ur: "اپنی ای میل کی تصدیق کریں" },
  verifyAskBody: {
    en: "Tap the button below to confirm {email}. If you ever forget your PIN, we'll send a link there to set a new one.",
    roman: "{email} ki tasdeeq ke liye neeche wala button dabayein. Agar aap kabhi PIN bhool jayein to hum naya PIN banane ka link wahan bhejenge.",
    ur: "{email} کی تصدیق کے لیے نیچے والا بٹن دبائیں۔ اگر آپ کبھی پن بھول جائیں تو ہم نیا پن بنانے کا لنک وہاں بھیجیں گے۔",
  },
  verifyConfirm: { en: "Confirm email", roman: "Email ki tasdeeq karein", ur: "ای میل کی تصدیق کریں" },
  verifyOkTitle: { en: "Email confirmed", roman: "Email ki tasdeeq ho gayi", ur: "ای میل کی تصدیق ہو گئی" },
  verifyOkBody: {
    en: "If you ever forget your PIN, we'll send a link to {email} to set a new one.",
    roman: "Agar aap kabhi PIN bhool jayein to hum naya PIN banane ka link {email} par bhejenge.",
    ur: "اگر آپ کبھی پن بھول جائیں تو ہم نیا پن بنانے کا لنک {email} پر بھیجیں گے۔",
  },
  verifyBadTitle: { en: "This link doesn't work", roman: "Yeh link kaam nahi karta", ur: "یہ لنک کام نہیں کرتا" },
  verifyBadBody: {
    en: "It has expired or was already used. Add your email again in Settings to get a new link.",
    roman: "Is ka waqt khatam ho gaya ya yeh pehle istemal ho chuka hai. Naya link lene ke liye Settings mein email dobara shamil karein.",
    ur: "اس کا وقت ختم ہو گیا یا یہ پہلے استعمال ہو چکا ہے۔ نیا لنک لینے کے لیے ترتیبات میں ای میل دوبارہ شامل کریں۔",
  },
  openApp: { en: "Open Bloom 21", roman: "Bloom 21 kholein", ur: "بلوم 21 کھولیں" },

  // ---------- Settings → Account and security ----------
  sectionTitle: { en: "Account and security", roman: "Account aur hifazat", ur: "اکاؤنٹ اور حفاظت" },
  recoveryEmail: { en: "Recovery email", roman: "Recovery email", ur: "ریکوری ای میل" },
  recoveryEmailHint: {
    en: "Only for resetting a forgotten PIN. We never send anything else.",
    roman: "Sirf bhoola hua PIN naya karne ke liye. Hum is par kuch aur nahi bhejte.",
    ur: "صرف بھولا ہوا پن نیا کرنے کے لیے۔ ہم اس پر کچھ اور نہیں بھیجتے۔",
  },
  emailNotSet: { en: "Not added", roman: "Shamil nahi", ur: "شامل نہیں" },
  emailVerified: { en: "Confirmed", roman: "Tasdeeq shuda", ur: "تصدیق شدہ" },
  addEmail: { en: "Add email", roman: "Email shamil karein", ur: "ای میل شامل کریں" },
  changeEmail: { en: "Change email", roman: "Email badlein", ur: "ای میل بدلیں" },
  removeEmail: { en: "Remove email", roman: "Email hatayein", ur: "ای میل ہٹائیں" },
  removeEmailConfirm: {
    en: "Remove your recovery email? If you forget your PIN, you'll need a call from the team.",
    roman: "Recovery email hatayein? PIN bhoolne par aap ko team ki call ki zaroorat hogi.",
    ur: "ریکوری ای میل ہٹائیں؟ پن بھولنے پر آپ کو ٹیم کی کال کی ضرورت ہو گی۔",
  },
  emailLabel: { en: "Email address", roman: "Email address", ur: "ای میل ایڈریس" },
  sendLink: { en: "Send a confirmation link", roman: "Tasdeeqi link bhejein", ur: "تصدیقی لنک بھیجیں" },
  // A confirmation link is on its way (e.g. the email given at sign-up) and hasn't been opened yet
  emailPending: {
    en: "We sent a link to {email}. Open it to turn on resetting your PIN by email.",
    roman: "Hum ne {email} par link bheja hai. Email se PIN reset chalu karne ke liye use kholein.",
    ur: "ہم نے {email} پر لنک بھیجا ہے۔ ای میل سے پن ری سیٹ چالو کرنے کے لیے اسے کھولیں۔",
  },
  sendAgain: { en: "Send again", roman: "Dobara bhejein", ur: "دوبارہ بھیجیں" },
  linkSentTo: {
    en: "We've sent a link to {email}. Open it within 24 hours to confirm it. Check the spam folder too.",
    roman: "Hum ne {email} par link bhej diya hai. Tasdeeq ke liye 24 ghante ke andar kholein. Spam folder bhi dekhein.",
    ur: "ہم نے {email} پر لنک بھیج دیا ہے۔ تصدیق کے لیے 24 گھنٹے کے اندر کھولیں۔ اسپام فولڈر بھی دیکھیں۔",
  },
  emailNotReady: {
    en: "Email isn't set up on Bloom 21 yet. If you forget your PIN, ask the team to call you (sign-in screen → Forgot your PIN?).",
    roman: "Bloom 21 par email abhi set up nahi. PIN bhoolne par team se call karwayein (sign in screen → PIN bhool gaye?).",
    ur: "بلوم 21 پر ای میل ابھی سیٹ اپ نہیں۔ پن بھولنے پر ٹیم سے کال کروائیں (سائن اِن اسکرین ← پن بھول گئے؟)۔",
  },
  errEmail: { en: "Please write a valid email address.", roman: "Durust email address likhein.", ur: "درست ای میل ایڈریس لکھیں۔" },
  errSend: { en: "We couldn't send the email. Please try again later.", roman: "Email nahi bheji ja saki. Baad mein dobara koshish karein.", ur: "ای میل نہیں بھیجی جا سکی۔ بعد میں دوبارہ کوشش کریں۔" },
  changePin: { en: "Change PIN", roman: "PIN badlein", ur: "پن بدلیں" },
  changePinHint: {
    en: "Other devices signed in to your account will be signed out.",
    roman: "Aap ke account mein sign in doosri devices sign out ho jayengi.",
    ur: "آپ کے اکاؤنٹ میں سائن اِن دوسری ڈیوائسز سائن آؤٹ ہو جائیں گی۔",
  },
  currentPin: { en: "Current PIN", roman: "Mojooda PIN", ur: "موجودہ پن" },
  pinChanged: { en: "PIN changed. Other devices are signed out.", roman: "PIN badal gaya. Doosri devices sign out ho gayin.", ur: "پن بدل گیا۔ دوسری ڈیوائسز سائن آؤٹ ہو گئیں۔" },
  errWrongPin: { en: "That isn't your current PIN.", roman: "Yeh aap ka mojooda PIN nahi.", ur: "یہ آپ کا موجودہ پن نہیں۔" },
  signOutOthers: { en: "Sign out of other devices", roman: "Doosri devices se sign out karein", ur: "دوسری ڈیوائسز سے سائن آؤٹ کریں" },
  signOutOthersHint: {
    en: "If you signed in on a device you no longer have.",
    roman: "Agar aap ne kisi aisi device par sign in kiya tha jo ab aap ke paas nahi.",
    ur: "اگر آپ نے کسی ایسی ڈیوائس پر سائن اِن کیا تھا جو اب آپ کے پاس نہیں۔",
  },
  signOutOthersConfirm: {
    en: "Sign out of Bloom 21 on every other device? This device stays signed in.",
    roman: "Har doosri device par Bloom 21 se sign out karein? Yeh device sign in rahegi.",
    ur: "ہر دوسری ڈیوائس پر بلوم 21 سے سائن آؤٹ کریں؟ یہ ڈیوائس سائن اِن رہے گی۔",
  },
  signedOutOthers: { en: "Done: other devices are signed out.", roman: "Ho gaya: doosri devices sign out ho gayin.", ur: "ہو گیا: دوسری ڈیوائسز سائن آؤٹ ہو گئیں۔" },
  otherPhones: { en: "{n} other devices signed in", roman: "{n} doosri devices sign in", ur: "{n} دوسری ڈیوائسز سائن اِن" },
  noOtherPhones: { en: "No other devices", roman: "Koi doosri device nahi", ur: "کوئی دوسری ڈیوائس نہیں" },
  activity: { en: "Account activity", roman: "Account ki sargarmi", ur: "اکاؤنٹ کی سرگرمی" },
  activityEmpty: { en: "Nothing recorded yet.", roman: "Abhi kuch darj nahi.", ur: "ابھی کچھ درج نہیں۔" },
  ev_signed_up: { en: "Account created", roman: "Account bana", ur: "اکاؤنٹ بنا" },
  ev_pin_changed: { en: "PIN changed", roman: "PIN badla gaya", ur: "پن بدلا گیا" },
  ev_pin_reset_email: { en: "New PIN set with an email link", roman: "Email link se naya PIN banaya gaya", ur: "ای میل لنک سے نیا پن بنایا گیا" },
  ev_pin_reset_code: { en: "New PIN set with a code from the team", roman: "Team ke code se naya PIN banaya gaya", ur: "ٹیم کے کوڈ سے نیا پن بنایا گیا" },
  ev_reset_code_made: { en: "The team made a one-time code", roman: "Team ne ek dafa ka code banaya", ur: "ٹیم نے ایک بار کا کوڈ بنایا" },
  ev_email_verified: { en: "Recovery email confirmed", roman: "Recovery email ki tasdeeq hui", ur: "ریکوری ای میل کی تصدیق ہوئی" },
  ev_email_removed: { en: "Recovery email removed", roman: "Recovery email hata di gayi", ur: "ریکوری ای میل ہٹا دی گئی" },
  ev_signed_out_others: { en: "Signed out of other devices", roman: "Doosri devices se sign out kiya", ur: "دوسری ڈیوائسز سے سائن آؤٹ کیا" },
  ev_pin_locked: { en: "5 wrong PINs: locked for 30 minutes", roman: "5 ghalat PIN: 30 minute ke liye band", ur: "5 غلط پن: 30 منٹ کے لیے بند" },
  staffNote: {
    en: "Staff sign in with the staff password, which the owner sets. There is no PIN to change or reset.",
    roman: "Staff, owner ka set kiya hua staff password istemal karta hai. Badalne ya reset karne ko koi PIN nahi.",
    ur: "عملہ مالک کا مقرر کردہ اسٹاف پاس ورڈ استعمال کرتا ہے۔ بدلنے یا ری سیٹ کرنے کو کوئی پن نہیں۔",
  },
  demoNote: {
    en: "This is a shared demo account: it has no PIN or recovery email.",
    roman: "Yeh mushtarka demo account hai: is ka koi PIN ya recovery email nahi.",
    ur: "یہ مشترکہ ڈیمو اکاؤنٹ ہے: اس کا کوئی پن یا ریکوری ای میل نہیں۔",
  },

  // ---------- /admin: Reset a family's PIN (admins only) ----------
  adminTitle: { en: "Reset a family's PIN", roman: "Kisi khandan ka PIN reset karein", ur: "کسی خاندان کا پن ری سیٹ کریں" },
  adminHint: {
    en: "Only after you have called the number on the account yourself and checked it's them. The code works once, for 24 hours; read it to them on that call.",
    roman: "Sirf tab jab aap ne khud account wale number par call kar ke tasdeeq kar li ho ke yeh wohi hain. Code ek dafa, 24 ghante tak kaam karta hai; usi call par unhein parh kar sunayein.",
    ur: "صرف تب جب آپ نے خود اکاؤنٹ والے نمبر پر کال کر کے تصدیق کر لی ہو کہ یہ وہی ہیں۔ کوڈ ایک بار، 24 گھنٹے تک کام کرتا ہے؛ اسی کال پر انہیں پڑھ کر سنائیں۔",
  },
  find: { en: "Find", roman: "Dhoondein", ur: "ڈھونڈیں" },
  notFound: { en: "No family account has this number.", roman: "Is number ka koi khandan account nahi.", ur: "اس نمبر کا کوئی خاندان اکاؤنٹ نہیں۔" },
  makeCode: { en: "Make a one-time code", roman: "Ek dafa ka code banayein", ur: "ایک بار کا کوڈ بنائیں" },
  codeFor: { en: "Code for {name}", roman: "{name} ke liye code", ur: "{name} کے لیے کوڈ" },
  codeReadOut: {
    en: "Read it to them now. They open the sign-in screen → Forgot your PIN? → I have a code from the team. It won't be shown again.",
    roman: "Abhi unhein parh kar sunayein. Woh sign in screen → PIN bhool gaye? → Mere paas team ka code hai kholein. Yeh dobara nahi dikhega.",
    ur: "ابھی انہیں پڑھ کر سنائیں۔ وہ سائن اِن اسکرین ← پن بھول گئے؟ ← میرے پاس ٹیم کا کوڈ ہے کھولیں۔ یہ دوبارہ نہیں دکھایا جائے گا۔",
  },
  hasEmail: {
    en: "This family has a confirmed recovery email, so they can also reset the PIN themselves.",
    roman: "Is khandan ki tasdeeq shuda recovery email hai, is liye woh khud bhi PIN naya kar sakte hain.",
    ur: "اس خاندان کی تصدیق شدہ ریکوری ای میل ہے، اس لیے وہ خود بھی پن نیا کر سکتے ہیں۔",
  },
  adminError: { en: "Something went wrong. Please try again.", roman: "Kuch ghalat ho gaya. Dobara koshish karein.", ur: "کچھ غلط ہو گیا۔ دوبارہ کوشش کریں۔" },
} satisfies Record<string, Msg>;
