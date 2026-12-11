"use client";
import { Activity, Droplets, Ear, Eye, FileText, HeartPulse, Moon, Phone, Siren, Dna } from "lucide-react";
import { fmt, joinMsg, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import type { Alert } from "@/lib/reports/critical";
import type { Flag } from "@/lib/reports/flags";
import { T } from "@/components/i18n/T";
import { ButtonLink } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";

export const R = S.reports;
export type { PublicReport } from "@/lib/reports";
export interface TaskOption { id: string; code: string; title: Msg; status: string; dueDate: string }

export const KIND_ICON: Record<string, typeof FileText> = {
  thyroid: Activity, blood: Droplets, heart: HeartPulse, hearing: Ear, eyes: Eye, genetics: Dna, sleep: Moon, other: FileText,
};

const FLAG_LABEL: Record<Exclude<Flag, "none">, Msg> = { high: R.flagHigh, low: R.flagLow, abnormal: R.flagAbnormal };

/** "Above the lab's range" and friends. Nothing is shown for "none": the app never labels a result as normal. */
export function FlagChip({ flag, className }: { flag: string; className?: string }) {
  if (flag !== "high" && flag !== "low" && flag !== "abnormal") return null;
  return (
    <span data-testid="flag-chip" data-flag={flag} className={cx("inline-flex rounded-full bg-warn-tint px-2 py-0.5 text-footnote font-semibold text-ink", className)}>
      <T s={FLAG_LABEL[flag]} />
    </span>
  );
}

/** Urgent results from the fixed rules: coral, with the doctor message and the 1122 button. Never AI text. */
export function AlertBox({ alerts }: { alerts: Alert[] }) {
  if (!alerts.length) return null;
  const today = alerts.filter((a) => a.when === "today");
  const soon = alerts.filter((a) => a.when === "soon");
  const names = (list: Alert[]): Msg => joinMsg(list.map((a) => `${a.name} ${a.value}`), ", ");
  return (
    <div className="space-y-2">
      {today.length > 0 && (
        <section role="alert" data-testid="report-alert" data-when="today" className="rounded-[20px] bg-alert-tint p-4 text-alert-ink">
          <div className="flex items-center gap-2 font-semibold"><Siren size={20} aria-hidden="true" /><T s={R.alertTodayTitle} /></div>
          <div className="mt-1 text-subhead"><T s={fmt(R.alertToday, { tests: names(today) })} variant="block" /></div>
          <ButtonLink href="tel:1122" variant="danger" size="sm" className="mt-3" icon={<Phone size={16} aria-hidden="true" />}><T s={S.common.call1122} /></ButtonLink>
        </section>
      )}
      {soon.length > 0 && (
        <section role="alert" data-testid="report-alert" data-when="soon" className="rounded-[20px] bg-warn-tint p-4 text-ink">
          <div className="font-semibold"><T s={R.alertSoonTitle} /></div>
          <div className="mt-1 text-subhead"><T s={fmt(R.alertSoon, { tests: names(soon) })} variant="block" /></div>
        </section>
      )}
    </div>
  );
}

/** Photos are resized on the phone before upload (≈0.2–0.6 MB): enough to read small print, quick on slow internet. */
export async function resizeForReport(file: File, maxSide = 1600): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; // transparent screenshots become white, not black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.85));
  } finally {
    URL.revokeObjectURL(url);
  }
}
