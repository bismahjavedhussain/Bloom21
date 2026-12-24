"use client";
import { useMemo, useState } from "react";
import { Check, Copy, FileDown, MessageCircle, Share2 } from "lucide-react";
import { LANG_META, fmtDate, type Lang, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { Sheet } from "@/components/ui/Sheet";
import { Segmented } from "@/components/ui/Segmented";
import { BloomMark } from "@/components/ui/Brand";
import { cx } from "@/components/ui/cx";

const C = S.common;

/** One part of a summary the parent can include or leave out. Lines are built in the summary's language. */
export interface ShareSection { id: string; label: Msg; title?: Msg; lines: (l: Lang) => string[]; on?: boolean }

/** Plain text for WhatsApp, copying and printing: the header, the chosen parts, the parent's questions, the footer. */
export function summaryText(l: Lang, audience: "doctor" | "family", sections: ShareSection[], on: Set<string>, questions: string, footer: Msg = C.shareFooter): string {
  const out: string[] = [`${(audience === "doctor" ? C.summaryDoctor : C.summaryFamily)[l]} · ${fmtDate(new Date(), [l])[l]}`];
  for (const s of sections) {
    if (!on.has(s.id)) continue;
    const lines = s.lines(l).filter(Boolean);
    if (!lines.length) continue;
    out.push("", ...(s.title ? [`${s.title[l]}:`] : []), ...lines);
  }
  const q = questions.split("\n").map((x) => x.trim()).filter(Boolean);
  if (q.length) out.push("", `${C.myQuestionsLabel[l]}:`, ...q.map((x) => `• ${x}`));
  out.push("", footer[l]);
  return out.join("\n");
}

/**
 * Share a summary with a doctor or family (MASTER.md v3): pick the audience and the parts, add your own questions,
 * then send it on WhatsApp, share it another way, copy it, or save it as a PDF. Nothing is sent until the parent
 * taps one of those; nothing is stored. The summary is in the family's main language, or in `doctorLang`: then it is for
 * the doctor only. `onPrint`: the page itself is printed instead of the text. `footer`: the last line, when it isn't Sage's.
 */
export function ShareSheet({ open, onClose, sections, questions: askQuestions = true, doctorLang, onPrint, footer }: {
  open: boolean; onClose: () => void; sections: ShareSection[]; questions?: boolean; doctorLang?: Lang; onPrint?: () => void; footer?: Msg;
}) {
  const tx = useTx();
  const own = useLangs()[0] ?? "en";
  const lang = doctorLang ?? own;
  const [audience, setAudience] = useState<"doctor" | "family">("doctor");
  const [on, setOn] = useState<Set<string>>(() => new Set(sections.filter((s) => s.on !== false).map((s) => s.id)));
  const [qs, setQs] = useState("");
  const [copied, setCopied] = useState(false);
  const text = useMemo(() => summaryText(lang, audience, sections, on, askQuestions ? qs : "", footer), [lang, audience, sections, on, qs, askQuestions, footer]);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const toggle = (id: string) => setOn((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const meta = LANG_META[lang];

  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ }
  }
  function print() {
    const w = window.open("", "_blank");
    if (!w) return;
    const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
    w.document.write(`<!doctype html><html lang="${meta.htmlLang}" dir="${meta.dir}"><head><meta charset="utf-8"><title>Bloom 21</title>
      <style>body{font:16px/1.6 ${lang === "ur" ? "'Noto Nastaliq Urdu','Noto Naskh Arabic'" : "system-ui,sans-serif"},serif;color:#1f3a5f;margin:40px;white-space:pre-line;${lang === "ur" ? "line-height:2.1;" : ""}}</style></head><body>${esc(text)}</body></html>`);
    w.document.close();
    w.focus();
    w.print();
  }

  return (
    <Sheet open={open} onClose={onClose} title={<T s={C.shareTitle} />} closeLabel={tx(C.close)}>
      <div className="space-y-4" data-testid="share-sheet">
        <p className="-mt-2 text-subhead text-ink-2"><T s={C.sharePrivacy} /></p>
        {!doctorLang && <Segmented label={tx(C.shareFor)} value={audience} onChange={setAudience}
          options={[{ value: "doctor", label: <T s={C.forDoctor} />, testId: "share-doctor" }, { value: "family", label: <T s={C.forFamily} />, testId: "share-family" }]} />}
        <div>
          <p className="mb-2 text-footnote font-bold text-ink-2"><T s={C.shareInclude} /></p>
          <div className="flex flex-wrap gap-2">
            {sections.map((s) => {
              const sel = on.has(s.id);
              return (
                <button key={s.id} type="button" aria-pressed={sel} onClick={() => toggle(s.id)} data-testid={`share-inc-${s.id}`}
                  className={cx("press inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-subhead font-bold", sel ? "chip-on" : "chip")}>
                  {sel && <Check size={15} strokeWidth={3} aria-hidden="true" />}<T s={s.label} />
                </button>
              );
            })}
          </div>
        </div>
        {askQuestions && (
          <label className="block">
            <span className="mb-1.5 block text-footnote font-bold text-ink-2"><T s={C.myQuestions} /></span>
            <textarea value={qs} onChange={(e) => setQs(e.target.value)} rows={2} dir="auto" data-testid="share-questions"
              className="input min-h-[4.5rem] resize-y" />
          </label>
        )}
        <div>
          <p className="mb-2 text-footnote font-bold text-ink-2"><T s={C.summaryPreview} /></p>
          <div className="card-2 p-4">
            <div className="mb-2 flex items-center gap-2 border-b border-dashed border-line-strong pb-2"><BloomMark size={22} /><span className="text-footnote font-bold text-ink-2">Bloom 21</span></div>
            <p lang={meta.htmlLang} dir={meta.dir} data-testid="share-preview"
              className={cx("whitespace-pre-line text-subhead text-ink-body", lang === "ur" && "font-urdu read")}>{text}</p>
          </div>
        </div>
        <div className="space-y-2">
          <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" data-testid="share-whatsapp"
            className="press btn-grad flex min-h-13 items-center justify-center gap-2 rounded-full px-5 text-[1.02rem] font-extrabold">
            <MessageCircle size={20} aria-hidden="true" /><T s={C.sendWhatsApp} />
          </a>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={copy} data-testid="share-copy" className="press chip flex min-h-12 items-center justify-center gap-1.5 rounded-full px-3 font-bold">
              {copied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}<T s={copied ? C.copied : C.copyText} />
            </button>
            <button type="button" onClick={onPrint ?? print} data-testid="share-pdf" className="press chip flex min-h-12 items-center justify-center gap-1.5 rounded-full px-3 font-bold">
              <FileDown size={17} aria-hidden="true" /><T s={C.savePdf} />
            </button>
          </div>
          {canShare && (
            <button type="button" onClick={() => { void navigator.share({ title: "Bloom 21", text }).catch(() => {}); }} data-testid="share-native"
              className="press flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full px-3 font-bold text-tint">
              <Share2 size={17} aria-hidden="true" /><T s={C.shareOther} />
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
