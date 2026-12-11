import { getSessionUser } from "@/lib/auth";
import { AppShell } from "@/components/shell/AppShell";

/** The tab shell for every app screen. Signed-in pages call requireUser(); public ones (Emergency, Breathing) also live here. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  return <AppShell user={user ? { name: user.name, role: user.role } : null}>{children}</AppShell>;
}
