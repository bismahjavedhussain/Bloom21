import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { Msg } from "@/lib/i18n";
import { isCritical, ageInMonths, taskTitle } from "./schedule";
import { SPECIALTY_LABEL } from "@/lib/doctors/specialties";

/**
 * Care Navigator: scans the registry, finds overdue checkups and composes reminders
 * (English, Roman Urdu, Urdu). In production these go out by SMS/WhatsApp voice note; here they
 * are shown in-app and high-risk children are queued for a health-worker callback.
 */
export interface Reminder { childId: string; registryNo: string; phone: string | null; risk: "high" | "medium" | "low"; en: string; roman: string; ur: string; overdue: string[] }

export function composeReminder(name: string | null, overdue: { title: string; titleUr: string; specialist: string | null; code: string }[]): Msg {
  const top = overdue.slice(0, 3);
  const titles = top.map((t) => taskTitle(t));
  const short = (s: string) => s.split(" — ")[0].split(" (")[0];
  const spec = top.find((t) => t.specialist)?.specialist;
  const label = spec ? SPECIALTY_LABEL[spec] : null;
  const lc = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
  const an = (s: string) => (/^(?:[aeiou]|ENT\b)/i.test(s) ? "an" : "a");
  const en = `Reminder from Bloom 21: ${name || "your baby"} is due for ${titles.map((t) => short(t.en)).join(", ")}. ${label ? `Please visit ${an(label.en)} ${lc(label.en)} soon. ` : ""}Ask Sage if you need help finding a hospital.`;
  const roman = `Bloom 21 ki taraf se yaad dahani: ${name || "aap ke bachay"} ke yeh test/checkup baqi hain: ${titles.map((t) => short(t.roman)).join(", ")}. ${label ? `Jaldi ${label.roman} ko dikhayein. ` : ""}Hospital dhoondne ke liye Sage se poochein.`;
  const ur = `بلوم 21 کی طرف سے یاد دہانی: ${name || "آپ کے بچے"} کے یہ ٹیسٹ/چیک اپ باقی ہیں: ${titles.map((t) => t.ur.split(" — ")[0]).join("، ")}۔ ${label ? `براہ کرم جلد ${label.ur} کو دکھائیں۔ ` : ""}ہسپتال ڈھونڈنے کے لیے سیج سے پوچھیں۔`;
  return { en, roman, ur };
}

/** `where`: only these children (a partner's health worker sees its partner's only, lib/partners.ts). */
export async function scanRegistry(opts: { createCallbacks?: boolean; where?: Prisma.ChildWhereInput } = {}): Promise<Reminder[]> {
  const now = new Date();
  const children = await prisma.child.findMany({ where: opts.where, include: { careTasks: { where: { status: "pending", dueDate: { lte: now } } }, guardians: true } });
  const out: Reminder[] = [];
  for (const c of children) {
    if (!c.careTasks.length) continue;
    const overdue = c.careTasks.sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
    const critical = overdue.filter((t) => isCritical(t.code));
    const months = ageInMonths(c.dateOfBirth);
    const risk: Reminder["risk"] = critical.length && months < 12 ? "high" : critical.length ? "medium" : "low";
    const { en, roman, ur } = composeReminder(c.name, overdue);
    out.push({ childId: c.id, registryNo: c.registryNo, phone: c.guardians[0]?.phone || null, risk, en, roman, ur, overdue: overdue.map((t) => t.code) });
    if (opts.createCallbacks && risk === "high") {
      const open = await prisma.callback.findFirst({ where: { childId: c.id, status: "open" } });
      if (!open) {
        await prisma.callback.create({ data: { childId: c.id, phone: c.guardians[0]?.phone, priority: "high", reason: `Care Navigator: overdue critical checks — ${critical.map((t) => t.title.split(" (")[0]).join("; ")}` } });
      }
    }
  }
  return out.sort((a, b) => ({ high: 0, medium: 1, low: 2 }[a.risk] - { high: 0, medium: 1, low: 2 }[b.risk]));
}
