import type { Lang } from "./lang";
import { BELLY_SWOLLEN, BREATH_FAST, FEED_CHOKE, FEED_RE, FEED_SWEAT, FEED_TIRED, forRules } from "./signs";
import { asksToPrevent, injuriesIn, type MinorInjury } from "./injuries";

/**
 * Signs that are not an emergency on their own but need a check now and a doctor the same day. Rules and fixed text
 * only (never AI), like the danger signs in triage.ts, so they work offline on the phone too. Used by the emergency
 * page's "Describe what you see", by Sage (the answer opens with this text; it is read aloud and shared with it), by
 * Sage offline, and by the daily-limit reply. Added 2026-12-11: "he is shivering" got only "no danger sign found".
 * 2026-12-13 (owner: "Is my baby breathing too fast?" got the emergency reply): breathing, feeding effort, tummy and
 * choking on feeds moved here from the emergency rules, each with what the parent can check and do at home now, and
 * the exact signs that mean go now (triage.ts header: the three tiers).
 *
 * 2026-12-23 (QA report): a small burn and a bump on the head, with first aid (sources: injuries.ts header).
 *
 * Sources for the breathing, feeding, tummy and choking texts:
 * - WHO IMCI: count breaths for one full minute; fast breathing is 60+ under 2 months, 50+ at 2-12 months, 40+ at
 *   1-5 years; fast breathing under 2 months is a danger sign (lib/breathing.ts uses the same numbers).
 * - NHS, "When to get urgent medical help for babies and children under 5" (reviewed 2026-08): 999 for breathing very
 *   fast or with difficulty, grunting, sucking in the tummy or chest, pauses, blue or grey colour, very sleepy.
 * - Heart failure signs in babies with Down syndrome (AAP 2022; Down's Syndrome Association): sweating, tiring or
 *   fast breathing during feeds.
 * - Bowel blockage signs (green vomit, swollen tummy with vomiting or no poo) are more common in Down syndrome.
 *
 * Sources for the shivering text:
 * - NICE NG143, fever in under 5s (traffic-light table): shivering fits ("rigors") are amber, to be seen by a doctor
 *   the same day; a fever of 38°C or more in a baby under 3 months, and a rash that does not fade, are red.
 * - WHO IMCI, young infants: a low body temperature is a danger sign.
 * - A fit or not: jitters and shivering stop when the arm or leg is gently held; a fit does not, and may come with the
 *   eyes rolling or the child not responding.
 * Never says "normal" or "don't worry". To be reviewed by a pediatrician with the other fixed medical text.
 */
export type WarningSign = "shivering" | "breathing" | "feeding_effort" | "feeding_choking" | "tummy" | MinorInjury;
/** Accidents: Sage answers with the fixed first aid itself, at once (assistant.ts), not after the AI has thought. */
export const isAccident = (s: WarningSign | null): s is MinorInjury => s === "head_bump" || s === "small_burn";

export const WARNING_TEXT: Record<WarningSign, Record<Lang, string>> = {
  shivering: {
    en: "Shivering often comes with a fever that is starting, so check your child's temperature if you can.\n"
      + "Go to the hospital now or call 1122 if:\n"
      + "• your baby is under 3 months and has a fever (38°C or more), or stays cold even after you warm them (skin to skin, a blanket)\n"
      + "• the shaking is jerky and doesn't stop when you gently hold the arm or leg, or the eyes roll, or your child doesn't respond: this can be a fit\n"
      + "• your child is very sleepy or floppy, isn't feeding, is breathing fast, or has a rash that doesn't fade when you press a glass on it\n"
      + "Otherwise, see a doctor today: shivering with a fever should be checked the same day. Until then, dress your child in light clothes (don't bundle them up) and keep offering milk feeds, and drinks for an older child.",
    roman: "Kapkapi aksar bukhar shuru hone par aati hai, is liye ho sake to bachay ka temperature check karein.\n"
      + "Abhi hospital jayein ya 1122 par call karein agar:\n"
      + "• bacha teen mahine se chhota hai aur use bukhar hai (38 ya zyada), ya garam karne ke baad bhi (seene se laga kar, kambal mein) us ka jism thanda rehta hai\n"
      + "• kaanpna jhatkon jaisa hai aur baazu ya taang ko narmi se pakarne par bhi nahi rukta, ya aankhein ulat rahi hain, ya bacha jawab nahi de raha: yeh daura ho sakta hai\n"
      + "• bacha bohat sust ya dheela hai, doodh nahi pi raha, saans tez hai, ya aise daane hain jo glass dabane se gayab nahi hote\n"
      + "Warna aaj hi doctor ko dikhayein: bukhar ke saath kapkapi ka muaina usi din hona chahiye. Tab tak bachay ko halke kapray pehnayein (zyada na lapetein) aur doodh pilatay rahein, aur baray bachay ko peenay ki cheezein bhi detay rahein.",
    ur: "کپکپی اکثر بخار شروع ہونے پر آتی ہے، اس لیے ہو سکے تو بچے کا درجہ حرارت (تھرمامیٹر سے) دیکھیں۔\n"
      + "ابھی ہسپتال جائیں یا 1122 پر کال کریں اگر:\n"
      + "• بچہ تین مہینے سے چھوٹا ہے اور اسے بخار ہے (38 یا زیادہ)، یا گرم کرنے کے بعد بھی (سینے سے لگا کر، کمبل میں) اس کا جسم ٹھنڈا رہتا ہے\n"
      + "• کانپنا جھٹکوں جیسا ہے اور بازو یا ٹانگ کو نرمی سے پکڑنے پر بھی نہیں رکتا، یا آنکھیں الٹ رہی ہیں، یا بچہ جواب نہیں دے رہا: یہ دورہ ہو سکتا ہے\n"
      + "• بچہ بہت سست یا ڈھیلا ہے، دودھ نہیں پی رہا، سانس تیز ہے، یا ایسے دانے ہیں جو گلاس دبانے سے غائب نہیں ہوتے\n"
      + "ورنہ آج ہی ڈاکٹر کو دکھائیں: بخار کے ساتھ کپکپی کا معائنہ اسی دن ہونا چاہیے۔ تب تک بچے کو ہلکے کپڑے پہنائیں (زیادہ نہ لپیٹیں) اور دودھ پلاتے رہیں، اور بڑے بچے کو پینے کی چیزیں بھی دیتے رہیں۔",
  },
  breathing: {
    en: "To check, count your baby's breaths for one full minute while they are calm or asleep (not crying or feeding): lift the clothes and count each time the tummy or chest rises. Bloom 21's Breathing check (on the Emergency page) times the minute for you.\n"
      + "Go to the hospital now or call 1122 if:\n"
      + "• your baby is under 2 months and you count 60 or more\n"
      + "• the chest or the skin between the ribs pulls in with each breath, or there is grunting or a noisy sound with each breath\n"
      + "• the lips, tongue or face look blue or grey, or the breathing stops for a few seconds at a time\n"
      + "• your baby is not feeding, or is very sleepy and hard to wake\n"
      + "See a doctor today if you count 50 or more (2 to 12 months) or 40 or more (1 to 5 years), and the heart doctor today if your baby has a heart condition and breathes faster than usual. If the count is lower, count again in an hour and once while your baby sleeps. A blocked nose can make breathing sound noisy: a few drops of saline (salt water) in each nostril before feeds can help.",
    roman: "Jaanch ke liye, bachay ki saansein poore ek minute tak ginein jab woh pursukoon ho ya so raha ho (ro ya doodh na pi raha ho): kapra hata kar har baar pet ya seena uthne par ginein. Bloom 21 ki Saans ki jaanch (Emergency safhe par) aap ke liye minute ka waqt rakhti hai.\n"
      + "Abhi hospital jayein ya 1122 par call karein agar:\n"
      + "• bacha 2 mahine se chhota hai aur ginti 60 ya zyada hai\n"
      + "• har saans ke saath seena ya pasliyon ke beech ki jild andar jati hai, ya har saans ke saath kharkharahat ya awaaz hai\n"
      + "• hont, zuban ya chehra neela ya surmai lagta hai, ya saans kuch second ke liye ruk jati hai\n"
      + "• bacha doodh nahi pi raha, ya bohat sust hai aur mushkil se jaagta hai\n"
      + "Aaj hi doctor ko dikhayein agar ginti 50 ya zyada (2 se 12 mahine) ya 40 ya zyada (1 se 5 saal) hai, aur agar bachay ko dil ka masla hai aur saans maamool se tez hai to aaj hi dil ke doctor ko batayein. Ginti kam ho to ek ghante baad aur ek dafa sotay hue dobara ginein. Band naak se saans mein awaaz aa sakti hai: doodh se pehle har nathnay mein namak wale paani (saline) ke chand qatray madad karte hain.",
    ur: "جانچ کے لیے، بچے کی سانسیں پورے ایک منٹ تک گنیں جب وہ پُرسکون ہو یا سو رہا ہو (رو یا دودھ نہ پی رہا ہو): کپڑا ہٹا کر ہر بار پیٹ یا سینہ اٹھنے پر گنیں۔ بلوم 21 کی «سانس کی جانچ» (ایمرجنسی صفحے پر) آپ کے لیے منٹ کا وقت رکھتی ہے۔\n"
      + "ابھی ہسپتال جائیں یا 1122 پر کال کریں اگر:\n"
      + "• بچہ دو مہینے سے چھوٹا ہے اور گنتی 60 یا زیادہ ہے\n"
      + "• ہر سانس کے ساتھ سینہ یا پسلیوں کے بیچ کی جلد اندر جاتی ہے، یا ہر سانس کے ساتھ کھرکھراہٹ یا آواز ہے\n"
      + "• ہونٹ، زبان یا چہرہ نیلا یا سرمئی لگتا ہے، یا سانس چند سیکنڈ کے لیے رک جاتی ہے\n"
      + "• بچہ دودھ نہیں پی رہا، یا بہت سست ہے اور مشکل سے جاگتا ہے\n"
      + "آج ہی ڈاکٹر کو دکھائیں اگر گنتی 50 یا زیادہ (2 سے 12 مہینے) یا 40 یا زیادہ (1 سے 5 سال) ہے، اور اگر بچے کو دل کا مسئلہ ہے اور سانس معمول سے تیز ہے تو آج ہی دل کے ڈاکٹر کو بتائیں۔ گنتی کم ہو تو ایک گھنٹے بعد اور ایک بار سوتے ہوئے دوبارہ گنیں۔ بند ناک سے سانس میں آواز آ سکتی ہے: دودھ سے پہلے ہر نتھنے میں نمکین پانی (سیلائن) کے چند قطرے مدد کرتے ہیں۔",
  },
  feeding_effort: {
    en: "Sweating, getting tired or stopping to rest during feeds can mean the heart is working hard. Heart conditions are common in babies with Down syndrome, so this needs a doctor's check.\n"
      + "Go to the hospital now or call 1122 if:\n"
      + "• the lips, tongue or face look blue or grey\n"
      + "• the chest pulls in with each breath, or your baby is under 2 months and breathes 60 or more times a minute\n"
      + "• your baby is too tired to feed at all, or is very sleepy and hard to wake\n"
      + "Otherwise see a doctor today (the heart doctor if your baby has a heart condition), and ask for a heart scan (echo) if your baby hasn't had one. Until then, give smaller feeds more often, hold your baby fairly upright, let them rest during the feed, and note how long feeds take and how many wet nappies there are.",
    roman: "Doodh peetay waqt paseena aana, thak jana ya ruk ruk kar peena is baat ki nishani ho sakti hai ke dil zyada mehnat kar raha hai. Down syndrome walay bachon mein dil ke masle aam hain, is liye doctor ka muaina zaroori hai.\n"
      + "Abhi hospital jayein ya 1122 par call karein agar:\n"
      + "• hont, zuban ya chehra neela ya surmai lagta hai\n"
      + "• har saans ke saath seena andar jata hai, ya bacha 2 mahine se chhota hai aur ek minute mein 60 ya zyada saansein leta hai\n"
      + "• bacha itna thak gaya hai ke bilkul doodh nahi pi raha, ya bohat sust hai aur mushkil se jaagta hai\n"
      + "Warna aaj hi doctor ko dikhayein (agar bachay ko dil ka masla hai to dil ke doctor ko), aur agar dil ka scan (echo) nahi hua to karwayein. Tab tak thoda thoda aur zyada baar doodh pilayein, bachay ko kuch seedha pakar kar pilayein, beech mein aaram karne dein, aur note karein ke doodh mein kitna waqt lagta hai aur kitne geelay diaper hotay hain.",
    ur: "دودھ پیتے وقت پسینہ آنا، تھک جانا یا رک رک کر پینا اس بات کی نشانی ہو سکتی ہے کہ دل زیادہ محنت کر رہا ہے۔ ڈاؤن سنڈروم والے بچوں میں دل کے مسائل عام ہیں، اس لیے ڈاکٹر کا معائنہ ضروری ہے۔\n"
      + "ابھی ہسپتال جائیں یا 1122 پر کال کریں اگر:\n"
      + "• ہونٹ، زبان یا چہرہ نیلا یا سرمئی لگتا ہے\n"
      + "• ہر سانس کے ساتھ سینہ اندر جاتا ہے، یا بچہ دو مہینے سے چھوٹا ہے اور ایک منٹ میں 60 یا زیادہ سانسیں لیتا ہے\n"
      + "• بچہ اتنا تھک گیا ہے کہ بالکل دودھ نہیں پی رہا، یا بہت سست ہے اور مشکل سے جاگتا ہے\n"
      + "ورنہ آج ہی ڈاکٹر کو دکھائیں (اگر بچے کو دل کا مسئلہ ہے تو دل کے ڈاکٹر کو)، اور اگر دل کا اسکین (ایکو) نہیں ہوا تو کروائیں۔ تب تک تھوڑا تھوڑا اور زیادہ بار دودھ پلائیں، بچے کو کچھ سیدھا پکڑ کر پلائیں، بیچ میں آرام کرنے دیں، اور نوٹ کریں کہ دودھ میں کتنا وقت لگتا ہے اور کتنے گیلے ڈائپر ہوتے ہیں۔",
  },
  feeding_choking: {
    en: "Coughing, gagging or choking during feeds is common in babies with Down syndrome: low muscle tone makes sucking and swallowing harder, and milk can go the wrong way.\n"
      + "Go to the hospital now or call 1122 if your baby:\n"
      + "• can't breathe, cry or cough, or the lips turn blue or grey\n"
      + "• goes floppy or stops responding\n"
      + "See a doctor today if your baby breathes fast or noisily after feeds, or gets a fever or a cough that doesn't go away (milk may have gone into the lungs), and ask for a feeding and swallowing check. Until then: feed with your baby's head higher than the tummy, use a slow-flow teat, pause every few sucks to let your baby breathe, burp often, and keep your baby upright for 20 to 30 minutes after feeds.",
    roman: "Doodh peetay waqt khansi, ubkaai ya gala phansna Down syndrome walay bachon mein aam hai: kamzor pathon ki wajah se choosna aur nigalna mushkil hota hai, aur doodh ghalat raaste ja sakta hai.\n"
      + "Abhi hospital jayein ya 1122 par call karein agar bacha:\n"
      + "• saans nahi le pa raha, ro ya khans nahi sakta, ya hont neelay ya surmai ho jayein\n"
      + "• bilkul dheela par jaye ya jawab dena band kar de\n"
      + "Aaj hi doctor ko dikhayein agar doodh ke baad saans tez ya awaaz wali ho, ya bukhar ya na jaane wali khansi ho jaye (doodh phephron mein ja sakta hai), aur doodh pilane aur nigalne ki jaanch ka kahein. Tab tak: bachay ka sar pet se ooncha rakh kar pilayein, aahista behne wala nipple istemal karein, har chand ghoont ke baad ruk kar saans lene dein, aksar dakaar dilwayein, aur doodh ke baad 20 se 30 minute bachay ko seedha rakhein.",
    ur: "دودھ پیتے وقت کھانسی، ابکائی یا گلا پھنسنا ڈاؤن سنڈروم والے بچوں میں عام ہے: کمزور پٹھوں کی وجہ سے چوسنا اور نگلنا مشکل ہوتا ہے، اور دودھ غلط راستے جا سکتا ہے۔\n"
      + "ابھی ہسپتال جائیں یا 1122 پر کال کریں اگر بچہ:\n"
      + "• سانس نہیں لے پا رہا، رو یا کھانس نہیں سکتا، یا ہونٹ نیلے یا سرمئی ہو جائیں\n"
      + "• بالکل ڈھیلا پڑ جائے یا جواب دینا بند کر دے\n"
      + "آج ہی ڈاکٹر کو دکھائیں اگر دودھ کے بعد سانس تیز یا آواز والی ہو، یا بخار یا نہ جانے والی کھانسی ہو جائے (دودھ پھیپھڑوں میں جا سکتا ہے)، اور دودھ پلانے اور نگلنے کی جانچ کا کہیں۔ تب تک: بچے کا سر پیٹ سے اونچا رکھ کر پلائیں، آہستہ بہنے والا نپل استعمال کریں، ہر چند گھونٹ کے بعد رک کر سانس لینے دیں، اکثر ڈکار دلوائیں، اور دودھ کے بعد 20 سے 30 منٹ بچے کو سیدھا رکھیں۔",
  },
  tummy: {
    en: "A tight or swollen tummy in a baby often comes from wind (gas) or constipation. Bowel problems are more common in Down syndrome, so watch for the signs below.\n"
      + "Go to the hospital now or call 1122 if:\n"
      + "• your baby vomits green or yellow-green, or vomits again and again\n"
      + "• the tummy is swollen and hard and your baby cries in pain, won't feed, or is very sleepy\n"
      + "• there is blood in the poo, or a newborn hasn't passed any poo since birth\n"
      + "Otherwise see a doctor today if the tummy stays swollen or hard, or if your baby hasn't pooped for longer than usual. Until then, burp your baby during and after feeds, gently move the legs in a cycling motion, and rub the tummy in slow circles (clockwise).",
    roman: "Bachay ka pet tight ya phoola hua aksar hawa (gas) ya qabz ki wajah se hota hai. Down syndrome mein aanton ke masle zyada hotay hain, is liye neeche di gayi alamaat par nazar rakhein.\n"
      + "Abhi hospital jayein ya 1122 par call karein agar:\n"
      + "• bacha hari ya peeli-hari ulti karta hai, ya baar baar ulti karta hai\n"
      + "• pet phoola aur sakht hai aur bacha dard se rota hai, doodh nahi peeta, ya bohat sust hai\n"
      + "• pakhane mein khoon hai, ya naye paida hue bachay ne paidaish se ab tak pakhana nahi kiya\n"
      + "Warna aaj hi doctor ko dikhayein agar pet phoola ya sakht rehta hai, ya bachay ne maamool se zyada der tak pakhana nahi kiya. Tab tak doodh ke dauran aur baad mein dakaar dilwayein, taangon ko cycle chalane ki tarah narmi se hilayein, aur pet par ahista ahista gol gol (ghari ki sooyiyon ki taraf) malish karein.",
    ur: "بچے کا پیٹ سخت یا پھولا ہوا اکثر ہوا (گیس) یا قبض کی وجہ سے ہوتا ہے۔ ڈاؤن سنڈروم میں آنتوں کے مسائل زیادہ ہوتے ہیں، اس لیے نیچے دی گئی علامات پر نظر رکھیں۔\n"
      + "ابھی ہسپتال جائیں یا 1122 پر کال کریں اگر:\n"
      + "• بچہ ہری یا پیلی ہری الٹی کرتا ہے، یا بار بار الٹی کرتا ہے\n"
      + "• پیٹ پھولا اور سخت ہے اور بچہ درد سے روتا ہے، دودھ نہیں پیتا، یا بہت سست ہے\n"
      + "• پاخانے میں خون ہے، یا نومولود نے پیدائش سے اب تک پاخانہ نہیں کیا\n"
      + "ورنہ آج ہی ڈاکٹر کو دکھائیں اگر پیٹ پھولا یا سخت رہتا ہے، یا بچے نے معمول سے زیادہ دیر تک پاخانہ نہیں کیا۔ تب تک دودھ کے دوران اور بعد میں ڈکار دلوائیں، ٹانگوں کو سائیکل چلانے کی طرح نرمی سے ہلائیں، اور پیٹ پر آہستہ آہستہ گول گول (گھڑی کی سوئیوں کی سمت) مالش کریں۔",
  },
  head_bump: {
    en: "After a bump on the head or a fall, stay with your child for the next 24 hours and watch them closely.\n"
      + "Go to the hospital now or call 1122 if:\n"
      + "• your child vomits, is very sleepy or hard to wake, seems confused, or has a fit\n"
      + "• your child was knocked out, even for a moment\n"
      + "• the fall was from more than 1 metre, or more than 5 stairs\n"
      + "• blood or clear fluid comes from the ear or nose, or part of the body is weak\n"
      + "• your child has neck pain, holds the head to one side, or walks or uses the hands differently: keep the neck still (the neck bones can be less steady in Down syndrome)\n"
      + "Otherwise have a doctor see your child today. Until then let your child rest, and hold something cold, wrapped in a cloth, on the bump for a few minutes. A tired child may sleep: you don't have to keep them awake.",
    roman: "Sar par chot ya girne ke baad agle 24 ghante bachay ke saath rahein aur us par nazar rakhein.\n"
      + "Abhi hospital jayein ya 1122 par call karein agar:\n"
      + "• bacha ulti kare, bohat ghunoodgi mein ho ya mushkil se jaagay, uljha hua lage, ya daura paray\n"
      + "• bacha thori der ke liye bhi behosh hua ho\n"
      + "• 1 meter ya 5 seerhiyon se zyada oonchai se gira ho\n"
      + "• kaan ya naak se khoon ya saaf paani aaye, ya jism ka koi hissa kamzor ho\n"
      + "• gardan mein dard ho, bacha sar ek taraf rakhe, ya chalne ya haath istemal karne mein farq ho: gardan ko hilne na dein (Down syndrome mein gardan ki haddiyan kam mazboot ho sakti hain)\n"
      + "Warna aaj hi doctor ko dikhayein. Tab tak bachay ko aaram karne dein, aur koi thandi cheez kapray mein lapet kar chot par kuch minute rakhein. Bacha thaka ho to so sakta hai: use jagaye rakhna zaroori nahi.",
    ur: "سر پر چوٹ یا گرنے کے بعد اگلے 24 گھنٹے بچے کے ساتھ رہیں اور اس پر نظر رکھیں۔\n"
      + "ابھی ہسپتال جائیں یا 1122 پر کال کریں اگر:\n"
      + "• بچہ الٹی کرے، بہت غنودگی میں ہو یا مشکل سے جاگے، الجھا ہوا لگے، یا دورہ پڑے\n"
      + "• بچہ تھوڑی دیر کے لیے بھی بے ہوش ہوا ہو\n"
      + "• 1 میٹر یا 5 سیڑھیوں سے زیادہ اونچائی سے گرا ہو\n"
      + "• کان یا ناک سے خون یا صاف پانی آئے، یا جسم کا کوئی حصہ کمزور ہو\n"
      + "• گردن میں درد ہو، بچہ سر ایک طرف رکھے، یا چلنے یا ہاتھ استعمال کرنے میں فرق ہو: گردن کو ہلنے نہ دیں (ڈاؤن سنڈروم میں گردن کی ہڈیاں کم مضبوط ہو سکتی ہیں)\n"
      + "ورنہ آج ہی ڈاکٹر کو دکھائیں۔ تب تک بچے کو آرام کرنے دیں، اور کوئی ٹھنڈی چیز کپڑے میں لپیٹ کر چوٹ پر کچھ منٹ رکھیں۔ بچہ تھکا ہو تو سو سکتا ہے: اسے جگائے رکھنا ضروری نہیں۔",
  },
  small_burn: {
    en: "Cool the burn first: hold it under cool running water for 20 minutes, as soon as you can. Put nothing on it: no ice, toothpaste, oil, butter or cream.\n"
      + "Go to the hospital now or call 1122 if:\n"
      + "• the burn is bigger than your child's hand, or looks deep, white or charred\n"
      + "• it is on the face, neck, genitals or bottom, or has large blisters\n"
      + "• it came from fire, a chemical or electricity\n"
      + "Otherwise have a doctor see the burn today. Until then take off clothing or jewellery near it (nothing that is stuck to the skin), lay clean cling film loosely over it, and don't burst blisters.",
    roman: "Pehle jali hui jagah ko thanda karein: jitni jaldi ho sake use 20 minute thanday behte paani ke neeche rakhein. Us par kuch na lagayein: baraf, toothpaste, tel, makhan ya cream nahi.\n"
      + "Abhi hospital jayein ya 1122 par call karein agar:\n"
      + "• jali hui jagah bachay ke haath (ungliyon samet) se bari ho, ya gehri, safed ya kaali lage\n"
      + "• chehre, gardan, sharmgah ya kulhon par ho, ya baray chhalay hon\n"
      + "• aag, chemical ya bijli se jala ho\n"
      + "Warna aaj hi doctor ko dikhayein. Tab tak us ke aas paas se kapray ya zewar utaar dein (jo jild se chipka ho use nahi), us par saaf plastic wrap halka sa rakhein, aur chhalay na phorein.",
    ur: "پہلے جلی ہوئی جگہ کو ٹھنڈا کریں: جتنی جلدی ہو سکے اسے 20 منٹ ٹھنڈے بہتے پانی کے نیچے رکھیں۔ اس پر کچھ نہ لگائیں: برف، ٹوتھ پیسٹ، تیل، مکھن یا کریم نہیں۔\n"
      + "ابھی ہسپتال جائیں یا 1122 پر کال کریں اگر:\n"
      + "• جلی ہوئی جگہ بچے کے ہاتھ (انگلیوں سمیت) سے بڑی ہو، یا گہری، سفید یا کالی لگے\n"
      + "• چہرے، گردن، شرمگاہ یا کولہوں پر ہو، یا بڑے چھالے ہوں\n"
      + "• آگ، کیمیکل یا بجلی سے جلا ہو\n"
      + "ورنہ آج ہی ڈاکٹر کو دکھائیں۔ تب تک اس کے آس پاس سے کپڑے یا زیور اتار دیں (جو جلد سے چپکا ہو اسے نہیں)، اس پر صاف پلاسٹک ریپ ہلکا سا رکھیں، اور چھالے نہ پھوڑیں۔",
  },
};

/**
 * How Sage uses these signs when the AI is available (owner, 2026-12-23: replies must fit the parent's own question,
 * with at most ONE doctor line, at the end, and only for a genuine concern). The model writes the help, using the full
 * note above (WARNING_TEXT, English) as checked guidance; then one fixed closing line (warningLine) gives the exact
 * signs and numbers. Those numbers never come from the model: the local 4B model changed them ("50+ breaths: go to
 * hospital now", 2026-12-13). Without the AI (offline, daily limit, an error, the emergency page) the full note is shown.
 */
const LINE_RULES = "Your words come first; then the app itself adds one fixed line with the exact signs and numbers that mean the hospital now or a doctor today. So never give a number of breaths or a temperature as a cut-off, never say when to go to a doctor or hospital, never guess whether this child's sign is too much (you cannot see the child), never call it normal, mild or nothing to worry about, and never say only to wait and watch.";
export const WARNING_PROMPT: Record<WarningSign, string> = {
  shivering: `${LINE_RULES} Using the CHECKED GUIDANCE: say what usually causes shivering in a child, how to check it now (temperature; gently holding the shaking arm or leg to see whether it stops), what to do until a doctor has seen the child (light clothes, keep offering feeds or drinks; never wrap up or warm a shivering child), and what to note for the doctor (when it started, the temperature, how feeding is going, that the child has Down syndrome).`,
  breathing: `${LINE_RULES} Using the CHECKED GUIDANCE: explain exactly how to count the breaths for one full minute (calm or asleep, clothes lifted, one rise of the tummy = one breath; Bloom 21's Breathing check on the Emergency page times it), what can make a child breathe faster for a while (crying, feeding, too many clothes, a fever, a cold), what is different in Down syndrome (smaller airways; a heart condition can make breathing faster), how to make breathing easier now (a blocked nose: saline drops before feeds; held upright), and to write down the count and the time.`,
  feeding_effort: `${LINE_RULES} Using the CHECKED GUIDANCE: explain why sweating, tiring or stopping during feeds matters in a baby with Down syndrome (about half are born with a heart condition, and feeding is hard work for the heart), then how to feed until a doctor has seen the baby: smaller feeds more often, held fairly upright, pauses to rest, a softer or slow-flow teat or expressed milk if sucking tires the baby; and what to write down (how long a feed takes, how much, wet nappies, when the sweating starts), plus any heart scan (echo) report to take along.`,
  feeding_choking: `${LINE_RULES} Using the CHECKED GUIDANCE: explain why milk goes the wrong way more easily with low muscle tone, how to feed more safely from the next feed on (head higher than the tummy, slow-flow teat, a pause every few sucks, burping, upright for 20 to 30 minutes afterwards), what shows it is going the wrong way (coughing, watery eyes, a wet gurgly sound), and what to write down or film for a feeding and swallowing check. Never thicken feeds without a specialist's advice.`,
  tummy: `${LINE_RULES} Using the CHECKED GUIDANCE: explain what often makes a baby's tummy tight (wind, constipation, which is common with low muscle tone), what to do now (burping during and after feeds, moving the legs like cycling, slow clockwise tummy circles), and what to note (last poo and what it looked like, vomiting and its colour, feeds, whether the tummy is soft between crying). No medicine or home remedy for the tummy.`,
  head_bump: `${LINE_RULES} Using the CHECKED GUIDANCE: answer the parent's own question about the fall or bump, say what to watch over the next day and how to keep the child comfortable. Never guess whether the injury is serious.`,
  small_burn: `${LINE_RULES} Using the CHECKED GUIDANCE: answer the parent's own question about the burn, and say how to look after it. Never suggest a cream, an ointment or a home remedy.`,
};

/** The one closing line, fixed text in three languages. ageMonths (the child's profile) picks the numbers that apply. */
export function warningLine(sign: WarningSign, lang: Lang, ageMonths: number | null = null): string {
  const young = ageMonths == null ? null : ageMonths < 3;
  const under2 = ageMonths == null ? null : ageMonths < 2;
  const L = (en: string, roman: string, ur: string) => ({ en, roman, ur })[lang];
  switch (sign) {
    case "shivering":
      return young === false
        ? L("Go to the hospital now (1122) if the shaking is jerky and doesn't stop when you gently hold the arm or leg, or if your child doesn't respond, is very sleepy or floppy, or won't drink; otherwise have a doctor see your child today.",
          "Abhi hospital jayein (1122) agar kaanpna jhatkon jaisa ho aur baazu ya taang narmi se pakarne par bhi na rukay, ya bacha jawab na de, bohat sust ya dheela ho, ya kuch na piye; warna aaj hi doctor ko dikhayein.",
          "ابھی ہسپتال جائیں (1122) اگر کانپنا جھٹکوں جیسا ہو اور بازو یا ٹانگ نرمی سے پکڑنے پر بھی نہ رکے، یا بچہ جواب نہ دے، بہت سست یا ڈھیلا ہو، یا کچھ نہ پیے؛ ورنہ آج ہی ڈاکٹر کو دکھائیں۔")
        : L("Go to the hospital now (1122) if your baby is under 3 months and has a fever or stays cold after warming, if the shaking doesn't stop when you gently hold the arm or leg, or if your child doesn't respond, is very sleepy or floppy, or won't feed; otherwise have a doctor see your child today.",
          "Abhi hospital jayein (1122) agar bacha 3 mahine se chhota ho aur use bukhar ho ya garam karne ke baad bhi thanda rahe, ya kaanpna baazu ya taang narmi se pakarne par bhi na rukay, ya bacha jawab na de, bohat sust ya dheela ho, ya doodh na piye; warna aaj hi doctor ko dikhayein.",
          "ابھی ہسپتال جائیں (1122) اگر بچہ 3 مہینے سے چھوٹا ہو اور اسے بخار ہو یا گرم کرنے کے بعد بھی ٹھنڈا رہے، یا کانپنا بازو یا ٹانگ نرمی سے پکڑنے پر بھی نہ رکے، یا بچہ جواب نہ دے، بہت سست یا ڈھیلا ہو، یا دودھ نہ پیے؛ ورنہ آج ہی ڈاکٹر کو دکھائیں۔");
    case "breathing": {
      if (under2 === null) return L(
        "Go to the hospital now (1122) if the chest pulls in with each breath, the lips look blue or grey, your child won't feed or is hard to wake, or a baby under 2 months takes 60 breaths or more in a minute; see a doctor today at 50 or more (2 to 12 months) or 40 or more (1 to 5 years).",
        "Abhi hospital jayein (1122) agar har saans ke saath seena andar jaye, hont neelay ya surmai lagein, bacha doodh na piye ya mushkil se jaagay, ya 2 mahine se chhota bacha ek minute mein 60 ya zyada saansein le; aaj hi doctor ko dikhayein agar ginti 50 ya zyada (2 se 12 mahine) ya 40 ya zyada (1 se 5 saal) ho.",
        "ابھی ہسپتال جائیں (1122) اگر ہر سانس کے ساتھ سینہ اندر جائے، ہونٹ نیلے یا سرمئی لگیں، بچہ دودھ نہ پیے یا مشکل سے جاگے، یا 2 مہینے سے چھوٹا بچہ ایک منٹ میں 60 یا زیادہ سانسیں لے؛ آج ہی ڈاکٹر کو دکھائیں اگر گنتی 50 یا زیادہ (2 سے 12 مہینے) یا 40 یا زیادہ (1 سے 5 سال) ہو۔");
      if (under2) return L(
        "Go to the hospital now (1122) if you count 60 breaths or more in a minute, the chest pulls in with each breath, the lips look blue or grey, or your baby won't feed or is hard to wake.",
        "Abhi hospital jayein (1122) agar ek minute mein 60 ya zyada saansein hon, har saans ke saath seena andar jaye, hont neelay ya surmai lagein, ya bacha doodh na piye ya mushkil se jaagay.",
        "ابھی ہسپتال جائیں (1122) اگر ایک منٹ میں 60 یا زیادہ سانسیں ہوں، ہر سانس کے ساتھ سینہ اندر جائے، ہونٹ نیلے یا سرمئی لگیں، یا بچہ دودھ نہ پیے یا مشکل سے جاگے۔");
      const n = ageMonths! < 12 ? 50 : ageMonths! < 60 ? 40 : null; // WHO IMCI (lib/breathing.ts); no number over 5 years
      return n
        ? L(`Have a doctor see your child today if you count ${n} breaths or more in a minute; go to the hospital now (1122) if the chest pulls in with each breath, the lips look blue or grey, or your child won't feed or drink or is hard to wake.`,
          `Aaj hi doctor ko dikhayein agar ek minute mein ${n} ya zyada saansein hon; abhi hospital jayein (1122) agar har saans ke saath seena andar jaye, hont neelay ya surmai lagein, ya bacha kuch na piye ya mushkil se jaagay.`,
          `آج ہی ڈاکٹر کو دکھائیں اگر ایک منٹ میں ${n} یا زیادہ سانسیں ہوں؛ ابھی ہسپتال جائیں (1122) اگر ہر سانس کے ساتھ سینہ اندر جائے، ہونٹ نیلے یا سرمئی لگیں، یا بچہ کچھ نہ پیے یا مشکل سے جاگے۔`)
        : L("Have a doctor see your child today if the breathing stays faster than usual while resting; go to the hospital now (1122) if the chest pulls in with each breath, the lips look blue or grey, or your child is hard to wake.",
          "Aaj hi doctor ko dikhayein agar aaram ke waqt bhi saans maamool se tez rahe; abhi hospital jayein (1122) agar har saans ke saath seena andar jaye, hont neelay ya surmai lagein, ya bacha mushkil se jaagay.",
          "آج ہی ڈاکٹر کو دکھائیں اگر آرام کے وقت بھی سانس معمول سے تیز رہے؛ ابھی ہسپتال جائیں (1122) اگر ہر سانس کے ساتھ سینہ اندر جائے، ہونٹ نیلے یا سرمئی لگیں، یا بچہ مشکل سے جاگے۔");
    }
    case "feeding_effort": {
      const count = under2 === false ? L("", "", "")
        : under2 ? L("you count 60 breaths or more in a minute, ", "ek minute mein 60 ya zyada saansein hon, ", "ایک منٹ میں 60 یا زیادہ سانسیں ہوں، ")
        : L("a baby under 2 months takes 60 breaths or more in a minute, ", "2 mahine se chhota bacha ek minute mein 60 ya zyada saansein le, ", "2 مہینے سے چھوٹا بچہ ایک منٹ میں 60 یا زیادہ سانسیں لے، ");
      return L(
        `Have a doctor check your baby's heart today, the heart doctor if you have one; go to the hospital now (1122) if the lips look blue or grey, the chest pulls in with each breath, ${count}or your baby is too tired to feed or hard to wake.`,
        `Aaj hi doctor se bachay ka dil check karwayein, dil ka doctor ho to unhi se; abhi hospital jayein (1122) agar hont neelay ya surmai lagein, har saans ke saath seena andar jaye, ${count}ya bacha itna thak jaye ke doodh na piye, ya mushkil se jaagay.`,
        `آج ہی ڈاکٹر سے بچے کا دل چیک کروائیں، دل کا ڈاکٹر ہو تو انہی سے؛ ابھی ہسپتال جائیں (1122) اگر ہونٹ نیلے یا سرمئی لگیں، ہر سانس کے ساتھ سینہ اندر جائے، ${count}یا بچہ اتنا تھک جائے کہ دودھ نہ پیے، یا مشکل سے جاگے۔`);
    }
    case "feeding_choking":
      return L("Call 1122 at once if your baby can't breathe, cry or cough, turns blue or grey, or goes floppy; have a doctor see your baby today if the breathing is fast or noisy after feeds, or a fever or a cough that doesn't go away starts.",
        "Foran 1122 par call karein agar bacha saans na le sake, ro ya khans na sake, neela ya surmai ho jaye, ya dheela par jaye; aaj hi doctor ko dikhayein agar doodh ke baad saans tez ya awaaz wali ho, ya bukhar ya na jaane wali khansi shuru ho.",
        "فوراً 1122 پر کال کریں اگر بچہ سانس نہ لے سکے، رو یا کھانس نہ سکے، نیلا یا سرمئی ہو جائے، یا ڈھیلا پڑ جائے؛ آج ہی ڈاکٹر کو دکھائیں اگر دودھ کے بعد سانس تیز یا آواز والی ہو، یا بخار یا نہ جانے والی کھانسی شروع ہو۔");
    case "head_bump":
      return L("Go to the hospital now (1122) if your child vomits, is very sleepy or hard to wake, has a fit, was knocked out even for a moment, fell from more than 1 metre or 5 stairs, or has neck pain, weakness, or blood or clear fluid from the ear or nose; otherwise have a doctor see your child today.",
        "Abhi hospital jayein (1122) agar bacha ulti kare, bohat ghunoodgi mein ho ya mushkil se jaagay, daura paray, thori der ke liye bhi behosh hua ho, 1 meter ya 5 seerhiyon se zyada oonchai se gira ho, ya gardan mein dard, kamzori, ya kaan ya naak se khoon ya paani ho; warna aaj hi doctor ko dikhayein.",
        "ابھی ہسپتال جائیں (1122) اگر بچہ الٹی کرے، بہت غنودگی میں ہو یا مشکل سے جاگے، دورہ پڑے، تھوڑی دیر کے لیے بھی بے ہوش ہوا ہو، 1 میٹر یا 5 سیڑھیوں سے زیادہ اونچائی سے گرا ہو، یا گردن میں درد، کمزوری، یا کان یا ناک سے خون یا پانی ہو؛ ورنہ آج ہی ڈاکٹر کو دکھائیں۔");
    case "small_burn":
      return L("Go to the hospital now (1122) if the burn is bigger than your child's hand, looks deep, white or charred, has large blisters, is on the face, neck, genitals or bottom, or came from fire, a chemical or electricity; otherwise have a doctor see it today.",
        "Abhi hospital jayein (1122) agar jali hui jagah bachay ke haath se bari ho, gehri, safed ya kaali lage, baray chhalay hon, chehre, gardan, sharmgah ya kulhon par ho, ya aag, chemical ya bijli se jala ho; warna aaj hi doctor ko dikhayein.",
        "ابھی ہسپتال جائیں (1122) اگر جلی ہوئی جگہ بچے کے ہاتھ سے بڑی ہو، گہری، سفید یا کالی لگے، بڑے چھالے ہوں، چہرے، گردن، شرمگاہ یا کولہوں پر ہو، یا آگ، کیمیکل یا بجلی سے جلا ہو؛ ورنہ آج ہی ڈاکٹر کو دکھائیں۔");
    case "tummy":
      return ageMonths != null && ageMonths >= 1
        ? L("Go to the hospital now (1122) for green vomit or vomiting again and again, a hard swollen tummy with crying in pain, blood in the poo, or a child who won't feed or is very sleepy; have a doctor look today if the tummy stays swollen or hard.",
          "Abhi hospital jayein (1122) agar hari ulti ho ya baar baar ulti ho, pet sakht aur phoola ho aur bacha dard se roye, pakhane mein khoon ho, ya bacha doodh na piye ya bohat sust ho; pet phoola ya sakht rahe to aaj hi doctor ko dikhayein.",
          "ابھی ہسپتال جائیں (1122) اگر ہری الٹی ہو یا بار بار الٹی ہو، پیٹ سخت اور پھولا ہو اور بچہ درد سے روئے، پاخانے میں خون ہو، یا بچہ دودھ نہ پیے یا بہت سست ہو؛ پیٹ پھولا یا سخت رہے تو آج ہی ڈاکٹر کو دکھائیں۔")
        : L("Go to the hospital now (1122) for green vomit or vomiting again and again, a hard swollen tummy with crying in pain, blood in the poo, a baby who won't feed or is very sleepy, or a newborn who hasn't passed any poo since birth; have a doctor look today if the tummy stays swollen or hard.",
          "Abhi hospital jayein (1122) agar hari ulti ho ya baar baar ulti ho, pet sakht aur phoola ho aur bacha dard se roye, pakhane mein khoon ho, bacha doodh na piye ya bohat sust ho, ya naye paida hue bachay ne paidaish se ab tak pakhana na kiya ho; pet phoola ya sakht rahe to aaj hi doctor ko dikhayein.",
          "ابھی ہسپتال جائیں (1122) اگر ہری الٹی ہو یا بار بار الٹی ہو، پیٹ سخت اور پھولا ہو اور بچہ درد سے روئے، پاخانے میں خون ہو، بچہ دودھ نہ پیے یا بہت سست ہو، یا نومولود نے پیدائش سے اب تک پاخانہ نہ کیا ہو؛ پیٹ پھولا یا سخت رہے تو آج ہی ڈاکٹر کو دکھائیں۔");
  }
}

/**
 * Drops the model's own "Next step" line from Sage's answer stream (a warning sign's ending is warningLine). The start
 * of each line is held back only while it could still become that line.
 */
const NEXT_MARKERS = ["next step", "agla qadam", "اگلا قدم"];
export class DropNextStep {
  private line = "";
  private mode: "hold" | "pass" | "drop" = "hold";
  push(s: string): string {
    let out = "";
    for (const ch of s) {
      if (ch === "\n") {
        if (this.mode === "hold") out += this.line;
        if (this.mode !== "drop") out += ch;
        this.line = ""; this.mode = "hold";
        continue;
      }
      if (this.mode === "pass") { out += ch; continue; }
      if (this.mode === "drop") continue;
      this.line += ch;
      const head = this.line.replace(/^[\s*_«»"'•\-–—]+/, "").toLowerCase();
      if (!head) continue;
      if (NEXT_MARKERS.some((k) => head.startsWith(k))) { this.mode = "drop"; this.line = ""; }
      else if (!NEXT_MARKERS.some((k) => k.startsWith(head))) { out += this.line; this.line = ""; this.mode = "pass"; }
    }
    return out;
  }
  flush(): string {
    const s = this.mode === "hold" ? this.line : "";
    this.line = ""; this.mode = "hold";
    return s;
  }
}

/**
 * Drops the model's sentences that call the sign normal or tell the parent not to worry, under a warning sign's note
 * (the local model wrote "This is normal at first" under the breathing note, 2026-12-13; §3: never "normal", never
 * "don't worry"). "Not normal" is kept. Each sentence is held until it ends (. ! ? ۔ or a line break).
 */
const REASSURE = [/\bnormal\b/i, /\b(nothing|no need) to worry\b/i, /\bdon'?t worry\b/i, /\bharmless\b/i, /\bnothing serious\b/i, /\b(theek|thik|teek) hai\b/i, /\bfikar (na|mat)\b/i, /\bpareshan (na|mat|hone ki)\b/i, /(نارمل|ٹھیک ہے|فکر نہ|فکر مت|پریشان نہ|پریشان مت)/];
const NOT_NORMAL = /\b(not|isn'?t|aren'?t|never|no longer)\s+(\w+\s+)?normal\b|نارمل نہیں|normal nahi/i;
/**
 * With the heart watch's numbers in hand (assistant.ts), also the same said of the heart or the breathing ("her breathing is
 * stable, a good sign"): the films can't show that. "This can't show that the heart is fine" stays.
 */
const HEART_FINE = [
  /\b(?:good|great|reassuring|encouraging|positive|healthy) (?:sign|news|rate|range)s?\b/i,
  /\b(?:heart(?! (?:doctor|watch|scan|specialist|condition|problem|surgery|operation|team))|breathing(?! (?:tab|check|count))|breaths?|rate)\b[^.!?\n]{0,40}\b(?:is|are|looks?|seems?|sounds?|(?:has|have) been|stay(?:s|ed)?|remain(?:s|ed)?)\s+(?:\w+\s+){0,2}(?:fine|well|good|healthy|stable|okay|ok|safe|under control)\b/i,
  /\b(?:dil|saans\w*|rate)\b[^.!?\n]{0,40}\b(?:theek|thik|teek|sehatmand|stable|ach+[aei]+|normal)\s+(?:hai|hain|lag|chal)|\b(?:ach+i (?:alamat|khabar|nishani)|(?:tasalli|itminan) bakhsh)\b/i,
  /(?:دل|سانس|رفتار)[^۔!؟\n]{0,40}(?:ٹھیک|صحت مند|مستحکم|اچھ[ایے]|نارمل)\s+(?:ہے|ہیں|لگ|چل)|اچھی (?:علامت|خبر|نشانی)|(?:تسلی|اطمینان) بخش/,
];
const NOT_FINE = /\b(?:not|isn'?t|aren'?t|never|no longer)\s+(?:\w+\s+){0,2}(?:fine|well|good|healthy|stable|okay|ok|safe)\b/i;
const SHOWS_NOTHING = /\b(?:doesn'?t|does not|can'?t|cannot|can not)\s+(?:\w+\s+){0,2}(?:mean|show|prove|tell|say|confirm|guarantee)\b|\bmatlab\b[^.!?\n]{0,15}\bnahi\b|\bnahi (?:bata|dikha)\w*|مطلب[^۔!؟\n]{0,15}نہیں|نہیں (?:بتا|دکھا)/i;
const SENTENCE_END = /[.!?۔](?=\s)|\n/;
export class DropReassurance {
  constructor(private heart = false) {}
  private buf = "";
  push(s: string): string {
    this.buf += s;
    let out = "";
    for (;;) {
      const m = SENTENCE_END.exec(this.buf);
      if (!m) break;
      const end = m.index + m[0].length;
      const sentence = this.buf.slice(0, end);
      this.buf = this.buf.slice(end);
      out += this.keep(sentence) ? sentence : sentence.endsWith("\n") ? "\n" : "";
    }
    return out;
  }
  flush(): string {
    const s = this.buf;
    this.buf = "";
    return this.keep(s) ? s : "";
  }
  private keep(s: string): boolean {
    if (this.heart) {
      if (SHOWS_NOTHING.test(s)) return true;
      if (HEART_FINE.some((r) => r.test(s)) && !NOT_FINE.test(s)) return false;
    }
    return !(REASSURE.some((r) => r.test(s)) && !NOT_NORMAL.test(s));
  }
}

/**
 * "If his lips turn blue, have him examined the same day": a danger sign never waits a day (Sage's closing line about a
 * blocked nose, 2026-12-23). In a sentence that names one, the waiting words become "at once", unless it already sends the
 * child at once for it ("…the same day if he drinks less, and to hospital at once for hard breathing"). Each sentence is
 * held until it ends, like above.
 */
const AT_ONCE = /\b(?:at once|immediately|right away|straight ?away|right now|foran|fauran|abhi)\b|فوراً|فورا|فوری|ابھی/i;
const DANGER_NAMED = /\b(?:blue|bluish|gr[ea]y (?:lips|face|skin)|(?:ribs?|chest|skin)\b[^.!?\n]{0,25}\b(?:pull|suck|sink|cav)\w*|(?:pull|suck|sink)(?:s|ing|ed)? in|gasp\w*|grunt\w*|struggl\w* to breathe|stops? breathing|(?:trouble|difficulty|problems?) (?:in |with )?breath\w*|(?:very )?(?:fast|hard|heavy) breathing|breath\w*\b[^.!?\n]{0,15}\b(?:very fast|too fast|hard)|seizures?|has a fit|have a fit|fits|convuls\w*|(?:hard|difficult|impossible) to wake|(?:can't|cannot|won't) (?:be )?w[ao]ke\w*|unconscious|limp|green vomit|vomits? green|neel[aiey]\w*|pasliy\w*|jhatk\w*|daur[aey]\w*|behosh\w*|saans\b[^.!?\n]{0,25}\b(?:mushkil|bohat tez|ruk))\b|نیل[اےی]|پسلی|جھٹک|دورہ|دورے|بے ہوش|بیہوش|مشکل سے جاگ|سانس[^۔!؟\n]{0,25}(?:مشکل|بہت تیز|رک)/i;
const WAITING: [RegExp, string][] = [
  [/\b(?:on |within |by )?(?:the |that )(?:very )?same day\b|\bwithin (?:a|one|24|twenty-four) (?:day|hours)\b|\b(?:today or tomorrow|by tomorrow)(?: at the latest)?\b/gi, "at once"],
  [/\b(?:usi|isi) (?:din|roz)\b|\baaj ya kal\b|\b(?:ek din|24 ghant\w*) ke andar\b/gi, "foran"],
  [/(?:اسی|اُسی) (?:دن|روز)|آج یا کل|(?:ایک دن|24 گھنٹ[ےوں]+) کے اندر/g, "فوراً"],
];
export class DangerNeverWaits {
  private buf = "";
  push(s: string): string {
    this.buf += s;
    let out = "";
    for (let m = SENTENCE_END.exec(this.buf); m; m = SENTENCE_END.exec(this.buf)) {
      const end = m.index + m[0].length;
      out += this.fix(this.buf.slice(0, end));
      this.buf = this.buf.slice(end);
    }
    return out;
  }
  flush(): string {
    const s = this.buf;
    this.buf = "";
    return this.fix(s);
  }
  private fix(s: string): string {
    return DANGER_NAMED.test(s) && !AT_ONCE.test(s) ? WAITING.reduce((x, [re, now]) => x.replace(re, now), s) : s;
  }
}

/** The doctors to show for each sign (hospital cards): a general children's doctor, not the planner's guess. */
export const WARNING_SPECIALTY: Record<WarningSign, string> = {
  shivering: "pediatrics", breathing: "pediatrics", feeding_effort: "pediatric_cardiology", feeding_choking: "pediatrics", tummy: "pediatrics",
  head_bump: "pediatrics", small_burn: "pediatrics",
};

/** `any`: one pattern is enough; `all`: one pattern from every group; `when`: a reading of the whole message. */
type Rule = { id: WarningSign; label: string; any?: RegExp[]; all?: RegExp[][]; when?: (t: string) => boolean };

const RULES: Rule[] = [
  // Accidents first: what to do in the next minutes comes before anything else ("how do I prevent burns?" is not one).
  { id: "small_burn", label: "a burn", when: (t) => injuriesIn(t).minor.includes("small_burn") && !asksToPrevent(t) },
  { id: "head_bump", label: "a bump on the head or a fall", when: (t) => injuriesIn(t).minor.includes("head_bump") && !asksToPrevent(t) },
  { id: "shivering", label: "shivering / shaking", any: [
    /\b(shiver\w*|rigou?rs?|chills|trembl\w*|tremors?|jitter\w*|quiver\w*)\b/i,
    // "he keeps shaking", "shaking all over", "his body shook" — but not shaking something: his head, hands, it, the
    // bottle, a rattle
    /\b(shaking|shakes|shook|shaky)\b(?!\s+(his|her|their|my|the|it|them|this|that|him|hands?|head)\b)(?![^.!?\n]{0,12}\b(toys?|rattle|bottle|cot|crib)\b)/i,
    /\b(kaanp|kanp|kaamp)\w*/i, // kaanp raha hai, kanpta hai, kaampna
    /\bkap\s?kap\w*/i, // kapkapi, kap kapi, kapkapa raha
    /\bthar\s?thar\w*/i,
    /\blara?z\w*/i, // larz raha, laraz, larzish
    /(کانپ|کپکپ|تھرتھر|تھر تھر|لرز)/,
  ]},
  // In this order when a message has several (the first one's note is shown): the most specific first.
  { id: "feeding_choking", label: "coughing or choking during feeds", all: [FEED_CHOKE, FEED_RE] },
  { id: "feeding_effort", label: "sweating or tiring during feeds", all: [[...FEED_SWEAT, ...FEED_TIRED], FEED_RE] },
  { id: "breathing", label: "fast, heavy or noisy breathing", any: BREATH_FAST },
  { id: "tummy", label: "tight or swollen tummy", any: BELLY_SWOLLEN },
];

// A parent describing themselves ("I'm shaking, I'm so scared", "main kaanp rahi hoon") is not the child's sign: those
// words are taken out before the rules run (the child's own signs in the same message still count).
const FIRST_PERSON = [
  /\b(i|i'm|im|i am|i was|i keep|i've been|i have been)\s+(still\s+|just\s+|so\s+|really\s+)?(shiver\w*|shaking|shaky|shook|trembl\w*|jitter\w*|quiver\w*)/gi,
  /\b(main|mein|mai)\s+(bhi\s+|khud\s+)?(\S+\s+){0,2}(kaanp|kanp|kaamp|lara?z)\w*(\s+\S+){0,2}\s+(hoon|hun|hu)\b/gi,
  /میں\s+(بھی\s+|خود\s+)?(\S+\s+){0,2}(کانپ|لرز)\S*(\s+\S+){0,2}\s+ہوں/g,
];

/** The warning signs in a message (none when nothing matches). Emergencies are triage.ts's: check that first. */
export function warningSigns(text: string): { signs: WarningSign[]; matched: string[] } {
  // Read as in triage.ts: apostrophes evened out, doubts and denials ("he doesn't sweat") taken out.
  const t = FIRST_PERSON.reduce((s, re) => s.replace(re, " "), forRules(text));
  const signs: WarningSign[] = [];
  const matched: string[] = [];
  for (const r of RULES) {
    const hit = (r.any?.some((re) => re.test(t)) ?? false) || (r.all?.every((group) => group.some((re) => re.test(t))) ?? false) || (r.when?.(t) ?? false);
    if (hit) { signs.push(r.id); matched.push(r.label); }
  }
  return { signs, matched };
}
