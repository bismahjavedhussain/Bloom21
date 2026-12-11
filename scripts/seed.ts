/** Seeds facilities, community groups, and demo users/children. Usage: npm run seed */
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../lib/db";
import { tasksForChild } from "../lib/care/schedule";

interface FacilityJson {
  id: string; name: string; name_ur?: string | null; city: string; province: string; type?: string;
  specialties?: string[]; address?: string | null; phone?: string | null; website?: string | null;
  appointment_info?: string | null; free_or_low_cost?: boolean | null; source_url?: string | null;
}

const GROUPS = [
  { id: "newborn", name: "New parents (0–12 months)", nameUr: "نئے والدین (0 تا 12 ماہ)", description: "Just found out? Start here. Feeding, heart checks, first months.", kind: "age" },
  { id: "toddler", name: "Toddlers (1–3 years)", nameUr: "چھوٹے بچے (1 تا 3 سال)", description: "Sitting, walking, first words, therapy at home.", kind: "age" },
  { id: "child", name: "Children (3–8 years)", nameUr: "بچے (3 تا 8 سال)", description: "School, speech, behaviour, independence.", kind: "age" },
  { id: "older", name: "Older children & teens", nameUr: "بڑے بچے اور نوجوان", description: "Puberty, skills, future planning.", kind: "age" },
  { id: "heart", name: "Heart surgery families", nameUr: "دل کے آپریشن والے خاندان", description: "Waiting for or recovering from heart surgery.", kind: "topic" },
  { id: "mothers", name: "Mothers' circle", nameUr: "ماؤں کا حلقہ", description: "A safe space for mothers to share feelings.", kind: "topic" },
  { id: "karachi", name: "Karachi families", nameUr: "کراچی کے خاندان", description: "Local doctors, therapists and schools in Karachi.", kind: "city" },
  { id: "lahore", name: "Lahore families", nameUr: "لاہور کے خاندان", description: "Local doctors, therapists and schools in Lahore.", kind: "city" },
  { id: "islamabad", name: "Islamabad / Rawalpindi families", nameUr: "اسلام آباد / راولپنڈی کے خاندان", description: "Local help in the twin cities.", kind: "city" },
];

async function main() {
  // Facilities
  const fpath = path.join(process.cwd(), "data", "facilities.json");
  if (fs.existsSync(fpath)) {
    const list: FacilityJson[] = JSON.parse(fs.readFileSync(fpath, "utf8"));
    await prisma.facility.deleteMany();
    for (const f of list) {
      await prisma.facility.create({
        data: {
          id: f.id, name: f.name, nameUr: f.name_ur || null, city: f.city, province: f.province, type: f.type || "public",
          specialties: JSON.stringify(f.specialties || []), address: f.address || null, phone: f.phone || null,
          website: f.website || null, appointmentInfo: f.appointment_info || null,
          freeOrLowCost: f.free_or_low_cost ?? null, sourceUrl: f.source_url || null,
        },
      });
    }
    console.log(`✓ ${list.length} facilities`);
  } else console.warn("! data/facilities.json missing");

  // Groups
  for (const g of GROUPS) await prisma.group.upsert({ where: { id: g.id }, update: g, create: g });
  console.log(`✓ ${GROUPS.length} community groups`);

  // A real service (KDSP) gets no demo accounts, fake children or staged posts: SEED_DEMO=0. (This PC and the public
  // demo keep them: unset or 1.)
  if (process.env.SEED_DEMO === "0") {
    console.log("SEED_DEMO=0: hospitals and community groups only (no demo accounts, children or posts)");
    return;
  }

  // Demo users
  const admin = await prisma.user.upsert({ where: { phone: "03000000000" }, update: {}, create: { phone: "03000000000", name: "Registry Admin", role: "admin", language: "en" } });
  const lhw = await prisma.user.upsert({ where: { phone: "03001111111" }, update: {}, create: { phone: "03001111111", name: "Shazia (Lady Health Worker)", role: "health_worker", language: "ur", city: "Lahore" } });
  const mentor = await prisma.user.upsert({ where: { phone: "03002222222" }, update: {}, create: { phone: "03002222222", name: "Ayesha (mother of Ali, 7)", role: "parent", language: "roman", city: "Lahore" } });
  const parent = await prisma.user.upsert({ where: { phone: "03003333333" }, update: {}, create: { phone: "03003333333", name: "Fatima", role: "parent", language: "ur", city: "Lahore", prefersVoice: true } });

  // Demo children
  const existing = await prisma.child.count();
  if (existing === 0) {
    const demo = [
      { user: parent, name: "Hamza", days: 20, sex: "male", city: "Lahore", district: "Lahore", province: "Punjab", mother: "Fatima", conditions: [] as string[] },
      { user: mentor, name: "Ali", days: 7 * 365, sex: "male", city: "Lahore", district: "Lahore", province: "Punjab", mother: "Ayesha", conditions: ["heart_defect_repaired"] },
    ];
    const extra = [
      ["Karachi", "Karachi Central", "Sindh"], ["Karachi", "Karachi East", "Sindh"], ["Peshawar", "Peshawar", "Khyber Pakhtunkhwa"],
      ["Multan", "Multan", "Punjab"], ["Quetta", "Quetta", "Balochistan"], ["Rawalpindi", "Rawalpindi", "Punjab"],
      ["Hyderabad", "Hyderabad", "Sindh"], ["Faisalabad", "Faisalabad", "Punjab"],
    ];
    let n = 1;
    const mk = async (d: { name: string | null; days: number; sex: string; city: string; district: string; province: string; mother: string; conditions: string[]; userId?: string; phone: string }, doneRatio: number) => {
      const dob = new Date(Date.now() - d.days * 86400000);
      const child = await prisma.child.create({
        data: {
          registryNo: `DS-PK-${dob.getFullYear()}-${String(n++).padStart(6, "0")}`, name: d.name, dateOfBirth: dob, sex: d.sex,
          city: d.city, district: d.district, province: d.province, motherName: d.mother, knownConditions: JSON.stringify(d.conditions),
          diagnosisStatus: d.days > 60 ? "confirmed_karyotype" : "suspected", registeredById: lhw.id, registeredByRole: "health_worker",
          guardians: { create: { name: d.mother, phone: d.phone, relationship: "mother", userId: d.userId, literacy: "voice_only", consentAt: new Date() } },
        },
      });
      const tasks = tasksForChild(dob);
      await prisma.careTask.createMany({
        data: tasks.map((t) => ({ ...t, childId: child.id, status: t.dueDate < new Date() && Math.random() < doneRatio ? "done" : "pending" })),
      });
    };
    for (const d of demo) await mk({ ...d, userId: d.user.id, phone: d.user.phone }, d.days > 365 ? 0.95 : 0);
    for (let i = 0; i < 22; i++) {
      const [city, district, province] = extra[i % extra.length];
      await mk({ name: null, days: Math.floor(Math.random() * 900) + 5, sex: i % 2 ? "female" : "male", city, district, province, mother: `Mother ${i + 1}`, conditions: i % 3 === 0 ? ["heart_defect"] : [], phone: `0345${String(1000000 + i)}` }, 0.5);
    }
    console.log("✓ demo children");
  }

  // Demo community posts
  if ((await prisma.post.count()) === 0) {
    await prisma.post.createMany({
      data: [
        { groupId: "newborn", userId: mentor.id, authorName: mentor.name!, content: "Assalam o alaikum sab ko. Mera beta Ali 7 saal ka hai, uska dil ka operation 4 mahine ki umar mein hua tha. Aaj woh school jata hai. Naye walidain se kehna chahti hoon: ghabrayein nahi, echo zaroor karwayein, aur himmat rakhein. Koi bhi sawal ho to poochein." },
        { groupId: "newborn", userId: parent.id, authorName: parent.name!, content: "میرا بیٹا حمزہ بیس دن کا ہے۔ ڈاکٹر نے کہا ہے دل کا ٹیسٹ کروائیں۔ بہت ڈر لگ رہا ہے۔" },
        { groupId: "mothers", userId: mentor.id, authorName: mentor.name!, content: "Pehle saal mujhe bohat guilt feel hota tha. Yeh kisi ki ghalti nahi hai. Apna khayal rakhna bhi zaroori hai." },
      ],
    });
    console.log("✓ demo posts");
  }
  console.log("Demo logins (OTP is shown on screen in dev):", { admin: admin.phone, healthWorker: lhw.phone, mentorParent: mentor.phone, newParent: parent.phone });
}

main().finally(() => prisma.$disconnect());
