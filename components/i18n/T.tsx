"use client";
import { Fragment, type ReactNode } from "react";
import { LANG_META, type Lang, type Msg } from "@/lib/i18n";
import { useLangs } from "./LangProvider";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** Attributes every language segment needs: lang, dir, and the Nastaliq font for Urdu. */
function segProps(l: Lang, extra?: string) {
  return { lang: LANG_META[l].htmlLang, dir: LANG_META[l].dir, className: cx(l === "ur" && "font-urdu", extra) || undefined };
}

/**
 * Text in the family's chosen languages, and only those.
 *  - inline (default): side by side, "Send · Bhejein · بھیجیں" (buttons, labels, short lines)
 *  - stack: one line per language, the extra ones smaller (headings, tab labels)
 *  - block: paragraphs. Stacked on phones, in columns when the container is ≥560px wide (user decision)
 */
export function T({ s, variant = "inline", tags = false, className }: { s: Msg; variant?: "inline" | "stack" | "block"; tags?: boolean; className?: string }) {
  const langs = useLangs();
  // Show identical renderings once: "Sage", "Community" and "1122" read the same in English and Roman Urdu.
  const parts = langs.filter((l, i) => s[l] && !langs.slice(0, i).some((p) => s[p] === s[l]));
  if (parts.length === 0) return null;
  if (parts.length === 1) {
    const l = parts[0];
    // Paragraphs are reading text: Urdu in Nastaliq (.read); labels and buttons use Naskh.
    if (variant === "block") return <p {...segProps(l, cx("read", className))}>{s[l]}</p>;
    return <span {...segProps(l, className)}>{s[l]}</span>;
  }
  if (variant === "inline") {
    return (
      <span className={cx("t-inline", className)}>
        {parts.map((l, i) => (
          <Fragment key={l}>
            {/* Real spaces, so screen readers and copied text keep the languages apart */}
            {i > 0 && <>{" "}<span className="t-sep" aria-hidden="true">·</span>{" "}</>}
            <span {...segProps(l)}>{s[l]}</span>
          </Fragment>
        ))}
      </span>
    );
  }
  if (variant === "stack") {
    return (
      <span className={cx("t-stack", className)}>
        {parts.map((l, i) => <span key={l} {...segProps(l, i > 0 ? "t-2" : "t-1")}>{s[l]}</span>)}
      </span>
    );
  }
  return (
    <LangColumns tags={tags} className={className} items={parts.map((l) => ({ lang: l, node: s[l] }))} />
  );
}

/**
 * Any per-language content (for example a Sage answer with citations) laid out like a T block:
 * stacked on phones, side by side once the container is wide enough.
 */
export function LangColumns({ items, tags = true, className }: { items: { lang: Lang; node: ReactNode }[]; tags?: boolean; className?: string }) {
  if (items.length === 1) {
    const { lang, node } = items[0];
    return <div {...segProps(lang, cx("read", className))}>{node}</div>;
  }
  return (
    <div className="t-wrap">
      <div className={cx("t-block", `t-cols-${items.length}`, className)}>
        {items.map(({ lang, node }) => (
          <div key={lang} {...segProps(lang, "read")}>
            {tags && <span className="t-tag" lang={LANG_META[lang].htmlLang}>{LANG_META[lang].tag}</span>}
            {node}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Join a message's chosen languages into one string (placeholders, aria-label, title, option text). */
export function useTx() {
  const langs = useLangs();
  return (m: Msg, sep = " · ") => [...new Set(langs.map((l) => m[l]).filter(Boolean))].join(sep);
}
