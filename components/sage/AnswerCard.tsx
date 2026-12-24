"use client";
import Link from "next/link";
import { BellRing, BookOpen, Camera, ChevronRight, Clock, FileText, HeartHandshake, HeartPulse, Phone, Share2, Siren, Square, Stethoscope, Volume2, Wind } from "lucide-react";
import { LANG_META, fmt, same, type Lang } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { VISION_SIGNS, type VisionSign } from "@/lib/agent/vision-signs";
import { T, LangColumns, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { ButtonLink } from "@/components/ui/Button";
import { SageMark } from "@/components/ui/Brand";
import { HueChip } from "@/components/ui/Card";
import { cx } from "@/components/ui/cx";
import { citedSources, Rich, type Source } from "./Rich";
import { FacilityCard } from "@/components/doctors/FacilityCard";
import { ReportAnswer } from "./ReportAnswer";
import type { SageMsg } from "./types";

const G = S.sage;
const BREATH = /(breath|breathing|saans|sans|سانس)/i;

/** Who stands behind these articles, by name and once each: "AAP", "NHS", "Mayo Clinic". */
const publishers = (sources: Source[]) => [...new Set(sources.flatMap((s) => (s.refs ?? []).map((r) => r.name)))];
/** "AAP, NHS, Mayo Clinic +2": the first three, and how many more. */
const nameList = (names: string[]) => names.slice(0, 3).join(", ") + (names.length > 3 ? ` +${names.length - 3}` : "");

/** While Sage works: first "checking", then whose guides she is reading (never an empty wait: QA report, 2026-12-23). */
function Thinking({ writing, names }: { writing: boolean; names: string[] }) {
  return (
    <div className="flex items-center gap-2 text-ink-2" role="status">
      <span className="flex gap-1" aria-hidden="true">
        {[0, 0.2, 0.4].map((d) => <span key={d} className="dot h-2 w-2 rounded-full bg-sky" style={{ animationDelay: `${d}s` }} />)}
      </span>
      <span className="text-subhead"><T s={!writing ? G.thinking : names.length ? fmt(G.reading, { names: `\u2066${nameList(names)}\u2069` }) : G.writing} /></span>
    </div>
  );
}

/**
 * One Sage answer, in every chosen language: stacked on phones and in columns when there's room.
 * The fixed emergency message comes first (in each language), then the answer, sources and nearby hospitals.
 */
export function AnswerCard({ m, speaking, onListen, onShare, conversationId }: {
  m: SageMsg; speaking: string | null; onListen: (key: string, lang: Lang, text: string) => void;
  /** Opens the share sheet for this answer (Sage only; the helper's mini chat has no sharing). */
  onShare?: (m: SageMsg) => void;
  /** The chat this answer belongs to, kept with a report of the answer. */
  conversationId?: string | null;
}) {
  const uiLangs = useLangs();
  const tx = useTx();
  const meta = m.meta;
  // The answer's own languages (the screen speaks one; an Urdu family with "Translate to English" on gets the
  // answer in Urdu and English). Before the answer's details arrive: the screen language.
  const langs: Lang[] = meta?.langs?.length ? meta.langs : uiLangs;
  const hasEmergency = Object.keys(m.emergency).length > 0;
  const textLangs = langs.filter((l) => m.texts[l] || m.pendingLangs.includes(l) || m.failedLangs.includes(l));
  const showText = textLangs.length > 0 || m.pending || m.error || m.queued;
  // Only the articles the answer cites are listed as its sources (Sage reads a few more than it uses): none under a
  // greeting, a refusal or an emergency's fixed text.
  const sources = m.pending ? [] : citedSources(meta?.sources ?? [], Object.values(m.texts), m.cited);
  const names = publishers(sources);
  const articles = [...new Set(sources.map((s) => s.docId))].map((id) => ({ ...sources.find((s) => s.docId === id)!, ns: sources.filter((s) => s.docId === id).map((s) => s.n) }));
  const signLabels = (meta?.photo?.signCodes || []).filter((c): c is VisionSign => c in VISION_SIGNS);
  // A parent in crisis (fixed support text, lib/agent/parentSupport.ts) rather than a danger sign in the child.
  const support = !!meta?.parentSupport && meta.triage.level !== "emergency";
  return (
    <div className="rise space-y-3" data-testid="sage-answer">
      {meta?.photo && (
        <div className="card p-4 text-subhead" data-testid="sage-photo-card">
          <div className="mb-2 flex items-center gap-2.5 font-semibold"><HueChip hue="violet" className="h-8 w-8 rounded-[10px]"><Camera size={16} /></HueChip><T s={G.photoTitle} /></div>
          {meta.photo.analysed ? (
            <>
              {meta.photo.description && <p lang="en">{meta.photo.description}</p>}
              {signLabels.length > 0 && (
                <p className="mt-1 font-semibold"><T s={G.noticed} />: {signLabels.map((c, i) => (
                  <span key={c}>{i > 0 && ", "}<T s={{ en: VISION_SIGNS[c].en, roman: VISION_SIGNS[c].roman, ur: VISION_SIGNS[c].ur }} /></span>
                ))}</p>
              )}
              {meta.photo.quality === "poor" && <p className="mt-1 text-warn"><T s={G.photoUnclear} /></p>}
              <p className="mt-1 text-footnote text-ink-2"><T s={G.photoNever} /></p>
            </>
          ) : <p className="text-ink-2"><T s={G.photoNotChecked} /></p>}
        </div>
      )}

      {hasEmergency && (
        <div role="alert" className="alert-panel rounded-[22px] border-2 border-alert p-4" data-testid="sage-emergency" data-kind={support ? "parent-support" : "child"}>
          <div className="mb-2 flex items-center gap-2.5 font-bold">
            <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-alert text-on-alert">{support ? <HeartHandshake size={19} /> : <Siren size={19} />}</span>
            <T s={support ? G.supportTitle : S.common.emergency} />
          </div>
          <LangColumns tags={false} items={langs.filter((l) => m.emergency[l]).map((l) => ({ lang: l, node: <p className="whitespace-pre-line">{m.emergency[l]!.replace(/⚠️\s*/g, "")}</p> }))} />
          <div className="mt-3 flex flex-wrap gap-2">
            <ButtonLink href="tel:1122" variant="danger" icon={<Phone size={18} aria-hidden="true" />}><T s={S.common.call1122} /></ButtonLink>
            <ButtonLink href="tel:115" variant="ghost"><T s={S.common.callEdhi} /></ButtonLink>
          </div>
        </div>
      )}
      {/* No yellow "see a doctor soon" banner (owner, 2026-12-23): an answer that needs a doctor says so itself, in its
          last line, for this child. A real emergency still gets the coral panel above. */}

      {showText && (
        <div className="card p-4" data-testid="sage-answer-text">
          {/* Sage's answers carry Sage's face, so they read as hers at a glance */}
          <div className="mb-3 flex items-center gap-2.5" aria-hidden="true">
            <SageMark size={34} />
            <span className="min-w-0">
              <span className="block text-subhead font-extrabold leading-tight"><T s={S.common.tabSage} /></span>
            </span>
          </div>
          {m.pending && !m.texts[langs[0]] && !hasEmergency && <Thinking writing={!!meta} names={publishers(meta?.sources ?? [])} />}
          {textLangs.length > 0 && (
            <LangColumns tags={textLangs.length > 1} items={textLangs.map((l) => ({
              lang: l,
              node: m.texts[l]
                ? <Rich text={m.texts[l]!} sources={meta?.sources} />
                : m.failedLangs.includes(l)
                  ? <p className="text-subhead text-ink-2" data-testid="translation-failed"><T s={G.translationFailed} /></p>
                  : <p className="text-subhead text-ink-2" data-testid="translating"><span className="dot me-1 inline-block h-2 w-2 rounded-full bg-sky align-middle" aria-hidden="true" /><T s={G.translating} /></p>,
            }))} />
          )}
          {m.queued && (
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-warn-tint px-2.5 py-1 text-footnote font-semibold" data-testid="queued">
              <Clock size={14} aria-hidden="true" /><T s={G.waiting} />
            </div>
          )}
          {m.error && <p className="mt-2 rounded-xl bg-alert-tint p-2.5 text-subhead text-alert-ink"><T s={G.errorAnswer} /></p>}

          {!m.pending && (textLangs.some((l) => m.texts[l]) || hasEmergency) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
              {langs.filter((l) => m.texts[l]).map((l) => {
                const key = `${m.id}:${l}`;
                const on = speaking === key;
                const say = [m.emergency[l], m.texts[l]].filter(Boolean).join("\n");
                return (
                  <button key={l} type="button" onClick={() => onListen(key, l, say)} data-testid={`listen-${l}`}
                    aria-label={`${tx(on ? G.stop : G.listen)} · ${LANG_META[l].name}`}
                    className={cx("press inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-subhead font-extrabold", on ? "chip-on" : "bg-sage-tint text-sage-ink")}>
                    {on ? <Square size={14} fill="currentColor" aria-hidden="true" /> : <Volume2 size={17} aria-hidden="true" />}
                    {textLangs.length > 1 ? <span lang={LANG_META[l].htmlLang} className={l === "ur" ? "font-urdu" : undefined}>{LANG_META[l].native}</span> : <T s={on ? G.stop : G.listen} />}
                  </button>
                );
              })}
              {onShare && !support && textLangs.some((l) => m.texts[l]) && (
                <button type="button" onClick={() => onShare(m)} data-testid="answer-share"
                  className="press chip inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-subhead font-extrabold">
                  <Share2 size={16} aria-hidden="true" /><T s={G.share} />
                </button>
              )}
              {/* Every answer can be reported from here (Google Play's AI content policy) */}
              {textLangs.some((l) => m.texts[l]) && (
                <ReportAnswer lang={langs[0]} question={meta?.question || m.question} conversationId={conversationId}
                  answer={langs.map((l) => [m.emergency[l], m.texts[l]].filter(Boolean).join("\n\n")).filter(Boolean).join("\n\n———\n\n")} />
              )}
              {meta?.callbackId && <span className="inline-flex items-center gap-1 rounded-lg bg-sun-tint px-2.5 py-1 text-footnote font-medium"><BellRing size={14} aria-hidden="true" /><T s={G.callbackSent} /></span>}
            </div>
          )}
          {meta?.appHelp && !m.pending && (
            <p className="mt-2 flex items-center gap-1.5 text-footnote text-ink-2" data-testid="from-guide"><BookOpen size={14} aria-hidden="true" /><T s={S.helper.fromGuide} /></p>
          )}
          {!!sources.length && !m.pending && (
            <details className="mt-2 text-footnote text-ink-2" id="sources">
              {/* The publishers' names on the closed line, so a parent or a doctor can judge them at a glance */}
              <summary className="cursor-pointer py-1" data-testid="source-line"><span className="font-semibold"><T s={G.sources} />:</span>{" "}
                {names.length ? <bdi dir="ltr">{nameList(names)}</bdi> : <span dir="ltr">{articles.length}</span>}
              </summary>
              <ol className="mt-1 space-y-1.5" data-testid="source-list">
                {articles.map((s) => (
                  <li key={s.n}><span className="font-bold text-tint" dir="ltr">[{s.ns.join(", ")}]</span>{" "}
                    {s.url && !s.refs?.length ? <a href={s.url} target="_blank" rel="noreferrer" className="underline"><T s={{ en: s.title, roman: s.title, ur: s.titleUr || s.title }} /></a> : <T s={{ en: s.title, roman: s.title, ur: s.titleUr || s.title }} />}
                    {/* Where the article's facts come from: who, and the page's own title (each opens that page) */}
                    {!!s.refs?.length && (
                      <span className="mt-0.5 flex flex-col gap-y-1 text-start" dir="ltr">
                        {s.refs.map((r) => <a key={r.url} href={r.url} target="_blank" rel="noreferrer" className="text-tint underline underline-offset-2"><b>{r.name}</b>{r.title ? `: ${r.title}` : ""}</a>)}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>
      )}

      {!m.pending && m.question && BREATH.test(m.question) && (
        <Link href="/breathing" className="card press flex items-center gap-3 p-3" data-testid="breathing-cta">
          <span className="icon-chip bg-sky-tint text-tint" aria-hidden="true"><Wind size={18} /></span>
          <span className="flex-1 font-semibold"><T s={S.common.checkBreathing} /></span>
          <ChevronRight size={18} className="text-ink-2 rtl:rotate-180" aria-hidden="true" />
        </Link>
      )}

      {!m.pending && meta?.reports && (
        <Link href={`/child/${meta.reports.childId}?tab=reports`} className="press inline-flex min-h-9 items-center gap-1.5 rounded-full bg-sky-tint px-3 text-footnote font-semibold text-tint" data-testid="answer-used-reports">
          <FileText size={14} aria-hidden="true" />
          <T s={fmt(S.reports.usedInAnswer, { name: meta.reports.childName ? same(meta.reports.childName) : S.child.baby })} />
        </Link>
      )}

      {!m.pending && meta?.heart && (
        <Link href={`/child/${meta.heart.childId}?tab=breathing`} className="press inline-flex min-h-9 items-center gap-1.5 rounded-full bg-sky-tint px-3 py-1 text-footnote font-semibold text-tint" data-testid="answer-heart">
          <HeartPulse size={14} className="shrink-0" aria-hidden="true" />
          <T s={fmt(S.heart.sageLink, { name: meta.heart.childName ? same(meta.heart.childName) : S.heart.yourChild })} />
        </Link>
      )}

      {!!meta && (!!meta.specialists.length || meta.asksWhere) && (
        <div className="space-y-2">
          {!!meta.specialists.length && (
            <h3 className="px-1 text-subhead font-bold" data-testid="hospitals-title"><T s={meta.specialists.some((f) => f.sameCity || f.distanceKm != null) ? G.nearHospitals : G.cityHospitals} /></h3>
          )}
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))]">
            {meta.specialists.map((f) => <FacilityCard key={f.id} f={f} label={meta.specialtyLabel} />)}
          </div>
          {meta.specialty && (
            <Link href={`/doctors?need=${encodeURIComponent(meta.specialty)}`} className="press inline-flex min-h-11 items-center gap-1.5 rounded-xl px-1 font-semibold text-tint" data-testid="find-doctor">
              <Stethoscope size={18} aria-hidden="true" /><T s={G.findDoctor} />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
