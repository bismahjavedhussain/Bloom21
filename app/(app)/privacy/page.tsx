import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { S } from "@/lib/i18n/strings";
import { joinMsg, type Msg } from "@/lib/i18n";
import { T } from "@/components/i18n/T";
import { PageHeader } from "@/components/ui/PageHeader";
import { CloseBack } from "@/components/ui/CloseBack";
import { emailService } from "@/lib/email";

const L = S.legal;

/**
 * The privacy policy (Google Play links to it). Public: no account needed, in the family's languages.
 * PRIVACY_CONTACT_EMAIL sets the contact address; without it the page points to the Play listing's email.
 * The text lives in lib/i18n/strings/legal.ts; keep it true to the code (see the note there).
 */
export const dynamic = "force-dynamic";

function Section({ title, items, children }: { title: Msg; items: Msg[]; children?: React.ReactNode }) {
  return (
    <section className="card space-y-3 p-4">
      <h2 className="text-headline font-extrabold"><T s={title} variant="stack" /></h2>
      {items.map((m, i) => <T key={i} s={m} variant="block" className="text-subhead" />)}
      {children}
    </section>
  );
}

export default function PrivacyPage() {
  const email = process.env.PRIVACY_CONTACT_EMAIL?.trim();
  const demo = process.env.SHOW_DEV_OTP === "true";
  const paidAi = process.env.GEMINI_BILLING === "paid"; // a paid Google project: Google doesn't use what is sent
  return (
    <div>
      <PageHeader title={L.privacyTitle} subtitle={L.updated} icon={<ShieldCheck size={24} aria-hidden="true" />} hue="amber"
        leading={<CloseBack label={S.common.close} testId="privacy-close" />} />
      <div className="mx-auto max-w-[760px] space-y-4 px-4 pb-8" data-testid="privacy-page">
        <T s={L.intro} variant="block" />
        {demo && <div className="alert-panel rounded-2xl p-3 text-subhead font-semibold" data-testid="privacy-demo"><T s={L.demoNote} variant="block" /></div>}
        <Section title={L.collectH} items={[L.collectAccount, L.collectPayments, L.collectChild, L.collectChats, L.collectBreathing, L.collectReports, L.collectCommunity, L.collectOther]} />
        <Section title={L.useH} items={[L.useBody]} />
        <Section title={L.sharedH} items={[joinMsg([L.sharedAi, paidAi ? L.sharedAiPaid : L.sharedAiFree], " "), L.sharedVoice, L.sharedHosting, ...(emailService() ? [L.sharedEmail] : []), L.sharedPayments]} />
        <Section title={L.deleteH} items={[L.deleteBody]}>
          <p className="text-subhead"><T s={L.deleteLinkLead} />{" "}
            <Link href="/delete-account" className="font-bold text-tint underline" data-testid="privacy-delete-link" dir="ltr">/delete-account</Link>
          </p>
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
    </div>
  );
}
