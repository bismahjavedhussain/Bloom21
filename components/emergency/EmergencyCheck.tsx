"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowUp, MessageSquareText, Phone, Search, Siren, TriangleAlert } from "lucide-react";
import { triageRules, emergencyMessage, feverLine } from "@/lib/agent/triage";
import { warningSigns, WARNING_TEXT, type WarningSign } from "@/lib/agent/warnings";
import { Rich } from "@/components/sage/Rich";
import { S } from "@/lib/i18n/strings";
import { T, LangColumns, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { Button, ButtonLink } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/TextField";
import { HueChip } from "@/components/ui/Card";

const E = S.emergency;

/**
 * "Describe what you see": the same fixed danger-sign rules Sage uses (lib/agent/triage.ts), run on the phone, then
 * the signs that need a doctor today (lib/agent/warnings.ts, e.g. shivering). Nothing matched: it points back to the
 * danger signs on this page. Works with no account and no internet, and never uses AI text.
 */
export function EmergencyCheck({ signedIn }: { signedIn: boolean }) {
  const langs = useLangs();
  const tx = useTx();
  const [text, setText] = useState("");
  const [result, setResult] = useState<"none" | "emergency" | "warning" | null>(null);
  const [warning, setWarning] = useState<WarningSign | null>(null);
  const [messages, setMessages] = useState<{ lang: (typeof langs)[number]; text: string }[]>([]);

  function check(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    const r = triageRules(text);
    // A question about a sign ("what if she swallows a battery?") alerts too: people on this page are in a hurry.
    const urgent = r.level === "emergency" ? r : r.asked?.length ? { ...r, categories: r.asked } : null;
    const w = urgent ? null : warningSigns(text).signs[0] ?? null;
    if (urgent) {
      setMessages(langs.map((l) => ({ lang: l, text: emergencyMessage(urgent, l).replace(/⚠️\s*/g, "") })));
      setResult("emergency");
    } else if (w) {
      setWarning(w);
      setResult("warning");
    } else {
      setResult("none");
    }
  }
  const askSage = signedIn && (
    <Link href={`/sage?q=${encodeURIComponent(text)}`} className="press inline-flex min-h-11 items-center font-semibold text-tint">
      <T s={E.askSage} />
    </Link>
  );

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
      {result === "warning" && warning && (
        <div role="alert" className="mt-4 rounded-2xl border border-warn/40 bg-warn-tint p-4" data-testid="describe-warning">
          <div className="mb-2 flex items-center gap-2 font-bold"><TriangleAlert size={20} className="shrink-0 text-warn" aria-hidden="true" /><T s={E.warnTitle} variant="stack" /></div>
          <LangColumns tags={false} items={langs.map((l) => ({ lang: l, node: <Rich text={WARNING_TEXT[warning][l]} /> }))} />
          <ButtonLink href="tel:1122" variant="danger" full className="mt-3" icon={<Phone size={20} aria-hidden="true" />}>
            <T s={S.common.call1122} />
          </ButtonLink>
          {askSage && <div className="mt-2">{askSage}</div>}
        </div>
      )}
      {result === "none" && (
        <div role="status" className="mt-4 rounded-2xl bg-grouped p-4" data-testid="describe-nomatch">
          {/* A fever: no age is known on this page, so the line about babies under 3 months comes first */}
          {feverLine(text, null, langs[0]) && (
            <LangColumns tags={false} items={langs.map((l) => ({ lang: l, node: <p className="mb-2 font-semibold" data-testid="describe-fever">{feverLine(text, null, l)}</p> }))} />
          )}
          <T s={E.noMatch} variant="block" />
          <div className="mt-1 flex flex-wrap gap-x-5">
            <a href="#signs-title" className="press inline-flex min-h-11 items-center gap-1.5 font-semibold text-tint" data-testid="describe-see-signs">
              <ArrowUp size={17} aria-hidden="true" /><T s={E.seeSigns} />
            </a>
            {askSage}
          </div>
        </div>
      )}
    </section>
  );
}
