"use client";
import { useEffect, useMemo, useState } from "react";
import { ExternalLink, LoaderCircle, Plus, Trash2, X } from "lucide-react";
import { fmt, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { REPORT_KIND_LABEL } from "@/lib/i18n/strings/reports";
import { computeFlag, labFlag } from "@/lib/reports/flags";
import { REPORT_KINDS, KIND_TASK_PREFIX, testCode, type ReportKind } from "@/lib/reports/codes";
import { criticalAlerts } from "@/lib/reports/critical";
import { T, useTx } from "@/components/i18n/T";
import { Button } from "@/components/ui/Button";
import { Field, TextField, inputClass } from "@/components/ui/TextField";
import { Sheet } from "@/components/ui/Sheet";
import { cx } from "@/components/ui/cx";
import { AlertBox, FlagChip, R, type PublicReport, type TaskOption } from "./shared";

interface Row { key: number; section: string | null; name: string; value: string; unit: string; refRange: string; labFlag: Mark; source: "read" | "typed" }
const READ_NOTE: Record<string, Msg> = { scanned_pdf: R.scannedPdf, not_report: R.notReport, read_failed: R.readFailed, read_ok_first3: R.firstPagesOnly };
/** The lab's own mark next to a result, as the parent can set it to match the paper. */
type Mark = "" | "H" | "L" | "*";
const MARKS: [Mark, Msg][] = [["", R.markNone], ["H", R.markHigh], ["L", R.markLow], ["*", R.markOther]];
const markOf = (raw: string | null): Mark => { const f = labFlag(raw); return f === "high" ? "H" : f === "low" ? "L" : f === "abnormal" ? "*" : ""; };
const todayPk = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date());
let nextKey = 1;

/**
 * The parent checks what Sage read (or types the results): every value is editable, flags and urgent alerts update
 * as they type, and only what is saved here reaches Sage. Flags are computed again on the server when saving.
 */
export function ReviewSheet({ report, tasks, onClose, onSaved, onDeleted }: {
  report: PublicReport | null; tasks: TaskOption[]; onClose: () => void; onSaved: (r: PublicReport, taskDone: TaskOption | null) => void; onDeleted: (id: string) => void;
}) {
  const tx = useTx();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [lab, setLab] = useState("");
  const [kind, setKind] = useState<ReportKind>("other");
  const [taskId, setTaskId] = useState("");
  const [impression, setImpression] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Msg | null>(null);
  const [dateErr, setDateErr] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!report) return;
    setConfirmDelete(false);
    setTitle(report.title || "");
    setDate(report.testDate || "");
    setLab(report.lab || "");
    setKind((REPORT_KINDS as string[]).includes(report.kind) ? (report.kind as ReportKind) : "other");
    setImpression(report.impression || "");
    setRows(report.findings.map((f) => ({ key: nextKey++, section: f.section, name: f.name, value: f.value, unit: f.unit || "", refRange: f.refRange || "", labFlag: markOf(f.labFlag), source: f.source === "read" ? "read" : "typed" })));
    setErr(null); setDateErr(false);
    // A saved report keeps its checkup; a new one suggests the earliest pending checkup of its kind.
    if (report.careTaskId) setTaskId(report.careTaskId);
    else {
      const prefixes = KIND_TASK_PREFIX[(report.kind as ReportKind) || "other"] ?? [];
      const match = tasks.filter((t) => t.status === "pending" && prefixes.some((p) => t.code.startsWith(p))).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      setTaskId(match[0]?.id || "");
    }
  }, [report, tasks]);

  const alerts = useMemo(() => criticalAlerts(rows.map((r) => ({ code: testCode(r.name), name: r.name, value: r.value, unit: r.unit })), impression), [rows, impression]);
  const taskOptions = useMemo(() => {
    const prefixes = KIND_TASK_PREFIX[kind] ?? [];
    const fits = (t: TaskOption) => prefixes.some((p) => t.code.startsWith(p));
    return [...tasks.filter(fits), ...tasks.filter((t) => !fits(t))];
  }, [tasks, kind]);
  const chosenTask = tasks.find((t) => t.id === taskId) || null;

  // A result Sage read stays "read" when only its unit or range is touched; changing its name or value makes it the parent's.
  const setRow = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch, source: patch.value !== undefined || patch.name !== undefined ? "typed" : r.source } : r)));
  const addRow = () => setRows((rs) => [...rs, { key: nextKey++, section: null, name: "", value: "", unit: "", refRange: "", labFlag: "", source: "typed" }]);

  async function save() {
    if (!report) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > todayPk()) { setDateErr(true); setErr(R.errDate); return; }
    const findings = rows.filter((r) => r.name.trim() && r.value.trim()).map((r) => ({
      section: r.section, name: r.name.trim(), value: r.value.trim(), unit: r.unit.trim() || null, refRange: r.refRange.trim() || null, labFlag: r.labFlag || null, source: r.source,
    }));
    setBusy(true); setErr(null); setDateErr(false);
    try {
      const res = await fetch(`/api/reports/${report.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim() || null, lab: lab.trim() || null, kind, testDate: date, careTaskId: taskId || null, impression: impression.trim() || null, findings }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setErr(j.code === "bad_date" ? R.errDate : j.code === "not_found" ? R.errNotFound : j.code === "invalid" ? R.errInvalid : S.common.serverDown); if (j.code === "bad_date") setDateErr(true); return; }
      onSaved(j.report, j.taskDone ? chosenTask : null);
    } catch { setErr(S.common.serverDown); } finally { setBusy(false); }
  }

  /** A wrong photo, or a report the parent doesn't want kept: delete it before (or instead of) saving. */
  async function remove() {
    if (!report) return;
    setBusy(true); setErr(null);
    try {
      const res = await fetch(`/api/reports/${report.id}`, { method: "DELETE" });
      if (!res.ok && res.status !== 404) { setErr(S.common.serverDown); return; }
      onDeleted(report.id);
    } catch { setErr(S.common.serverDown); } finally { setBusy(false); }
  }

  const note = report?.readNote ? READ_NOTE[report.readNote] : null;
  return (
    <Sheet open={!!report} onClose={onClose} title={<T s={R.reviewTitle} />} closeLabel={tx(S.common.close)}>
      {report && (
        <div className="space-y-4" data-testid="review-form" data-report-id={report.id}>
          {note
            ? <p className="rounded-2xl bg-warn-tint p-3 text-subhead" role="status" data-testid="read-note" data-note={report.readNote}><T s={note} variant="stack" /></p>
            : <p className="rounded-2xl bg-sky-tint p-3 text-subhead"><T s={R.reviewIntro} variant="stack" /></p>}

          {report.hasFile && (report.mime === "application/pdf" ? (
            <a href={`/api/reports/${report.id}/file`} target="_blank" rel="noreferrer" className="press inline-flex min-h-11 items-center gap-2 rounded-xl bg-grouped px-3 font-semibold text-tint" data-testid="report-file">
              <ExternalLink size={16} aria-hidden="true" /><T s={R.openPdf} />
            </a>
          ) : (
            <figure className="overflow-hidden rounded-2xl bg-grouped">
              {/* eslint-disable-next-line @next/next/no-img-element -- a private, signed-in file: not for the image optimiser */}
              <img src={`/api/reports/${report.id}/file`} alt={tx(R.photoAlt)} className="max-h-[42vh] w-full object-contain" data-testid="report-file" />
              <figcaption className="px-3 py-1.5 text-footnote text-ink-2"><T s={R.compareTip} /></figcaption>
            </figure>
          ))}

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))]">
            <TextField label={<T s={R.fieldTitle} />} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} data-testid="review-title" />
            <Field label={<T s={R.fieldDate} />} htmlFor="review-date" error={dateErr ? <T s={R.errDate} /> : undefined}>
              <input id="review-date" type="date" value={date} max={todayPk()} onChange={(e) => setDate(e.target.value)} className={inputClass(dateErr)} data-testid="review-date" />
            </Field>
            <TextField label={<T s={R.fieldLab} />} value={lab} onChange={(e) => setLab(e.target.value)} maxLength={120} data-testid="review-lab" />
            <Field label={<T s={R.fieldKind} />} htmlFor="review-kind">
              <select id="review-kind" value={kind} onChange={(e) => setKind(e.target.value as ReportKind)} className={inputClass()} data-testid="review-kind">
                {REPORT_KINDS.map((k) => <option key={k} value={k}>{tx(REPORT_KIND_LABEL[k])}</option>)}
              </select>
            </Field>
          </div>
          <Field label={<T s={R.fieldTask} />} htmlFor="review-task" hint={chosenTask && chosenTask.status !== "done" ? <T s={R.taskWillBeDone} /> : undefined}>
            <select id="review-task" value={taskId} onChange={(e) => setTaskId(e.target.value)} className={inputClass()} data-testid="review-task">
              <option value="">{tx(R.taskNone)}</option>
              {taskOptions.map((t) => <option key={t.id} value={t.id}>{tx(t.title)}{t.status === "done" ? " ✓" : ""}</option>)}
            </select>
          </Field>

          <section className="space-y-2" aria-labelledby="review-results">
            <h3 id="review-results" className="px-1 text-headline"><T s={R.results} /></h3>
            {rows.length === 0 && <p className="rounded-2xl bg-grouped p-3 text-subhead text-ink-2"><T s={R.noResultsYet} /></p>}
            <ol className="space-y-2">
              {rows.map((r, i) => {
                const flag = computeFlag(r.value, r.refRange, r.labFlag || null);
                const label = tx(fmt(R.resultN, { n: i + 1 }));
                return (
                  <li key={r.key} className="card space-y-2 p-3" data-testid="review-row">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-footnote font-semibold text-ink-2">{label}{r.section ? ` · ${r.section}` : ""}</span>
                      <span className="flex items-center gap-1.5">
                        <FlagChip flag={flag} />
                        <button type="button" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} aria-label={`${tx(R.removeResult)} (${label})`}
                          className="press grid h-9 w-9 place-items-center rounded-full text-ink-2 hover:bg-grouped" data-testid="row-remove"><X size={18} aria-hidden="true" /></button>
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {([["name", R.colTest], ["value", R.colValue], ["unit", R.colUnit], ["refRange", R.colRange]] as const).map(([k, lbl]) => (
                        <label key={k} className="block min-w-0 space-y-1">
                          <span className="block text-footnote font-semibold text-ink-2"><T s={lbl} /></span>
                          <input value={r[k]} onChange={(e) => setRow(r.key, { [k]: e.target.value } as Partial<Row>)} data-testid={`row-${k}`}
                            dir={k === "name" ? "auto" : "ltr"} inputMode={k === "value" ? "decimal" : undefined} maxLength={k === "name" ? 80 : k === "refRange" ? 60 : 40}
                            className={cx(inputClass(), "min-h-11 px-3 py-2")} />
                        </label>
                      ))}
                    </div>
                    <label className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-footnote font-semibold text-ink-2"><T s={R.labMarkLabel} /></span>
                      <select value={r.labFlag} onChange={(e) => setRow(r.key, { labFlag: e.target.value as Mark })} data-testid="row-labFlag"
                        className={cx(inputClass(), "min-h-10 w-auto flex-1 px-3 py-1.5")}>
                        {MARKS.map(([v, m]) => <option key={v || "none"} value={v}>{tx(m)}</option>)}
                      </select>
                    </label>
                  </li>
                );
              })}
            </ol>
            <Button variant="ghost" size="sm" onClick={addRow} icon={<Plus size={16} aria-hidden="true" />} data-testid="review-add-row"><T s={R.addResult} /></Button>
          </section>

          <Field label={<T s={R.fieldImpression} />} htmlFor="review-impression">
            <textarea id="review-impression" value={impression} onChange={(e) => setImpression(e.target.value)} maxLength={1000} rows={3} dir="auto"
              className={cx(inputClass(), "resize-y")} data-testid="review-impression" />
          </Field>

          <AlertBox alerts={alerts} />
          {err && <p role="alert" className="text-subhead font-medium text-alert-ink"><T s={err} /></p>}
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button size="lg" onClick={save} disabled={busy} full icon={busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : undefined} data-testid="review-save"><T s={R.saveReport} /></Button>
            <Button variant="ghost" size="lg" onClick={onClose} full data-testid="review-later"><T s={R.later} /></Button>
          </div>
          {confirmDelete ? (
            <div className="space-y-2 rounded-2xl bg-alert-tint p-3" role="alertdialog" aria-label={tx(R.deleteReport)}>
              <p className="text-subhead font-medium text-alert-ink"><T s={R.deleteConfirm} variant="stack" /></p>
              <div className="flex flex-wrap gap-2">
                <Button variant="danger" onClick={remove} disabled={busy} icon={<Trash2 size={16} aria-hidden="true" />} data-testid="review-delete-confirm"><T s={S.common.delete} /></Button>
                <Button variant="ghost" onClick={() => setConfirmDelete(false)}><T s={S.common.cancel} /></Button>
              </div>
            </div>
          ) : (
            <Button variant="plain" size="sm" onClick={() => setConfirmDelete(true)} icon={<Trash2 size={16} aria-hidden="true" />} data-testid="review-delete"><T s={R.deleteReport} /></Button>
          )}
        </div>
      )}
    </Sheet>
  );
}
