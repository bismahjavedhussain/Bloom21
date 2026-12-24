import Link from "next/link";
import { redirect } from "next/navigation";
import { ClipboardList, Compass, Flag, KeyRound, Phone, ShieldAlert, UserPlus, Volume2, Wallet } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { isTeam, partnerCallbackWhere, partnerChildWhere, partnerName } from "@/lib/partners";
import { scanRegistry } from "@/lib/care/navigator";
import { ageMsg } from "@/lib/care/schedule";
import { voiceMeta } from "@/lib/community";
import { noteMsg } from "@/lib/moderation-notes";
import { membershipState, type MembershipState } from "@/lib/membership";
import { dayKey, fmt, fmtDate, fmtTime, same, tx, type Msg } from "@/lib/i18n";
import { getLangs } from "@/lib/i18n/server";
import { S } from "@/lib/i18n/strings";
import { PROVINCES } from "@/lib/i18n/strings/child";
import { T } from "@/components/i18n/T";
import { PageHeader } from "@/components/ui/PageHeader";
import { ButtonLink } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { AdminActions, AnswerReportDone, CallbackDone, ModerationActions, PaymentActions } from "@/components/AdminActions";
import { VoicePlayer } from "@/components/VoiceNote";
import { ResetPinTool } from "@/components/ResetPinTool";
import { groupText } from "@/components/community/groups";

export const dynamic = "force-dynamic";
const A = S.admin;
const PRIORITY: Record<string, { label: Msg; cls: string }> = {
  urgent: { label: A.prioUrgent, cls: "bg-alert-tint text-alert-ink" },
  high: { label: A.prioHigh, cls: "bg-warn-tint text-ink" },
  normal: { label: A.prioRoutine, cls: "bg-grouped text-ink-2" },
};
// Why a family reported a Sage answer (components/sage/ReportAnswer.tsx)
const REPORT_REASON: Record<string, { label: Msg; cls: string }> = {
  unsafe: { label: S.sage.reportUnsafe, cls: "bg-alert-tint text-alert-ink" },
  wrong: { label: S.sage.reportWrong, cls: "bg-warn-tint text-ink" },
  offensive: { label: S.sage.reportOffensive, cls: "bg-warn-tint text-ink" },
  other: { label: S.sage.reportOther, cls: "bg-grouped text-ink-2" },
};
const RISK: Record<string, { label: Msg; cls: string }> = {
  high: { label: A.riskHigh, cls: "bg-alert-tint text-alert-ink" },
  medium: { label: A.riskMedium, cls: "bg-warn-tint text-ink" },
  low: { label: A.riskLow, cls: "bg-grouped text-ink-2" },
};
// How a family account stands (lib/membership.ts), in the list of new sign-ups
const PLAN: Record<Exclude<MembershipState, "staff">, { label: Msg; cls: string }> = {
  collab: { label: A.planCode, cls: "bg-sky-tint text-ink" },
  free: { label: A.planFree, cls: "bg-grouped text-ink-2" },
  active: { label: A.planPaid, cls: "bg-ok-tint text-ink" },
  grace: { label: A.planGrace, cls: "bg-warn-tint text-ink" },
  pending: { label: A.planPending, cls: "bg-warn-tint text-ink" },
  rejected: { label: A.planUnpaid, cls: "bg-grouped text-ink-2" },
  unpaid: { label: A.planUnpaid, cls: "bg-grouped text-ink-2" },
  expired: { label: A.planEnded, cls: "bg-grouped text-ink-2" },
};

/**
 * The newest family accounts and how many joined: registry admins only (never health workers or a partner's staff).
 * Only what the privacy policy says the team sees of an account: name, mobile number, city, membership.
 */
async function newSignups(now: Date) {
  const today = new Date(`${dayKey(now)}T00:00:00+05:00`); // midnight in Pakistan
  const week = new Date(today.getTime() - 6 * 86400000);
  const since = (gte: Date) => prisma.user.count({ where: { role: "parent", createdAt: { gte } } });
  const [list, nToday, nWeek, all] = await Promise.all([
    prisma.user.findMany({
      where: { role: "parent" }, orderBy: { createdAt: "desc" }, take: 50,
      select: {
        id: true, name: true, phone: true, city: true, role: true, plan: true, paidUntil: true, createdAt: true,
        payments: { orderBy: { createdAt: "desc" }, take: 1, select: { status: true } },
      },
    }),
    since(today), since(week), prisma.user.count({ where: { role: "parent" } }),
  ]);
  return { list, counts: [{ n: nToday, label: A.signupsToday }, { n: nWeek, label: A.signupsWeek }, { n: all, label: A.signupsAll }] };
}

function Section({ title, hint, icon, children, id }: { title: Msg; hint?: Msg; icon?: React.ReactNode; children: React.ReactNode; id?: string }) {
  return (
    <section className="card p-4 sm:p-5" id={id}>
      <h2 className="flex items-center gap-2 text-headline">{icon}<T s={title} /></h2>
      {hint && <div className="mt-1 text-footnote text-ink-2"><T s={hint} variant="block" /></div>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** The registry dashboard for health workers and registry admins. Parents are sent to their Child tab. */
export default async function Admin() {
  const user = await requireUser("/admin");
  if (user.role === "parent") redirect("/child");
  // Bloom 21's staff see everything here; a partner organisation's health worker sees this page for its own families
  // only (lib/partners.ts): no moderation, payments, PIN resets, reported answers or Sage totals.
  const team = isTeam(user.role);
  const partnerKey = user.role === "partner_worker" ? user.partner : null;
  if (!team && !partnerKey) redirect("/child");
  const childWhere: Prisma.ChildWhereInput = team ? {} : await partnerChildWhere(partnerKey!);
  const callbackWhere: Prisma.CallbackWhereInput = team ? {} : await partnerCallbackWhere(partnerKey!);
  const langs = await getLangs();

  const now = new Date();
  const flagged = team ? await prisma.post.findMany({
    where: { status: "flagged" }, orderBy: { createdAt: "desc" }, take: 25,
    include: { ...voiceMeta, group: { select: { id: true, name: true, nameUr: true, description: true } } },
  }) : [];
  const [total, byProvince, byDistrict, recent, callbacks, echoOverdue, convs, emergencies] = await Promise.all([
    prisma.child.count({ where: childWhere }),
    prisma.child.groupBy({ by: ["province"], where: childWhere, _count: true, orderBy: { _count: { province: "desc" } } }),
    prisma.child.groupBy({ by: ["district"], where: childWhere, _count: true, orderBy: { _count: { district: "desc" } }, take: 8 }),
    prisma.child.findMany({ where: childWhere, orderBy: { createdAt: "desc" }, take: 8, include: { guardians: true } }),
    prisma.callback.findMany({ where: { AND: [{ status: "open" }, callbackWhere] }, orderBy: [{ createdAt: "desc" }], take: 30, include: { child: true } }),
    prisma.careTask.count({ where: { code: "echo_newborn", status: "pending", dueDate: { lte: now }, ...(team ? {} : { child: { is: childWhere } }) } }),
    team ? prisma.conversation.count() : Promise.resolve(0),
    // counts only: answers are sealed, `level` is their one plain field (older plain answers: the triage text)
    team ? prisma.message.count({ where: { role: "assistant", OR: [{ level: "emergency" }, { level: null, triage: { contains: "\"level\":\"emergency\"" } }] } }) : Promise.resolve(0),
  ]);
  // Payments to check (lib/membership.ts): registry admins only, oldest first
  const payments = user.role === "admin"
    ? await prisma.payment.findMany({ where: { status: "pending" }, orderBy: { createdAt: "asc" }, take: 50, include: { user: { select: { name: true, phone: true, paidUntil: true } } } })
    : [];
  // Sage answers families reported (app/api/answer-report): registry admins only, as they hold a family's question
  const answerReports = user.role === "admin"
    ? await prisma.answerReport.findMany({ where: { status: "open" }, orderBy: { createdAt: "desc" }, take: 50, include: { user: { select: { name: true, phone: true } } } })
    : [];
  const signups = user.role === "admin" ? await newSignups(now) : null;
  const reminders = await scanRegistry(team ? {} : { where: childWhere });
  const high = reminders.filter((r) => r.risk === "high");
  const prio = { urgent: 0, high: 1, normal: 2 } as Record<string, number>;
  callbacks.sort((a, b) => (prio[a.priority] ?? 3) - (prio[b.priority] ?? 3));
  const maxProv = Math.max(1, ...byProvince.map((p) => p._count));
  // Date and time as separate, direction-isolated parts: one plain string mixing Urdu and "pm" gets reordered.
  const when = (d: Date) => <span suppressHydrationWarning><T s={fmtDate(d, langs, { day: "numeric", month: "short" })} /> · <span dir="ltr">{fmtTime(d, langs)}</span></span>;

  const stats: { n: string | number; label: Msg; alert?: boolean }[] = [
    { n: total, label: A.statChildren },
    { n: echoOverdue, label: A.statNoEcho, alert: echoOverdue > 0 },
    { n: high.length, label: A.statHighRisk, alert: high.length > 0 },
    ...(team ? [{ n: `${convs} / ${emergencies}`, label: A.statSage }] : []),
  ];
  const roleLabel: Msg = user.role === "admin" ? A.roleAdmin : partnerKey ? fmt(A.rolePartnerWorker, { partner: partnerName(partnerKey) || "" }) : A.roleWorker;

  return (
    <div>
      <PageHeader title={S.common.tabRegistry} wide
        subtitle={fmt(A.signedInAs, { name: user.name || "", role: roleLabel })}
        accessory={
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink href="/child/new" size="sm" className="py-1.5" icon={<ClipboardList size={16} aria-hidden="true" />}><T s={S.child.registerStart} variant="stack" /></ButtonLink>
            {team && <AdminActions />}
          </div>
        } />
      <div className="page page-wide space-y-5">
        {/* two columns, or one when the text is too large for two ("emergencies" split at 140% on a small phone) */}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-3" data-testid="admin-stats">
          {stats.map((s) => (
            <div key={s.label.en} className="card p-4">
              <div className={cx("text-title-1 tabular-nums", s.alert ? "text-alert-ink" : "text-ink")}>{s.n}</div>
              <div className="mt-0.5 text-footnote text-ink-2"><T s={s.label} variant="stack" /></div>
            </div>
          ))}
        </div>

        {user.role === "admin" && (
          <Section id="payments" title={A.paymentsTitle} hint={A.paymentsHint} icon={<Wallet size={18} className="text-ink-2" aria-hidden="true" />}>
            <ul className="max-h-[28rem] divide-y divide-line overflow-auto" data-testid="payments">
              {payments.map((p) => (
                <li key={p.id} data-payment-id={p.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 py-3 text-subhead">
                  <div className="min-w-0 flex-[1_1_12rem] space-y-0.5">
                    <div><b dir="auto">{p.user.name || "—"}</b> · <span dir="ltr">{p.user.phone}</span></div>
                    <div className="text-footnote text-ink-2">
                      <T s={p.method === "card" ? S.membership.card : S.membership.bank} /> · <T s={fmt(S.membership.amountValue, { amount: p.amountPkr.toLocaleString("en-US") })} /> ·{" "}
                      <T s={p.user.paidUntil ? A.payRenewal : A.payFirst} /> · {when(p.createdAt)}
                    </div>
                    <div className="break-all font-mono font-semibold" dir="ltr">{p.reference}</div>
                  </div>
                  <PaymentActions id={p.id} />
                </li>
              ))}
              {!payments.length && <li className="py-2 text-subhead text-ink-2"><T s={A.noPayments} /></li>}
            </ul>
          </Section>
        )}

        {signups && (
          <Section id="sign-ups" title={A.signupsTitle} hint={A.signupsHint} icon={<UserPlus size={18} className="text-ink-2" aria-hidden="true" />}>
            <dl className="flex flex-wrap gap-x-6 gap-y-2" data-testid="signup-counts">
              {signups.counts.map((c) => (
                <div key={c.label.en} className="flex flex-col-reverse">
                  <dt className="text-footnote text-ink-2"><T s={c.label} /></dt><dd className="text-title-2 tabular-nums">{c.n}</dd>
                </div>
              ))}
            </dl>
            <ul className="mt-2 max-h-[28rem] divide-y divide-line overflow-auto" data-testid="signups">
              {signups.list.map((u) => {
                const state = membershipState(u, u.payments[0] ?? null, now);
                const plan = PLAN[state === "staff" ? "free" : state];
                return (
                  <li key={u.id} data-user-id={u.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3 text-subhead">
                    <div className="min-w-0 flex-[1_1_12rem] space-y-0.5">
                      <div><b dir="auto">{u.name || "—"}</b> · <span dir="ltr">{u.phone}</span></div>
                      <div className="text-footnote text-ink-2">{u.city && <><span dir="auto">{u.city}</span> · </>}{when(u.createdAt)}</div>
                    </div>
                    <span className={cx("rounded-full px-2 py-0.5 text-caption font-bold", plan.cls)}><T s={plan.label} /></span>
                  </li>
                );
              })}
              {!signups.list.length && <li className="py-2 text-subhead text-ink-2"><T s={A.signupsNone} /></li>}
            </ul>
          </Section>
        )}

        {user.role === "admin" && (
          <Section id="reset-pin" title={S.account.adminTitle} hint={S.account.adminHint} icon={<KeyRound size={18} className="text-ink-2" aria-hidden="true" />}>
            <ResetPinTool />
          </Section>
        )}

        {user.role === "admin" && (
          <Section id="answer-reports" title={A.answersTitle} hint={A.answersHint} icon={<Flag size={18} className="text-ink-2" aria-hidden="true" />}>
            <ul className="max-h-[32rem] divide-y divide-line overflow-auto" data-testid="answer-reports">
              {answerReports.map((r) => {
                const why = REPORT_REASON[r.reason] ?? REPORT_REASON.other;
                return (
                  <li key={r.id} data-report-id={r.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 py-3 text-subhead">
                    <div className="min-w-0 flex-[1_1_14rem] space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-footnote text-ink-2">
                        <span className={cx("rounded-full px-2 py-0.5 text-caption font-bold", why.cls)}><T s={why.label} /></span>
                        <b dir="auto" className="text-ink">{r.user.name || "—"}</b> · <span dir="ltr">{r.user.phone}</span> · {when(r.createdAt)}
                      </div>
                      {r.question && <div><span className="text-footnote font-semibold text-ink-2"><T s={A.answerQuestion} />: </span><span dir="auto">{r.question}</span></div>}
                      {r.note && <div className="rounded-xl bg-warn-tint p-2.5"><span className="text-footnote font-semibold"><T s={A.answerNote} />: </span><span dir="auto">{r.note}</span></div>}
                      <details className="rounded-xl bg-grouped p-2.5">
                        <summary className="cursor-pointer text-footnote font-semibold"><T s={A.answerShown} /></summary>
                        <div dir="auto" className="mt-1.5 whitespace-pre-wrap break-words">{r.answer}</div>
                      </details>
                    </div>
                    <AnswerReportDone id={r.id} />
                  </li>
                );
              })}
              {!answerReports.length && <li className="py-2 text-subhead text-ink-2"><T s={A.answersNone} /></li>}
            </ul>
          </Section>
        )}

        {/* grid-cols-1, not an implicit column: that grew to its widest word and made the page scroll sideways */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,26rem),1fr))]">
          <Section title={A.callbacks} hint={A.callbacksHint} icon={<Phone size={18} className="text-ink-2" aria-hidden="true" />}>
            <ul className="max-h-96 divide-y divide-line overflow-auto" data-testid="callbacks">
              {callbacks.map((c) => {
                const p = PRIORITY[c.priority] ?? PRIORITY.normal;
                return (
                  // wraps at large text sizes (Done moves under the text) instead of squeezing the reason to a sliver
                  <li key={c.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 py-2.5 text-subhead">
                    <span className={cx("mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-caption font-bold", p.cls)}><T s={p.label} /></span>
                    <div className="min-w-0 flex-[1_1_10rem]">
                      <div dir="auto">{c.reason}</div>
                      <div className="mt-0.5 text-footnote text-ink-2">
                        {c.child ? <Link className="font-mono text-tint underline" href={`/child/${c.child.id}`}>{c.child.registryNo}</Link> : <T s={A.noAccount} />}
                        {c.phone && <> · <span dir="ltr">{c.phone}</span></>} · {when(c.createdAt)}
                      </div>
                    </div>
                    <CallbackDone id={c.id} />
                  </li>
                );
              })}
              {!callbacks.length && <li className="py-2 text-subhead text-ink-2"><T s={A.queueEmpty} /></li>}
            </ul>
          </Section>

          <Section title={A.navigatorTitle} hint={A.navigatorHint} icon={<Compass size={18} className="text-ink-2" aria-hidden="true" />}>
            <ul className="max-h-96 divide-y divide-line overflow-auto" data-testid="reminders">
              {reminders.slice(0, 15).map((r) => {
                const risk = RISK[r.risk];
                return (
                  <li key={r.childId} className="py-2.5 text-subhead">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cx("rounded-full px-2 py-0.5 text-caption font-bold", risk.cls)}><T s={risk.label} /></span>
                      <Link href={`/child/${r.childId}`} className="font-mono font-semibold text-tint underline">{r.registryNo}</Link>
                      <span className="text-footnote text-ink-2"><T s={fmt(A.overdueN, { n: r.overdue.length })} /></span>
                    </div>
                    <div className="mt-1"><T s={{ en: r.en, roman: r.roman, ur: r.ur }} variant="block" /></div>
                  </li>
                );
              })}
            </ul>
          </Section>
        </div>

        {team && (
        <Section id="moderation" title={A.moderationTitle} hint={A.moderationHint} icon={<ShieldAlert size={18} className="text-ink-2" aria-hidden="true" />}>
          <ul className="max-h-[28rem] divide-y divide-line overflow-auto">
            {flagged.map((p) => {
              const note = (() => { try { return p.modNote ? noteMsg(JSON.parse(p.modNote)) : null; } catch { return null; } })();
              return (
                <li key={p.id} data-post-id={p.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 py-3 text-subhead">
                  <div className="min-w-0 flex-[1_1_12rem] space-y-1">
                    <div className="text-footnote text-ink-2">
                      <b className="text-ink">{p.authorName}</b> · <T s={groupText(p.group).name} /> · {when(p.createdAt)} ·{" "}
                      <span className="font-semibold text-ink">{p.modReason || tx(A.flagged, langs)}</span>
                    </div>
                    {p.voice && <VoicePlayer src={`/api/community/${p.groupId}/voice/${p.voice.id}`} durationSec={p.voice.durationSec} />}
                    {p.content
                      ? <div dir="auto">{p.voice && <span className="text-footnote text-ink-2"><T s={S.community.transcript} />: </span>}{p.content}</div>
                      : p.voice ? <div className="text-footnote text-ink-2"><T s={A.noTranscript} /></div> : null}
                    {note && <div className="rounded-xl bg-grouped p-2.5 text-footnote"><span className="font-semibold"><T s={A.noteShown} /></span> <T s={note} variant="block" /></div>}
                  </div>
                  <ModerationActions id={p.id} />
                </li>
              );
            })}
            {!flagged.length && <li className="py-2 text-subhead text-ink-2"><T s={A.nothingToReview} /></li>}
          </ul>
        </Section>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,26rem),1fr))]">
          {/* Ranked bars, one hue (--chart-1, validated in light and dark); the numbers are text, so the list is its own table */}
          <Section title={A.byProvince}>
            <ul className="space-y-3" data-testid="province-bars">
              {byProvince.map((p) => {
                const label = PROVINCES.find((x) => x.value === p.province)?.label ?? same(p.province);
                return (
                  <li key={p.province} title={`${tx(label, langs)}: ${tx(fmt(A.childrenN, { n: p._count }), langs)}`}>
                    <div className="flex items-baseline justify-between gap-3 text-subhead">
                      <span><T s={label} /></span>
                      <span className="font-semibold tabular-nums">{p._count}</span>
                    </div>
                    <div className="mt-1 h-2" aria-hidden="true">
                      <div className="h-2 rounded-e-[4px] bg-chart-1" style={{ width: `${Math.max(2, (p._count / maxProv) * 100)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 text-footnote text-ink-2">
              <span className="font-semibold"><T s={A.topDistricts} />:</span> {byDistrict.map((d) => `${d.district} (${d._count})`).join(" · ")}
            </div>
          </Section>

          <Section title={S.child.recent}>
            <ul className="divide-y divide-line">
              {recent.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-subhead">
                  <Link href={`/child/${c.id}`} className="font-mono text-tint underline">{c.registryNo}</Link>
                  <span className="flex items-center gap-1.5 text-ink-2">
                    <T s={ageMsg(c.dateOfBirth)} /> · {c.district}
                    {c.guardians[0]?.literacy === "voice_only" && <Volume2 size={14} aria-label={tx(S.child.prefersVoice, langs)} />}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}
