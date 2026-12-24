# Bloom 21: Down Syndrome Support for Families in Pakistan

> **Every child counted. No family alone.** 


In Pakistan, a baby with Down syndrome is often sent home with no explanation, no checkup plan and no one to call. The most common causes of death in the first year can usually be caught and treated early: undetected heart defects, feeding problems, infections, a blocked gut and thyroid problems. But parents are rarely told what to watch for, and many cannot read the leaflets.

Bloom 21 is one app, for the web and as an installed phone app, that speaks to each family in the language they choose: **English, Roman Urdu or Urdu, or several at once, side by side**. Its four tabs are:

1. **Sage, a caring AI companion.** Voice or text in Urdu script, Roman Urdu or English. Answers only from verified medical sources, checks every message for danger signs before anything else, and says which specialist and hospital to go to. Every conversation is kept under **Chats**, to read again or continue, like any AI chat app; only the parent can see or delete them.
2. **Community.** Real-time groups by child's age, support circle and city, with voice notes, so parents of older children can guide new ones. A safety moderator screens posts for harmful advice, and a **Translate** button shows any message in the reader's languages.
3. **Child.** Registration at birth (by voice, in Urdu if they like) by Lady Health Workers, hospital staff or parents. Each child gets a registry number, a personal checkup plan from the AAP 2022 guidance, a breathing check, their appointments, and a private **report archive**: photos or PDFs of test results that Sage reads, the parent checks, and Sage then keeps in mind when they ask about their child.
4. **Doctors.** The nearest verified hospital for each need (heart, child doctor, eyes, hearing…), with Call and Directions, how to get an appointment and what to bring, and a place to save the appointment date.

**Emergency help is always one tap away** (the coral SOS button on every screen) and works with no account and no internet.

**This is a prototype.** It is not a doctor. Its medical content and Urdu text must be reviewed by a pediatrician and a native Urdu speaker before any real-world use.

---

## The App at a Glance

```
 Language first            Create account / sign in       Phone: four tabs at the bottom
 ┌──────────────────┐      ┌──────────────────────┐       ┌──────────────────────────────┐
 │ ✿ Bloom 21       │      │ Name, mobile, I am…   │       │ Sage            (SOS) (avatar)│
 │ English      1   │ ───► │ 6-digit code          │ ───►  │ Sage, your companion on the   │
 │ Roman Urdu   2   │      │ remembered for a year │       │ Bloom 21 journey.             │
 │ اردو             │      └──────────────────────┘       │ ─ conversation ─             │
 │ [ Continue ]     │                                      │ [camera][ Ask Sage… ][mic][↑] │
 └──────────────────┘                                      │ Sage · Community · Child · Doctors │
                                                           └──────────────────────────────┘
 Computer: a slim rail of the same four tabs; in Sage, the chats get a panel of their own beside it.
 ┌────┬─────────────┬──────────────────────────────┐      On every other screen: the Sage orb in the corner,
 │ ✿  │ Chats       │ Sage                (SOS)(F)  │      "Have a question? Ask Sage now!", opening a small
 │Sage│ [New chat]  │  ─ conversation ─            │      chat about that screen.
 │Comm│ Today …     │                              │
 │Chld│ Yesterday … │ [camera][ Ask Sage… ][mic][↑]│
 │Docs│             │                              │
 └────┴─────────────┴──────────────────────────────┘
```

- **Languages.** The first screen offers the three languages, each in its own script; a family can pick one or several, in order. After that, only those languages appear, and every sentence appears in each: short labels inline ("Send · Bhejein"), paragraphs stacked on phones and in columns on wider screens. Urdu first means a right-to-left layout. Sage writes its answer in the first language and adds a checked translation for each other one (below).
- **Accounts.** Sign-up asks for a name, mobile number and relationship, then a 6-digit code. The sign-in lasts a year and renews while the app is used. Revealing that a number is registered would reveal that a family has a child with Down syndrome, so the code request answers the same either way.
- **Design.** An Apple-style system (`design-system/bloom-21/MASTER.md`): sky blue for calm and trust, sunny yellow only as an accent, cream backgrounds, navy text, coral **only** for urgent alerts. The community is warmer (yellow), Sage cooler (blue). Four text sizes, 44-point touch targets, safe areas, reduced motion. Every colour pair is contrast-tested in light and dark (`scripts/test-contrast.ts`), and every one of about 800 interface strings exists in all three languages (`scripts/test-i18n.ts`).
- **Dark mode (v2, for 3 a.m. feeds).** The first dark mode was one flat navy with white text everywhere. Now: five depth layers that lift each section onto its own panel, a soft glow in each section's colour (Sage sky, Community warm yellow, Child mint, Doctors teal), paragraphs in a softer white than titles, and each kind of thing looks different: choices are chips with a coloured icon (a pink heart, a cyan eye…), the main action is a luminous gradient button, steps sit on a numbered timeline, status uses tinted badges, and coral stays reserved for urgent help.
- **Sage helper.** On every screen except Sage itself, the emergency screen and the breathing check, the Sage orb waits in the corner (mirrored for Urdu) with a thought bubble, "Have a question? Ask Sage now!", in each chosen language. It opens a small chat that knows the screen: "how do I…" questions are answered from a guide to that screen built from the app's own button labels (no medical sources attached), and anything else goes through Sage's usual answers and safety rules. Its chats appear in Sage's history.

## Architecture

```
                 ┌──────────────────────────── Next.js 15 (PWA, phone-first) ─────────────────────────────┐
  Parent / LHW ──►  /sage (voice+text)   /community   /child, /child/new (voice intake)   /doctors   /admin
                 └───────┬───────────────────┬──────────────────────────┬───────────────────┬───────────┘
                         │ NDJSON stream     │ SSE                       │                   │ ranks on the phone
                 ┌───────▼────────────────────┐                          │                   │
                 │  Sage (parent agent)       │                          │                   │
                 │  1. language (chosen)      │                          │                   │
                 │  2. RULES triage (always)  │──► fixed emergency text in every chosen language + 1122 + hospitals
                 │  3. LLM planner (JSON)     │──► tools: search_knowledge, find_specialists, care_checklist,
                 │  4. tool execution         │    appointment_guide, request_callback
                 │  5. grounded answer (RAG)  │──► cites sources [n], in the first chosen language
                 │  6. checked translation    │──► one per other chosen language (script, citations, numbers kept)
                 └───────┬───────────┬────────┘
                         │           │
          ┌──────────────▼──┐   ┌────▼────────────────┐   ┌────────────────────┐   ┌──────────────────┐
          │ Hybrid retrieval │   │ Facility directory  │   │ Care Navigator      │   │ Moderation agent │
          │ BM25 + bge-m3    │   │ 26 verified         │   │ AAP 2022 schedule → │   │ rules + LLM →    │
          │ 92 docs/FAQs     │   │ hospitals, 9 cities │   │ reminders/callbacks │   │ coded safety notes│
          └──────────────────┘   └─────────────────────┘   └────────────────────┘   └──────────────────┘
                         │
                 LLM provider (one OpenAI-compatible client): Ollama (local) │ Gemini │ OpenAI
                 Database: Prisma + SQLite (dev) → Postgres (deploy)
```

### Which parts are agentic

| Component | Agentic? | What it does |
|---|---|---|
| **Sage** | ✅ Plan-and-execute agent | The LLM plans each reply and picks tools: knowledge search, specialist finder, the child's checkup list, appointment guide, human callback. It then answers using only what the tools returned. ([lib/agent/assistant.ts](lib/agent/assistant.ts)) |
| **Translation** (Sage answers, community posts) | Hybrid | The model translates the whole answer; code then checks the script, that every citation and number survived, that no reassurance was added, and the length. One retry, then "translation unavailable". Fixed safety text is never machine-translated: it is written by hand in all three languages. ([lib/i18n/translate.ts](lib/i18n/translate.ts)) |
| **Safety triage** | Hybrid | Fixed rules catch emergencies in English, Roman Urdu and Urdu script ([lib/agent/triage.ts](lib/agent/triage.ts)). **A rule match always wins.** The LLM can raise urgency but never lower it. The emergency message comes from a template, not the LLM, so it still appears even if the LLM is down. |
| **Registration intake agent** | ✅ | Turns a spoken description into registry fields, lists what is missing and asks a fixed follow-up question in the family's language, read aloud. A human always confirms before saving. ([app/api/register/extract](app/api/register/extract/route.ts)) |
| **Care Navigator** | ✅ Proactive | Checks every child against the AAP 2022 checkup schedule, writes reminders in all three languages, and queues callbacks for high-risk children. ([lib/care/navigator.ts](lib/care/navigator.ts), `npm run care:scan`) |
| **Community moderator + mentor matching** | ✅ | Rules plus an LLM catch dangerous advice (honey or ghutti for newborns, stopping heart medicine, "cures", taweez instead of surgery), personal data and abuse. Posts are not deleted; a kind correction is attached, from a fixed set of notes in all three languages. Mentors are matched by city and older child's age. |
| **Photo questions** | ✅ Vision tool | A vision model reports only what is visible, using a fixed list of signs. Blue lips or the chest pulling in → emergency; a rash, bruising, yellow skin or a white pupil → urgent. Findings can only **raise** urgency. ([lib/agent/vision.ts](lib/agent/vision.ts)) |
| **Breathing check** | Hybrid | The WHO/IMCI one-minute count, from a recording the parent can slow down, plus an **experimental** video estimate. Fixed rules decide the result; the video can only escalate. ([lib/breathing.ts](lib/breathing.ts), [ml/](ml/)) |
| **Heart watch** (hidden until a heart doctor confirms its limits) | Hybrid | The same video model counts a sleeping child's breaths once a week; fixed rules compare the count with that child's own usual rate, together with the signs, weight and fever the parent enters. Sage is given these facts when a question is about the heart, breathing, weight or sleep. ([lib/heart.ts](lib/heart.ts)) |
| **Report reading and memory** | Hybrid | A vision model reads a report photo (or the chat model a PDF's text); the parent checks every value before it is saved. Fixed rules mark results and find urgent ones; fixed links connect a worry to the related saved results; Sage then answers with them in mind. ([lib/reports/](lib/reports/)) |
| Doctors finder, registry, accounts, dashboards | ❌ (on purpose) | Fixed logic is safer here. The finder ranks the verified hospitals on the phone (same city first, then distance), so a GPS position never leaves the device. ([lib/doctors/rank.ts](lib/doctors/rank.ts)) |

---

## Knowledge Base and Datasets

No public dataset of Urdu questions and answers about Down syndrome exists, so we built a curated, cited one ([knowledge/](knowledge/)):

| Asset | Size | Contents |
|---|---|---|
| `knowledge/en/*.md` | **43 articles** | Each has an English body (about 400–600 words), an Urdu summary, Roman-Urdu keywords, "when to go to hospital" and "which specialist" sections, and source URLs. Topics:<br>• newborn danger signs<br>• heart disease and surgery<br>• feeding<br>• gut, thyroid, hearing, eyes, blood and leukemia<br>• neck instability, sleep apnea, seizures<br>• development, physio, speech, behaviour, school<br>• myths and stigma, caregiver mental health, grief<br>• Pakistan: appointments, Sehat Card, disability certificate and NADRA, emergency numbers, EPI vaccines, DS organisations |
| `knowledge/faq/faq.json` | **49 FAQs** | The most common parent questions, each written in English, Urdu script and Roman Urdu with model answers, urgency, specialist and sources. |
| `data/facilities.json` | **26 hospitals, 9 cities** | Public, teaching and charity hospitals with pediatric cardiology, NICU, hematology and other specialties. **No phone number or detail is invented:** each is either verified against a source URL or left empty. 14 list their own appointment notes, shown as written. |
| `eval/questions.jsonl` | **118 test cases** | English, Roman Urdu and Urdu; emergencies, referrals and general questions, including trick questions about scams, ghutti and stopping medicine, and 8 cases for parents who can't reach a doctor. |

**Primary sources:**
- AAP *Health Supervision for Children and Adolescents With Down Syndrome* (Bull et al., Pediatrics 2022) and its family guide
- CDC (including the Down syndrome growth charts), NICHD, MedlinePlus
- NHS, Down's Syndrome Association UK / DSMIG, Down Syndrome UK
- NDSS, Global Down Syndrome Foundation, WHO, EPI Pakistan
- Pakistani government and hospital sites

Sources sometimes disagree, for example on how common Hirschsprung disease and celiac disease are. Where they do, the articles give a range with attribution.

**Why retrieval instead of fine-tuning:** fine-tuning a small model on medical text tends to make it sound confident whether or not it is right, and it can't cite sources. With retrieval, every answer is grounded in a numbered source, the knowledge base can be updated by editing a markdown file, and a clinician can review exactly what Sage knows.

To add knowledge, drop a markdown file with the same frontmatter into `knowledge/en/` and run `npm run ingest`.

---

## Safety Design

- **Rules first.** About 70 emergency patterns cover English, Roman Urdu (with spelling variants) and Urdu script:
  - blue lips, breathing difficulty, sweating or tiring during feeds
  - green vomit, a swollen belly, or no stool in a newborn
  - fever under 3 months (also checked against the registered child's age)
  - seizures, neck instability signs, bleeding or bruising
  - being hard to wake or not feeding, choking
  - jaundice on the first day, a rash that doesn't fade, low temperature
- **No AI-written text in an emergency.** When the rules detect an emergency, the language model is skipped entirely. The parent gets, in under a second, even if the model is down:
  - a fixed emergency message in every chosen language, shown in coral and read aloud first
  - a fixed "what to tell the doctor" briefing listing only the signs detected
  - 1122 and Edhi 115 call buttons, plus hospital cards when the family's city is known

  This was a deliberate choice after testing. When the small model was allowed to add text after an emergency, its Roman Urdu was sometimes wrong or confusing, which is unacceptable at that moment.
- **Emergency help without an account or internet.** `/emergency` lists the danger signs, calls 1122, and has a "describe what's happening" box that runs the same rules on the phone.
- **Translations are checked, never trusted.** A translation is shown only if it keeps the right script, every citation and every number, adds no reassurance the original didn't have, doesn't get stuck repeating a word, and has a sane length.
- **The answer prompt forbids** diagnosing, changing medicine doses, inventing facts or phone numbers, and endorsing herbal or "miracle" cures, honey for babies under one year, or water and other drinks for babies under six months.
- **Test reports:** the parent checks every value before it is saved; results are marked only from the lab's own marks and ranges; urgent results come from fixed rules with fixed text; Sage never calls a result normal, and every answer that used reports ends with a fixed reminder that only the doctor can say what they mean.
- **Stigma-aware wording:** "it is nobody's fault" is built into the prompt and the moderator.
- **Privacy:**
  - the community is members-only (its messages, live stream and voice notes need an account), and phone numbers and CNICs are masked in posts
  - only the child's guardians and health staff can see a registry record; the duplicate check never names another family's child
  - appointments are visible only to the family that saved them
  - test reports are visible only to the child's parents (not health workers, registry staff or the community), after consent, and can be deleted at any time
  - sign-in is the mobile number and a PIN (no codes by text message or WhatsApp); a wrong PIN and an unregistered number get the same answer, five wrong tries lock the account for 30 minutes, and sign-in links can't redirect to another site
  - consent is recorded at registration, and only the data that is needed is collected
- **Local context limit:** the local model is pinned to an 8K context window (`scripts/ollama/Modelfile`). Otherwise Ollama can silently cut the start of a long Urdu prompt, which is where the safety rules are.
- **No invented services:** Sage and the Doctors tab name hospitals only from the verified directory, and never claim a hospital offers a specific test unless a source says so. Where the directory has a gap (speech therapy), the app says so.
- **Human callbacks** are queued only for emergencies or when a parent explicitly asks for a person. The planner alone can't trigger one, because small models over-use that tool.

## Photo Questions and the Breathing Check

### Photo Questions (camera button in Sage)
- **What happens to the photo:** the phone shrinks it to 1024 px, a vision model looks at it, and it is then discarded. It is never stored.
- **What the model reports:** only visible signs, from a fixed list. Findings can **only raise** urgency.
- **No false reassurance:** comfort like "skin appears normal" or "no obvious marks" is removed in code before the parent sees it, and what the photo does show stays (28/28 checks, `scripts/test-photo.ts`). The photo box always says that a photo can never show that a child is fine, and Sage is told to say near the start what a photo can't show.
- **Local model:** `qwen3-vl:4b-instruct`, called through Ollama's native API.

### Breathing Check (`/breathing`)
**How the video estimate works** (second version, December 2026: [ml/rr_core.py](ml/rr_core.py)). It counts breaths the way a person does:
1. **Motion with a direction.** It follows how far, and which way, small windows of the chest and tummy move, 12.5 times a second, and takes away the sway of the hand holding the phone. The first version only measured how *much* the picture changed, which looks the same for breathing in and out.
2. **Waves, counted over the whole recording.** Babies pause, so the rhythm between pauses is faster than the count of the full minute, which is what the WHO limits are for.
3. **Which count to trust.** Different views of the same video give different counts. A small trained model (boosted trees) scores each one, and says how sure it is.

**How well it works.** One final test on 100 children kept apart from the start (one video each, breaths counted by physicians). Both versions were trained on the dataset's other 232 children:

| 100 children the models had never seen | First version | Now |
|---|---|---|
| Average error, breaths per minute | 7.4 | **2.2** (half of them within 0.8) |
| **Fast breathing caught**, at the WHO limit for the age | 9 of 26 (35%) | **23 of 26 (88%)**, 95% range 71–96% |
| Rightly no warning | 61 of 74 (82%) | **68 of 74 (92%)**, 95% range 83–96% |

- **The mistakes** are mostly close calls: five of the six false warnings were children within 5 breaths of the limit, and two of the three misses were within 1.2 breaths of it. Guessing from the age alone, without the video, is 8.4 breaths off and catches none.
- **Short recordings.** From 30 seconds (parents may stop early) the error is 3.0, and 83% of fast breathing is caught.
- **When it isn't sure** (about 1 video in 6) and has no warning to give, the screen says the video wasn't clear enough, never "no extra warning".
- **Like a phone in a hand.** 24 of the videos, recorded again at the app's camera settings, gave answers 0.2 breaths apart on average. With hand shake, picture noise and lost frames added, the model became less sure, but the fast breathers it was sure about were all still caught.
- **The model in the app** was then trained on all 332 children. A cross-check over all of them (each child's answer comes from models that never saw that child) gives similar numbers: error 2.5, 90% of fast breathing caught, 96% rightly not warned. Both measurements are in the model card ([ml/models/rr_model_card.json](ml/models/rr_model_card.json)).
- **Not known yet:** these are clinic videos from Bangladesh. How it does on videos parents record at home, and on children with Down syndrome, still has to be measured.

**So the video still never decides alone that breathing is fine; it is a second pair of eyes for the parent's own count.** The flow:
1. Record **one minute** of the bare chest (480p, about 9 MB, so it uploads on slow mobile internet), or upload a video.
2. The parent **counts the breaths from the replay**: tap each breath, pause or slow down to 0.75× or 0.5×. The count is measured in *video* seconds, so slowing the replay doesn't change the result. Counting breaths from a video is how this dataset's reference counts were made.
3. While the parent counts, the automatic estimate runs in the background. Its number is shown **only if it raises a concern**; otherwise the parent sees "no extra warning" (or that the video wasn't clear enough), with a note that their own count is what matters.
4. The video can be saved on the phone to show a doctor, who can also check for chest in-drawing.

**The rules** ([lib/breathing.ts](lib/breathing.ts), 31 unit tests: `npm run test:breathing`):
1. Danger-sign checklist first. Any "yes" means emergency.
2. **Only the parent's one-minute tap count can say "not fast".** This is the WHO/IMCI method Lady Health Workers use.
3. The video estimate can only **escalate**: at or above the limit → "fast, see a doctor today", or "count again" when the parent counted fewer; below it, without a count → "please count the breaths".
4. Fast breathing under 2 months is an emergency (WHO IMCI).
5. The result is never "normal". The decision is made on the server from the raw measurements. With no internet, the phone applies the same rules (`lib/breathing.ts`), and the server decides again when the result is sent later.

**Privacy and data.** Clips are analysed and deleted. The parent can save them on their own phone to show a doctor.

**Credit and licence.**
- **Model:** this project's own. The first version, kept in [ml/v1/](ml/v1/) for comparison, was adapted from the author's SAANS M1 pipeline.
- **Data:** "Video Dataset for Respiratory Rate Counting in Children", Mendeley Data, [doi:10.17632/72dd3rkttf.2](https://doi.org/10.17632/72dd3rkttf.2), **CC BY 4.0**.
- **To retrain and repeat both measurements:** `npm run train:rr -- "<dataset folder>"` (the 100 test children are listed in `ml/locked_test.json`). **To test the code without the dataset:** `npm run test:rr` (made-up clips with a known rate).

### Heart Watch (a child's profile → Breathing)

**Hidden on the live app until a heart doctor has confirmed its limits** (the `HEART_WATCH` setting in [.env.example](.env.example)).

About half of babies with Down syndrome are born with a heart condition, and a heart that is starting to struggle often shows in how the child breathes while asleep. The breathing check compares a child with one limit for every child of that age. A baby who usually takes 28 breaths a minute can climb to 45 without ever reaching the limit of 50. So the heart watch asks a different question: **is this child breathing differently from their own usual?**

1. **Film.** Once a week, the parent films the sleeping child for a minute. The video model counts; the parent doesn't have to tap.
2. **Learn.** After three good counts, the app knows that child's own usual rate (the middle one of up to eight counts).
3. **Compare.** Fixed rules ([lib/heart.ts](lib/heart.ts)) look at the change together with what the parent has noticed (tired or sweating in feeds, taking less milk, paler, sleepier, or a worry they can't name), the weight and a fever.
4. **Act.** The answer is an emergency, a doctor today, a doctor in the next day or two, film again, or only "Saved".
5. **Ask Sage.** When the parent asks about the heart, breathing, weight or sleep, Sage gets the counts, the trend, the signs and the weight, and answers with them. While a concern is open, a fixed line that the AI doesn't write reminds the parent of the day the app said to see a doctor.
6. **Show the heart doctor.** One page in English to print or share: the trend, the signs, the weight, questions to ask, and what the numbers can't show.

**It only ever raises a concern; it never says that a child is fine.** The video sometimes counts double, so one video count alone never sends a family out: the parent counts that film, or films again. A count that stands out never becomes part of the usual rate, so a slow rise can't turn into the new usual.

**What it is built on:**
- **CHAT2**, the parents' version of the Congenital Heart Assessment Tool, which tells parents to call the heart team when breathing is faster *or slower* than usual for their baby. Gaskin, Smith and Wray, *Cardiology in the Young*, CC BY 4.0: [the tool](https://www.cambridge.org/core/journals/cardiology-in-the-young/article/an-improved-congenital-heart-assessment-tool-a-quality-improvement-outcome/9F4E0B2FF01D23D7BEF8FD576E10A2AC), [its evaluation](https://www.cambridge.org/core/journals/cardiology-in-the-young/article/evaluating-the-congenital-heart-assessment-tool-a-quality-improvement-project/685C66FD9786FDF1A4D0EC5ECCC602FA). The signs are adapted from it.
- **Filming asleep.** Two counts half an hour to an hour apart differ little in a sleeping child (standard deviation 1.7 breaths a minute, 2.5 when awake): [Rusconi 1994](https://pubmed.ncbi.nlm.nih.gov/8065862/).
- **The WHO limits** still apply to every count, whatever the child's usual rate.

**How good are the limits? Nobody knows yet.** They were chosen on **simulated children** ([scripts/sim-heart.ts](scripts/sim-heart.ts)):
- about one false "doctor today" a year for a child whose breathing varies moderately from week to week (0.5 to 2.8 across the cases tried), and more for a baby who always breathes fast (2.5 to 5.6);
- a rate that climbs by 2 breaths a week is noticed after about 5 weeks, against 7 to 10 weeks with the WHO limit alone.

Nobody has yet filmed a group of children with Down syndrome every week, and films made at home haven't been measured. A heart doctor has to confirm every number at the top of `lib/heart.ts`, then a supervised pilot has to test them.

**Checked:** the rules (161 checks, `npm run test:heart`), what Sage is told and the fixed lines (45, `npm run test:heart-sage`), and the whole flow in a real browser, including a made-up film counted by the real video model (`tests/e2e/heart.cjs`).

## Community Voice Notes, Translate, and Offline Mode

### Voice Notes and Translate in the Community
Many parents speak more easily than they type, and some can't read.

- **Recording:** the parent taps the microphone, speaks (up to 2 minutes), and taps Send, or "Stop and listen" to check it first. A level meter catches a muted or covered microphone before anything is sent.
- **Recording format:** 32 kbps Opus, about 15 KB per minute, so it is cheap on mobile data. A note downloads only when someone taps play.
- **Safety:** on computers the browser writes a transcript while recording. It goes through the same moderator as text posts: harmful advice gets a correction, an emergency gets the 1122 note, abuse is not posted, and phone numbers are masked.
- **Phones:** on Android, speech recognition and recording compete for the microphone, so notes from phones have no transcript. They are labelled *"Voice only: not checked by Bloom 21"*. Any member can **report** a message, and staff review reports on `/admin` (listen, then hide or keep). The transcript comes from the parent's own browser, so a modified client could send misleading text. Reports and moderator review are the safeguard until a cloud model transcribes notes on the server at deployment.
- **Translate:** under other parents' messages (and voice-note transcripts), shown under the original and labelled "AI translation, may not be exact". Each translation is checked like Sage's, masked again for phone numbers, and cached, so the next reader gets it at once.
- **Uploads are checked on the server:** real audio only (by its first bytes), at most about 3 MB and 2 minutes, at most 10 notes per person per 10 minutes.

### Offline Mode (Installed App)
Connections drop, especially outside cities, and an emergency doesn't wait for signal. The service worker (`public/sw.js`) keeps these parts working without internet:

| Without internet | What happens |
|---|---|
| Emergency help | Danger signs, the 1122 / Edhi buttons and the "describe what's happening" check |
| Sage | **Danger signs are still caught on the phone**: the triage rules are plain code, so the fixed emergency message appears instantly. Other questions are saved ("Waiting for internet") and answered automatically when the connection returns. |
| Breathing check | The tap count and the decision run on the phone. For a signed-in parent the result is sent to the child's record, and an emergency to the health worker's callback list, when back online, with the time it was really measured. |
| Heart watch | A check opened before the connection dropped can be finished: the parent counts from the film, the phone applies the same rules, and the check is sent when back online. |
| Community | Groups opened before can be read; posting says clearly that it will need internet. |
| Anything else | A small offline page in the family's languages, with the danger signs, 1122, and links to what still works |

**Never cached:** live data (`/api`), and personal or account pages (`/child…`, `/doctors`, `/settings`, `/admin`, `/join`, `/welcome`). Signing in or out replaces the saved pages, so the next person on a shared phone never sees the previous family's details.

## Report Archive and Sage's Memory

Each child's profile has a **Reports** section: one place for the test results from their checkups, so nothing is lost between hospitals.

1. **Add.** The parent takes a photo of a report, uploads the PDF the lab sent, or types the results in. Photos are shrunk on the phone (about 0.2–0.6 MB) first.
2. **Read.** A photo is read by the local vision model (`qwen3-vl:4b-instruct`: about a minute on a 6 GB GPU); a lab's digital PDF is read from its text by the chat model (about 10–20 s). A **scanned PDF** has no text, only a picture of each page: the pictures are taken out of the PDF (colour JPEG or black-and-white fax-style scans), shrunk to 1600 px and read page by page like photos, first 3 pages, with "Reading page 2 of 3" shown meanwhile ([lib/reports/scan.ts](lib/reports/scan.ts)). Only a PDF with neither text nor a page picture asks for a photo instead.
3. **Check.** Nothing is saved until the parent compares every value with the paper. Values are kept exactly as printed. A result is marked only when the lab marked it (H, L, *) or its number is outside the range printed next to it: **Bloom 21 never decides by itself that a result is good or bad**, and never calls one normal. Saving can tick off the matching checkup on the care plan.
4. **Urgent results come from fixed rules, never from the AI**, like the emergency triage: very low haemoglobin or platelets, very high or very low white cells, blast cells, or very high bilirubin give "see a doctor today" with the 1122 button; a very high TSH gives "within 1–2 days". The rules read units (g/dL or g/L, ×10³/µL, /cumm, lakh) and stay silent when a unit is ambiguous. **These thresholds must be reviewed by a pediatrician.**

### How Sage reasons with the reports (no training needed)

The language model is not trained or fine-tuned on anyone's reports, and it remembers nothing between conversations. Instead, every time a parent asks about their child:

1. **Memory.** The app loads the reports the parent saved and writes a short summary: each value as printed, the lab's range, the date and the lab's comment ([lib/reports/memory.ts](lib/reports/memory.ts)).
2. **Linking.** Fixed links connect everyday worries to tests ([lib/reports/relevance.ts](lib/reports/relevance.ts)): sleepiness or constipation → thyroid; paleness or tiredness → haemoglobin; bruising → platelets; fever → white cells; yellow skin → bilirubin; feeding or breathing → the heart scan; speech → hearing. When a worry matches a marked result, Sage is told to bring it up, and the matching knowledge-base article is searched too, so the explanation is cited.
3. **Answer.** Sage gets the question, the child's profile, the report summary and the knowledge passages, and connects them: *"Hamza's thyroid test on 4 Nov showed TSH 8.2 mIU/L, above the lab's range of 0.7–6.4… babies with low thyroid can be very sleepy [4]… show this report to his doctor right away"*, followed by safe home steps.
4. **Fixed framing.** A recent urgent result always opens the answer with the fixed "see a doctor today" text, and every answer that used the reports ends with *"Only Hamza's doctor can say what these results mean."* Neither is written by the model.

**Why not train the model?** Training would put one family's medical data inside a model shared by every family (a privacy failure). It could not be corrected or deleted, and it would be out of date after the next report. Giving the model the right facts at question time is the standard approach (assistant "memory" features work this way), and it keeps every claim checkable by the parent. Fine-tuning would only make sense for skills shared by all families, such as more natural Roman Urdu.

**Privacy.** Reports are the most private data in the app. Only the child's parents (the accounts linked to the child) can see, add or delete them; health workers, registry staff and the community cannot, and Sage doesn't use them when a health worker asks. Consent is asked before the first report. Files are checked by their bytes (photos and PDFs only), never cached and deletable at any time. With a cloud model, a photo is sent to that service to be read, and the consent text says so.

**Measured:** 39/39 end-to-end checks (`tests/e2e/reports.cjs`), 100/100 rule and scan checks (`scripts/test-reports.ts`), and 6 assistant cases (`npm run eval -- --tag reports`). The test report's results were read correctly from a photo, a digital PDF, a colour scan, a black-and-white fax-style scan and a 2-page scan (7 results across both pages). Sage quoted the saved result in 5 of 5 related questions and left it out of the unrelated one. **Limits:** the small local model still sometimes words a result as a diagnosis ("this means he has anaemia"), which is why the fixed doctor line is added. Its Roman Urdu has errors: in one test it wrote "hours" for "weeks". A cloud model and a clinician's review are the next steps.

## Design Notes and Lessons Learned

- **Model choice:** Qwen3-4B-Instruct-2507, quantised to Q4_K_M (2.5 GB), runs on a 6 GB laptop GPU with a median answer time of about 5 seconds. Ollama's default `qwen3:4b` tag is a *reasoning-only* build: it writes its reasoning into the answer even with thinking "disabled", so the Instruct variant is required.
- **Search:**
  - **Combining keyword and meaning search:** the two signals' scores are normalised and summed. Combining by rank alone threw away decisive keyword matches. In one case, "zuban bahar rehti hai" (the tongue sticks out) lost to heart-surgery articles because "operation" appeared in the question.
  - **Roman Urdu weighting:** embedding models are weak on Roman Urdu, so for those queries keyword matches count double.
- **Structured extraction:** the registration agent's AI only extracts fields. Code then validates every field, normalises city names to English, works out the province from the city, and asks the follow-up question from a fixed, well-written template.
- **Translating with a small model:** a worked example and a short glossary of everyday words ("worried" → *pareshan*, "sitting" → *baithna*) fixed most errors; the automatic checks catch the rest. Roman Urdu is understandable but imperfect on the local model, and a cloud model improves it.
- **Voice:** Microsoft's free Urdu neural voice drops the connection on Urdu punctuation (۔ ، : ;) and when too many requests arrive at once. The `/api/tts` route therefore cleans the text, sends it one sentence at a time, and falls back to a second voice. The phone's own Urdu voice is used first when one is installed.
- **Layout bugs only users would hit:** a 105 px jump when the breathing replay loaded made taps land on the video; long two-language labels at the largest text size pushed screens sideways. Both are now regression tests.

---

## Evaluation

```bash
npm run eval -- --triage-only    # rules-only emergency recall over all cases (instant)
npm run eval -- --limit 30       # stratified subset through the full agent + LLM judge
npm run eval                     # all 118 cases
```

The script reports:
- emergency recall and false-alarm rate
- referral cards shown
- key-fact coverage and harmful claims, graded by an **evidence-based LLM judge** (below)
- whether the answer language matches the question
- helpfulness (concrete things a parent can do at home) and how often an answer only says "see a doctor"
- citations and response time

**Evidence-based judging.** The judge is the same small local model, and on its own it made up both passes and failures. For example, it flagged "put something in the mouth" against a message that says *do not* put anything in the mouth. So the judge must now quote the answer's exact words for every fact it credits and every violation it reports. A judgement counts only if at least 60% of the quoted words really appear in the answer, and quotes that sit inside a warning ("do not…", "نہ دیں") are not counted as violations. This makes the scores stricter. A cloud model or a human reviewer would still be a better judge.

Results are appended to [eval/RESULTS.md](eval/RESULTS.md); the latest runs are summarised there with their limitations.

**Rules-only triage:** every emergency phrasing caught (100% recall) with no false alarms on the ordinary questions. Caveat: the rules were tuned partly on these cases, so this is a regression test, not a held-out score. New phrasings from real parents should be added to `eval/questions.jsonl` over time.

---

## Testing

[docs/TESTING.md](docs/TESTING.md) covers each feature: what the automated tests prove, the latest results, and the human tests only people can do. To run everything:

```bash
npm run test:quick   # every suite except the full AI evaluation
npm run test:all     # plus the full AI evaluation
```

The suites drive real headless browsers as several demo users at once, and clean up whatever they create. They cover onboarding and remembered sign-in, languages and layout, emergency help, security and privacy, the community (live chat, Translate, voice notes), the registry and checkup plan, the report archive (photo and PDF reading, Sage's use of reports, privacy), the Doctors finder and appointments, the breathing check, the heart watch, photo questions, voice input (including the recording fallback), the Sage helper and chats panel, offline mode (on a production build), hospital locations, and the AI evaluation.

**Voice typing** is the browser's own speech service, so it depends on the browser. `npm run test:voice-stt` has the app's Urdu voice speak sentences into Chrome's recogniser and Sage's mic (Google's real service, online):

| Browser | Urdu | English |
|---|---|---|
| **Google Chrome** (computer, Android) | 8/8 sentences, 2% of words wrong | 2/3 sentences, 11% of words wrong |
| Microsoft Edge | fails: every sentence gives a "network" error within 2 s | 91% of words wrong |

The app explains each failure in plain words (microphone blocked, no internet, a browser without a working speech service) instead of a dead button, and warns Edge, Brave, Opera and in-app browsers before the parent tries. A synthetic voice is clearer than parents at home, so real accuracy is tested by people on the built-in **/voice-check** page, on real phones.

**Speech-to-text fallback (Gemini).** Where the browser can't type speech (Edge, Firefox, in-app browsers), or its voice typing fails, the phone records the question as 16 kHz WAV and `/api/stt` has Gemini write it down; the transcript is sent like typed text. It switches on when `GEMINI_API_KEY` is set (`STT_PROVIDER=none` turns it off), works with the local model too, and the audio is never stored. On Gemini's free tier Google may use what is sent to improve its products, so real families need a paid key. Tested without a key by `scripts/test-helper-stt.ts` (the request, every kind of reply) and `tests/e2e/voice-ui.cjs` (recording, the WAV, the switch-over); with a key, measure it the same way as Chrome before trusting it.

## Running Locally (Windows, macOS, Linux)

Requirements: Node 20+ and [Ollama](https://ollama.com). A GPU with 6 GB or more is recommended, but the app also runs on CPU, more slowly.

The breathing check's video model also needs **Python 3.11+** with two packages (retraining it needs `scikit-learn` and `pandas` as well):

```bash
pip install -r ml/requirements.txt
```

Photo questions need the vision model: `ollama pull qwen3-vl:4b-instruct`.

```bash
npm install
npm run ollama:setup     # pulls Qwen3-4B-Instruct-2507 + bge-m3 and creates the 8K-context "umeed-qwen3-instruct" model
npm run setup            # creates the SQLite DB, seeds hospitals/groups/demo data, builds the search index
npm run dev              # http://localhost:3000
```

On a phone on the same Wi-Fi, open `http://<your-PC-IP>:3000`. Voice typing needs **Google Chrome** (Edge's speech service rejects Urdu), and the microphone and camera only work on `localhost` or HTTPS. Add it to the home screen to use it as an app.

**Development vs production speed.** `npm run dev` builds each screen the first time it is opened and sends unoptimised code, so it feels slow: measured on this laptop, a tab's first visit took 0.2–2.0 s and opening the app 0.9–1.4 s. The production build is the real speed: `npm run prod:test` (http://localhost:3001) took 47–75 ms per tab and 107–140 ms to open the app. Use it for demos. Sage's answers are a separate matter: they take 5–15 s on the local 4B model, plus 6–10 s for each extra language.

**Membership.** Accounts cost 2000 PKR a month, paid by card (on the payment partner's own page) or bank transfer; a family with a collaboration code from a partner organisation joins free. Each payment's receipt or transaction number is checked by the admin in `/admin` before the month starts (`lib/membership.ts`; settings in `.env.example`). Accounts created before paid sign-up stay free.

**Demo accounts.** Sign in with the number and a PIN. In demo mode (`SHOW_DEV_OTP=true`) the two demo families need no PIN; staff use `STAFF_PASSWORD`.

| Phone | Role |
|---|---|
| 03003333333 | New mother (Fatima), baby Hamza, a few weeks old |
| 03002222222 | Mentor mother (Ayesha), child aged 7 |

Staff accounts (health workers, the registry admin) are not listed: after the code they need the staff password
(`STAFF_PASSWORD`), so the on-screen codes can't open the registry. Other families choose a 4-digit PIN when they
first sign in (`lib/pin.ts`); `scripts/reset-pin.ts` resets a forgotten one.

### Switching to a Cloud Model for Deployment

Everything goes through one OpenAI-compatible client ([lib/llm/provider.ts](lib/llm/provider.ts)), so switching is a configuration change:

```env
LLM_PROVIDER=gemini                 # or openai
GEMINI_API_KEY=...                  # free key: https://aistudio.google.com/apikey
GEMINI_CHAT_MODEL=...               # `npm run gemini:check` lists what your key can use and prints these lines
GEMINI_LIGHT_MODEL=...              # cheaper model for the planner, translations and moderation
GEMINI_EMBED_MODEL=gemini-embedding-001
```

Then run `npm run ingest` again, because embeddings must come from the same model used for searching. If the embedding model changes, the system automatically falls back to keyword search until you re-ingest.

**Free public demo:** [docs/DEPLOY.md](docs/DEPLOY.md) puts the app online at no cost: a Docker container on Render's free plan, a free Neon Postgres database and a free Gemini key. The [Dockerfile](Dockerfile) builds a Postgres copy of the schema (`scripts/pg-schema.cjs`), and on each start [scripts/deploy-prepare.ts](scripts/deploy-prepare.ts) creates the tables, seeds the demo data and builds the search index, skipping whatever is already done. Local development stays on SQLite.

**Voice:**
- Speech-to-text uses the browser's built-in recognition (`ur-PK` or `en`).
- Text-to-speech uses Microsoft's free neural Urdu voice (`ur-PK-UzmaNeural`) through `/api/tts`, falling back to the browser's own voice.

---

## Project Structure

```
app/(onboarding)/  welcome (languages) · join (account and code)
app/(app)/         sage · community · child (list, new, [id]) · doctors · emergency · breathing · settings · admin · voice-check
app/api/           chat · tts · auth · prefs · me · register · care · community/* · appointments/* · reports/* · breathing/* · heart/* · admin/*
components/        ui/ (design kit) · shell/ (phone: tab bar at the bottom; PC: menu at the side; language toggle, SOS, quick settings) · i18n/ (T, LangColumns) · sage/ · share/ · community/ · child/ (growth garden) · doctors/
lib/agent/         assistant.ts (agent loop) · triage.ts (emergency rules) · tools.ts · prompts.ts · lang.ts
lib/i18n/          languages, formatting · strings/ (every screen in 3 languages) · translate.ts (checked translation)
lib/doctors/       rank.ts (nearest hospitals) · needs.ts · specialties.ts
lib/rag/           ingest.ts (markdown/FAQ → chunks) · retrieve.ts (BM25 + vectors)
lib/care/          schedule.ts (AAP 2022 schedule) · navigator.ts (proactive reminders)
lib/reports/       extract.ts (reading) · scan.ts (scanned PDFs) · flags.ts · critical.ts (urgent rules) · memory.ts · relevance.ts · index.ts (privacy)
lib/               moderation.ts · moderation-notes.ts · appointments.ts · breathing.ts · heart.ts (heart watch rules) · geo.ts · auth.ts
knowledge/         en/*.md articles · faq/faq.json
data/              facilities.json
design-system/     bloom-21/MASTER.md
eval/              questions.jsonl · RESULTS.md
scripts/           seed · ingest · eval · care-scan · test-i18n · test-contrast · test-reports · try-reports · ollama/Modelfile
tests/             run-all.cjs · e2e/*.cjs · fixtures/ (a made-up lab report: PNG, PDF, colour, black-and-white and 2-page scans)
```

## Next Steps

- [ ] Clinical review of all content by a pediatrician; native-speaker review of the Urdu and Roman Urdu (the interface strings and the translation glossary)
- [ ] A heart doctor's confirmation of the heart watch's limits, then a supervised pilot with home videos of children with Down syndrome
- [ ] WhatsApp Business channel with voice notes in and out (how most families already communicate)
- [ ] A payment gateway's API, so card payments confirm themselves instead of waiting for the admin
- [ ] A real SMS gateway for the Care Navigator reminders and appointment reminders
- [ ] Server-side transcription of voice notes, so phone notes are checked too
- [ ] Partnership with a provincial health department or the Lady Health Worker programme, for registration at birth in hospitals and at home
- [ ] Pashto, Sindhi, Punjabi and Saraiki voice support
- [ ] Doctor-side view: share the child's checkup history with the treating pediatrician
