"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, ChevronRight, FilePlus2, FileText, Keyboard, LoaderCircle, Lock, ShieldCheck, Upload } from "lucide-react";
import { fmt, fmtDate, joinMsg, same, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { REPORT_KIND_LABEL } from "@/lib/i18n/strings/reports";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { cx } from "@/components/ui/cx";
import { HueChip } from "@/components/ui/Card";
import { FlagChip, KIND_ICON, R, resizeForReport, type PublicReport, type TaskOption } from "./shared";
import { ReviewSheet } from "./ReviewSheet";
import { ReportDetails } from "./ReportDetails";

const MAX_BYTES = 10 * 1024 * 1024;
/** "page:2/3" while a scan is being read → [2, 3]. */
const pageOf = (r: PublicReport): [number, number] | null => {
  const m = r.readNote?.match(/^page:(\d+)\/(\d+)$/);
  return m ? [Number(m[1]), Number(m[2])] : null;
};
const order = (a: PublicReport, b: PublicReport) => {
  const rank = (r: PublicReport) => (r.status === "saved" ? 1 : 0); // reading / to check first
  return rank(a) - rank(b) || (b.testDate || b.createdAt).localeCompare(a.testDate || a.createdAt);
};

/**
 * The Reports tab of a child's profile. A parent adds a photo or PDF (or types the results), Sage reads it, the parent
 * checks every value, and saved reports become what Sage keeps in mind about the child.
 */
export function ReportsPanel({ child, initial, consented, tasks, cloud }: {
  child: { id: string; name: string | null }; initial: PublicReport[]; consented: boolean; tasks: TaskOption[]; cloud: boolean;
}) {
  const tx = useTx();
  const langs = useLangs();
  const [reports, setReports] = useState<PublicReport[]>(() => [...initial].sort(order));
  const [consent, setConsent] = useState(consented);
  const [adding, setAdding] = useState(false);
  const [agree, setAgree] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [addErr, setAddErr] = useState<Msg | null>(null);
  const [reviewing, setReviewing] = useState<PublicReport | null>(null);
  const [viewing, setViewing] = useState<PublicReport | null>(null);
  const [toast, setToast] = useState<Msg | null>(null);
  const reading = useRef(new Set<string>());
  const photoInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const name: Msg = child.name ? same(child.name) : S.child.baby;

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 6000); return () => clearTimeout(t); }, [toast]);

  const upsert = useCallback((r: PublicReport) => setReports((list) => [r, ...list.filter((x) => x.id !== r.id)].sort(order)), []);

  /** Ask the server to read a report; opens the check screen when done. A reload while reading resumes here. */
  const read = useCallback(async (id: string, open: boolean) => {
    if (reading.current.has(id)) return;
    reading.current.add(id);
    // A scan is read page by page: the server keeps "page:2/3" on the report, shown on its card while reading.
    const poll = setInterval(async () => {
      const g = await fetch(`/api/reports/${id}`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      const note = g?.report?.readNote;
      if (g?.report?.status === "reading" && typeof note === "string" && note.startsWith("page:")) {
        setReports((list) => list.map((x) => (x.id === id && x.status === "reading" ? { ...x, readNote: note } : x)));
      }
    }, 4000);
    try {
      for (let attempt = 0; attempt < 40; attempt++) {
        const res = await fetch(`/api/reports/${id}/read`, { method: "POST" }).catch(() => null);
        if (res && res.status === 409) {
          // Already being read (another tab, or a reload): wait and look again.
          await new Promise((r) => setTimeout(r, 5000));
          const g = await fetch(`/api/reports/${id}`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
          if (g?.report && g.report.status !== "reading") { upsert(g.report); if (open && g.report.status === "review") setReviewing(g.report); return; }
          continue;
        }
        const j = res ? await res.json().catch(() => null) : null;
        // (Setting state after the panel is gone is harmless in React 18+, so no "still mounted?" flag: such a flag
        // goes stale after a hot reload or Strict Mode's double effects, and the check screen then never opened.)
        if (j?.report) { upsert(j.report); if (open) setReviewing(j.report); }
        else setReports((list) => list.map((x) => (x.id === id ? { ...x, status: "review", readNote: "read_failed" } : x)));
        return;
      }
    } finally {
      clearInterval(poll);
      reading.current.delete(id);
    }
  }, [upsert]);

  useEffect(() => {
    for (const r of initial) if (r.status === "reading") void read(r.id, false);
  }, [initial, read]);

  async function create(file: File | null) {
    setAddErr(null);
    let body: Blob | null = null;
    if (file) {
      if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
        if (file.size > MAX_BYTES) { setAddErr(R.errTooBig); return; }
        body = file;
      } else {
        try { body = await resizeForReport(file); } catch { setAddErr(R.errFile); return; }
      }
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.set("childId", child.id);
      if (!consent) fd.set("consent", "yes");
      if (body) fd.set("file", body, file?.type === "application/pdf" || /\.pdf$/i.test(file?.name || "") ? "report.pdf" : "report.jpg");
      const res = await fetch("/api/reports", { method: "POST", body: fd });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAddErr(j.code === "bad_file" ? R.errFile : j.code === "too_big" ? R.errTooBig : j.code === "too_many" ? R.errTooMany : S.common.serverDown);
        return;
      }
      setConsent(true);
      upsert(j.report);
      setAdding(false);
      if (j.report.status === "reading") void read(j.report.id, true);
      else setReviewing(j.report);
    } catch { setAddErr(S.common.serverDown); } finally { setUploading(false); }
  }

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void create(f); };

  const saved = reports.filter((r) => r.status === "saved");
  const keyNotes = useMemo(() => saved.flatMap((r) => [
    ...r.alerts.map((a) => ({ id: `${r.id}-a-${a.code}`, report: r, text: `${a.name} ${a.value}`, flag: "alert" as const, when: a.when })),
    ...r.findings.filter((f) => f.flag !== "none").map((f) => ({ id: f.id, report: r, text: `${f.name} ${f.value}${f.unit ? " " + f.unit : ""}`, flag: f.flag, when: null })),
  ]), [saved]);
  const dateOf = (r: PublicReport) => (r.testDate ? fmtDate(`${r.testDate}T12:00:00+05:00`, langs) : R.noDate);

  return (
    <section className="max-w-[760px] space-y-4" data-testid="reports-panel">
      <div className="flex flex-wrap items-center gap-3 px-1">
        <HueChip hue="lav"><FileText size={18} /></HueChip>
        {/* a basis, so the button wraps to its own line at large text sizes instead of squeezing the title */}
        <h2 className="min-w-0 flex-[1_1_7rem] text-headline"><T s={R.seg} /></h2>
        <Button variant="tinted" size="sm" onClick={() => { setAddErr(null); setAgree(false); setAdding(true); }} icon={<FilePlus2 size={16} aria-hidden="true" />} data-testid="report-add">
          <T s={R.add} />
        </Button>
      </div>

      {toast && <p role="status" className="rounded-2xl bg-sky-tint p-3 text-subhead font-medium text-ink" data-testid="report-toast"><T s={toast} /></p>}

      {reports.length === 0 && (
        <div className="card p-5 text-center" data-testid="reports-intro">
          <HueChip hue="lav" className="mx-auto h-14 w-14 rounded-[18px]"><FileText size={28} /></HueChip>
          <h3 className="mt-3 text-title-3"><T s={R.introTitle} variant="stack" /></h3>
          <p className="mx-auto mt-2 max-w-md text-subhead text-ink-body"><T s={fmt(R.introBody, { name })} variant="stack" /></p>
          <Button className="mt-4" onClick={() => { setAddErr(null); setAgree(false); setAdding(true); }} icon={<FilePlus2 size={18} aria-hidden="true" />}><T s={R.add} /></Button>
        </div>
      )}

      {saved.length > 0 && (
        <section className="card space-y-2 p-4" data-testid="key-notes" aria-labelledby="key-notes-title">
          <h3 id="key-notes-title" className="flex items-center gap-3 text-headline"><HueChip hue="sky"><ShieldCheck size={18} /></HueChip><T s={R.keyTitle} /></h3>
          {keyNotes.length ? (
            <ul className="space-y-1.5">
              {keyNotes.map((k) => (
                <li key={k.id} data-testid="key-item" data-flag={k.flag}>
                  <button type="button" onClick={() => setViewing(k.report)} className={cx("press flex w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-xl px-3 py-2 text-start", k.flag === "alert" ? "alert-panel" : "card-2")}>
                    <span className="font-semibold" dir="ltr">{k.text}</span>
                    {k.flag === "alert" ? <span className="text-footnote font-semibold"><T s={k.when === "today" ? R.alertTodayTitle : R.alertSoonTitle} /></span> : <FlagChip flag={k.flag} />}
                    <span className="ms-auto text-footnote text-ink-2" suppressHydrationWarning><T s={dateOf(k.report)} /></span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="text-subhead text-ink-2"><T s={R.keyNone} variant="stack" /></p>}
          {/* a div, not a p: the block variant renders its own paragraphs */}
          <div className="text-footnote text-ink-2"><T s={R.keyBody} variant="block" /></div>
        </section>
      )}

      {reports.length > 0 && (
        <ul className="space-y-2" data-testid="report-list">
          {reports.map((r) => {
            const Icon = KIND_ICON[r.kind] ?? FileText;
            const marked = r.findings.filter((f) => f.flag !== "none").length;
            const isReading = r.status === "reading";
            const toCheck = r.status === "review";
            return (
              <li key={r.id} data-testid="report-card" data-report-id={r.id} data-status={r.status}>
                <button type="button" disabled={isReading} onClick={() => (toCheck ? setReviewing(r) : setViewing(r))}
                  className={cx("card press flex w-full items-center gap-3 p-4 text-start hover:border-sky disabled:cursor-default", toCheck && "border-sky")}>
                  <HueChip hue="lav" className="h-11 w-11"><Icon size={22} /></HueChip>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{r.title || <T s={REPORT_KIND_LABEL[r.kind] ?? R.viewReport} />}</span>
                    <span className="block text-subhead text-ink-2" suppressHydrationWarning>
                      <T s={dateOf(r)} />{r.lab && <> · {r.lab}</>}
                    </span>
                    {isReading && (
                      <span className="mt-1.5 flex items-start gap-2 text-subhead font-medium text-tint" data-testid="report-reading" role="status">
                        <LoaderCircle size={16} className="mt-0.5 shrink-0 animate-spin" aria-hidden="true" />
                        <span>
                          <T s={pageOf(r) ? fmt(R.readingPage, { n: pageOf(r)![0], total: pageOf(r)![1] }) : R.reading} />
                          <span className="block text-footnote font-normal text-ink-2"><T s={R.readingSlow} /></span>
                        </span>
                      </span>
                    )}
                    {toCheck && <span className="mt-1.5 inline-flex rounded-full bg-sun px-2.5 py-0.5 text-footnote font-semibold text-on-sun" data-testid="report-check"><T s={R.needsCheck} /></span>}
                    {r.status === "saved" && (
                      <span className="mt-1.5 flex flex-wrap gap-1.5 text-footnote">
                        {r.alerts.length > 0 && <span className="rounded-full bg-alert-tint px-2.5 py-0.5 font-semibold text-alert-ink"><T s={r.alerts[0].when === "today" ? R.alertTodayTitle : R.alertSoonTitle} /></span>}
                        {marked > 0
                          ? <span className="rounded-full bg-warn-tint px-2.5 py-0.5 font-semibold text-warn"><T s={fmt(R.markedCount, { n: marked })} /></span>
                          : <span className="rounded-full bg-grouped px-2.5 py-0.5 font-medium text-ink-2"><T s={R.noneMarked} /></span>}
                      </span>
                    )}
                  </span>
                  {!isReading && <ChevronRight size={18} className="shrink-0 text-ink-2 rtl:rotate-180" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <p className="flex items-start gap-2 px-1 text-footnote text-ink-2"><Lock size={14} className="mt-0.5 shrink-0" aria-hidden="true" /><span><T s={fmt(R.privateNote, { name })} /> <T s={fmt(R.sageUses, { name })} /></span></p>

      {/* Add a report: consent the first time, then a photo, a file, or typing the results */}
      <Sheet open={adding} onClose={() => setAdding(false)} title={<T s={consent || agree ? R.add : R.consentTitle} />} closeLabel={tx(S.common.close)}>
        {!consent && !agree ? (
          <div className="space-y-3" data-testid="report-consent">
            <ul className="space-y-2 text-subhead">
              {[fmt(R.consentOnly, { name }), fmt(R.consentSage, { name }), R.consentDelete, cloud ? R.consentCloud : R.consentLocal].map((m, i) => (
                <li key={i} className="flex gap-2"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-tint" aria-hidden="true" /><T s={m} variant="stack" /></li>
              ))}
            </ul>
            <Button size="lg" full onClick={() => setAgree(true)} data-testid="report-consent-agree"><T s={R.consentAgree} /></Button>
          </div>
        ) : (
          <div className="space-y-2" data-testid="report-pick">
            <input ref={photoInput} type="file" accept="image/*" capture="environment" className="sr-only" onChange={onPick} data-testid="report-photo-input" tabIndex={-1} aria-hidden="true" />
            <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={onPick} data-testid="report-file-input" tabIndex={-1} aria-hidden="true" />
            <Button size="lg" full disabled={uploading} onClick={() => photoInput.current?.click()} icon={<Camera size={20} aria-hidden="true" />} data-testid="report-take-photo"><T s={R.takePhoto} /></Button>
            <Button size="lg" variant="tinted" full disabled={uploading} onClick={() => fileInput.current?.click()} icon={<Upload size={20} aria-hidden="true" />} data-testid="report-upload"><T s={R.uploadFile} /></Button>
            <Button size="lg" variant="ghost" full disabled={uploading} onClick={() => void create(null)} icon={<Keyboard size={20} aria-hidden="true" />} data-testid="report-type"><T s={R.typeIt} /></Button>
            <p className="px-1 pt-1 text-footnote text-ink-2"><T s={R.photoTip} /></p>
            {uploading && <p className="flex items-center gap-2 text-subhead text-ink-2" role="status"><LoaderCircle size={16} className="animate-spin" aria-hidden="true" /><T s={S.common.loading} /></p>}
            {addErr && <p role="alert" className="text-subhead font-medium text-alert-ink" data-testid="report-add-error"><T s={addErr} /></p>}
          </div>
        )}
      </Sheet>

      <ReviewSheet report={reviewing} tasks={tasks} onClose={() => setReviewing(null)}
        onSaved={(r, taskDone) => { upsert(r); setReviewing(null); setToast(taskDone ? joinMsg([R.savedOk, fmt(R.checkupDone, { task: taskDone.title })], " ") : R.savedOk); }}
        onDeleted={(id) => { setReports((list) => list.filter((x) => x.id !== id)); setReviewing(null); setToast(R.deletedOk); }} />
      <ReportDetails report={viewing} tasks={tasks} onClose={() => setViewing(null)}
        onEdit={(r) => { setViewing(null); setReviewing(r); }}
        onDeleted={(id) => { setReports((list) => list.filter((x) => x.id !== id)); setViewing(null); setToast(R.deletedOk); }} />
    </section>
  );
}
