/**
 * Which schemes may fit the person. Plain rules, no AI, nothing sent anywhere.
 *
 * Each scheme gets one of three results:
 *   fits   every rule we can check is met (the official site still decides)
 *   check  nothing rules it out, but something must be checked (shown as "Check: ...")
 *   no     a rule clearly rules it out (shown with the reason, folded away)
 * When we don't know something (an answer was skipped), it becomes a "Check" line, never a "no".
 */
import type { FinancialProfile } from "../profile/types";
import type { Answers, ForWork, Scheme, Text } from "./types";

export type Result = { scheme: Scheme; status: "fits" | "check" | "no"; reasons: Text[] };

const AGES: Record<string, [number, number]> = {
  under_18: [0, 17], "18_24": [18, 24], "25_34": [25, 34], "35_44": [35, 44], "45_54": [45, 54], "55_plus": [55, 120],
};

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

const WORK_TEXT: Record<ForWork, Text> = {
  farmer_with_land: { en: "farmers who own farmland", hi: "अपनी खेती की ज़मीन वाले किसान" },
  street_vendor: { en: "street vendors", hi: "रेहड़ी-पटरी वाले" },
  artisan: { en: "artisans and craftspeople", hi: "कारीगर" },
  unorganised_worker: { en: "unorganised, gig or daily-wage workers", hi: "असंगठित, गिग या दिहाड़ी पर काम करने वाले" },
  small_business: { en: "people with a small business", hi: "छोटा बिज़नेस करने वाले" },
  student: { en: "students", hi: "स्टूडेंट्स" },
  salaried: { en: "salaried employees", hi: "सैलरी वाले" },
  self_employed: { en: "self-employed people", hi: "अपना काम करने वाले" },
};

function ageText(min: number | undefined, max: number | undefined): Text {
  if (min !== undefined && max !== undefined) return { en: `Only for ages ${min} to ${max}.`, hi: `सिर्फ़ ${min} से ${max} साल की उम्र के लिए।` };
  if (min !== undefined) return { en: `Only for age ${min} and above.`, hi: `सिर्फ़ ${min} साल या उससे ज़्यादा उम्र के लिए।` };
  return { en: `Only up to age ${max}.`, hi: `सिर्फ़ ${max} साल की उम्र तक।` };
}

export function matchScheme(scheme: Scheme, profile: FinancialProfile, answers: Answers): Result {
  const r = scheme.rules;
  const no: Text[] = [];
  const check: Text[] = [];
  const answered = answers.updated_at !== null;

  if (r.ageMin !== undefined || r.ageMax !== undefined) {
    const range = profile.age_range ? AGES[profile.age_range] : undefined;
    const min = r.ageMin ?? 0;
    const max = r.ageMax ?? 200;
    const text = ageText(r.ageMin, r.ageMax);
    if (!range) check.push(text);
    else if (range[1] < min || range[0] > max) no.push(text);
    else if (range[0] < min || range[1] > max) check.push(text);
  }

  if (r.women) {
    const text = { en: "Only for women.", hi: "सिर्फ़ महिलाओं के लिए।" };
    if (answers.gender === "female") { /* fits */ }
    else if (answers.gender === null) check.push(text);
    else no.push(text);
  }

  if (r.area) {
    const text = r.area === "rural" ? { en: "Only for people living in villages.", hi: "सिर्फ़ गाँव में रहने वालों के लिए।" } : { en: "Only for people living in cities and towns.", hi: "सिर्फ़ शहर या कस्बे में रहने वालों के लिए।" };
    if (answers.area === r.area) { /* fits */ }
    else if (answers.area === null) check.push(text);
    else no.push(text);
  }

  if (r.notTaxPayer) {
    const text = { en: "Not for people who pay income tax.", hi: "इनकम टैक्स भरने वालों के लिए नहीं।" };
    if (answers.income_tax_payer === true) no.push(text);
    else if (answers.income_tax_payer === null) check.push(text);
  }

  if (r.notPfEsic) {
    const text = { en: "Not for people whose salary has PF or ESIC.", hi: "जिनकी सैलरी से PF या ESIC कटता है, उनके लिए नहीं।" };
    if (answers.pf_or_esic === true) no.push(text);
    else if (answers.pf_or_esic === null) check.push(text);
  }

  if (r.maxMonthlyIncome !== undefined && profile.monthly_income > r.maxMonthlyIncome) {
    no.push({ en: `Only if you earn up to ${inr(r.maxMonthlyIncome)} a month.`, hi: `सिर्फ़ तब, जब इनकम ${inr(r.maxMonthlyIncome)} महीने तक हो।` });
  }

  if (r.maxFamilyIncomeYear !== undefined) {
    const text = { en: `Only if your family earns up to ${inr(r.maxFamilyIncomeYear)} a year.`, hi: `सिर्फ़ तब, जब परिवार की इनकम ${inr(r.maxFamilyIncomeYear)} साल तक हो।` };
    if (profile.monthly_income * 12 > r.maxFamilyIncomeYear) no.push(text);
    else check.push(text);
  }

  if (r.work && r.work.length > 0) {
    const mine = new Set<ForWork>([...answers.work, ...(profile.occupation === "other" || profile.occupation === "homemaker" ? [] : [profile.occupation])]);
    const fits = r.work.some((w) => mine.has(w));
    const names = r.work.map((w) => WORK_TEXT[w]);
    const text = { en: `Meant for ${names.map((n) => n.en).join(" or ")}.`, hi: `${names.map((n) => n.hi).join(" या ")} के लिए।` };
    // The kinds of work in the questions can only be ruled out once the person has answered them.
    const anyAsked = r.work.some((w) => w !== "student" && w !== "salaried" && w !== "self_employed");
    if (!fits) (answered || !anyAsked ? no : check).push(text);
  }

  check.push(...(r.checks ?? []));
  if (no.length > 0) return { scheme, status: "no", reasons: no };
  return { scheme, status: check.length > 0 ? "check" : "fits", reasons: check };
}

const ORDER = { fits: 0, check: 1, no: 2 };

/** Every scheme with its result: fits first, then check, then no. The list's own order is kept inside each group. */
export function matchAll(schemes: Scheme[], profile: FinancialProfile, answers: Answers): Result[] {
  return schemes.map((s) => matchScheme(s, profile, answers)).sort((a, b) => ORDER[a.status] - ORDER[b.status]);
}
