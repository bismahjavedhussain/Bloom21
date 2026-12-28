/**
 * Run every Bloom 21 test suite and print a summary.   npm run test:all
 * Needs: the app running (npm run dev), Ollama with the models, and SHOW_DEV_OTP=true (demo sign-in).
 * The offline suite also needs the production server (npm run prod:test, port 3001); without it, that suite is skipped.
 * Add --quick to skip the slow AI evaluation.
 */
const { spawnSync } = require("node:child_process");

const quick = process.argv.includes("--quick");
const PROD = process.env.E2E_PROD_BASE || "http://localhost:3001";
const SUITES = [
  ["Every string in English, Roman Urdu and Urdu (unit)", "npx", ["tsx", "scripts/test-i18n.ts"]],
  ["Add-to-home-screen card schedule (unit)", "npx", ["tsx", "scripts/test-install-card.ts"]],
  ["Answers stay in their own script (unit)", "npx", ["tsx", "scripts/test-script.ts"]],
  ["Model layer: reasoning blocks never shown (unit)", "npx", ["tsx", "scripts/test-llm.ts"]],
  ["Fair use on the free plan (unit)", "npx", ["tsx", "scripts/test-fairuse.ts"]],
  ["Colour contrast: light, dark and night light (unit)", "npx", ["tsx", "scripts/test-contrast.ts"]],
  ["Breathing rules (unit)", "npx", ["tsx", "scripts/test-breathing.ts"]],
  ["Heart watch rules (unit)", "npx", ["tsx", "scripts/test-heart.ts"]],
  ["Sage and the heart watch: what she is told, the fixed lines (stand-in model)", "npx", ["tsx", "--env-file=.env", "scripts/test-heart-sage.ts"]],
  ["Breathing video model on made-up clips (unit)", "python", ["-I", "ml/test_rr.py"]],
  ["Report rules: flags, urgent results, Sage's summary (unit)", "npx", ["tsx", "scripts/test-reports.ts"]],
  ["Sage helper questions, app guide, speech-to-text (unit)", "npx", ["tsx", "scripts/test-helper-stt.ts"]],
  ["Parent in crisis: fixed support reply, new breathing rules (unit)", "npx", ["tsx", "scripts/test-parent-support.ts"]],
  ["Signs that need a doctor today, e.g. shivering (unit)", "npx", ["tsx", "scripts/test-warnings.ts"]],
  ["Accidents: swallowed, burns, falls, what the doctor is told (unit)", "npx", ["tsx", "scripts/test-injuries.ts"]],
  ["Photo questions: what the AI saw, never \"all is well\" (unit)", "npx", ["tsx", "scripts/test-photo.ts"]],
  ["Help first, hospital when serious: emergencies vs worries vs questions (unit)", "npx", ["tsx", "scripts/test-triage-balance.ts"]],
  ["Sage's answers: questions back, one doctor line, real sources, the home-care guides (unit)", "npx", ["tsx", "scripts/test-followup.ts"]],
  ["Phone numbers said aloud are written in digits (unit)", "npx", ["tsx", "scripts/test-spoken-digits.ts"]],
  ["Community tags: 'Mother · Boy, 7 years' (unit)", "npx", ["tsx", "scripts/test-community-tag.ts"]],
  ["Membership: 2000 PKR a month, renewals, collaboration codes (unit)", "npx", ["tsx", "scripts/test-membership.ts"]],
  ["Staff accounts from the settings: admins, health workers, passwords (unit)", "npx", ["tsx", "scripts/test-staff.ts"]],
  ["Partner organisations: codes, their own password, what their health workers see (unit)", "npx", ["tsx", "scripts/test-partners.ts"]],
  ["Sealed chats: the chat key, PIN change, forgotten-PIN reset (unit)", "npx", ["tsx", "scripts/test-chatkey.ts"]],
  ["Danger-sign rules on all test questions", "npx", ["tsx", "--env-file=.env", "scripts/eval.ts", "--triage-only"]],
  ["Location & hospital suggestions", "npx", ["tsx", "--env-file=.env", "scripts/test-location.ts", "--full"]],
  ["Onboarding & remembered sign-in", "node", ["tests/e2e/onboarding.cjs"]],
  ["Paid membership: bank, card, admin confirms, renewals", "node", ["tests/e2e/membership.cjs"]],
  ["Languages & layout", "node", ["tests/e2e/i18n.cjs"]],
  ["Quick settings: 'All settings' always opens", "node", ["tests/e2e/quick-settings.cjs"]],
  ["No cut text at large text sizes (every screen, EN and UR)", "node", ["tests/e2e/textfit.cjs"]],
  ["Emergency help (no account, offline)", "node", ["tests/e2e/emergency.cjs"]],
  ["Security & privacy", "node", ["tests/e2e/security.cjs"]],
  ["Privacy policy, account deletion, Android app link", "node", ["tests/e2e/account.cjs"]],
  ["Community group chat (multi-user)", "node", ["tests/e2e/community.cjs"]],
  ["Play safety tools: block members, report Sage answers", "node", ["tests/e2e/play-safety.cjs"]],
  ["Account recovery: forgot PIN (email link, team code), change PIN, other phones, activity", "node", ["tests/e2e/account-recovery.cjs"]],
  ["Community voice notes", "node", ["tests/e2e/voice-notes.cjs"]],
  ["Quick fill on the registration form", "node", ["tests/e2e/quick-fill.cjs"]],
  ["Registry journey", "node", ["tests/e2e/registry.cjs"]],
  ["Partner organisations: their families and health workers only", "node", ["tests/e2e/partners.cjs"]],
  ["Sealed chats: only the family's phone reads them; the team never sees them", "node", ["tests/e2e/chat-privacy.cjs"]],
  ["Doctors finder & appointments", "node", ["tests/e2e/doctors.cjs"]],
  ["Breathing check (browser)", "node", ["tests/e2e/breathing.cjs"]],
  ["Heart watch: weekly film, the child's own usual, the doctor's page (browser)", "node", ["tests/e2e/heart.cjs"]],
  ["Voice (app side)", "node", ["tests/e2e/voice-ui.cjs"]],
  ["Voice typing with Google's real speech service (Chrome, online)", "node", ["tests/voice/stt-roundtrip.cjs"]],
  ["Photo questions", "node", ["tests/e2e/photo.cjs"]],
  ["Report archive (photo, PDF, Sage, privacy)", "node", ["tests/e2e/reports.cjs"]],
  ["Sage chat history (switch tabs, leave mid-answer, reopen, delete)", "node", ["tests/e2e/sage-history.cjs"]],
  ["Sage helper on every screen, chats panel", "node", ["tests/e2e/sage-helper.cjs"]],
  ["A website on a PC, an app on a phone: menu, columns, dialogs, no sideways scrolling", "node", ["tests/e2e/pc-layout.cjs"]],
  ["Offline mode (production build)", "node", ["tests/e2e/offline.cjs"], { needsProd: true }],
  ...(quick ? [] : [["AI assistant evaluation (all cases)", "npx", ["tsx", "--env-file=.env", "scripts/eval.ts"]]]),
];

(async () => {
  let prodUp = false;
  try { prodUp = (await fetch(PROD, { signal: AbortSignal.timeout(3000) })).ok; } catch { prodUp = false; }

  const results = [];
  for (const [name, cmd, args, opts = {}] of SUITES) {
    console.log(`\n=== ${name} ===`);
    if (opts.needsProd && !prodUp) {
      console.log(`  (skipped: no production server at ${PROD}. Start it with: npm run prod:test)`);
      results.push({ name, ok: true, skipped: true, secs: 0 });
      continue;
    }
    const t0 = Date.now();
    const res = spawnSync(cmd, args, { stdio: "inherit", shell: process.platform === "win32", env: opts.needsProd ? { ...process.env, E2E_BASE: PROD } : process.env });
    results.push({ name, ok: res.status === 0, secs: Math.round((Date.now() - t0) / 1000) });
  }
  console.log("\n================ SUMMARY ================");
  for (const r of results) console.log(`${r.skipped ? "SKIP" : r.ok ? "PASS" : "FAIL"}  ${r.name}  (${r.secs}s)`);
  if (results.some((r) => !r.ok)) process.exitCode = 1;
})();
