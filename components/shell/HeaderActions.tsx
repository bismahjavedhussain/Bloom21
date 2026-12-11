"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Phone } from "lucide-react";
import { LANG_META, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { initials } from "@/lib/names";
import { useShellUser } from "./ShellContext";
import { LangToggle } from "./LangToggle";
import { QuickSettings } from "./QuickSettings";

/**
 * Top of every app screen: the language toggle, SOS (danger signs + 1122) and the account button (quick settings).
 * SOS is calm but unmistakable: a soft coral pill with a solid coral call icon and its label, never colour alone.
 */
export function HeaderActions() {
  const user = useShellUser();
  const tx = useTx();
  const main = useLangs()[0] ?? "en";
  const onEmergency = usePathname() === "/emergency";
  // The header is one row on a 360px phone: labels here show the main language only (the full names are in aria-label).
  const first = (m: Msg) => <span lang={LANG_META[main].htmlLang} className={main === "ur" ? "font-urdu" : undefined}>{m[main]}</span>;
  // A fragment: each piece is its own item in the header row, so the toggle can move to a row of its own when
  // the row is too narrow (globals.css ".lang-slot"), while SOS and the account button stay in the top row.
  return (
    <>
      <div className="lang-slot shrink-0"><LangToggle /></div>
      {!onEmergency && (
        <Link href="/emergency" data-testid="sos" aria-label={tx(S.common.sosLabel)}
          className="press inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-alert-line bg-alert-tint pe-3 ps-1.5 text-subhead font-extrabold tracking-wide text-alert-ink">
          <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-alert text-on-alert"><Phone size={15} strokeWidth={2.4} /></span>
          {first(S.common.sos)}
        </Link>
      )}
      {user ? <QuickSettings initials={initials(user.name)} /> : (
        <Link href="/join" className="press inline-flex h-11 shrink-0 items-center rounded-full border border-line bg-surface px-3 text-subhead font-bold">
          {first(S.common.signIn)}
        </Link>
      )}
    </>
  );
}
