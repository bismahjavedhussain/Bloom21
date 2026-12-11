/**
 * Location tests: are hospital suggestions based on where the parent lives?
 *   npm run test:location            (detection + ranking, ~5 s)
 *   npm run test:location -- --full  (also asks the full assistant, ~1 min)
 */
import { prisma } from "../lib/db";
import { detectCity, findSpecialists } from "../lib/agent/tools";
import { cityInfo, distanceKm } from "../lib/geo";
import { askOnce } from "../lib/agent/assistant";

let pass = 0, fail = 0;
const check = (label: string, ok: boolean, detail = "") => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? "  ✓" : "  ✗"} ${label}${detail ? ` — ${detail}` : ""}`);
};

async function main() {
  console.log("1) Detecting the city from what the parent writes");
  const detection: [string, string | null][] = [
    ["We live in Multan", "Multan"], ["hum lahore mein rehte hain", "Lahore"], ["ہم کراچی میں رہتے ہیں", "Karachi"],
    ["pindi ke qareeb", "Rawalpindi"], ["isb", "Islamabad"], ["DG Khan se hain", "Dera Ghazi Khan"],
    ["Mirpur Khas", "Mirpur Khas"], ["مظفرآباد", "Muzaffarabad"], ["hum Sukkur mein hain", "Sukkur"], ["گلگت سے", "Gilgit"],
    // must NOT be read as a place
    ["یہ کس کا قصور ہے؟", null], ["kya yeh meri kasoor hai", null], ["he gets sweaty while feeding", null],
    ["mera beta dard mein hai", null], ["mard log madad nahi karte", null],
  ];
  for (const [text, expected] of detection) {
    const got = detectCity(text);
    check(`"${text}" → ${expected ?? "no city"}`, got === expected, got !== expected ? `got ${got}` : "");
  }

  console.log("\n2) Every directory city gets its own hospitals first");
  const facilities = await prisma.facility.findMany();
  const dirCities = [...new Set(facilities.map((f) => f.city))];
  for (const city of dirCities) {
    for (const specialty of ["pediatric_cardiology", "pediatrics", "ophthalmology", "ent"]) {
      const cards = await findSpecialists({ city, specialty, limit: 3 });
      const local = facilities.filter((f) => f.city === city && (JSON.parse(f.specialties) as string[]).includes(specialty));
      if (local.length) check(`${city} · ${specialty}: top card is in ${city}`, cards[0]?.city === city, cards[0] ? `got ${cards[0].city}` : "none");
      else check(`${city} · ${specialty}: none in ${city}, nearest is used`, cards.length > 0 && cards[0].distanceKm != null, cards[0] ? `${cards[0].city}, ${cards[0].distanceKm} km` : "none");
    }
  }

  console.log("\n3) Cities with no listed hospital get the NEAREST ones");
  for (const city of ["Sialkot", "Gujranwala", "Bahawalpur", "Dera Ghazi Khan", "Sukkur", "Larkana", "Gilgit", "Muzaffarabad", "Gwadar", "Abbottabad", "Swat", "Turbat"]) {
    const cards = await findSpecialists({ city, specialty: "pediatric_cardiology", limit: 3 });
    const home = cityInfo(city)!;
    // the true nearest city that has a pediatric cardiology (or fallback) service
    const candidates = facilities.filter((f) => (JSON.parse(f.specialties) as string[]).some((s) => ["pediatric_cardiology", "cardiac_surgery"].includes(s)));
    const nearest = candidates.map((f) => ({ f, d: distanceKm(home, cityInfo(f.city)!) })).sort((a, b) => a.d - b.d)[0];
    check(`${city}: first suggestion is the nearest city with heart care (${nearest.f.city}, ~${Math.round(nearest.d)} km)`,
      cards[0]?.city === nearest.f.city, cards[0] ? `got ${cards[0].city} (${cards[0].distanceKm} km)` : "none");
  }

  if (process.argv.includes("--full")) {
    console.log("\n4) The full assistant uses the location");
    const hamza = await prisma.child.findFirst({ where: { name: "Hamza" } });
    const cases: { q: string; expect: string; childId?: string | null; label: string }[] = [
      { label: "city in the question (English)", q: "Where can my baby get a heart scan? We live in Multan", expect: "Multan" },
      { label: "city in Roman Urdu, not in directory", q: "Bachay ka echo kahan se karwayein? Hum Sukkur mein rehte hain", expect: "Hyderabad" },
      { label: "city in Urdu", q: "بچے کی آنکھوں کا ڈاکٹر کہاں ملے گا؟ ہم پشاور میں رہتے ہیں", expect: "Peshawar" },
      { label: "signed-in parent, city from the child's registration (Lahore)", q: "echo kahan se karwaun?", expect: "Lahore", childId: hamza?.id },
    ];
    for (const c of cases) {
      const r = await askOnce({ message: c.q, childId: c.childId ?? null, dryRun: true });
      const cities = (r.meta?.specialists || []).map((s) => s.city);
      check(`${c.label} → hospitals in ${c.expect}`, cities[0] === c.expect, `cards: ${cities.join(", ") || "none"}`);
    }
    const r = await askOnce({ message: "bachay ki aankhon ke doctor kahan milenge?", dryRun: true });
    check("no city given → the assistant asks which city", /kis shehar|which city|کس شہر/i.test(r.text), r.text.slice(-120).replace(/\n/g, " "));
  }

  console.log(`\nLocation: ${pass}/${pass + fail} checks passed`);
  if (fail) process.exitCode = 1;
}

main().finally(() => prisma.$disconnect());
