"use client";
import type { ReactNode } from "react";
import { Building2, ExternalLink, Info, MapPin, Navigation, Phone, ShieldCheck } from "lucide-react";
import { fmt, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { Badge, HueChip, type Hue } from "@/components/ui/Card";

export interface Facility {
  id: string; name: string; nameUr: string | null; city: string; phone: string | null; website: string | null;
  address: string | null; appointmentInfo: string | null; freeOrLowCost: boolean | null; sourceUrl: string | null;
  matchedSpecialty?: string; type: string; distanceKm?: number | null; sameCity?: boolean; exact?: boolean;
}

/** Only verified numbers are dialled (the directory never invents phone numbers). The first number is used. */
export const dialable = (phone: string) => phone.split(/[,/]/)[0].replace(/[^\d+]/g, "");
export const directionsUrl = (f: { name: string; city: string; address?: string | null }) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent([f.name, f.address, f.city].filter(Boolean).join(", "))}`;

const TYPE: Record<string, Msg> = { public: S.doctors.typePublic, private: S.doctors.typePrivate, charity: S.doctors.typeCharity };
/** Government hospitals sky, charity mint, private lavender: the kind of hospital at a glance (the badge says it in words). */
const TYPE_HUE: Record<string, Hue> = { public: "sky", charity: "mint", private: "lav" };

/**
 * A hospital card: name (Urdu name for Urdu readers), city and distance, then Call, Directions and the verified source.
 * Sage shows it under answers; the Doctors tab adds the hospital's own appointment notes and a "Save appointment" action.
 */
export function FacilityCard({ f, label, details = false, action }: { f: Facility; label?: Msg | null; details?: boolean; action?: ReactNode }) {
  const name: Msg = { en: f.name, roman: f.name, ur: f.nameUr || f.name };
  const short = label ? { en: label.en.split(" (")[0], roman: label.roman.split(" (")[0], ur: label.ur.split(" (")[0] } : null;
  const km = f.distanceKm != null && f.distanceKm > 0 && !f.sameCity ? f.distanceKm : null;
  return (
    <div className="card flex flex-col gap-2 p-4" data-testid="facility-card" data-facility-id={f.id}>
      <div className="flex items-start justify-between gap-3">
        <HueChip hue={TYPE_HUE[f.type] ?? "sky"} className="mt-0.5"><Building2 size={18} /></HueChip>
        <div className="min-w-0 flex-1">
          <div className="text-headline"><T s={name} variant="stack" /></div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-subhead text-ink-2">
            <span className="inline-flex items-center gap-1"><MapPin size={14} aria-hidden="true" />{f.city}</span>
            {km != null && (details
              ? <span className="font-semibold text-ink" data-testid="facility-km"><T s={fmt(S.doctors.aboutKm, { n: km })} /></span>
              : <span className="font-semibold text-warn"><T s={fmt(S.sage.kmAway, { km })} /></span>)}
            {details && f.sameCity && <Badge tone="ok"><T s={S.doctors.sameCity} /></Badge>}
          </div>
        </div>
      </div>
      {/* The specialty sits with the other badges, not beside the name: two cards side by side squeezed long names into 7 lines. */}
      <div className="flex flex-wrap gap-1.5">
        {short && <Badge tone="sky"><T s={short} variant="stack" /></Badge>}
        {details && TYPE[f.type] && <Badge tone="neutral"><T s={TYPE[f.type]} /></Badge>}
        {f.freeOrLowCost && <Badge tone="ok"><T s={S.sage.freeCare} /></Badge>}
        {details && f.exact === false && <Badge tone="sun"><T s={S.doctors.canRefer} /></Badge>}
      </div>
      {f.address && <p className="text-subhead text-ink-2">{f.address}</p>}
      {details && f.appointmentInfo && (
        <div className="rounded-xl bg-grouped p-3 text-subhead" data-testid="facility-info">
          <div className="mb-0.5 flex items-center gap-1 text-footnote font-semibold text-ink-2"><Info size={13} aria-hidden="true" /><T s={S.doctors.fromWebsite} /></div>
          <p lang="en" dir="ltr">{f.appointmentInfo}</p>
        </div>
      )}
      <div className="mt-1 flex flex-wrap gap-2">
        {f.phone && (
          <a href={`tel:${dialable(f.phone)}`} className="press btn-grad inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3.5 text-subhead font-semibold" data-testid="facility-call">
            <Phone size={16} aria-hidden="true" /><T s={S.sage.call} /> <span dir="ltr">{f.phone.split(/[,/]/)[0].trim()}</span>
          </a>
        )}
        <a href={directionsUrl(f)} target="_blank" rel="noreferrer" className="press inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-sky-tint px-3.5 text-subhead font-semibold text-tint" data-testid="facility-directions">
          <Navigation size={16} aria-hidden="true" /><T s={S.sage.directions} />
        </a>
        {f.website && (
          <a href={f.website} target="_blank" rel="noreferrer" className="press inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-grouped px-3.5 text-subhead font-semibold">
            <ExternalLink size={16} aria-hidden="true" /><T s={S.sage.website} />
          </a>
        )}
        {action}
      </div>
      {f.sourceUrl && (
        <a href={f.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 self-start text-footnote text-ink-2 underline">
          <ShieldCheck size={13} aria-hidden="true" /><T s={S.sage.verified} />
        </a>
      )}
    </div>
  );
}
