import type { Lang, Msg } from "@/lib/i18n";
import type { Source } from "./Rich";
import type { Facility } from "@/components/doctors/FacilityCard";

/** The "meta" event from /api/chat (see AssistantEvent in lib/agent/assistant.ts). */
export interface Meta {
  lang: Lang;
  /** The languages this answer is written in (Urdu, plus English when "Translate to English" is on). */
  langs: Lang[];
  /** The parent's question in Urdu script, when they typed Roman Urdu (their bubble then shows it). */
  question?: string;
  triage: { level: "emergency" | "urgent" | "none"; matched: string[]; source: string };
  /** A sign that needs a doctor today (lib/agent/warnings.ts): its fixed text opens the answer. */
  warning?: string | null;
  specialists: Facility[];
  specialty: string | null;
  specialtyLabel: Msg | null;
  sources: Source[];
  checklist: { title: string; titleUr: string; critical: boolean; code?: string }[] | null;
  callbackId?: string;
  photo?: { analysed: boolean; description: string; signs: string[]; signCodes: string[]; quality: "good" | "poor"; level: "emergency" | "urgent" | "none"; isChildPhoto: boolean } | null;
  /** Set when the child's saved test reports were part of this answer's context. */
  reports?: { count: number; childId: string; childName: string | null } | null;
  /** Set when the child's heart watch was part of this answer, or its fixed line is in it. */
  heart?: { childId: string; childName: string | null } | null;
  /** Answered from the app guide (a "how do I use this screen" question asked of the Sage helper). */
  appHelp?: boolean;
  /** The parent asked where to go: the Doctors tab is offered, also when the directory has no match. */
  asksWhere?: boolean;
  /** A parent in crisis: the fixed support reply (lib/agent/parentSupport.ts). */
  parentSupport?: boolean;
}

/** photoNote: a photo was sent with this question; photos are never kept, so a reopened chat shows a note instead. */
export interface UserMsg { id: string; role: "user"; text: string; image?: string; photoNote?: boolean }

/** A Sage answer, in every chosen language. pendingLangs are still translating; failedLangs didn't pass the checks. */
export interface SageMsg {
  id: string;
  role: "assistant";
  texts: Partial<Record<Lang, string>>;
  emergency: Partial<Record<Lang, string>>;
  pendingLangs: Lang[];
  failedLangs: Lang[];
  meta?: Meta;
  pending?: boolean;
  error?: boolean;
  tookMs?: number;
  /** The source numbers the answer used (a spoken answer has none in its text). */
  cited?: number[];
  queued?: boolean;
  question?: string;
}

export type ChatMsg = UserMsg | SageMsg;
