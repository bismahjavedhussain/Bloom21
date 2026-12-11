/**
 * "Right now…" moments on Sage's welcome (user, 2026-12-11): the parent can say what moment they're in, and Sage
 * tailors the answer. Only these fixed ids travel to the server, which turns them into a fixed English note for the
 * prompt. A moment never changes urgency: danger signs (triage.ts) and a parent in crisis (parentSupport.ts) are
 * always checked on the parent's own words.
 */
export const MOMENT_IDS = ["tired", "feeding", "play", "doctor"] as const;
export type MomentId = (typeof MOMENT_IDS)[number];
export const isMoment = (x: unknown): x is MomentId => typeof x === "string" && (MOMENT_IDS as readonly string[]).includes(x);

export const MOMENT_CONTEXT: Record<MomentId, string> = {
  tired: "The parent picked the moment \"Tired & overwhelmed\". Be especially warm and calm: say that this is hard and that it is not their fault, keep every step small and doable today, include one step for the parent's own rest or support (family sharing the load, the Bloom 21 parent community), and never blame or lecture.",
  feeding: "The parent picked the moment \"Feeding time\": they may be feeding the baby right now. Keep it short and practical, with steps that work while holding a baby.",
  play: "The parent picked the moment \"Play & exercise\": favour simple, safe play and movement ideas for home that suit the child's age.",
  doctor: "The parent picked the moment \"Doctor question\": help them prepare for or understand a visit, and say what to ask the doctor.",
};
