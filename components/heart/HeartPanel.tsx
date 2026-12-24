"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, CircleCheck, FileText, HeartPulse, Trash2, Video } from "lucide-react";
import { LIMITS, nextCheck, openConcern, usualRate } from "@/lib/heart";
import { trend } from "@/lib/heart-facts";
import type { HeartRow } from "@/lib/heart-log";
import { fmt, fmtDate, same, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { HEART_LEVEL, reasonMsg } from "@/lib/i18n/strings/heart";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Sheet";
import { cx } from "@/components/ui/cx";
import { HeartChart } from "./HeartChart";
import { ConcernBox, isConcern, SEVERITY, usualMsg, type HeartChild } from "./parts";

const H = S.heart, B = S.breathing, C = S.child;
const SHOWN = 5;

/**
 * The heart watch on the child's Breathing tab: what it is (before the first film), the open concern, when to film next,
 * the trend, and every check so far. `now` comes from the server, so both sides draw the same page.
 */
export function HeartPanel({ child, heart, history, userId, parent, trial, now }: {
  child: HeartChild; heart: boolean; history: HeartRow[]; userId: string;
  /** The child's parents may remove any check; the team only their own. */ parent: boolean;
  trial: boolean; now: Date;
}) {
  const tx = useTx();
  const langs = useLangs();
  const router = useRouter();
  const name: Msg = child.name ? same(child.name) : H.yourChild;
  const film = `/child/${child.id}/heart`;
  const [ask, setAsk] = useState<{ kind: "seen" } | { kind: "remove"; row: HeartRow } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);

  async function confirm() {
    if (!ask) return;
    setBusy(true); setFailed(false);
    try {
      const res = ask.kind === "seen"
        ? await fetch("/api/heart", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ childId: child.id, seen: true }) })
        : await fetch(`/api/heart/${ask.row.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(String(res.status));
      setAsk(null);
      router.refresh();
    } catch { setFailed(true); }
    setBusy(false);
  }

  const small = (
    <div className="space-y-1 text-footnote text-ink-2">
      <div data-testid="heart-never"><T s={H.never} variant="block" /></div>
      {trial && <div className="font-semibold" data-testid="heart-trial"><T s={H.trial} variant="block" /></div>}
    </div>
  );

  if (!history.length) return (
    <Panel icon={<HeartPulse size={18} />} hue="rose" title={<T s={H.title} />} testId="heart-panel" bodyClassName="space-y-3">
      <div className="text-subhead text-ink-body"><T s={fmt(H.intro, { name })} variant="block" /></div>
      <ul className="space-y-2 text-subhead text-ink-2">
        {[H.why, H.plan].map((s, i) => <li key={i} className="flex items-start gap-2"><CircleCheck size={16} className="mt-1 shrink-0 text-tint" aria-hidden="true" /><div className="min-w-0 flex-1"><T s={s} variant="block" /></div></li>)}
      </ul>
      <ButtonLink href={film} full icon={<Video size={18} className="shrink-0" aria-hidden="true" />} className="py-2" data-testid="heart-start"><T s={H.start} /></ButtonLink>
      {small}
    </Panel>
  );

  const open = openConcern(history, now);
  const usual = usualRate(history, now);
  const next = nextCheck(history, now);
  const due = next.at.getTime() <= now.getTime() + 3600000;
  const last = history.find((p) => p.bpm != null) ?? null;
  const rows = all ? history : history.slice(0, SHOWN);
  const day = (d: Date, o: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) => fmtDate(d, langs, o);

  return (
    <>
      <Panel icon={<HeartPulse size={18} />} hue="rose" title={<T s={H.title} />} testId="heart-panel" bodyClassName="space-y-4">
        {open && isConcern(open.level) && (
          <ConcernBox level={open.level} by={open.by} reasons={open.reasons} child={child} ageMonths={open.ageMonths} name={name} heart={heart} when={day(open.at, { day: "numeric", month: "long" })}
            later={now.getTime() - open.at.getTime() > 25 * 60000} testId="heart-open">
            {open.level === "recheck"
              ? <ButtonLink href={film} icon={<Video size={18} className="shrink-0" aria-hidden="true" />} className="py-2 text-start" data-testid="heart-film"><T s={H.filmNow} /></ButtonLink>
              : <Button variant={open.level === "emergency" ? "onAlert" : "ghost"} onClick={() => { setFailed(false); setAsk({ kind: "seen" }); }} className="py-2 text-start" icon={<CircleCheck size={18} className="shrink-0" aria-hidden="true" />} data-testid="heart-seen"><T s={fmt(H.seen, { name })} /></Button>}
          </ConcernBox>
        )}
        {open?.level !== "recheck" && (
          <div className="card-2 flex flex-wrap items-center gap-3 p-3">
            <CalendarClock size={20} className="shrink-0 text-tint" aria-hidden="true" />
            <span className="min-w-0 flex-[1_1_8rem] text-subhead font-semibold" data-testid="heart-next" suppressHydrationWarning>
              <T s={due ? H.nextDue : fmt(H.nextFilm, { date: day(next.at, { weekday: "short", day: "numeric", month: "short" }) })} />
            </span>
            <ButtonLink href={film} variant={due ? "primary" : "tinted"} size="sm" icon={<Video size={16} className="shrink-0" aria-hidden="true" />} data-testid="heart-film"><T s={H.filmNow} /></ButtonLink>
          </div>
        )}
        <dl className="card-2 divide-y divide-line overflow-hidden p-0 text-subhead">
          {last && <div className="flex flex-wrap justify-between gap-2 px-3.5 py-2.5"><dt className="text-ink-2"><T s={H.lastCount} /></dt><dd className="font-semibold"><T s={fmt(B.perMinute, { n: last.bpm! })} /></dd></div>}
          <div className="flex flex-wrap justify-between gap-2 px-3.5 py-2.5"><dt className="text-ink-2"><T s={fmt(H.usualFor, { name })} /></dt><dd className="font-semibold" data-testid="heart-usual"><T s={usualMsg(usual.bpm, usual.learned)} /></dd></div>
        </dl>
        <HeartChart points={trend(history)} usual={usual.bpm} ageMonths={child.ageMonths} now={now} />
        <ButtonLink href={`${film}/doctor`} variant="tinted" full className="py-2" icon={<FileText size={18} className="shrink-0" aria-hidden="true" />} data-testid="heart-doctor-page"><T s={H.doctorPage} /></ButtonLink>
        <div>
          <h3 className="text-footnote font-semibold text-ink-2"><T s={H.history} /></h3>
          <ul className="mt-1 divide-y divide-line" data-testid="heart-history">
            {rows.map((p) => {
              const facts: (Msg | false)[] = [
                p.bpm != null ? fmt(B.perMinute, { n: p.bpm }) : C.noCount,
                p.bpm != null && !p.asleep && H.awakeTag, p.bpm != null && p.by === "parent" && H.yourCount,
                p.fever && H.feverTag, p.weightKg != null && fmt(H.kg, { kg: p.weightKg }),
              ];
              const why = isConcern(p.level) ? p.reasons.filter((r) => r.code === "sign" || r.code === "danger" || r.code.startsWith("weight") || r.code.startsWith("fever")) : [];
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-subhead" data-testid="heart-row">
                  <span className="shrink-0 rounded-lg bg-grouped px-2 py-1 text-footnote font-semibold text-ink-2" suppressHydrationWarning><T s={day(p.at)} /></span>
                  <span className="min-w-0 flex-[1_1_8rem] text-ink-body">
                    {facts.filter((f): f is Msg => !!f).map((f, i) => <span key={i}>{i > 0 && <span className="text-ink-2"> · </span>}<T s={f} /></span>)}
                    {why.map((r, i) => <span key={`w${i}`} className="block text-footnote text-ink-2"><T s={reasonMsg(r, p.ageMonths)} /></span>)}
                  </span>
                  <span className="ms-auto flex items-center gap-1">
                    <span className={cx("rounded-full px-2.5 py-0.5 text-footnote font-semibold", SEVERITY[p.level])}><T s={HEART_LEVEL[p.level]} /></span>
                    {(parent || p.userId === userId) && (
                      <button type="button" onClick={() => { setFailed(false); setAsk({ kind: "remove", row: p }); }} aria-label={tx(H.removeAsk)} className="press grid h-9 w-9 place-items-center rounded-full text-ink-2" data-testid="heart-remove"><Trash2 size={16} aria-hidden="true" /></button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          {!all && history.length > SHOWN && <Button variant="plain" size="sm" onClick={() => setAll(true)} data-testid="heart-show-all"><T s={fmt(H.showAll, { n: history.length })} /></Button>}
        </div>
        {small}
      </Panel>
      <Sheet open={!!ask} onClose={() => setAsk(null)} closeLabel={tx(S.common.close)} title={ask?.kind === "seen" ? <T s={fmt(H.seen, { name })} /> : <T s={H.removeAsk} />}>
        {ask?.kind === "seen" && <div className="text-subhead text-ink-body"><T s={fmt(H.seenAsk, { n: LIMITS.learnFrom })} variant="block" /></div>}
        {ask?.kind === "remove" && <div className="text-subhead text-ink-body"><T s={day(ask.row.at, { day: "numeric", month: "long", year: "numeric" })} />{ask.row.bpm != null && <> · <T s={fmt(B.perMinute, { n: ask.row.bpm })} /></>}</div>}
        {failed && <p role="alert" className="mt-3 text-subhead font-medium text-alert-ink"><T s={S.common.errorBody} /></p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant={ask?.kind === "remove" ? "danger" : "primary"} onClick={confirm} disabled={busy} data-testid="heart-confirm"><T s={ask?.kind === "seen" ? H.seenYes : S.common.delete} /></Button>
          <Button variant="ghost" onClick={() => setAsk(null)}><T s={S.common.cancel} /></Button>
        </div>
      </Sheet>
    </>
  );
}
