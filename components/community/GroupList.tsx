"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, Mic } from "lucide-react";
import { dayKey, fmt, fmtDate, fmtTime } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { KEYS } from "@/components/storage";
import { fmtDuration } from "@/components/VoiceNote";
import { cx } from "@/components/ui/cx";
import { HueChip, type Hue } from "@/components/ui/Card";
import { groupIcon, groupText } from "./groups";

const C = S.community;

export interface GroupSummary {
  id: string; name: string; nameUr: string; description: string; kind: string;
  last: { authorName: string; content: string; createdAt: string; voiceSec?: number | null } | null;
  recent: string[]; // createdAt of the latest messages, newest last (for the unread badge)
}

const isUrdu = (s: string) => /[؀-ۿ]/.test(s);

/** "10:42 pm" today, "Yesterday", then "8 Dec". */
function When({ iso }: { iso: string }) {
  const langs = useLangs();
  const today = dayKey(new Date());
  const yesterday = dayKey(Date.now() - 86_400_000);
  const d = dayKey(iso);
  if (d === today) return <span dir="ltr">{fmtTime(iso, langs)}</span>;
  if (d === yesterday) return <T s={S.common.yesterday} variant="stack" className="items-end" />;
  return <T s={fmtDate(iso, langs, { day: "numeric", month: "short" })} variant="stack" className="items-end" />;
}

/**
 * Messages-style group rows: icon, name, last message, time, and how many messages are new since your last visit.
 * hue: the section's colour for the icon chips (MASTER.md "Dark mode v2"); bare: rows only, inside a panel.
 */
export default function GroupList({ groups, hue = "amber", bare = false }: { groups: GroupSummary[]; hue?: Hue; bare?: boolean }) {
  const tx = useTx();
  const [seen, setSeen] = useState<Record<string, string | null>>({});
  useEffect(() => {
    const s: Record<string, string | null> = {};
    for (const g of groups) { try { s[g.id] = localStorage.getItem(KEYS.seen(g.id)); } catch { s[g.id] = null; } }
    setSeen(s);
  }, [groups]);

  return (
    <div className={bare ? "divide-y divide-line border-t border-line" : "card divide-y divide-line overflow-hidden p-0"}>
      {groups.map((g) => {
        const lastSeen = seen[g.id];
        const unread = lastSeen ? g.recent.filter((t) => t > lastSeen).length : 0;
        const text = groupText(g);
        const Icon = groupIcon(g);
        const preview = g.last?.content || "";
        return (
          <Link key={g.id} href={`/community/${g.id}`} data-testid={`group-${g.id}`}
            className="press flex min-h-[4.5rem] items-start gap-3 px-4 py-3 hover:bg-raised/60">
            <HueChip hue={hue} className="mt-0.5 h-11 w-11 rounded-[13px]"><Icon size={22} /></HueChip>
            <span className="min-w-0 flex-1">
              {/* the time drops under the name when both don't fit (large text), instead of splitting the name's words */}
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="min-w-0 flex-[1_1_8rem] font-semibold leading-snug"><T s={text.name} variant="stack" /></span>
                {g.last && (
                  <span suppressHydrationWarning className={cx("shrink-0 text-end text-footnote", unread ? "font-semibold text-ink" : "text-ink-2")}>
                    <When iso={g.last.createdAt} />
                  </span>
                )}
              </span>
              <span className="mt-0.5 flex items-start gap-2">
                {g.last ? (
                  // The latest message is a two-line preview on purpose (the whole post is one tap away); data-snippet
                  // tells the cut-text test (tests/e2e/textfit.cjs) that this clamp is meant.
                  <span className="line-clamp-2 min-w-0 flex-1 text-subhead text-ink-2" data-snippet>
                    <span className="font-medium text-ink">{g.last.authorName.split(" ")[0]}: </span>
                    {g.last.voiceSec != null && (
                      <>
                        <span className="inline-flex items-center gap-0.5 align-[-2px] font-medium">
                          <Mic size={14} aria-hidden="true" />{fmtDuration(g.last.voiceSec)}
                        </span>{" "}
                        {!preview && <T s={C.voiceMessage} />}
                      </>
                    )}
                    {preview && <span dir="auto" className={isUrdu(preview) ? "font-urdu" : undefined}>{preview}</span>}
                  </span>
                ) : (
                  <span className="min-w-0 flex-1 text-subhead text-ink-2"><T s={text.description} /></span>
                )}
                {unread > 0 && (
                  <span data-testid="unread" aria-label={tx(fmt(C.newCount, { n: unread }))}
                    className="mt-0.5 grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-sun px-1.5 text-footnote font-bold text-on-sun">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </span>
            </span>
            <ChevronRight size={18} className="mt-3 shrink-0 text-ink-2 rtl:rotate-180" aria-hidden="true" />
          </Link>
        );
      })}
    </div>
  );
}
