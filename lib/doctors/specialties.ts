import type { Msg } from "@/lib/i18n";

/**
 * Specialist labels in all three languages. A plain data module, safe in the browser (lib/agent/tools.ts imports
 * Prisma, so client components can't import labels from there). Roman Urdu keeps the medical words in English,
 * the way Pakistani parents write them.
 */
/** Every specialty code the directory, the planner and appointments use. */
export const SPECIALTIES = [
  "pediatric_cardiology", "cardiac_surgery", "pediatrics", "genetics", "developmental_pediatrics",
  "endocrinology", "ent", "ophthalmology", "neonatal_icu", "hematology_oncology", "physiotherapy",
  "speech_therapy", "pediatric_surgery", "pediatric_neurology", "gastroenterology",
] as const;
export type Specialty = (typeof SPECIALTIES)[number];
export const isSpecialty = (s: unknown): s is Specialty => typeof s === "string" && (SPECIALTIES as readonly string[]).includes(s);

export const SPECIALTY_LABEL: Record<string, Msg> = {
  pediatric_cardiology: { en: "Pediatric cardiologist (child heart doctor)", roman: "Bachon ke dil ka doctor (pediatric cardiologist)", ur: "بچوں کے دل کا ڈاکٹر" },
  cardiac_surgery: { en: "Pediatric heart surgeon", roman: "Bachon ke dil ka surgeon", ur: "بچوں کے دل کا سرجن" },
  pediatrics: { en: "Pediatrician (child doctor)", roman: "Bachon ka doctor (pediatrician)", ur: "بچوں کا ڈاکٹر" },
  genetics: { en: "Geneticist / genetic counsellor", roman: "Genetics ka mahir (genetic counsellor)", ur: "جینیات کا ماہر" },
  developmental_pediatrics: { en: "Developmental pediatrician", roman: "Nashonuma ka mahir doctor", ur: "نشوونما کا ماہر ڈاکٹر" },
  endocrinology: { en: "Pediatric endocrinologist (thyroid/hormones)", roman: "Thyroid aur hormones ka mahir", ur: "ہارمون اور تھائیرائیڈ کا ماہر" },
  ent: { en: "ENT specialist (ear, nose, throat)", roman: "Kaan, naak, gale ka mahir (ENT)", ur: "ناک، کان، گلے کا ماہر" },
  ophthalmology: { en: "Eye specialist (ophthalmologist)", roman: "Aankhon ka mahir (eye specialist)", ur: "آنکھوں کا ماہر" },
  neonatal_icu: { en: "Neonatal ICU", roman: "Naye bachon ka ICU (NICU)", ur: "نومولود بچوں کا آئی سی یو" },
  hematology_oncology: { en: "Pediatric hematologist (blood specialist)", roman: "Bachon ke khoon ka mahir", ur: "بچوں کے خون کا ماہر" },
  physiotherapy: { en: "Physiotherapist", roman: "Physiotherapist", ur: "فزیوتھراپسٹ" },
  speech_therapy: { en: "Speech therapist", roman: "Speech therapist", ur: "اسپیچ تھراپسٹ" },
  pediatric_surgery: { en: "Pediatric surgeon", roman: "Bachon ka surgeon", ur: "بچوں کا سرجن" },
  pediatric_neurology: { en: "Pediatric neurologist", roman: "Bachon ke dimagh aur asaab ka mahir", ur: "بچوں کے دماغ و اعصاب کا ماہر" },
  gastroenterology: { en: "Pediatric gastroenterologist", roman: "Bachon ke maidey ka mahir", ur: "بچوں کے معدے کا ماہر" },
};
