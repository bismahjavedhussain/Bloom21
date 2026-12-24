import { CircleUserRound, Globe, Info, LayoutDashboard, Languages, LogOut, MapPin, Palette, Phone, Settings as SettingsIcon, ShieldCheck, Tag, UserRound, Wallet } from "lucide-react";
import { prisma } from "@/lib/db";
import { postInclude } from "@/lib/community";
import { communityTag, tagMsg } from "@/lib/community-tag";
import { DeleteAccountRow } from "@/components/settings/DeleteAccount";
import { BlockedMembers } from "@/components/settings/BlockedMembers";
import { AccountSecurity } from "@/components/settings/AccountSecurity";
import { emailEnabled } from "@/lib/email";
import { privacyInfo } from "@/lib/privacy";
import { maskEmail } from "@/lib/recovery";
import { isDemoFamily } from "@/lib/pin";
import { blockedList } from "@/lib/blocks";
import { InstallApp } from "@/components/InstallApp";
import { currentSessionToken, requireUser } from "@/lib/auth";
import { getLangs, getTextSize, getTheme } from "@/lib/i18n/server";
import { LANG_META, fmt, fmtDate, same } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { CITIES } from "@/lib/geo";
import { T } from "@/components/i18n/T";
import { PageHeader } from "@/components/ui/PageHeader";
import { List, ListRow } from "@/components/ui/List";
import { IconChip, Panel } from "@/components/ui/Card";
import { DisplayControls, ProfileEditor } from "@/components/settings/SettingsControls";

export const dynamic = "force-dynamic";
const ST = S.settings;
const maskPhone = (p: string) => `${p.slice(0, 4)} ••• ${p.slice(-4)}`;

export default async function Settings() {
  const user = await requireUser("/settings");
  const token = await currentSessionToken();
  const [langs, theme, size, tagUser, blocked, otherSessions, events] = await Promise.all([getLangs(), getTheme(), getTextSize(),
    prisma.user.findUnique({ where: { id: user.id }, select: postInclude.user.select }), blockedList(user.id),
    prisma.session.count({ where: { userId: user.id, expiresAt: { gt: new Date() }, ...(token ? { token: { not: token } } : {}) } }),
    prisma.accountEvent.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 8, select: { type: true, createdAt: true } })]);
  // A confirmation link still waiting to be opened (e.g. the email given at sign-up): shown, masked, in Account and security.
  const confirmed = user.emailVerifiedAt ? user.email : null;
  const waiting = user.role === "parent" ? await prisma.accountToken.findFirst({
    where: { userId: user.id, purpose: "verify_email", usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, select: { email: true },
  }) : null;
  const pendingEmail = waiting?.email && waiting.email !== confirmed ? maskEmail(waiting.email) : null;
  const tag = communityTag(tagUser);
  // The sheet starts from what the tag shows: the family's own answers, else the child they registered.
  const reg = tagUser?.guardianOf?.[0]?.child;
  const regBorn = reg ? `${reg.dateOfBirth.getUTCFullYear()}-${String(reg.dateOfBirth.getUTCMonth() + 1).padStart(2, "0")}` : "";
  const childFields = user.role === "parent" && user.relationship !== "health_worker"
    ? { sex: user.childSex || (reg?.sex === "male" || reg?.sex === "female" ? reg.sex : ""), born: user.childBorn || regBorn }
    : null;
  const cities = [...new Set(CITIES.map((c) => c.name))].sort();
  return (
    <div>
      <PageHeader title={ST.title} wide icon={<SettingsIcon size={24} aria-hidden="true" />} hue="indigo" />
      {/* A PC: who you are and your account beside everything else (.split) */}
      <div className="page page-wide split gap-6">
        <div className="space-y-6">
          <List header={<T s={ST.profile} />} icon={<CircleUserRound size={18} />} hue="sky">
            <ListRow icon={<IconChip hue="sky"><UserRound size={17} /></IconChip>} title={<T s={ST.name} />} accessory={<span className="text-ink-2">{user.name || <T s={ST.notSet} />}</span>} />
            <ListRow icon={<IconChip hue="teal"><Phone size={17} /></IconChip>} title={<T s={ST.mobile} />} accessory={<span className="text-ink-2" dir="ltr">{maskPhone(user.phone)}</span>} />
            <ListRow icon={<IconChip hue="mint"><MapPin size={17} /></IconChip>} title={<T s={ST.city} />} accessory={<span className="text-ink-2">{user.city || <T s={ST.notSet} />}</span>} />
            {/* What other members see next to this person's name in the community (lib/community-tag.ts) */}
            <ListRow icon={<IconChip hue="rose"><Tag size={17} /></IconChip>} title={<T s={ST.communityTag} />} testId="community-tag"
              accessory={<span className="text-ink-2">{tag ? <T s={tagMsg(tag)} /> : <T s={ST.notSet} />}</span>} />
            <div className="flex justify-end px-4 py-2">
              <ProfileEditor name={user.name || ""} city={user.city || ""} cities={cities} child={childFields} />
            </div>
          </List>

          {/* Recovery email, PIN, other phones, recent activity (lib/recovery.ts) */}
          <AccountSecurity kind={user.role !== "parent" ? "staff" : isDemoFamily(user.phone) ? "demo" : "family"} emailOn={emailEnabled()}
            email={confirmed} pendingEmail={pendingEmail} otherSessions={otherSessions}
            events={events.map((e) => ({ type: e.type, at: e.createdAt.toISOString() }))} />
        </div>

        <div className="space-y-6">
          <List header={<T s={ST.languages} />} footer={<T s={ST.languagesHint} />} icon={<Languages size={18} />} hue="indigo">
            {langs.map((l, i) => (
              <ListRow key={l} icon={<IconChip tone="sky"><span className="text-footnote font-bold">{i + 1}</span></IconChip>}
                title={<span lang={LANG_META[l].htmlLang} dir={LANG_META[l].dir} className={l === "ur" ? "font-urdu" : undefined}>{LANG_META[l].native}</span>} />
            ))}
            <ListRow icon={<IconChip hue="indigo"><Globe size={18} /></IconChip>} title={<T s={ST.changeLanguages} />} href="/welcome?next=/settings" testId="change-languages" />
          </List>

          <Panel icon={<Palette size={18} />} hue="lav" title={<T s={ST.display} />}>
            <DisplayControls theme={theme} size={size} />
          </Panel>

          {/* Members blocked in the community (shown only when there are some) */}
          <BlockedMembers initial={blocked.map(({ id, name }) => ({ id, name }))} />

          {user.role === "parent" && (
            <List header={<T s={S.membership.title} />} icon={<Wallet size={18} />} hue="mint">
              <ListRow icon={<IconChip hue="mint"><Wallet size={17} /></IconChip>} title={<T s={S.membership.title} />} href="/membership" testId="membership-row"
                accessory={<span className="text-ink-2"><T s={user.plan === "collab" ? S.membership.settingsCollab : user.plan === "paid" && user.paidUntil
                  ? fmt(S.membership.paidUntil, { date: fmtDate(user.paidUntil, langs, { day: "numeric", month: "short", year: "numeric" }) })
                  : user.plan === "paid" ? S.membership.pendingTitle : S.membership.settingsFree} /></span>} />
            </List>
          )}

          {user.role !== "parent" && (
            <List header={<T s={ST.staff} />} icon={<LayoutDashboard size={18} />} hue="teal">
              <ListRow icon={<IconChip hue="teal"><LayoutDashboard size={18} /></IconChip>} title={<T s={ST.registry} />} href="/admin" />
            </List>
          )}

          {/* Shows itself only when the app isn't installed yet (and the phone can install it) */}
          <InstallApp variant="inline" installed={!!user.installedAt} />

          {/* The developer page /voice-check (Urdu speech test) is no longer listed here: still reachable by its address. */}
          <List header={<T s={ST.about} />} icon={<Info size={18} />} hue="amber">
            <ListRow icon={<IconChip hue="amber"><Globe size={18} /></IconChip>} title={<T s={same("Bloom 21")} />} subtitle={<T s={S.common.tagline} variant="stack" />} />
            <div className="px-4 py-3 text-subhead text-ink-2"><T s={S.common.disclaimer} variant="stack" /></div>
            <ListRow icon={<IconChip hue="amber"><ShieldCheck size={18} /></IconChip>} title={<T s={S.legal.privacyLink} />} href="/privacy" testId="privacy-link" />
          </List>

          <section className="space-y-1.5">
            <form action="/api/auth/logout" method="post">
              <button className="card press flex min-h-13 w-full items-center justify-center gap-2 p-3 font-semibold text-alert-ink" data-testid="sign-out">
                <LogOut size={18} aria-hidden="true" /><T s={S.common.signOut} />
              </button>
            </form>
            <p className="px-4 text-footnote text-ink-2"><T s={ST.signOutHint} /></p>
          </section>

          <section className="pb-4">
            <DeleteAccountRow heartOn={privacyInfo().heartOn} />
          </section>
        </div>
      </div>
    </div>
  );
}
