"use client";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { whoThreshold } from "@/lib/breathing";
import type { TrendPoint } from "@/lib/heart-facts";
import { fmt, fmtDate } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { cx } from "@/components/ui/cx";

const H = S.heart, B = S.breathing;
const MONTH = 30.44 * 86400000;

const LIMIT_DASH = "8 4", USUAL_DASH = "0.1 5";
/** The sample beside a name in the key: the same stroke as on the chart. */
const Sample = ({ dash, width }: { dash?: string; width: number }) => (
  <svg width="26" height="8" aria-hidden="true" className="shrink-0"><line x1="2" x2="24" y1="4" y2="4" stroke="var(--ink-2)" strokeWidth={width} strokeDasharray={dash} strokeLinecap="round" /></svg>
);

/**
 * Breaths a minute in sleep, over time: one line, with the child's own usual rate and WHO's fast-breathing limit as reference
 * lines (the limit steps down at 2 and 12 months). Tap, hover or use the arrow keys to read a point; the list of checks below
 * it is the chart's table. Text is HTML where it can be Urdu, so nothing is cut or drawn over at large text sizes.
 * `paper`: the copy on the printed page. It is drawn at one size, whatever the phone and the text size, and fills its column.
 */
export function HeartChart({ points, usual, ageMonths, now, className, paper = false }: {
  points: TrendPoint[]; usual: number | null; /** the age now */ ageMonths: number; now: Date; className?: string; paper?: boolean;
}) {
  const tx = useTx();
  const langs = useLangs();
  const box = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLSpanElement>(null);
  const [{ w, rem }, setSize] = useState(paper ? { w: 380, rem: 12.5 } : { w: 320, rem: 16 }); // 12.5px: the printed text size (globals.css)
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => {
    if (paper) return;
    const measure = () => setSize({ w: box.current?.clientWidth || 320, rem: ruler.current?.offsetWidth || 16 });
    measure();
    const ro = new ResizeObserver(measure);
    if (box.current) ro.observe(box.current);
    if (ruler.current) ro.observe(ruler.current); // the text size setting changes the rem, not the box
    return () => ro.disconnect();
  }, [paper]);
  if (points.length < 2) return null;

  const h = 11 * rem, left = 2.1 * rem, right = w - 0.9 * rem, top = 1.6 * rem, bottom = h - 0.5 * rem;
  const t1 = points[points.length - 1].at.getTime(), t0 = Math.min(points[0].at.getTime(), t1 - 86400000);
  const limitAt = (t: number) => whoThreshold(Math.max(0, ageMonths - (now.getTime() - t) / MONTH));
  // Where the limit steps down: at 2 and at 12 months of age, if that day is on the chart.
  const steps = [2, 12].map((m) => now.getTime() - (ageMonths - m) * MONTH).filter((t) => t > t0 && t < t1);
  const values = [...points.map((p) => p.bpm), ...(usual != null ? [usual] : []), limitAt(t0), limitAt(t1)];
  const lo = Math.max(0, Math.floor((Math.min(...values) - 4) / 10) * 10), hi = Math.ceil((Math.max(...values) + 3) / 10) * 10;
  const x = (t: number) => left + ((t - t0) / (t1 - t0)) * (right - left);
  const y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
  const ticks = Array.from({ length: (hi - lo) / 10 + 1 }, (_, i) => lo + i * 10);
  const limitPath = [t0, ...steps].map((t, i) => { const v = y(limitAt(t + 1000)); return `${i ? "V" : `M${x(t)} `}${v} H${x(steps[i] ?? t1)}`; }).join(" ");
  const xy = points.map((p) => [x(p.at.getTime()), y(p.bpm)] as const);
  const last = points.length - 1;

  const nearest = (e: PointerEvent<HTMLDivElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setSel(xy.reduce((best, [cx_], i) => (Math.abs(cx_ - px) < Math.abs(xy[best][0] - px) ? i : best), 0));
  };
  const onKey = (e: KeyboardEvent) => {
    const to = e.key === "ArrowLeft" ? Math.max(0, (sel ?? last + 1) - 1) : e.key === "ArrowRight" ? Math.min(last, (sel ?? last - 1) + 1) : e.key === "Home" ? 0 : e.key === "End" ? last : e.key === "Escape" ? null : undefined;
    if (to === undefined) return;
    e.preventDefault();
    setSel(to);
  };
  const p = sel == null ? null : points[sel];
  const day = (d: Date) => fmtDate(d, langs, { day: "numeric", month: "short" });
  const diamond = (cx_: number, cy: number, r: number) => `M${cx_} ${cy - r} L${cx_ + r} ${cy} L${cx_} ${cy + r} L${cx_ - r} ${cy} Z`;

  return (
    <figure className={className} data-testid={paper ? "heart-chart-paper" : "heart-chart"}>
      <figcaption className="text-subhead font-bold"><T s={H.chartTitle} /></figcaption>
      {/* The key names the two reference lines: names on the lines themselves ran into the points on a phone. */}
      <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-footnote text-ink-2">
        <li className="flex items-center gap-1.5"><Sample dash={LIMIT_DASH} width={1.5} /><T s={fmt(H.chartLimit, { n: limitAt(t1) })} /></li>
        {usual != null && <li className="flex items-center gap-1.5"><Sample dash={USUAL_DASH} width={2.5} /><T s={fmt(H.chartUsual, { n: Math.round(usual) })} /></li>}
        {points.some((q) => q.stood) && <li className="flex items-center gap-1.5"><svg width="14" height="14" aria-hidden="true" className="shrink-0"><path d={diamond(7, 7, 6)} fill="var(--alert)" /></svg><T s={H.chartStood} /></li>}
      </ul>
      <div ref={box} dir="ltr" className="relative mt-1">
        <span ref={ruler} aria-hidden="true" className="absolute h-0 w-[1rem]" />
        <div tabIndex={paper ? undefined : 0} role="group" aria-label={tx(fmt(H.chartLabel, { n: points.length, bpm: points[last].bpm }))} data-testid={paper ? undefined : "heart-chart-plot"}
          onPointerMove={nearest} onPointerDown={nearest} onPointerLeave={(e) => { if (e.pointerType === "mouse") setSel(null); }} onBlur={() => setSel(null)} onKeyDown={onKey}
          className="relative cursor-crosshair touch-pan-y select-none">
          <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className={cx("block overflow-visible", paper && "h-auto w-full")}>
            {ticks.map((v) => (
              <g key={v}>
                <line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
                <text x={left - 0.45 * rem} y={y(v)} textAnchor="end" dominantBaseline="central" fill="var(--ink-2)" style={{ fontSize: "0.75rem", fontVariantNumeric: "tabular-nums" }}>{v}</text>
              </g>
            ))}
            <path d={limitPath} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray={LIMIT_DASH} />
            {usual != null && <line x1={left} x2={right} y1={y(usual)} y2={y(usual)} stroke="var(--ink-2)" strokeWidth={2.5} strokeDasharray={USUAL_DASH} strokeLinecap="round" />}
            {p && <line x1={xy[sel!][0]} x2={xy[sel!][0]} y1={top} y2={bottom} stroke="var(--ink-2)" strokeWidth={1} />}
            <path d={xy.map(([a, b], i) => `${i ? "L" : "M"}${a} ${b}`).join(" ")} fill="none" stroke="var(--chart-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {xy.map(([a, b], i) => points[i].stood
              ? <path key={i} d={diamond(a, b, i === sel ? 8.5 : 7)} fill="var(--alert)" stroke="var(--surface)" strokeWidth={2} />
              : <circle key={i} cx={a} cy={b} r={i === sel ? 6 : 4.5} fill="var(--chart-1)" stroke="var(--surface)" strokeWidth={2} />)}
            {!p && <text x={xy[last][0]} y={xy[last][1] - 0.75 * rem} textAnchor="middle" fill="var(--ink)" stroke="var(--surface)" strokeWidth={4} paintOrder="stroke" style={{ fontSize: "0.88rem", fontWeight: 800 }}>{points[last].bpm}</text>}
          </svg>
          {p && (
            <div role="status" data-testid="heart-chart-tip" className="pointer-events-none absolute z-10 max-w-[60%] rounded-xl border border-line bg-surface px-3 py-2 text-footnote shadow-[var(--shadow-card)]"
              style={{ top: 0, ...(xy[sel!][0] < w / 2 ? { left: xy[sel!][0] + 0.7 * rem } : { right: w - xy[sel!][0] + 0.7 * rem }) }}>
              <div className="text-ink-2"><T s={day(p.at)} /></div>
              <div className="text-subhead font-bold text-ink"><T s={fmt(B.perMinute, { n: p.bpm })} /></div>
              {p.stood && <div className="font-semibold text-alert-ink"><T s={H.chartStood} /></div>}
            </div>
          )}
        </div>
        <div className="flex justify-between gap-3 text-caption text-ink-2" style={{ paddingLeft: left, paddingRight: 0.2 * rem }}><T s={day(new Date(t0))} /><T s={day(points[last].at)} /></div>
      </div>
    </figure>
  );
}
