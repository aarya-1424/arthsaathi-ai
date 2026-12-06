import { expect, test } from "vitest";
import type { FinancialProfile } from "../profile/types";
import { matchAll, matchScheme } from "./match";
import { NO_ANSWERS, type Answers, type Rules, type Scheme } from "./types";

const PROFILE: FinancialProfile = {
  occupation: "salaried", age_range: "25_34", state: "Bihar", monthly_income: 18000, income_source: "salary", monthly_expenses: 15000,
  monthly_savings: null, monthly_emi: null, dependents: null, emergency_fund: null, goals: [], other_goal: null, knowledge_level: "beginner",
};
const ANSWERED: Answers = { ...NO_ANSWERS, updated_at: "2026-12-06T10:00:00Z" };
const T = (en: string) => ({ en, hi: en });
const scheme = (rules: Rules, id = "s"): Scheme => ({ id, name: T(id), category: "pension", short: T(""), benefit: T(""), apply: [], url: "https://example.gov.in", rules });
const run = (rules: Rules, profile: Partial<FinancialProfile> = {}, answers: Partial<Answers> = {}) => {
  const r = matchScheme(scheme(rules), { ...PROFILE, ...profile }, { ...NO_ANSWERS, ...answers });
  return { status: r.status, reasons: r.reasons.map((x) => x.en) };
};

test("open to everyone and nothing to check: looks like a fit", () => {
  expect(run({})).toEqual({ status: "fits", reasons: [] });
});

test("ages: inside, outside, and partly inside the person's age range", () => {
  expect(run({ ageMin: 18, ageMax: 40 }).status).toBe("fits"); // 25-34
  expect(run({ ageMin: 60 })).toEqual({ status: "no", reasons: ["Only for age 60 and above."] });
  expect(run({ ageMin: 18, ageMax: 40 }, { age_range: "35_44" })).toEqual({ status: "check", reasons: ["Only for ages 18 to 40."] });
  expect(run({ ageMax: 10 }, { age_range: null })).toEqual({ status: "check", reasons: ["Only up to age 10."] });
});

test("women-only schemes", () => {
  expect(run({ women: true }, {}, { gender: "female" }).status).toBe("fits");
  expect(run({ women: true }, {}, { gender: "male" })).toEqual({ status: "no", reasons: ["Only for women."] });
  expect(run({ women: true }).status).toBe("check"); // not answered
});

test("village or city", () => {
  expect(run({ area: "rural" }, {}, { area: "rural" }).status).toBe("fits");
  expect(run({ area: "rural" }, {}, { area: "urban" }).status).toBe("no");
  expect(run({ area: "urban" })).toEqual({ status: "check", reasons: ["Only for people living in cities and towns."] });
});

test("income tax payers and PF/ESIC members are ruled out only when they say so", () => {
  expect(run({ notTaxPayer: true }, {}, { income_tax_payer: true }).status).toBe("no");
  expect(run({ notTaxPayer: true }, {}, { income_tax_payer: false }).status).toBe("fits");
  expect(run({ notTaxPayer: true }).status).toBe("check");
  expect(run({ notPfEsic: true }, {}, { pf_or_esic: true }).status).toBe("no");
  expect(run({ notPfEsic: true }, {}, { pf_or_esic: false }).status).toBe("fits");
});

test("the person's own monthly income and the family's yearly income", () => {
  expect(run({ maxMonthlyIncome: 15000 })).toEqual({ status: "no", reasons: ["Only if you earn up to ₹15,000 a month."] });
  expect(run({ maxMonthlyIncome: 20000 }).status).toBe("fits");
  // The family earns at least what the person earns, so only a clear "no" can be worked out.
  expect(run({ maxFamilyIncomeYear: 300000 })).toEqual({ status: "check", reasons: ["Only if your family earns up to ₹3,00,000 a year."] });
  expect(run({ maxFamilyIncomeYear: 200000 }).status).toBe("no"); // 18,000 x 12 = 2,16,000
});

test("kinds of work: from the profile, and from the answers once given", () => {
  expect(run({ work: ["student"] })).toEqual({ status: "no", reasons: ["Meant for students."] });
  expect(run({ work: ["student"] }, { occupation: "student" }).status).toBe("fits");
  expect(run({ work: ["street_vendor"] }).status).toBe("check"); // not answered yet
  expect(run({ work: ["street_vendor"] }, {}, { ...ANSWERED, work: [] }).status).toBe("no");
  expect(run({ work: ["street_vendor", "artisan"] }, {}, { ...ANSWERED, work: ["artisan"] }).status).toBe("fits");
  expect(run({ work: ["farmer_with_land", "self_employed"] }).reasons).toEqual(["Meant for farmers who own farmland or self-employed people."]);
});

test("conditions the app cannot know are always shown as checks", () => {
  expect(run({ checks: [T("Have a daughter under 10.")] })).toEqual({ status: "check", reasons: ["Have a daughter under 10."] });
});

test("a clear 'no' shows only the reasons it is ruled out", () => {
  expect(run({ ageMin: 60, notTaxPayer: true, checks: [T("x")] })).toEqual({ status: "no", reasons: ["Only for age 60 and above."] });
});

test("results come fits first, then check, then no, keeping the list's order inside each group", () => {
  const list = [scheme({ ageMin: 60 }, "old"), scheme({ checks: [T("c")] }, "c1"), scheme({}, "f1"), scheme({ checks: [T("c")] }, "c2"), scheme({}, "f2")];
  expect(matchAll(list, PROFILE, NO_ANSWERS).map((r) => r.scheme.id)).toEqual(["f1", "f2", "c1", "c2", "old"]);
});

test("reasons come in both languages", () => {
  const r = matchScheme(scheme({ women: true, ageMin: 18, ageMax: 40 }), { ...PROFILE, age_range: "35_44" }, NO_ANSWERS);
  expect(r.reasons.map((x) => x.hi)).toEqual(["सिर्फ़ 18 से 40 साल की उम्र के लिए।", "सिर्फ़ महिलाओं के लिए।"]);
});
