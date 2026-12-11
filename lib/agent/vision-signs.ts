/** Signs the photo check can report, in all three languages. A plain data module, safe in the browser. */
export const VISION_SIGNS = {
  blue_or_grey_lips_or_face: { en: "blue or grey colour of lips/face", roman: "hont/chehre ka neela ya surmai rang", ur: "ہونٹوں یا چہرے کا نیلا یا سرمئی رنگ", level: "emergency" },
  chest_pulling_in: { en: "chest or ribs pulling in with breaths", roman: "saans lete waqt pasliyan andar jana", ur: "سانس لیتے وقت پسلیاں اندر جانا", level: "emergency" },
  yellow_skin_or_eyes: { en: "yellow skin or eyes", roman: "jild ya aankhon ka peela rang", ur: "جلد یا آنکھوں کا پیلا رنگ", level: "urgent" },
  rash_or_spots: { en: "rash or spots", roman: "daane ya dhabbe", ur: "دانے یا دھبے", level: "urgent" },
  bruising: { en: "bruises", roman: "neelay nishan", ur: "نیلے نشان", level: "urgent" },
  white_pupil: { en: "white reflection in the pupil", roman: "aankh ki putli mein safedi", ur: "آنکھ کی پتلی میں سفیدی", level: "urgent" },
  eye_discharge_or_redness: { en: "eye redness or discharge", roman: "aankh mein surkhi ya paani/peep", ur: "آنکھ میں سرخی یا پانی/پیپ", level: "routine" },
  swelling: { en: "swelling", roman: "sujan", ur: "سوجن", level: "urgent" },
  wound_or_burn: { en: "wound or burn", roman: "zakhm ya jalna", ur: "زخم یا جلنا", level: "urgent" },
  very_pale: { en: "very pale skin", roman: "bohat peela/safed rang", ur: "بہت پیلا یا سفید رنگ", level: "urgent" },
} as const;
export type VisionSign = keyof typeof VISION_SIGNS;
