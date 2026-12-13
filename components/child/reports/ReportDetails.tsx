"use client";
import { useState } from "react";
import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import { fmtDate, same } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { REPORT_KIND_LABEL } from "@/lib/i18n/strings/reports";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { AlertBox, FlagChip, R, type PublicReport, type TaskOption } from "./shared";

/** A saved report: the photo or PDF, every result as saved, the lab's comment, and edit / delete. */
export function ReportDetails({ report, tasks, onClose, onEdit, onDeleted }: {
  report: PublicReport | null; tasks: TaskOption[]; onClose: () => void; onEdit: (r: PublicReport) => void; onDeleted: (id: string) => void;
}) {
  const tx = useTx();
  const langs = useLangs();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const task = report?.careTaskId ? tasks.find((t) => t.id === report.careTaskId) : null;

  async function remove() {
    if (!report) return;
    setBusy(true); setFailed(false);
    try {
      const res = await fetch(`/api/reports/${report.id}`, { method: "DELETE" });
      if (!res.ok && res.status !== 404) { setFailed(true); return; }
      setConfirming(false);
      onDeleted(report.id);
    } catch { setFailed(true); } finally { setBusy(false); }
  }

  const close = () => { setConfirming(false); setFailed(false); onClose(); };
  return (
    <Sheet open={!!report} onClose={close} title={report ? (report.title ? report.title : <T s={REPORT_KIND_LABEL[report.kind] ?? R.viewReport} />) : ""} closeLabel={tx(S.common.close)}>
      {report && (
        <div className="space-y-4" data-testid="report-details" data-report-id={report.id}>
          <div className="text-subhead text-ink-2">
            <span suppressHydrationWarning>{report.testDate ? <T s={fmtDate(`${report.testDate}T12:00:00+05:00`, langs)} /> : <T s={R.noDate} />}</span>
            {report.lab && <> · {report.lab}</>}
            {" · "}<T s={REPORT_KIND_LABEL[report.kind] ?? same(report.kind)} />
            {task && <div className="mt-0.5"><T s={R.checkupLabel} />: <T s={task.title} /></div>}
          </div>

          <AlertBox alerts={report.alerts} />

          {report.hasFile && (report.mime === "application/pdf" ? (
            <a href={`/api/reports/${report.id}/file`} target="_blank" rel="noreferrer" className="press inline-flex min-h-11 items-center gap-2 rounded-xl bg-grouped px-3 font-semibold text-tint" data-testid="report-file">
              <ExternalLink size={16} aria-hidden="true" /><T s={R.openPdf} />
            </a>
          ) : (
            <a href={`/api/reports/${report.id}/file`} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl bg-grouped">
              {/* eslint-disable-next-line @next/next/no-img-element -- a private, signed-in file: not for the image optimiser */}
              <img src={`/api/reports/${report.id}/file`} alt={tx(R.photoAlt)} className="max-h-[50vh] w-full object-contain" data-testid="report-file" />
            </a>
          ))}

          {report.findings.length > 0 && (
            <ul className="card divide-y divide-line overflow-hidden p-0" data-testid="details-results">
              {report.findings.map((f) => (
                <li key={f.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2.5" data-testid="details-row" data-flag={f.flag}>
                  <span className="min-w-0 flex-[1_1_8rem] font-medium" dir="auto">{f.name}</span>
                  <span className="font-semibold" dir="ltr">{f.value}{f.unit ? ` ${f.unit}` : ""}</span>
                  {f.refRange && <span className="w-full text-footnote text-ink-2 sm:w-auto"><T s={R.colRange} />: <span dir="ltr">{f.refRange}</span></span>}
                  <FlagChip flag={f.flag} />
                </li>
              ))}
            </ul>
          )}
          {report.impression && (
            <blockquote className="rounded-2xl bg-grouped p-3 text-subhead" dir="auto">
              <div className="mb-1 text-footnote font-semibold text-ink-2"><T s={R.fieldImpression} /></div>
              {report.impression}
            </blockquote>
          )}
          <p className="text-footnote text-ink-2"><T s={report.findings.some((f) => f.source === "read") ? R.readBySage : R.typedByYou} /></p>

          {confirming ? (
            <div className="space-y-2 rounded-2xl bg-alert-tint p-3" role="alertdialog" aria-label={tx(R.deleteReport)}>
              <p className="text-subhead font-medium text-alert-ink"><T s={R.deleteConfirm} variant="stack" /></p>
              <div className="flex flex-wrap gap-2">
                <Button variant="danger" onClick={remove} disabled={busy} icon={<Trash2 size={16} aria-hidden="true" />} data-testid="report-delete-confirm"><T s={S.common.delete} /></Button>
                <Button variant="ghost" onClick={() => setConfirming(false)}><T s={S.common.cancel} /></Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button variant="tinted" onClick={() => onEdit(report)} icon={<Pencil size={16} aria-hidden="true" />} data-testid="report-edit"><T s={S.common.edit} /></Button>
              <Button variant="ghost" onClick={() => setConfirming(true)} icon={<Trash2 size={16} aria-hidden="true" />} data-testid="report-delete"><T s={R.deleteReport} /></Button>
            </div>
          )}
          {failed && <p role="alert" className="text-subhead font-medium text-alert-ink"><T s={S.common.serverDown} /></p>}
        </div>
      )}
    </Sheet>
  );
}
