/* Group names, descriptions and icons by group id. Plain module: works in server and client components. */
import { Baby, Backpack, Footprints, GraduationCap, HeartHandshake, HeartPulse, MapPin, UsersRound, type LucideIcon } from "lucide-react";
import { same, type Msg } from "@/lib/i18n";
import { groups as GROUPS } from "@/lib/i18n/strings/community";

const ICONS: Record<string, LucideIcon> = { newborn: Baby, toddler: Footprints, child: Backpack, older: GraduationCap, heart: HeartPulse, mothers: HeartHandshake };

export function groupIcon(g: { id: string; kind: string }): LucideIcon {
  return ICONS[g.id] ?? (g.kind === "city" ? MapPin : UsersRound);
}

/** A group's name and description in all three languages. Groups added later fall back to their DB text. */
export function groupText(g: { id: string; name: string; nameUr?: string | null; description: string }): { name: Msg; description: Msg } {
  return GROUPS[g.id] ?? { name: { en: g.name, roman: g.name, ur: g.nameUr || g.name }, description: same(g.description) };
}
