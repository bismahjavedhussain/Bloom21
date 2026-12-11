"use client";
/* Browser storage keys. They were renamed from umeed_* to b21_* with the Bloom 21 rename.
   migrateStorage() moves old values once, because some of them are health data not yet sent to the server:
   questions asked offline and breathing results waiting in the outbox. */

export const KEYS = {
  voice: "b21_voice", // old "voice replies" toggle (replaced by speakBack)
  speakBack: "b21_speak_back", // Read answers aloud: "0" = off (on by default)
  translateEn: "b21_translate_en", // Sage, Urdu families: "1" = show each answer's English translation under it
  themeBeforeNight: "b21_theme_before_night", // the theme to return to when night light goes off
  homeSteps: (childId: string) => `b21_steps_${childId}`, // little steps at home ticked today (on this phone only)
  pendingQuestions: "b21_pending_questions",
  outbox: "b21_outbox_v1",
  breathLast: "b21_breath_last", // sessionStorage
  sageOpen: "b21_sage_open", // sessionStorage: the Sage conversation on screen, restored when the parent comes back to the tab
  chatsPanel: "b21_chats_panel", // cookie: the desktop chats panel is open (1) or closed (0)
  seen: (groupId: string) => `b21_seen_${groupId}`,
  refreshed: "b21_migrated",
};

export function migrateStorage() {
  try {
    if (localStorage.getItem(KEYS.refreshed)) return;
    const moves: [string, string][] = [
      ["umeed_voice", KEYS.voice], ["umeed_pending_questions", KEYS.pendingQuestions], ["umeed_outbox_v1", KEYS.outbox],
    ];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith("umeed_seen_")) moves.push([k, `b21_seen_${k.slice("umeed_seen_".length)}`]);
    }
    for (const [from, to] of moves) {
      const v = localStorage.getItem(from);
      if (v !== null && localStorage.getItem(to) === null) localStorage.setItem(to, v);
      localStorage.removeItem(from);
    }
    localStorage.removeItem("umeed_lang"); // replaced by the language choice (b21_langs cookie)
    const b = sessionStorage.getItem("umeed_breath_last");
    if (b !== null && sessionStorage.getItem(KEYS.breathLast) === null) sessionStorage.setItem(KEYS.breathLast, b);
    sessionStorage.removeItem("umeed_breath_last");
    localStorage.setItem(KEYS.refreshed, "1");
  } catch { /* storage blocked: nothing to migrate */ }
}
