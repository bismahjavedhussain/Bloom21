"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { TextSize, Theme } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { TextField, Field, inputClass } from "@/components/ui/TextField";
import { currentTheme, setTextSize, setTheme } from "./prefs";
import { ChildTagFields } from "@/components/onboarding/ChildTagFields";

const ST = S.settings;

/** Theme (System, Light, Dark, Night light) and text size: applied the moment the parent taps (components/settings/prefs.ts). */
export function DisplayControls({ theme, size }: { theme: Theme; size: TextSize }) {
  const tx = useTx();
  const [t, setT] = useState(theme);
  const [s, setS] = useState(size);
  // Night light can also be switched from the header's quick settings: follow it.
  useEffect(() => {
    const mo = new MutationObserver(() => setT(currentTheme()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);
  return (
    // Sits inside the Settings page's Display panel.
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-subhead font-semibold"><T s={ST.theme} /></p>
        <Segmented label={tx(ST.theme)} value={t} onChange={(v) => { setT(v); setTheme(v); }}
          options={[{ value: "system", label: <T s={ST.themeSystem} />, testId: "theme-system" }, { value: "light", label: <T s={ST.themeLight} />, testId: "theme-light" },
            { value: "dark", label: <T s={ST.themeDark} />, testId: "theme-dark" }, { value: "night", label: <T s={ST.themeNight} />, testId: "theme-night" }]} />
        <p className="text-footnote text-ink-2"><T s={ST.themeHint} /></p>
      </div>
      <div className="space-y-2">
        <p className="text-subhead font-semibold"><T s={ST.textSize} /></p>
        <Segmented label={tx(ST.textSize)} value={s} onChange={(v) => { setS(v); setTextSize(v); }} size="sm"
          options={[{ value: "100", label: <span aria-label={tx(ST.sizeStandard)}>A</span>, testId: "size-100" }, { value: "112", label: <span aria-label={tx(ST.sizeLarge)} className="text-[1.1em]">A</span>, testId: "size-112" },
            { value: "125", label: <span aria-label={tx(ST.sizeLarger)} className="text-[1.25em]">A</span>, testId: "size-125" }, { value: "140", label: <span aria-label={tx(ST.sizeLargest)} className="text-[1.4em]">A</span>, testId: "size-140" }]} />
        <p className="text-subhead"><T s={ST.textSample} /></p>
      </div>
    </div>
  );
}

/**
 * The profile sheet: name, city and, for families, their child (the community tag, lib/community-tag.ts). `child` is
 * null for staff and health workers, who aren't asked about a child.
 */
export function ProfileEditor({ name, city, cities, child }: { name: string; city: string; cities: string[]; child: { sex: string; born: string } | null }) {
  const tx = useTx();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(name);
  const [c, setC] = useState(city);
  const [sex, setSex] = useState(child?.sex ?? "");
  const [born, setBorn] = useState(child?.born ?? "");
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!n.trim()) { setErr(true); return; }
    setBusy(true);
    try {
      const body = { name: n, city: c, ...(child ? { ...(sex ? { childSex: sex } : {}), ...(born ? { childBorn: born } : {}) } : {}) };
      const r = await fetch("/api/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      // Redraw this page with the new name and city, without reloading the whole app.
      if (r.ok) { setOpen(false); router.refresh(); }
    } finally { setBusy(false); }
  }
  return (
    <>
      <Button variant="tinted" size="sm" onClick={() => setOpen(true)} data-testid="edit-profile"><T s={S.common.edit} /></Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={tx(ST.profile)} closeLabel={tx(S.common.close)}>
        <form onSubmit={save} className="space-y-4">
          <TextField label={<T s={ST.name} />} value={n} onChange={(e) => { setN(e.target.value); setErr(false); }} error={err && <T s={S.onboarding.errName} />} autoComplete="name" />
          <Field label={<T s={ST.city} />} htmlFor="settings-city">
            <input id="settings-city" list="settings-cities" value={c} onChange={(e) => setC(e.target.value)} className={inputClass()} />
            <datalist id="settings-cities">{cities.map((x) => <option key={x} value={x} />)}</datalist>
          </Field>
          {child && <ChildTagFields idPrefix="settings" sex={sex} born={born} onSex={setSex} onBorn={setBorn} />}
          <Button type="submit" full size="lg" disabled={busy} data-testid="save-profile"><T s={ST.saveProfile} /></Button>
        </form>
      </Sheet>
    </>
  );
}
