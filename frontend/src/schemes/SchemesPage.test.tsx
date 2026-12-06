import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("../lib/supabase", () => ({ authConfigured: true, supabase: { auth: {} } }));

import { setLangForTests } from "../i18n";
import { setApiOverride } from "../lib/api";
import type { FinancialProfile } from "../profile/types";
import { SchemesPage } from "./SchemesPage";
import { NO_ANSWERS, type Answers } from "./types";

const PROFILE: FinancialProfile = {
  occupation: "salaried", age_range: "25_34", state: "Bihar", monthly_income: 18000, income_source: "salary", monthly_expenses: 15000,
  monthly_savings: null, monthly_emi: null, dependents: null, emergency_fund: null, goals: [], other_goal: null, knowledge_level: "beginner",
};

type Call = { path: string; method: string; body: unknown };
let calls: Call[];
let saved: Answers;
let failNext: boolean;

beforeEach(() => {
  calls = [];
  saved = { ...NO_ANSWERS };
  failNext = false;
  setApiOverride(async (path, init) => {
    calls.push({ path, method: init.method, body: init.body });
    if (failNext) { failNext = false; return new Response(JSON.stringify({ detail: "Something went wrong. Please try again." }), { status: 500 }); }
    if (init.method === "PUT") saved = { ...(init.body as Answers), updated_at: "2026-12-06T10:00:00Z" };
    if (init.method === "DELETE") { saved = { ...NO_ANSWERS }; return new Response(null, { status: 204 }); }
    return new Response(JSON.stringify(saved), { status: 200 });
  });
});

afterEach(() => {
  setApiOverride(null);
  setLangForTests("en");
});

const mayFit = () => within(screen.getByRole("region", { name: /May fit you/ })).queryAllByRole("heading", { level: 3 }).map((h) => h.textContent);
const card = (name: RegExp) => screen.getByRole("heading", { level: 3, name }).closest("li")!;

test("first visit: says it is information, asks the optional questions, and can skip them", async () => {
  const user = userEvent.setup();
  render(<SchemesPage profile={PROFILE} />);
  expect(screen.getByRole("heading", { name: "Government schemes" })).toBeInTheDocument();
  expect(screen.getByText(/This is information, not advice/)).toBeInTheDocument();
  expect(screen.getByText(/Details last checked on official websites: 6 Dec 2026/)).toBeInTheDocument();
  expect(await screen.findByRole("heading", { name: "A few optional questions" })).toBeInTheDocument();
  expect(screen.getByText(/saved with your profile, used only on this page/)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Skip for now" }));
  expect(screen.getByRole("button", { name: "Answer questions" })).toBeInTheDocument();
  expect(calls.filter((c) => c.method !== "GET")).toEqual([]); // skipping saves nothing
});

test("without answers, unknowns become 'Check' lines and clear misses are folded away", async () => {
  const user = userEvent.setup();
  render(<SchemesPage profile={PROFILE} />);
  await user.click(await screen.findByRole("button", { name: "Skip for now" }));
  // A salaried 25-34 year old earning ₹18,000: the old age pension and student scholarships are not for them.
  expect(mayFit()).toContain("Atal Pension Yojana");
  expect(mayFit()).not.toContain("Indira Gandhi National Old Age Pension");
  expect(within(card(/Atal Pension Yojana/)).getByText("Check: Not for people who pay income tax.")).toBeInTheDocument();
  const folded = screen.getByText(/Probably not for you/).closest("details")!;
  expect(within(folded).getByText("Indira Gandhi National Old Age Pension")).toBeInTheDocument();
  expect(within(folded).getAllByText("Only for age 60 and above.").length).toBeGreaterThan(0);
});

test("answers are saved, and change what fits", async () => {
  const user = userEvent.setup();
  render(<SchemesPage profile={PROFILE} />);
  await screen.findByRole("heading", { name: "A few optional questions" });
  await user.click(within(screen.getByRole("group", { name: "Do you pay income tax?" })).getByRole("button", { name: "Yes" }));
  await user.click(within(screen.getByRole("group", { name: "You are" })).getByRole("button", { name: "A woman" }));
  await user.click(screen.getByRole("button", { name: "Street vendor" }));
  await user.click(screen.getByRole("button", { name: "Save answers" }));
  expect(await screen.findByText("Answers saved")).toBeInTheDocument();
  expect(calls.find((c) => c.method === "PUT")).toEqual({
    path: "/api/schemes/answers", method: "PUT",
    body: { gender: "female", income_tax_payer: true, area: null, work: ["street_vendor"], pf_or_esic: null },
  });
  // Income tax payers can't open Atal Pension Yojana; a woman can get Ujjwala; a street vendor may get SVANidhi.
  expect(mayFit()).not.toContain("Atal Pension Yojana");
  expect(mayFit()).toContain("Pradhan Mantri Ujjwala Yojana");
  expect(mayFit()).toContain("PM SVANidhi (for street vendors)");
  expect(screen.getByText("Matches use your profile and your answers.")).toBeInTheDocument();
});

test("saved answers can be changed or cleared", async () => {
  saved = { ...NO_ANSWERS, gender: "male", updated_at: "2026-12-05T10:00:00Z" };
  const user = userEvent.setup();
  render(<SchemesPage profile={PROFILE} />);
  await user.click(await screen.findByRole("button", { name: "Change answers" }));
  expect(within(screen.getByRole("group", { name: "You are" })).getByRole("button", { name: "A man" })).toHaveAttribute("aria-pressed", "true");
  await user.click(screen.getByRole("button", { name: "Clear my answers" }));
  expect(await screen.findByText("Answers cleared")).toBeInTheDocument();
  expect(calls.at(-1)).toMatchObject({ path: "/api/schemes/answers", method: "DELETE" });
  expect(screen.getByRole("button", { name: "Answer questions" })).toBeInTheDocument();
});

test("a failed save keeps the answers on screen with the message", async () => {
  const user = userEvent.setup();
  render(<SchemesPage profile={PROFILE} />);
  await screen.findByRole("heading", { name: "A few optional questions" });
  await user.click(screen.getByRole("button", { name: "Artisan or craftsperson" }));
  failNext = true;
  await user.click(screen.getByRole("button", { name: "Save answers" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
  expect(screen.getByRole("button", { name: "Artisan or craftsperson" })).toHaveAttribute("aria-pressed", "true");
});

test("filters by topic, and details show how to apply with the official link", async () => {
  const user = userEvent.setup();
  render(<SchemesPage profile={PROFILE} />);
  await user.click(await screen.findByRole("button", { name: "Skip for now" }));
  await user.click(screen.getByRole("button", { name: "Savings" }));
  expect(mayFit()).toContain("Public Provident Fund (PPF)");
  expect(mayFit()).not.toContain("Atal Pension Yojana");

  const ppf = card(/Public Provident Fund/);
  await user.click(within(ppf).getByRole("button", { name: "Details and how to apply" }));
  expect(within(ppf).getByRole("heading", { name: "What you get" })).toBeInTheDocument();
  expect(within(ppf).getByRole("heading", { name: "How to apply" })).toBeInTheDocument();
  const link = within(ppf).getByRole("link", { name: /Official website/ });
  expect(link).toHaveAttribute("href", "https://www.indiapost.gov.in/banking-services/savings");
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

test("in Hindi", async () => {
  setLangForTests("hi");
  const user = userEvent.setup();
  render(<SchemesPage profile={PROFILE} />);
  expect(screen.getByRole("heading", { name: "सरकारी स्कीम्स" })).toBeInTheDocument();
  await user.click(await screen.findByRole("button", { name: "अभी छोड़ें" }));
  expect(within(card(/अटल पेंशन योजना/)).getByText("चेक करें: इनकम टैक्स भरने वालों के लिए नहीं।")).toBeInTheDocument();
});

test("the server being down still shows the list", async () => {
  failNext = true;
  render(<SchemesPage profile={PROFILE} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
  await waitFor(() => expect(mayFit().length).toBeGreaterThan(0));
});
