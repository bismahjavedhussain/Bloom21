/**
 * City-level geography for Pakistan: detect the parent's city from text (English, Roman Urdu, Urdu)
 * and rank hospitals by distance when the parent's own city has none in the directory.
 * Coordinates are approximate city centres (±10 km) — good enough to pick the nearest city with a hospital.
 *
 * Deliberately NOT detected: "Kasur"/قصور and مردان — in Urdu these are everyday words ("fault", "men"),
 * so matching them would invent a location from sentences like "is it my fault?".
 */
export interface City { name: string; province: string; lat: number; lon: number; aliases: string[]; urdu: string[] }

export const CITIES: City[] = [
  { name: "Karachi", province: "Sindh", lat: 24.86, lon: 67.01, aliases: ["karachi", "khi"], urdu: ["کراچی"] },
  { name: "Lahore", province: "Punjab", lat: 31.55, lon: 74.34, aliases: ["lahore", "lhr"], urdu: ["لاہور"] },
  { name: "Islamabad", province: "Islamabad Capital Territory", lat: 33.69, lon: 73.06, aliases: ["islamabad", "isb"], urdu: ["اسلام آباد"] },
  { name: "Rawalpindi", province: "Punjab", lat: 33.6, lon: 73.04, aliases: ["rawalpindi", "pindi"], urdu: ["راولپنڈی", "پنڈی"] },
  { name: "Faisalabad", province: "Punjab", lat: 31.42, lon: 73.08, aliases: ["faisalabad", "fsd", "lyallpur"], urdu: ["فیصل آباد"] },
  { name: "Multan", province: "Punjab", lat: 30.2, lon: 71.47, aliases: ["multan"], urdu: ["ملتان"] },
  { name: "Peshawar", province: "Khyber Pakhtunkhwa", lat: 34.01, lon: 71.58, aliases: ["peshawar"], urdu: ["پشاور"] },
  { name: "Quetta", province: "Balochistan", lat: 30.18, lon: 66.99, aliases: ["quetta"], urdu: ["کوئٹہ"] },
  { name: "Hyderabad", province: "Sindh", lat: 25.4, lon: 68.37, aliases: ["hyderabad"], urdu: ["حیدرآباد", "حیدر آباد"] },
  { name: "Gujranwala", province: "Punjab", lat: 32.16, lon: 74.19, aliases: ["gujranwala"], urdu: ["گوجرانوالہ"] },
  { name: "Sialkot", province: "Punjab", lat: 32.49, lon: 74.52, aliases: ["sialkot"], urdu: ["سیالکوٹ"] },
  { name: "Bahawalpur", province: "Punjab", lat: 29.4, lon: 71.68, aliases: ["bahawalpur"], urdu: ["بہاولپور"] },
  { name: "Sargodha", province: "Punjab", lat: 32.08, lon: 72.67, aliases: ["sargodha"], urdu: ["سرگودھا"] },
  { name: "Sahiwal", province: "Punjab", lat: 30.66, lon: 73.11, aliases: ["sahiwal"], urdu: ["ساہیوال"] },
  { name: "Jhang", province: "Punjab", lat: 31.27, lon: 72.32, aliases: ["jhang"], urdu: ["جھنگ"] },
  { name: "Sheikhupura", province: "Punjab", lat: 31.71, lon: 73.98, aliases: ["sheikhupura"], urdu: ["شیخوپورہ"] },
  { name: "Gujrat", province: "Punjab", lat: 32.57, lon: 74.08, aliases: ["gujrat"], urdu: ["گجرات"] },
  { name: "Jhelum", province: "Punjab", lat: 32.93, lon: 73.73, aliases: ["jhelum"], urdu: ["جہلم"] },
  { name: "Okara", province: "Punjab", lat: 30.81, lon: 73.45, aliases: ["okara"], urdu: ["اوکاڑہ"] },
  { name: "Rahim Yar Khan", province: "Punjab", lat: 28.42, lon: 70.3, aliases: ["rahim yar khan", "rahimyar khan", "ryk"], urdu: ["رحیم یار خان"] },
  { name: "Dera Ghazi Khan", province: "Punjab", lat: 30.06, lon: 70.64, aliases: ["dera ghazi khan", "dg khan", "d.g. khan", "d g khan"], urdu: ["ڈیرہ غازی خان"] },
  { name: "Vehari", province: "Punjab", lat: 30.04, lon: 72.35, aliases: ["vehari"], urdu: ["وہاڑی"] },
  { name: "Khanewal", province: "Punjab", lat: 30.3, lon: 71.93, aliases: ["khanewal"], urdu: ["خانیوال"] },
  { name: "Mianwali", province: "Punjab", lat: 32.58, lon: 71.54, aliases: ["mianwali"], urdu: ["میانوالی"] },
  { name: "Attock", province: "Punjab", lat: 33.77, lon: 72.36, aliases: ["attock"], urdu: ["اٹک"] },
  { name: "Chakwal", province: "Punjab", lat: 32.93, lon: 72.86, aliases: ["chakwal"], urdu: ["چکوال"] },
  { name: "Sukkur", province: "Sindh", lat: 27.7, lon: 68.86, aliases: ["sukkur"], urdu: ["سکھر"] },
  { name: "Larkana", province: "Sindh", lat: 27.56, lon: 68.21, aliases: ["larkana"], urdu: ["لاڑکانہ"] },
  { name: "Nawabshah", province: "Sindh", lat: 26.25, lon: 68.41, aliases: ["nawabshah", "shaheed benazirabad", "benazirabad"], urdu: ["نوابشاہ", "نواب شاہ"] },
  { name: "Mirpur Khas", province: "Sindh", lat: 25.53, lon: 69.01, aliases: ["mirpur khas", "mirpurkhas"], urdu: ["میرپور خاص", "میرپورخاص"] },
  { name: "Thatta", province: "Sindh", lat: 24.75, lon: 67.92, aliases: ["thatta"], urdu: ["ٹھٹھہ"] },
  { name: "Abbottabad", province: "Khyber Pakhtunkhwa", lat: 34.15, lon: 73.22, aliases: ["abbottabad", "abbotabad"], urdu: ["ایبٹ آباد"] },
  { name: "Mardan", province: "Khyber Pakhtunkhwa", lat: 34.2, lon: 72.05, aliases: ["mardan"], urdu: [] },
  { name: "Swat", province: "Khyber Pakhtunkhwa", lat: 34.78, lon: 72.36, aliases: ["swat", "mingora"], urdu: ["سوات", "مینگورہ"] },
  { name: "Kohat", province: "Khyber Pakhtunkhwa", lat: 33.58, lon: 71.44, aliases: ["kohat"], urdu: ["کوہاٹ"] },
  { name: "Bannu", province: "Khyber Pakhtunkhwa", lat: 32.99, lon: 70.6, aliases: ["bannu"], urdu: ["بنوں"] },
  { name: "Dera Ismail Khan", province: "Khyber Pakhtunkhwa", lat: 31.83, lon: 70.9, aliases: ["dera ismail khan", "di khan", "d.i. khan", "d i khan"], urdu: ["ڈیرہ اسماعیل خان"] },
  { name: "Chitral", province: "Khyber Pakhtunkhwa", lat: 35.85, lon: 71.79, aliases: ["chitral"], urdu: ["چترال"] },
  { name: "Khuzdar", province: "Balochistan", lat: 27.81, lon: 66.61, aliases: ["khuzdar"], urdu: ["خضدار"] },
  { name: "Turbat", province: "Balochistan", lat: 26.0, lon: 63.04, aliases: ["turbat", "kech"], urdu: ["تربت"] },
  { name: "Gwadar", province: "Balochistan", lat: 25.13, lon: 62.32, aliases: ["gwadar"], urdu: ["گوادر"] },
  { name: "Muzaffarabad", province: "Azad Kashmir", lat: 34.37, lon: 73.47, aliases: ["muzaffarabad"], urdu: ["مظفرآباد", "مظفر آباد"] },
  { name: "Mirpur", province: "Azad Kashmir", lat: 33.15, lon: 73.75, aliases: ["mirpur azad kashmir", "mirpur ajk", "mirpur"], urdu: ["میرپور"] },
  { name: "Gilgit", province: "Gilgit-Baltistan", lat: 35.92, lon: 74.31, aliases: ["gilgit"], urdu: ["گلگت"] },
  { name: "Skardu", province: "Gilgit-Baltistan", lat: 35.3, lon: 75.63, aliases: ["skardu"], urdu: ["سکردو"] },
];

const byName = new Map(CITIES.map((c) => [c.name.toLowerCase(), c]));

// Longest names first so "Mirpur Khas" wins over "Mirpur" and "Dera Ghazi Khan" over shorter names.
const MATCHERS = CITIES.flatMap((c) => [
  ...c.aliases.map((a) => ({ city: c, len: a.length, test: (t: string) => new RegExp(`(^|[^a-z])${a.replace(/[.]/g, "\\.")}([^a-z]|$)`, "i").test(t) })),
  ...c.urdu.map((u) => ({ city: c, len: u.length, test: (t: string) => t.includes(u) })),
]).sort((a, b) => b.len - a.len);

export function detectCityName(text: string): string | null {
  const t = text.normalize("NFC");
  return MATCHERS.find((m) => m.test(t))?.city.name ?? null;
}

export function cityInfo(name: string | null | undefined): City | null {
  if (!name) return null;
  return byName.get(name.trim().toLowerCase()) ?? (detectCityName(name) ? byName.get(detectCityName(name)!.toLowerCase()) ?? null : null);
}

export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Nearest known city to a GPS position (used by "use my location"). */
export function nearestCity(lat: number, lon: number): City {
  return CITIES.reduce((best, c) => (distanceKm({ lat, lon }, c) < distanceKm({ lat, lon }, best) ? c : best), CITIES[0]);
}
