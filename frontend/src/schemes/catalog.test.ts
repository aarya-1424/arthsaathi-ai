import { expect, test } from "vitest";
import { ALL_SCHEMES, CHECKED_ON, openSchemes } from "./catalog";
import type { Scheme, Text } from "./types";

const OFFICIAL = /^https:\/\/([a-z0-9-]+\.)*(gov\.in|nic\.in|rbi\.org\.in|pfrda\.org\.in|maandhan\.in)(\/|$)/;
const texts = (s: Scheme): Text[] => [s.name, s.short, s.benefit, ...(s.cost ? [s.cost] : []), ...s.apply, ...(s.rules.checks ?? [])];
/** Rupee amounts and percentages: these must never differ between the two languages. */
const amounts = (text: string) => (text.match(/₹[\d,.]*\d|\d+(\.\d+)?%/g) ?? []).sort();

test("about 40 central schemes, each with its own id", () => {
  expect(ALL_SCHEMES.length).toBeGreaterThanOrEqual(35);
  expect(new Set(ALL_SCHEMES.map((s) => s.id)).size).toBe(ALL_SCHEMES.length);
});

test("every link goes to an official government website", () => {
  for (const s of ALL_SCHEMES) expect(s.url, s.id).toMatch(OFFICIAL);
});

test("every text has English and Hindi, and the Hindi is in Hindi letters", () => {
  for (const s of ALL_SCHEMES) {
    for (const text of texts(s)) {
      expect(text.en.trim(), s.id).not.toBe("");
      expect(text.hi, `${s.id}: ${text.en}`).toMatch(/[ऀ-ॿ]/);
    }
  }
});

test("Hindi keeps exactly the same amounts and percentages as English", () => {
  for (const s of ALL_SCHEMES) {
    for (const text of texts(s)) expect(amounts(text.hi), `${s.id}: ${text.en}`).toEqual(amounts(text.en));
  }
});

test("closed schemes are not in the list", () => {
  const ids = ALL_SCHEMES.map((s) => s.id);
  for (const closed of ["mahila_samman", "sovereign_gold_bond", "stand_up_india", "pmegp"]) expect(ids).not.toContain(closed);
});

test("no interest rate is written anywhere (the government changes them every quarter)", () => {
  for (const s of ALL_SCHEMES) {
    for (const text of texts(s)) expect(text.en, s.id).not.toMatch(/\d+(\.\d+)?% (a year|p\.a\.)|interest rate (is|of) \d/);
  }
});

test("a scheme with an end date is hidden after that day", () => {
  const solar = ALL_SCHEMES.find((s) => s.id === "pm_surya_ghar")!;
  expect(solar.openUntil).toBe("2027-03-31");
  expect(openSchemes("2027-03-31").map((s) => s.id)).toContain("pm_surya_ghar");
  expect(openSchemes("2027-04-01").map((s) => s.id)).not.toContain("pm_surya_ghar");
  expect(openSchemes(CHECKED_ON)).toHaveLength(ALL_SCHEMES.length);
});

test("age limits make sense", () => {
  for (const { id, rules } of ALL_SCHEMES) {
    if (rules.ageMin !== undefined && rules.ageMax !== undefined) expect(rules.ageMin, id).toBeLessThan(rules.ageMax);
  }
});
