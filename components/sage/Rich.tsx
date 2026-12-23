"use client";
import type { ReactNode } from "react";
import { isolateNumbers } from "@/lib/i18n";

/** refs: the organisations the article is based on, each with its own page and that page's title (answers saved before 2026-12-23 have none). */
export interface Source { n: number; title: string; titleUr: string | null; url: string | null; docId: string; refs?: { name: string; url: string; title?: string }[] }

/** A bullet: a small sky dot, aligned with the first line. */
const Dot = () => <span aria-hidden="true" className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-sky" />;

// Small models sometimes "cite" the names of internal prompt sections; never show those to a parent.
const INTERNAL_LABELS = /\s*\[(?:PHOTO OBSERVATIONS|CONTEXT|CHILD PROFILE|LOCATION|OVERDUE CHECKUPS|UPCOMING[^\]]*|RECOMMENDED SPECIALIST|HOSPITALS[^\]]*|CITY UNKNOWN|PHOTO|CHILD'S TEST REPORTS|TEST REPORTS|URGENT RESULTS?)\]/gi;
/** "- 1. Measure it": a numbered step, not a bullet with a number in it. */
const BULLET_AND_NUMBER = /^[ \t]*[-•*][ \t]+(?=\d+[.)]\s)/gm;
const NEXT = /^\s*(Next step:|Agla qadam:|«?اگلا قدم:»?)(.*)/i;

/** The sources an answer really cites ([1], [2, 5]…), in order: none when it cites none (a greeting, a refusal, "I don't
 *  have that"; QA report, 2026-12-23). cited: the numbers a spoken answer used, whose text has none. */
export function citedSources(sources: Source[], texts: string[], cited: number[] = []): Source[] {
  const latin = texts.join(" ").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
  const used = new Set([...cited, ...[...latin.matchAll(/\[(\d+(?:\s*[,،]\s*\d+)*)\]/g)].flatMap((m) => m[1].split(/\s*[,،]\s*/).map(Number))]);
  return sources.filter((s) => used.has(s.n));
}

/**
 * Sage's answer text: short paragraphs, "- " bullets, numbered lines, **bold** and [n] citation chips. Answers saved
 * before 2026-12-23 ended with a "Next step" line in a yellow box; it is an ordinary line now (owner: the same yellow box
 * under every answer said nothing).
 * Phone numbers are isolated so they keep their digit order inside Urdu sentences.
 */
export function Rich({ text, sources }: { text: string; sources?: Source[] }) {
  // Small models sometimes write "Next step:" several times, some with the step on the bullet below. Join an empty
  // one with the line after it, and highlight only the last; earlier ones become ordinary bullets.
  const raw = text.replace(INTERNAL_LABELS, "").replace(BULLET_AND_NUMBER, "").split(/\n+/).filter((l) => l.trim());
  const lines: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const m = raw[i].match(NEXT);
    if (m && !m[2].trim() && i + 1 < raw.length && !NEXT.test(raw[i + 1])) { lines.push(`${m[1]} ${raw[++i].replace(/^\s*[-•*]\s+/, "")}`); continue; }
    if (m && !m[2].trim()) continue; // an empty "Next step:" with nothing after it
    lines.push(raw[i]);
  }
  const lastNext = lines.reduce((last, l, i) => (NEXT.test(l) ? i : last), -1);
  const inline = (s: string, key: string) => {
    const parts: ReactNode[] = [];
    const re = /(\*\*[^*]+\*\*|\[\d+(?:\s*[,،]\s*\d+)*\](?:\s*\[\d+\])*)/g;
    let last = 0, i = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(s))) {
      if (m.index > last) parts.push(isolateNumbers(s.slice(last, m.index)));
      const tok = m[0];
      if (tok.startsWith("**")) parts.push(<strong key={`${key}b${i++}`}>{isolateNumbers(tok.slice(2, -2))}</strong>);
      else {
        for (const n of tok.match(/\d+/g) || []) {
          const src = sources?.find((x) => x.n === Number(n));
          parts.push(
            <a key={`${key}c${i++}`} href={src?.url || "#sources"} target={src?.url ? "_blank" : undefined} rel="noreferrer" title={src?.title}
              className="mx-0.5 inline-grid h-5 min-w-5 place-items-center rounded-md bg-sky-tint px-1 align-middle font-sans text-[0.68rem] font-bold text-tint no-underline" dir="ltr">
              {n}
            </a>,
          );
        }
      }
      last = m.index + tok.length;
    }
    if (last < s.length) parts.push(isolateNumbers(s.slice(last)));
    return parts;
  };
  return (
    <div className="space-y-1.5 leading-relaxed">
      {lines.map((l, i) => {
        if (!l.trim()) return null;
        const bullet = l.match(/^\s*[-•*]\s+(.*)/);
        const num = l.match(/^\s*(\d+)[.)]\s+(.*)/);
        const next = l.match(NEXT);
        // v2 (MASTER.md "Dark mode v2"): steps sit on gradient discs, bullets are small sky dots, and paragraphs use the
        // softer body colour.
        if (next && i === lastNext) return <p key={i} className="text-ink-body"><strong>{next[1].replace(/[«»]/g, "")}</strong> {inline(next[2], `l${i}`)}</p>;
        if (next) return <p key={i} className="flex gap-2 text-ink-body"><Dot />{<span>{inline(next[2].replace(/^\s*[-•*]\s+/, ""), `l${i}`)}</span>}</p>;
        if (bullet) return <p key={i} className="flex gap-2 text-ink-body"><Dot /><span>{inline(bullet[1], `l${i}`)}</span></p>;
        if (num) return (
          <p key={i} className="flex gap-2.5 text-ink-body">
            <span className="step-num mt-0.5 grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1 font-sans text-[0.68rem] font-bold">{num[1]}</span>
            <span>{inline(num[2], `l${i}`)}</span>
          </p>
        );
        return <p key={i} className="text-ink-body">{inline(l, `l${i}`)}</p>;
      })}
    </div>
  );
}
