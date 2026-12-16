"use client";
import { useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { History, KeyRound, LoaderCircle, LogOut, Mail, ShieldCheck } from "lucide-react";
import { fmt, fmtDate, fmtTime, same, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { List, ListRow } from "@/components/ui/List";
import { IconChip } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { TextField } from "@/components/ui/TextField";

const A = S.account;
const O = S.onboarding;
const PIN_RE = /^\d{4,6}$/;
const EVENT_LABEL: Record<string, Msg> = {
  signed_up: A.ev_signed_up, pin_changed: A.ev_pin_changed, pin_reset_email: A.ev_pin_reset_email, pin_reset_code: A.ev_pin_reset_code,
  reset_code_made: A.ev_reset_code_made, email_verified: A.ev_email_verified, email_removed: A.ev_email_removed,
  signed_out_others: A.ev_signed_out_others, pin_locked: A.ev_pin_locked,
};

export type AccountSecurityProps = {
  kind: "family" | "staff" | "demo";
  emailOn: boolean;
  email: string | null; // the confirmed recovery email
  pendingEmail?: string | null; // masked: a confirmation link sent there (e.g. at sign-up) that hasn't been opened yet
  otherSessions: number;
  events: { type: string; at: string }[];
};

/** A sheet in a portal: a transformed ancestor would pin a fixed sheet off screen (CLAUDE.md §9). */
function PortalSheet(props: React.ComponentProps<typeof Sheet>) {
  return props.open ? createPortal(<Sheet {...props} />, document.body) : null;
}

/**
 * Settings → Account and security (lib/recovery.ts): the recovery email, changing the PIN, signing out other phones,
 * and the account's recent activity. Staff and the shared demo accounts have no PIN or recovery email.
 */
export function AccountSecurity({ kind, emailOn, email, pendingEmail = null, otherSessions, events }: AccountSecurityProps) {
  const tx = useTx();
  const langs = useLangs();
  const router = useRouter();
  const [sheet, setSheet] = useState<"email" | "pin" | null>(null);
  const [notice, setNotice] = useState<Msg | null>(null);
  const [others, setOthers] = useState(otherSessions);
  const [busy, setBusy] = useState(false);

  // recovery email sheet
  const [newEmail, setNewEmail] = useState("");
  const [emailErr, setEmailErr] = useState<Msg | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  // change PIN sheet
  const [cur, setCur] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [pinErrs, setPinErrs] = useState<Record<string, Msg | null>>({});

  const family = kind === "family";

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(newEmail.trim())) { setEmailErr(A.errEmail); return; }
    setBusy(true); setEmailErr(null);
    try {
      const res = await fetch("/api/account/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: newEmail }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setEmailErr(j.code === "bad_email" ? A.errEmail : j.code === "too_many" ? A.errTooMany : j.code === "email_off" ? A.emailNotReady : A.errSend); return; }
      setSentTo(j.sentTo || newEmail);
    } catch {
      setEmailErr(S.common.serverDown);
    } finally {
      setBusy(false);
    }
  }

  async function removeEmail() {
    if (!window.confirm(tx(A.removeEmailConfirm, "\n\n"))) return;
    setBusy(true);
    try {
      const res = await fetch("/api/account/email", { method: "DELETE" });
      if (res.ok) router.refresh(); else setNotice(S.common.serverDown);
    } catch { setNotice(S.common.serverDown); } finally { setBusy(false); }
  }

  async function changePin(e: React.FormEvent) {
    e.preventDefault();
    const bad = { cur: !PIN_RE.test(cur) ? O.errPinFormat : null, pin: !PIN_RE.test(pin) ? O.errPinFormat : null, pin2: PIN_RE.test(pin) && pin !== pin2 ? O.errPinMismatch : null };
    setPinErrs(bad);
    if (Object.values(bad).some(Boolean)) return;
    setBusy(true);
    try {
      const res = await fetch("/api/account/pin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentPin: cur, newPin: pin }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPinErrs(j.code === "wrong_pin" ? { cur: A.errWrongPin } : j.code === "pin_locked" ? { cur: fmt(O.errPinLocked, { minutes: j.minutes ?? 30 }) } : { pin: S.common.serverDown });
        return;
      }
      setSheet(null); setCur(""); setPin(""); setPin2(""); setOthers(0); setNotice(A.pinChanged);
      router.refresh();
    } catch {
      setPinErrs({ pin: S.common.serverDown });
    } finally {
      setBusy(false);
    }
  }

  async function signOutOthers() {
    if (!window.confirm(tx(A.signOutOthersConfirm, "\n\n"))) return;
    setBusy(true);
    try {
      const res = await fetch("/api/account/sessions", { method: "POST" });
      if (res.ok) { setOthers(0); setNotice(A.signedOutOthers); router.refresh(); } else setNotice(S.common.serverDown);
    } catch { setNotice(S.common.serverDown); } finally { setBusy(false); }
  }

  const pinFields: { k: "cur" | "pin" | "pin2"; label: Msg; value: string; set: (v: string) => void; autoComplete: string; testId: string }[] = [
    { k: "cur", label: A.currentPin, value: cur, set: setCur, autoComplete: "current-password", testId: "pin-current" },
    { k: "pin", label: A.newPin, value: pin, set: setPin, autoComplete: "new-password", testId: "pin-new" },
    { k: "pin2", label: A.newPin2, value: pin2, set: setPin2, autoComplete: "new-password", testId: "pin-new2" },
  ];
  const openEmail = () => { setNewEmail(""); setEmailErr(null); setSentTo(null); setSheet("email"); };
  const openPin = () => { setCur(""); setPin(""); setPin2(""); setPinErrs({}); setSheet("pin"); };

  return (
    <>
      <List header={<T s={A.sectionTitle} />} icon={<ShieldCheck size={18} />} hue="teal" testId="account-security">
        {kind !== "family" && <div className="px-4 py-3 text-subhead text-ink-2" data-testid="account-note"><T s={kind === "staff" ? A.staffNote : A.demoNote} variant="block" /></div>}
        {family && (
          <ListRow icon={<IconChip hue="sky"><Mail size={17} /></IconChip>} testId="recovery-email"
            title={<T s={A.recoveryEmail} />}
            subtitle={<>
              <T s={emailOn ? A.recoveryEmailHint : A.emailNotReady} variant="stack" />
              {emailOn && pendingEmail && (
                <span className="mt-1 block font-semibold text-ink" data-testid="recovery-email-pending"><T s={fmt(A.emailPending, { email: same(pendingEmail) })} variant="stack" /></span>
              )}
            </>}
            accessory={
              <span className="flex flex-wrap items-center justify-end gap-2">
                <span className="text-ink-2" dir={email ? "ltr" : undefined} data-testid="recovery-email-value">
                  {email ? <>{email} <span className="text-footnote font-semibold text-sage-ink">· <T s={A.emailVerified} /></span></> : <T s={A.emailNotSet} />}
                </span>
                {emailOn && <Button size="sm" variant="tinted" onClick={openEmail} disabled={busy} data-testid="recovery-email-edit"><T s={email ? A.changeEmail : pendingEmail ? A.sendAgain : A.addEmail} /></Button>}
                {email && <Button size="sm" variant="ghost" onClick={removeEmail} disabled={busy} data-testid="recovery-email-remove"><T s={A.removeEmail} /></Button>}
              </span>
            } />
        )}
        {family && (
          <ListRow icon={<IconChip hue="amber"><KeyRound size={17} /></IconChip>} testId="change-pin"
            title={<T s={A.changePin} />} subtitle={<T s={A.changePinHint} variant="stack" />}
            accessory={<Button size="sm" variant="tinted" onClick={openPin} disabled={busy} data-testid="change-pin-open"><T s={A.changePin} /></Button>} />
        )}
        <ListRow icon={<IconChip hue="rose"><LogOut size={17} /></IconChip>} testId="sign-out-others"
          title={<T s={A.signOutOthers} />} subtitle={<T s={A.signOutOthersHint} variant="stack" />}
          accessory={
            <span className="flex flex-wrap items-center justify-end gap-2">
              <span className="text-ink-2" data-testid="other-sessions" data-count={others}><T s={others ? fmt(A.otherPhones, { n: others }) : A.noOtherPhones} /></span>
              {others > 0 && <Button size="sm" variant="ghost" onClick={signOutOthers} disabled={busy} data-testid="sign-out-others-btn"><T s={A.signOutOthers} /></Button>}
            </span>
          } />
        <div className="px-4 py-3" data-testid="account-activity">
          <div className="mb-2 flex items-center gap-2 text-subhead font-semibold"><History size={16} className="text-ink-2" aria-hidden="true" /><T s={A.activity} /></div>
          {events.length ? (
            <ul className="space-y-1.5 text-subhead">
              {events.map((e, i) => (
                <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3" data-event={e.type}>
                  <span><T s={EVENT_LABEL[e.type] ?? same(e.type)} /></span>
                  <span className="text-footnote text-ink-2" suppressHydrationWarning><T s={fmtDate(e.at, langs, { day: "numeric", month: "short", year: "numeric" })} /> · <span dir="ltr">{fmtTime(e.at, langs)}</span></span>
                </li>
              ))}
            </ul>
          ) : <p className="text-subhead text-ink-2"><T s={A.activityEmpty} /></p>}
        </div>
      </List>
      {notice && <p role="status" className="-mt-4 px-4 text-footnote font-semibold text-sage-ink" data-testid="account-notice"><T s={notice} /></p>}

      <PortalSheet open={sheet === "email"} onClose={() => setSheet(null)} title={<T s={A.recoveryEmail} />} closeLabel={tx(S.common.close)}>
        {sentTo ? (
          <div className="space-y-4" data-testid="email-link-sent">
            <div role="status" className="rounded-2xl bg-sage-tint p-4 text-subhead"><T s={fmt(A.linkSentTo, { email: same(sentTo) })} variant="block" /></div>
            <Button full onClick={() => setSheet(null)}><T s={S.common.close} /></Button>
          </div>
        ) : (
          <form onSubmit={sendLink} className="space-y-4" noValidate data-testid="email-form">
            <div className="text-subhead text-ink-2"><T s={A.recoveryEmailHint} variant="block" /></div>
            <TextField label={<T s={A.emailLabel} />} error={emailErr && <T s={emailErr} />} value={newEmail}
              onChange={(e) => { setNewEmail(e.target.value); setEmailErr(null); }} type="email" inputMode="email" autoComplete="email" dir="ltr" data-testid="email-input" />
            <Button type="submit" full disabled={busy} data-testid="email-send"
              icon={busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <Mail size={18} aria-hidden="true" />}>
              <T s={A.sendLink} />
            </Button>
          </form>
        )}
      </PortalSheet>

      <PortalSheet open={sheet === "pin"} onClose={() => setSheet(null)} title={<T s={A.changePin} />} closeLabel={tx(S.common.close)}>
        <form onSubmit={changePin} className="space-y-4" noValidate data-testid="pin-form">
          <div className="text-subhead text-ink-2"><T s={A.changePinHint} variant="block" /></div>
          {pinFields.map((f) => (
            <TextField key={f.k} label={<T s={f.label} />} error={pinErrs[f.k] && <T s={pinErrs[f.k]!} />} value={f.value}
              onChange={(e) => { f.set(e.target.value.replace(/\D/g, "").slice(0, 6)); setPinErrs((x) => ({ ...x, [f.k]: null })); }}
              type="password" inputMode="numeric" autoComplete={f.autoComplete} maxLength={6} dir="ltr" data-testid={f.testId} inputClassName="text-center tracking-[0.4em]" />
          ))}
          <Button type="submit" full disabled={busy} data-testid="pin-save"><T s={A.savePin} /></Button>
        </form>
      </PortalSheet>
    </>
  );
}
