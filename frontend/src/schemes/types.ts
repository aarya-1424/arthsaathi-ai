/** Government schemes: the shape of the hand-checked list, and the person's optional answers. */

/** A text in both languages. Scheme facts are written once in English and once in casual Hindi. */
export type Text = { en: string; hi: string };

export type Work = "farmer_with_land" | "street_vendor" | "artisan" | "unorganised_worker" | "small_business";
/** Work a scheme is meant for: what the person ticked, or their occupation from the profile. */
export type ForWork = Work | "student" | "salaried" | "self_employed";

export type Category = "bank" | "insurance" | "pension" | "health" | "savings" | "loans" | "housing" | "education" | "jobs" | "farmers" | "family";

/**
 * Who a scheme is for, as plain checks. Anything not listed here is open to everyone.
 * `checks` are conditions the app cannot know; they are shown as "Check: ..." lines.
 */
export type Rules = {
  ageMin?: number;
  ageMax?: number;
  women?: true;
  area?: "rural" | "urban";
  notTaxPayer?: true;
  notPfEsic?: true;
  /** The person's own income, in rupees a month. */
  maxMonthlyIncome?: number;
  /** The whole family's income, in rupees a year. Only a clear "no" can be worked out from the person's own income. */
  maxFamilyIncomeYear?: number;
  /** Meant for any one of these kinds of work. */
  work?: ForWork[];
  checks?: Text[];
};

export type Scheme = {
  id: string;
  name: Text;
  category: Category;
  /** One line: what you get. */
  short: Text;
  /** Amounts and details. */
  benefit: Text;
  cost?: Text;
  apply: Text[];
  /** The official page. Always a government website. */
  url: string;
  rules: Rules;
  /** The last day to apply (YYYY-MM-DD), if the scheme has an end date. It is hidden after that day. */
  openUntil?: string;
};

export type Answers = {
  gender: "female" | "male" | "other" | null;
  income_tax_payer: boolean | null;
  area: "rural" | "urban" | null;
  work: Work[];
  pf_or_esic: boolean | null;
  updated_at: string | null;
};

export const NO_ANSWERS: Answers = { gender: null, income_tax_payer: null, area: null, work: [], pf_or_esic: null, updated_at: null };
