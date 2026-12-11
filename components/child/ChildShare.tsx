"use client";
import { useState } from "react";
import { Share2 } from "lucide-react";
import { fmt, fmtDate, fmtTime, type Lang, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { ShareSheet, type ShareSection } from "@/components/share/ShareSheet";

const C = S.child;
const CM = S.common;

export interface ChildShareData {
  name: string | null; age: Msg; dob: string; conditions: Msg[];
  tasks: { title: Msg; dueDate: string; status: string }[];
  appointments: { startsAt: string; placeName: string; specialty: Msg }[];
}

/** "Share summary" on a child's page: the child, checkups done and to plan, and appointments, for a doctor or family. */
export function ChildShare({ data }: { data: ChildShareData }) {
  const [open, setOpen] = useState(false);
  const now = Date.now();
  const done = data.tasks.filter((t) => t.status === "done");
  const pending = data.tasks.filter((t) => t.status !== "done");
  const due = [...pending.filter((t) => new Date(t.dueDate).getTime() <= now), ...pending.filter((t) => new Date(t.dueDate).getTime() > now).slice(0, 3)];
  const upcoming = data.appointments.filter((a) => new Date(a.startsAt).getTime() >= now);
  const sections: ShareSection[] = [
    { id: "child", label: CM.incNameAge, lines: (l: Lang) => [
      `${data.name || C.baby[l]} · ${data.age[l]} (${fmt(CM.bornOn, { date: fmtDate(data.dob, [l]) })[l]})`,
      ...(data.conditions.length ? [data.conditions.map((c) => c[l]).join(", ")] : []),
    ] },
    { id: "due", label: CM.incDue, title: CM.incDue, lines: (l: Lang) => due.map((t) => `• ${t.title[l]} (${fmt(CM.plannedFor, { date: fmtDate(t.dueDate, [l]) })[l]})`) },
    { id: "done", label: CM.incDone, title: CM.incDone, lines: (l: Lang) => done.map((t) => `• ${t.title[l]}`) },
    { id: "appts", label: CM.incAppts, title: CM.incAppts, on: upcoming.length > 0, lines: (l: Lang) => upcoming.map((a) => `• ${fmtDate(a.startsAt, [l])[l]} ${fmtTime(a.startsAt, [l])} · ${a.placeName} · ${a.specialty[l]}`) },
  ];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} data-testid="child-share"
        className="press chip inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-subhead font-extrabold shadow-[var(--shadow-card)]">
        <Share2 size={16} aria-hidden="true" /><T s={C.shareSummary} />
      </button>
      {open && <ShareSheet open onClose={() => setOpen(false)} sections={sections} />}
    </>
  );
}
