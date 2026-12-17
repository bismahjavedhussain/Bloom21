"use client";
import { useState } from "react";
import { KeyRound, LoaderCircle, Search } from "lucide-react";
import { fmt, same, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";

const A = S.account;
type Found = { name: string; hasEmail: boolean; openRequest: boolean };

/**
 * /admin → "Reset a family's PIN" (registry admins only; app/api/admin/reset-code). Find the account by number, then
 * make a one-time code to read to the family on the call. The code is shown once.
 */
export function ResetPinTool() {
  const [phone, setPhone] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [code, setCode] = useState<{ code: string; name: string } | null>(null);
  const [err, setErr] = useState<Msg | null>(null);
  const [busy, setBusy] = useState(false);

  async function call(action: "find" | "make") {
    setBusy(true); setErr(null);
    try {
      const res = await fetch("/api/admin/reset-code", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, action }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setErr(j.code === "not_found" ? A.notFound : j.code === "bad_phone" ? S.onboarding.errPhone : A.adminError); setFound(null); return; }
      if (action === "find") { setFound({ name: j.name, hasEmail: !!j.hasEmail, openRequest: !!j.openRequest }); setCode(null); }
      else { setCode({ code: j.code, name: j.name }); setFound(null); }
    } catch {
      setErr(A.adminError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3" data-testid="reset-tool">
      {/* The field on its own line: beside the button, large text squeezed it narrower than "0300 1234567" */}
      <form onSubmit={(e) => { e.preventDefault(); void call("find"); }} className="space-y-2">
        <TextField label={<T s={A.phoneLabel} />} value={phone} error={err && <T s={err} />}
          onChange={(e) => { setPhone(e.target.value); setFound(null); setCode(null); setErr(null); }} inputMode="tel" autoComplete="off" dir="ltr" data-testid="reset-tool-phone" />
        <Button type="submit" variant="tinted" disabled={busy || !phone.trim()} data-testid="reset-tool-find"
          icon={busy ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <Search size={16} aria-hidden="true" />}>
          <T s={A.find} />
        </Button>
      </form>
      {found && (
        <div className="rounded-2xl bg-grouped p-3 text-subhead" data-testid="reset-tool-found">
          <p className="font-bold" dir="auto">{found.name}</p>
          {found.hasEmail && <p className="mt-1 text-footnote text-ink-2"><T s={A.hasEmail} /></p>}
          <div className="mt-1 text-footnote text-ink-2" data-testid="reset-tool-chats-note"><T s={A.adminResetClearsChats} variant="block" /></div>
          <Button className="mt-3" onClick={() => void call("make")} disabled={busy} data-testid="reset-tool-make" icon={<KeyRound size={16} aria-hidden="true" />}>
            <T s={A.makeCode} />
          </Button>
        </div>
      )}
      {code && (
        <div className="rounded-2xl border-2 border-tint/40 bg-sky-tint p-4" data-testid="reset-tool-code" role="status">
          <p className="text-subhead font-semibold"><T s={fmt(A.codeFor, { name: same(code.name) })} /></p>
          <p className="my-2 text-center font-mono text-[2rem] font-bold tracking-[0.3em]" dir="ltr" data-code={code.code}>{code.code}</p>
          <div className="text-footnote text-ink-2"><T s={A.codeReadOut} variant="block" /></div>
        </div>
      )}
    </div>
  );
}
