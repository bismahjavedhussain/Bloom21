/**
 * Ranking hospitals for a need, nearest first. A plain module (no database), shared by Sage (lib/agent/tools.ts)
 * and the Doctors tab, which ranks on the phone so the parent's GPS position never leaves it.
 * Score: the right specialty (or a fallback that can refer), +15 in the parent's own city, about −1 per 60 km,
 * small bonuses for a listed phone number and for government or free care.
 */
import { cityInfo, distanceKm as haversine } from "@/lib/geo";

export interface Facility {
  id: string; name: string; nameUr: string | null; city: string; province: string; type: string;
  specialties: string[]; phone: string | null; website: string | null; address: string | null;
  appointmentInfo: string | null; freeOrLowCost: boolean | null; sourceUrl: string | null;
}
export interface FacilityCard extends Facility { matchedSpecialty: string; distanceKm: number | null; sameCity: boolean; exact: boolean }

/** When no listed hospital offers a specialty, these can see the child and refer. */
export const FALLBACK: Record<string, string[]> = {
  pediatric_surgery: ["pediatrics", "neonatal_icu"],
  pediatric_neurology: ["pediatrics", "developmental_pediatrics"],
  gastroenterology: ["pediatrics"],
  endocrinology: ["pediatrics"],
  developmental_pediatrics: ["pediatrics", "physiotherapy"],
  cardiac_surgery: ["pediatric_cardiology"],
  genetics: ["developmental_pediatrics", "pediatrics"],
};

/** A database Facility row (specialties stored as JSON text) as a plain object. */
export function toFacility(r: Omit<Facility, "specialties"> & { specialties: string }): Facility {
  let specialties: string[] = [];
  try { specialties = JSON.parse(r.specialties || "[]"); } catch { specialties = []; }
  return { id: r.id, name: r.name, nameUr: r.nameUr, city: r.city, province: r.province, type: r.type, specialties, phone: r.phone, website: r.website, address: r.address, appointmentInfo: r.appointmentInfo, freeOrLowCost: r.freeOrLowCost, sourceUrl: r.sourceUrl };
}

export function rankFacilities(list: Facility[], opts: { specialty: string; city?: string | null; from?: { lat: number; lon: number } | null; limit?: number }): FacilityCard[] {
  const { specialty } = opts;
  const city = opts.city || null;
  const home = opts.from ?? cityInfo(city);
  const wanted = [specialty, ...(FALLBACK[specialty] || []), "pediatrics"];
  const scored = list.map((f) => {
    const fc = cityInfo(f.city);
    const sameCity = !!city && f.city.toLowerCase() === city.toLowerCase();
    const distanceKm = home && fc ? Math.round(haversine(home, fc)) : sameCity ? 0 : null;
    const idx = wanted.findIndex((w) => f.specialties.includes(w));
    let s = idx === -1 ? -Infinity : idx === 0 ? 10 : 6 - idx;
    if (sameCity) s += 15;
    if (distanceKm != null) s -= distanceKm / 60;
    if (f.phone) s += 0.5;
    if (f.type === "public" || f.freeOrLowCost) s += 0.5;
    const matchedSpecialty = f.specialties.includes(specialty) ? specialty : (wanted.find((w) => f.specialties.includes(w)) || "pediatrics");
    return { card: { ...f, matchedSpecialty, distanceKm, sameCity, exact: f.specialties.includes(specialty) }, s };
  });
  return scored.filter((x) => x.s > -Infinity).sort((a, b) => b.s - a.s).slice(0, opts.limit ?? 3).map((x) => x.card);
}

/** How many listed hospitals offer a specialty at all (Speech therapy: none yet, so the screen says so). */
export const countOffering = (list: Facility[], specialty: string) => list.filter((f) => f.specialties.includes(specialty)).length;
