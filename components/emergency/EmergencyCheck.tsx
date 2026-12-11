"use client";
import Link from "next/link";
import { useState } from "react";
import { MessageSquareText, Phone, Search, Siren } from "lucide-react";
import { triageRules, emergencyMessage } from "@/lib/agent/triage";
import { S } from "@/lib/i18n/strings";
import { T, LangColumns, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { Button, ButtonLink } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/TextField";
import { HueChip } from "@/components/ui/Card";

const E = S.emergency;

/**
 * "Describe what you see": the same fixed danger-sign rules Sage uses (lib/agent/triage.ts), run on the phone.
 * It works with no account and no internet, and never uses AI text.
 */
export function EmergencyCheck({ signedIn }: { signedIn: boolean }) {
  const langs = useLangs();
  const tx = useTx();
  const [text, setText] = useState("");
  const [result, setResult] = useState<"none" | "emergency" | null>(null);
  const [messages, setMessages] = useState<{ lang: (typeof langs)[number]; text: string }[]>([]);

  function check(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    const r = triageRules(text);
    if (r.level === "emergency") {
      setMessages(langs.map((l) => ({ lang: l, text: emergencyMessage(r, l).replace(/⚠️\s*/g, "") })));
      setResult("emergency");
    } else {
      setResult("none");
    }
  }

  return (
    <section className="card p-4 sm:p-5" aria-labelledby="describe-title">
      <div className="flex items-start gap-3">
        <HueChip hue="sky" className="mt-0.5"><MessageSquareText size={18} /></HueChip>
        <div className="min-w-0 flex-1">
          <h2 id="describe-title" className="text-title-3"><T s={E.describeTitle} variant="stack" /></h2>
          <p className="mt-1 text-subhead text-ink-2"><T s={E.describeHint} variant="stack" /></p>
        </div>
      </div>
      <form onSubmit={check} className="mt-3 space-y-3">
        <textarea value={text} onChange={(e) => { setText(e.target.value); setResult(null); }} rows={3} aria-label={tx(E.describeTitle)}
          placeholder={tx(E.describePlaceholder, " / ")} className={inputClass() + " resize-none"} data-testid="describe-input" />
        <Button type="submit" variant="primary" icon={<Search size={18} aria-hidden="true" />} disabled={!text.trim()} data-testid="describe-check">
          <T s={E.check} />
        </Button>
      </form>
      {result === "emergency" && (
        <div role="alert" className="alert-panel mt-4 rounded-2xl border-2 border-alert p-4" data-testid="describe-emergency">
          <div className="mb-2 flex items-center gap-2 font-bold text-alert-ink"><Siren size={20} aria-hidden="true" /><T s={S.common.emergency} /></div>
          <LangColumns tags={false} items={messages.map((m) => ({ lang: m.lang, node: <p className="whitespace-pre-line">{m.text}</p> }))} />
          <ButtonLink href="tel:1122" variant="danger" size="lg" full className="mt-3" icon={<Phone size={20} aria-hidden="true" />}>
            <T s={S.common.call1122} />
          </ButtonLink>
        </div>
      )}
      {result === "none" && (
        <div role="status" className="mt-4 rounded-2xl bg-grouped p-4" data-testid="describe-nomatch">
          <T s={E.noMatch} variant="block" />
          {signedIn && (
            <Link href={`/sage?q=${encodeURIComponent(text)}`} className="press mt-2 inline-flex min-h-11 items-center font-semibold text-tint">
              <T s={E.askSage} />
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
