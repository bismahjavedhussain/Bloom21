import Link from "next/link";
import { S } from "@/lib/i18n/strings";
import { fmt, joinMsg, type Msg } from "@/lib/i18n";
import type { PrivacyInfo } from "@/lib/privacy";
import { T } from "@/components/i18n/T";

const L = S.legal;

function Section({ title, items, children }: { title: Msg; items: Msg[]; children?: React.ReactNode }) {
  return (
    <section className="card space-y-3 p-4">
      <h2 className="text-headline font-extrabold"><T s={title} variant="stack" /></h2>
      {items.map((m, i) => <T key={i} s={m} variant="block" className="text-subhead" />)}
      {children}
    </section>
  );
}

/**
 * The privacy policy's text (lib/i18n/strings/legal.ts; keep it true to the code, see the note there), shown on
 * /privacy and in the sign-up form's sheet. `inSheet`: the sign-up form keeps what the family typed, so nothing in
 * it leaves the page (no link to /delete-account; the text already says Settings → Delete account).
 */
export function PrivacyPolicy({ email, demo, paidAi, emailOn, heartOn, inSheet = false }: PrivacyInfo & { inSheet?: boolean }) {
  return (
    <div className="space-y-4" data-testid={inSheet ? "privacy-sheet-body" : "privacy-page"}>
      <T s={L.intro} variant="block" />
      {demo && <div className="alert-panel rounded-2xl p-3 text-subhead font-semibold" data-testid="privacy-demo"><T s={L.demoNote} variant="block" /></div>}
      <Section title={L.collectH} items={[L.collectAccount, L.collectPayments, L.collectChild, L.collectChats, L.collectBreathing, ...(heartOn ? [L.collectHeart] : []), L.collectReports, L.collectCommunity, L.collectOther]} />
      <Section title={L.useH} items={[L.useBody]} />
      <Section title={L.sharedH} items={[joinMsg([L.sharedAi, paidAi ? L.sharedAiPaid : L.sharedAiFree], " "), L.sharedVoice, L.sharedHosting, ...(emailOn ? [L.sharedEmail] : []), L.sharedPayments]} />
      <Section title={L.deleteH} items={[fmt(L.deleteBody, { heart: heartOn ? L.deleteToo : "" })]}>
        {!inSheet && (
          <p className="text-subhead"><T s={L.deleteLinkLead} />{" "}
            <Link href="/delete-account" className="font-bold text-tint underline" data-testid="privacy-delete-link" dir="ltr">/delete-account</Link>
          </p>
        )}
      </Section>
      <Section title={L.childrenH} items={[L.childrenBody]} />
      <Section title={L.securityH} items={[L.securityBody]} />
      <Section title={L.changesH} items={[L.changesBody]}>
        {email
          ? <p className="text-subhead font-bold" dir="ltr"><a href={`mailto:${email}`} className="text-tint underline" data-testid="privacy-email">{email}</a></p>
          : <T s={L.contactFallback} variant="block" className="text-subhead font-bold" />}
      </Section>
      <p className="px-1 text-footnote text-ink-2"><T s={L.englishRules} /></p>
    </div>
  );
}
