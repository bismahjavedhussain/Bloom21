/**
 * What a parent looks for on the Doctors tab: a short chip label per specialty (the long names are in
 * specialties.ts). Order follows how often families need them. Plain module, safe in the browser.
 */
import { Activity, Baby, Dna, Droplet, Ear, Eye, HeartPulse, MessagesSquare, PersonStanding, Sprout, Stethoscope, type LucideIcon } from "lucide-react";
import type { Msg } from "@/lib/i18n";
import type { Hue } from "@/components/ui/Card";

/** hue: the colour of the need's icon dot (choices are told apart by colour and icon, never colour alone). */
export interface Need { id: string; label: Msg; icon: LucideIcon; hue: Hue }

export const NEEDS: Need[] = [
  { id: "pediatrics", label: { en: "Child doctor", roman: "Bachon ka doctor", ur: "بچوں کا ڈاکٹر" }, icon: Stethoscope, hue: "sky" },
  { id: "pediatric_cardiology", label: { en: "Heart", roman: "Dil", ur: "دل" }, icon: HeartPulse, hue: "rose" },
  { id: "neonatal_icu", label: { en: "Newborn ICU", roman: "Naye bachon ka ICU", ur: "نومولود آئی سی یو" }, icon: Baby, hue: "lav" },
  { id: "ent", label: { en: "Ear, nose, throat", roman: "Kaan, naak, gala", ur: "کان، ناک، گلا" }, icon: Ear, hue: "teal" },
  { id: "ophthalmology", label: { en: "Eyes", roman: "Aankhein", ur: "آنکھیں" }, icon: Eye, hue: "cyan" },
  { id: "endocrinology", label: { en: "Thyroid, hormones", roman: "Thyroid, hormones", ur: "تھائیرائیڈ، ہارمون" }, icon: Activity, hue: "amber" },
  { id: "physiotherapy", label: { en: "Physiotherapy", roman: "Physiotherapy", ur: "فزیوتھراپی" }, icon: PersonStanding, hue: "mint" },
  { id: "speech_therapy", label: { en: "Speech therapy", roman: "Speech therapy", ur: "اسپیچ تھراپی" }, icon: MessagesSquare, hue: "violet" },
  { id: "developmental_pediatrics", label: { en: "Development", roman: "Nashonuma", ur: "نشوونما" }, icon: Sprout, hue: "lime" },
  { id: "hematology_oncology", label: { en: "Blood", roman: "Khoon", ur: "خون" }, icon: Droplet, hue: "rose" },
  { id: "genetics", label: { en: "Genetics", roman: "Genetics", ur: "جینیات" }, icon: Dna, hue: "indigo" },
];

export const needLabel = (id: string): Msg | null => NEEDS.find((n) => n.id === id)?.label ?? null;
