import type { Lang } from "./lang";
import { BELLY_SWOLLEN, BREATH_FAST, FEED_CHOKE, FEED_RE, FEED_SWEAT, FEED_TIRED } from "./signs";

/**
 * Signs that are not an emergency on their own but need a check now and a doctor the same day. Rules and fixed text
 * only (never AI), like the danger signs in triage.ts, so they work offline on the phone too. Used by the emergency
 * page's "Describe what you see", by Sage (the answer opens with this text; it is read aloud and shared with it), by
 * Sage offline, and by the daily-limit reply. Added 2026-12-11: "he is shivering" got only "no danger sign found".
 * 2026-12-13 (owner: "Is my baby breathing too fast?" got the emergency reply): breathing, feeding effort, tummy and
 * choking on feeds moved here from the emergency rules, each with what the parent can check and do at home now, and
 * the exact signs that mean go now (triage.ts header: the three tiers).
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
export type WarningSign = "shivering" | "breathing" | "feeding_effort" | "feeding_choking" | "tummy";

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
};

/**
 * For Sage's model: what the fixed note already says, so its own words neither repeat nor contradict it (the local
 * model answered "keep warm" and "if it's just mild, watch closely" under the shivering note, 2026-12-11).
 */
// The local 4B model repeated the note's list and changed its numbers ("50+ breaths: go to hospital now", 2026-12-13)
// when only told not to: so it gets a plain brief of what to write, and what never to write.
const NOTE_RULES = "For this answer, the usual format (home steps, warning signs, a next step) does NOT apply: the note above your words already gives the steps and the warning signs. Your words must add to the note, not repeat it. Never write a list or bullet points, never give any number of breaths or temperatures, never tell the parent when to go to hospital or call 1122 (the note already does, and a second version confuses), never guess whether this baby's breathing or sign is too much (you cannot see the baby), never mention the danger signs (blue or grey colour, the chest or ribs pulling in, grunting, pauses, not feeding, very sleepy: the note covers them), never call the sign normal, mild or nothing to worry about, and never say only to wait and watch. Do not write a 'Next step' line: a fixed one is added after your words.";
export const WARNING_PROMPT: Record<WarningSign, string> = {
  shivering: "Your words are shown right after a fixed note that already says: check the child's temperature; go to the hospital now or call 1122 if the baby is under 3 months with a fever or stays cold after warming, if the shaking looks like a fit (jerky, does not stop when the arm or leg is held, eyes rolling, not responding), or if the child is very sleepy, floppy, not feeding, breathing fast or has a rash that does not fade; otherwise see a doctor today; until then light clothes (do not bundle up) and keep offering feeds. Do not repeat any of this and do not contradict it: never advise wrapping up or warming a shivering child, never call the shivering mild, and never say to wait and watch. Do not write a 'Next step' line: a fixed one is added after your words. In 3-5 short sentences, say what usually causes it (often a fever starting with an infection) and what to tell the doctor: when it started, the temperature, how feeding is going, and that the child has Down syndrome.",
  breathing: `Your words are shown right after a fixed note that already says: count the breaths for one full minute while the baby is calm or asleep (Bloom 21's Breathing check times it); go to the hospital now or call 1122 if a baby under 2 months has 60 or more, the chest or ribs pull in, there is grunting or a noise with each breath, the lips are blue or grey, the breathing pauses, or the baby is not feeding or very sleepy; see a doctor today at 50 or more (2-12 months) or 40 or more (1-5 years), and the heart doctor if the baby has a heart condition; otherwise count again later; saline drops help a blocked nose. ${NOTE_RULES} Write 3-4 short, warm sentences of plain text, in this order: 1) all babies breathe much faster than adults, and a newborn's breathing is often uneven, speeding up and slowing down with short pauses, which is why counting for a full minute matters; 2) what commonly makes a baby breathe faster for a while: crying, feeding, a warm room or too many clothes, a fever, or a cold and blocked nose; 3) in Down syndrome the nose and airways are smaller, so colds and noisy breathing are common, and a heart condition can make breathing faster, so a change is worth telling the doctor about; 4) write down the count and the time, so the doctor can compare.`,
  feeding_effort: `Your words are shown right after a fixed note that already says: sweating or tiring during feeds can mean the heart is working hard, which matters in Down syndrome; go to the hospital now or call 1122 if the lips are blue or grey, the chest pulls in, a baby under 2 months breathes 60 or more a minute, or the baby is too tired to feed or very sleepy; otherwise see a doctor today (the heart doctor if there is a heart condition) and ask for a heart scan (echo) if there hasn't been one; meanwhile smaller, more frequent feeds, fairly upright, with rests, and note feed times and wet nappies. ${NOTE_RULES} Write 3-4 short, warm sentences of plain text, in this order: 1) about half of babies with Down syndrome are born with a heart condition (such as a hole in the heart, AVSD), which can make feeding hard work; 2) feeding help: a softer or special teat, and expressed breast milk in a bottle if sucking at the breast tires the baby; 3) ask the doctor whether higher-calorie feeds would help, and have the baby weighed regularly; 4) bring any heart scan (echo) report to the doctor.`,
  feeding_choking: `Your words are shown right after a fixed note that already says: coughing or choking on feeds is common in Down syndrome (low muscle tone); call 1122 if the baby can't breathe, cry or cough, turns blue or grey, or goes floppy; see a doctor today for fast or noisy breathing after feeds, a fever or a lasting cough, and ask for a feeding and swallowing check; meanwhile head higher than the tummy, slow-flow teat, pauses every few sucks, burp often, upright 20-30 minutes after feeds. ${NOTE_RULES} Write 3-4 short, warm sentences of plain text, in this order: 1) signs that milk may be going the wrong way: coughing, watery eyes or a wet, gurgly sound during feeds; 2) reflux (milk coming back up) is also common in Down syndrome and can cause coughing; 3) a speech and language therapist or feeding specialist can watch a feed and suggest positions or thicker feeds, and feeds should never be thickened without their advice; 4) many babies feed more easily as their muscles get stronger.`,
  tummy: `Your words are shown right after a fixed note that already says: a tight or swollen tummy often comes from wind or constipation; go to the hospital now or call 1122 for green or repeated vomiting, a swollen hard tummy with crying in pain, not feeding or very sleepy, blood in the poo, or a newborn with no poo since birth; otherwise see a doctor today if the tummy stays swollen or hard or there has been no poo for longer than usual; meanwhile burping, cycling the legs and clockwise tummy rubs. ${NOTE_RULES} Write 3-4 short, warm sentences of plain text, in this order: 1) how often babies poo varies a lot, and breastfed babies may go several days without one after the first weeks; 2) constipation is common in Down syndrome because of low muscle tone, and sometimes a slow thyroid, so the thyroid test on the checkup plan matters; 3) for a baby on solid food, water, fruit and vegetables help; 4) ask the doctor before giving any medicine or home remedy for the tummy.`,
};

/**
 * The answer's highlighted "Next step" line for each sign: fixed, because the model's own one under the shivering note
 * said "keep the baby warm and watch closely" (local model, 2026-12-11). Sage drops the model's line from the stream.
 */
const NEXT_TODAY = {
  en: "Next step: see a doctor today, and go to the hospital now if any sign in the list above appears.",
  roman: "Agla qadam: aaj hi doctor ko dikhayein, aur upar di gayi koi bhi alamat ho to abhi hospital jayein.",
  ur: "«اگلا قدم:» آج ہی ڈاکٹر کو دکھائیں، اور اوپر دی گئی کوئی بھی علامت ہو تو ابھی ہسپتال جائیں۔",
};
export const WARNING_NEXT: Record<WarningSign, Record<Lang, string>> = {
  shivering: NEXT_TODAY,
  breathing: {
    en: "Next step: count your baby's breaths for one full minute now, then follow the numbers above; go to the hospital now if any sign in the list appears.",
    roman: "Agla qadam: abhi bachay ki saansein poore ek minute tak ginein, phir upar diye gaye number dekhein; list mein se koi alamat ho to abhi hospital jayein.",
    ur: "«اگلا قدم:» ابھی بچے کی سانسیں پورے ایک منٹ تک گنیں، پھر اوپر دیے گئے نمبر دیکھیں؛ فہرست میں سے کوئی علامت ہو تو ابھی ہسپتال جائیں۔",
  },
  feeding_effort: NEXT_TODAY,
  feeding_choking: {
    en: "Next step: ask your baby's doctor for a feeding and swallowing check, and call 1122 at once if your baby can't breathe or turns blue.",
    roman: "Agla qadam: bachay ke doctor se doodh pilane aur nigalne ki jaanch ka kahein, aur agar bacha saans na le sake ya neela ho jaye to foran 1122 par call karein.",
    ur: "«اگلا قدم:» بچے کے ڈاکٹر سے دودھ پلانے اور نگلنے کی جانچ کا کہیں، اور اگر بچہ سانس نہ لے سکے یا نیلا ہو جائے تو فوراً 1122 پر کال کریں۔",
  },
  tummy: {
    en: "Next step: see a doctor today if the tummy stays swollen or hard, and go to the hospital now if any sign in the list above appears.",
    roman: "Agla qadam: agar pet phoola ya sakht rahe to aaj hi doctor ko dikhayein, aur upar di gayi koi bhi alamat ho to abhi hospital jayein.",
    ur: "«اگلا قدم:» اگر پیٹ پھولا یا سخت رہے تو آج ہی ڈاکٹر کو دکھائیں، اور اوپر دی گئی کوئی بھی علامت ہو تو ابھی ہسپتال جائیں۔",
  },
};

/**
 * Drops the model's own "Next step" line from Sage's answer stream (a warning sign's next step is WARNING_NEXT). The
 * start of each line is held back only while it could still become that line.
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
export class DropReassurance {
  private buf = "";
  push(s: string): string {
    this.buf += s;
    let out = "";
    for (;;) {
      const m = /[.!?۔](?=\s)|\n/.exec(this.buf);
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
    return !(REASSURE.some((r) => r.test(s)) && !NOT_NORMAL.test(s));
  }
}

/** The doctors to show for each sign (hospital cards): a general children's doctor, not the planner's guess. */
export const WARNING_SPECIALTY: Record<WarningSign, string> = {
  shivering: "pediatrics", breathing: "pediatrics", feeding_effort: "pediatric_cardiology", feeding_choking: "pediatrics", tummy: "pediatrics",
};

/** `any`: one pattern is enough; `all`: one pattern from every group. */
type Rule = { id: WarningSign; label: string; any?: RegExp[]; all?: RegExp[][] };

const RULES: Rule[] = [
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
  // Phone keyboards insert curly apostrophes ("doesn’t"): normalised as in triage.ts.
  const t = FIRST_PERSON.reduce((s, re) => s.replace(re, " "), text.normalize("NFC").replace(/[‘’ʼ`]/g, "'"));
  const signs: WarningSign[] = [];
  const matched: string[] = [];
  for (const r of RULES) {
    const hit = (r.any?.some((re) => re.test(t)) ?? false) || (r.all?.every((group) => group.some((re) => re.test(t))) ?? false);
    if (hit) { signs.push(r.id); matched.push(r.label); }
  }
  return { signs, matched };
}
