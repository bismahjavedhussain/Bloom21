"use client";
import Link from "next/link";
import { useState } from "react";
import { CalendarDays, Check, ChevronDown, Sprout, Star, Stethoscope } from "lucide-react";
import { fmt, fmtDate, same, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { cx } from "@/components/ui/cx";
import { GardenPlant } from "./GardenPlant";

const C = S.child;

/** "Heart scan (echocardiogram) by a pediatric cardiologist — even if no murmur" → a short heading and its detail. */
function split(m: Msg): { head: Msg; detail: Msg | null } {
  const head = { ...m }, detail = { ...m };
  let any = false;
  for (const l of ["en", "roman", "ur"] as const) {
    const [h, ...r] = m[l].split(" — ");
    head[l] = h; detail[l] = r.join(" — ");
    if (detail[l]) any = true;
  }
  return { head, detail: any ? detail : null };
}

export interface Task { id: string; code: string; title: Msg; dueDate: string; status: string; critical: boolean; specialist: string | null }

/**
 * The checkup plan as a growth garden (user, 2026-12-11: "gentle sprouts or everyday steps rather than rigid scores
 * or stress-inducing overdue alerts"). Checkups done are leaves; the next ones are buds; past-due ones are "Let's plan
 * these", worded calmly but still first and still clear (an "Important" one, such as the heart scan, says "please book
 * it this week"). Ticking saves at once; if the save fails the tick is undone, so the screen never shows something the
 * server doesn't have.
 */
export function TaskList({ tasks, canEdit, childName }: { tasks: Task[]; canEdit: boolean; childName?: string | null }) {
  const langs = useLangs();
  const tx = useTx();
  const [items, setItems] = useState(tasks);
  const [failed, setFailed] = useState(false);
  const [now] = useState(() => Date.now());

  async function toggle(t: Task) {
    const status = t.status === "done" ? "pending" : "done";
    setFailed(false);
    setItems((xs) => xs.map((x) => (x.id === t.id ? { ...x, status } : x)));
    try {
      const res = await fetch(`/api/care/${t.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
      if (!res.ok) throw new Error(String(res.status));
    } catch {
      setItems((xs) => xs.map((x) => (x.id === t.id ? { ...x, status: t.status } : x)));
      setFailed(true);
    }
  }

  const overdue = items.filter((t) => t.status !== "done" && new Date(t.dueDate).getTime() <= now);
  const upcoming = items.filter((t) => t.status !== "done" && new Date(t.dueDate).getTime() > now).slice(0, 3);
  const done = items.filter((t) => t.status === "done");
  const date = (iso: string) => fmtDate(iso, langs);
  const name = childName ? same(childName) : C.baby;

  const doneBtn = (t: Task) => (
    <button type="button" disabled={!canEdit} onClick={() => toggle(t)} aria-pressed={t.status === "done"} aria-label={tx(t.status === "done" ? C.notDoneYet : C.markDone)} data-testid="task-toggle"
      className="press chip inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-subhead font-extrabold disabled:opacity-50">
      <Check size={16} strokeWidth={3} aria-hidden="true" /><T s={C.itsDone} />
    </button>
  );

  return (
    <div className="space-y-5" data-testid="care-plan">
      {failed && <p role="status" className="rounded-2xl bg-warn-tint p-3 text-subhead"><T s={C.couldNotSave} /></p>}

      <section className="card flex items-center gap-3 p-4" style={{ background: "color-mix(in srgb, var(--sage-tint) 70%, var(--surface))" }} data-testid="garden" aria-labelledby="garden-h">
        <GardenPlant leaves={done.length} buds={upcoming.length} label={tx(C.gardenArt)} />
        <div className="read min-w-0">
          <h2 id="garden-h" className="text-title-3"><T s={done.length === 1 ? C.gardenLeaf1 : done.length ? fmt(C.gardenLeaves, { n: done.length }) : C.gardenReady} variant="stack" /></h2>
          <p className="mt-1 text-subhead text-ink-2 text-pretty"><T s={fmt(C.gardenBody, { name })} variant="stack" /></p>
          {upcoming.length > 0 && (
            <p className="mt-2 flex items-center gap-1.5 text-footnote font-extrabold text-sun-ink">
              <span aria-hidden="true" className="h-3.5 w-2.5 rounded-full bg-sun" /><T s={fmt(C.gardenBuds, { n: upcoming.length })} />
            </p>
          )}
        </div>
      </section>

      <section className="space-y-2.5" data-testid="tasks-overdue" aria-labelledby="tasks-overdue-h">
        <h2 id="tasks-overdue-h" className="flex items-center gap-2.5 px-1 text-headline">
          <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-xl bg-sun-tint text-sun-ink"><CalendarDays size={17} /></span><T s={C.planThese} />
        </h2>
        {overdue.length ? overdue.map((t) => {
          const { head, detail } = split(t.title);
          return (
          <article key={t.id} data-task-code={t.code} className="card space-y-2 p-4">
            {/* the "Important" badge moves under the title when the two don't fit side by side (large text) */}
            <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1.5">
              <h3 className="min-w-[min(100%,11rem)] flex-1 font-extrabold leading-snug text-pretty"><T s={head} variant="stack" /></h3>
              {t.critical && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sun-tint px-2.5 py-1 text-footnote font-extrabold text-sun-ink"><Star size={12} fill="currentColor" aria-hidden="true" /><T s={C.important} /></span>}
            </div>
            {detail && <p className="text-footnote text-ink-2 text-pretty"><T s={detail} /></p>}
            <p className="text-subhead font-semibold text-ink-body" suppressHydrationWarning><T s={fmt(t.critical ? C.planUrgent : C.planSoon, { date: date(t.dueDate) })} /></p>
            <div className="flex flex-wrap gap-2">
              {t.specialist && (
                <Link href={`/doctors?need=${encodeURIComponent(t.specialist)}`} data-testid="task-find-doctor"
                  className="press btn-grad inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-subhead font-extrabold">
                  <Stethoscope size={16} aria-hidden="true" /><T s={C.findDoctor} />
                </Link>
              )}
              {doneBtn(t)}
            </div>
          </article>
          );
        }) : (
          <p className="card flex items-center gap-2.5 p-4 text-subhead text-ink-body"><Sprout size={18} className="shrink-0 text-sage-ink" aria-hidden="true" /><T s={C.nothingToPlan} /></p>
        )}
      </section>

      {upcoming.length > 0 && (
        <section className="space-y-2.5" data-testid="tasks-upcoming" aria-labelledby="tasks-upcoming-h">
          <h2 id="tasks-upcoming-h" className="flex items-center gap-2.5 px-1 text-headline">
            <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-xl bg-terra-tint"><span className="h-3.5 w-2.5 rounded-full bg-terra" /></span><T s={C.comingUp} />
          </h2>
          <ul className="card divide-y divide-line overflow-hidden p-0">
            {upcoming.map((t) => (
              <li key={t.id} data-task-code={t.code} className="flex items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-bold leading-snug text-pretty"><T s={split(t.title).head} variant="stack" /></span>
                  <span className="mt-0.5 block text-footnote font-bold text-ink-2" suppressHydrationWarning><T s={fmt(C.byDate, { date: date(t.dueDate) })} /></span>
                </span>
                <button type="button" disabled={!canEdit} onClick={() => toggle(t)} aria-pressed={false} aria-label={tx(C.markDone)} data-testid="task-toggle"
                  className="press -me-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-full disabled:opacity-50">
                  <span className="grid h-7 w-7 place-items-center rounded-full border-2 border-line-strong" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {done.length > 0 && (
        <details className="card group overflow-hidden" data-testid="tasks-done">
          <summary className="press flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3">
            <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-xl bg-sage-tint text-sage-ink"><Sprout size={17} /></span>
            <span className="min-w-0 flex-1 text-headline"><T s={fmt(C.leavesSoFar, { n: done.length })} /></span>
            <ChevronDown size={18} className="shrink-0 text-ink-2 transition-transform duration-300 group-open:rotate-180" aria-hidden="true" />
          </summary>
          <ul className="divide-y divide-line border-t border-line">
            {done.map((t) => (
              <li key={t.id} data-task-code={t.code} className="flex items-center gap-3 px-4 py-2.5">
                <svg aria-hidden="true" width="16" height="14" viewBox="0 0 12 10" className="shrink-0"><path d="M1 9 C2 3 6 1 11 1 C11 6 7 9 1 9 Z" fill="var(--leaf)" /></svg>
                <span className="min-w-0 flex-1 text-subhead text-ink-body"><T s={split(t.title).head} variant="stack" /></span>
                <button type="button" disabled={!canEdit} onClick={() => toggle(t)} aria-pressed aria-label={tx(C.notDoneYet)} data-testid="task-toggle"
                  className={cx("press -me-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-full disabled:opacity-50")}>
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-sage text-on-sage"><Check size={15} strokeWidth={3} aria-hidden="true" /></span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
