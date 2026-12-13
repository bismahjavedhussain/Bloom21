import { sessionUserIfReachable } from "@/lib/auth";
import { renewalDue } from "@/lib/membership";
import { AppShell } from "@/components/shell/AppShell";

/**
 * The tab shell for every app screen. Signed-in pages call requireUser(); public ones (Emergency, Breathing) also live
 * here, so the shell must render even when the database can't be reached (sessionUserIfReachable).
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await sessionUserIfReachable();
  const due = user ? renewalDue(user) : null;
  const renew = due ? { by: due.toISOString(), ended: due.getTime() <= Date.now() } : null;
  return <AppShell user={user ? { name: user.name, role: user.role, renew } : null}>{children}</AppShell>;
}
