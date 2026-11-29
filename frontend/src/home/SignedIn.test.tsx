import { render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode } from "react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("../lib/supabase", () => ({ authConfigured: true, supabase: { auth } }));

import App from "../App";
import { spendingSegments } from "../money/MoneyPage";

const PROFILE = {
  display_name: "Rahul",
  onboarding_complete: true,
  financial: {
    occupation: "salaried", age_range: "25_34", state: "Maharashtra", monthly_income: 28000, income_source: "salary",
    monthly_expenses: 20000, monthly_savings: null, monthly_emi: null, dependents: null, emergency_fund: null,
    goals: ["emergency_fund", "other"], other_goal: "Wedding", knowledge_level: "beginner",
  },
};

let summaryBody: Record<string, unknown>;
let trendBody: unknown;
let goalsBody: { active: unknown[]; active_count: number; reached_count: number };
let profileBody: Record<string, unknown> | null;
let insightsBody: unknown[];
let actionsBody: unknown[];
let failDashboard: boolean;
let dashboardCalls: number;

function emptySummary(month: string) {
  return { month, total_income: 0, total_expenses: 0, remaining: 0, savings_rate_percent: null, entry_count: 0, categories: [], budgets: [], budget_total: 0, budget_spent: 0, budget_remaining: 0, comparison: null };
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.getSession.mockResolvedValue({ data: { session: { access_token: "t", user: { email: "rahul@example.com" } } } });
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  summaryBody = {};
  trendBody = [];
  goalsBody = { active: [], active_count: 0, reached_count: 0 };
  profileBody = { monthly_income: 28000, monthly_expenses: 20000, monthly_savings: 3000, monthly_emi: null, emergency_fund: null };
  insightsBody = [];
  actionsBody = [
    { id: "first-entry", text: "Add what you received and spent in November", to: "/money", add: true },
    { id: "first-goal", text: "Create your first savings goal", to: "/goals", add: false },
  ];
  failDashboard = false;
  dashboardCalls = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const month = new URL(url, "http://x").searchParams.get("month") ?? new URL(url, "http://x").searchParams.get("end") ?? "";
    const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
    if (url === "/api/profile") return ok(PROFILE);
    if (url.startsWith("/api/dashboard")) {
      dashboardCalls += 1;
      if (failDashboard) {
        failDashboard = false;
        return { ok: false, status: 503, json: async () => ({ detail: "We could not reach the database. Please try again in a moment." }) };
      }
      return ok({ month, summary: { ...emptySummary(month), ...summaryBody }, trend: trendBody, goals: goalsBody, profile: profileBody, insights: insightsBody, actions: actionsBody });
    }
    if (url.startsWith("/api/money/summary")) return ok({ ...emptySummary(month), ...summaryBody });
    if (url.startsWith("/api/money/trend")) return ok(trendBody);
    if (url.startsWith("/api/transactions")) return ok({ month, entries: [], truncated: false });
    if (url.startsWith("/api/budgets")) return ok({ month, limits: [] });
    if (url === "/api/goals") return ok([]);
    throw new Error(`unexpected ${url}`);
  }));
});

test("home greets by name and invites the first entry when the month is empty", async () => {
  render(<App />);
  expect(await screen.findByRole("heading", { level: 1, name: "Rahul" })).toBeInTheDocument();
  expect(await screen.findByText("Let's start your month")).toBeInTheDocument();
  expect(screen.queryByRole("img", { name: /last 6 months/ })).not.toBeInTheDocument(); // no empty chart
});

test("home shows real totals and the 6-month chart when there is data", async () => {
  summaryBody = { total_income: 28000, total_expenses: 14000, remaining: 14000, savings_rate_percent: 50, entry_count: 4 };
  trendBody = [{ month: "2026-10", income: 0, expenses: 1200, remaining: -1200 }, { month: "2026-11", income: 28000, expenses: 14000, remaining: 14000 }];
  render(<App />);
  const region = await screen.findByRole("region", { name: "This month" });
  expect(within(region).getByText("₹28,000")).toBeInTheDocument();
  expect(within(region).getByText(/kept 50%/)).toBeInTheDocument();
  expect(await screen.findByRole("img", { name: /Money received and spent over the last 6 months/ })).toBeInTheDocument();
});

test("the Saathi panel suggests next steps from real data", async () => {
  render(<App />);
  const panel = await screen.findByRole("complementary", { name: "Saathi panel" });
  expect(await within(panel).findByRole("button", { name: "Add what you received and spent in November" })).toBeInTheDocument();
  expect(within(panel).getByRole("button", { name: "Create your first savings goal" })).toBeInTheDocument();
});

test("menu links move between pages, change the address and mark the current page", async () => {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: "Rahul" });

  await user.click(screen.getAllByRole("link", { name: "My Money" })[0]);
  expect(await screen.findByRole("heading", { level: 1, name: "My Money" })).toBeInTheDocument();
  expect(window.location.pathname).toBe("/money");
  for (const l of screen.getAllByRole("link", { name: "My Money" })) expect(l).toHaveAttribute("aria-current", "page");

  await user.click(screen.getAllByRole("link", { name: "Profile" })[0]);
  expect(await screen.findByRole("heading", { level: 1, name: "Your profile" })).toBeInTheDocument();
  expect(window.location.pathname).toBe("/profile");
  expect(screen.getByText("Wedding")).toBeInTheDocument();
  expect(screen.getAllByText("Not shared").length).toBeGreaterThan(0);
});

test("opening or refreshing a page address lands on that page", async () => {
  window.history.replaceState(null, "", "/money");
  render(<App />);
  expect(await screen.findByRole("heading", { level: 1, name: "My Money" })).toBeInTheDocument();
});

test("the browser Back button returns to the previous page", async () => {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: "Rahul" });
  await user.click(screen.getAllByRole("link", { name: "My Money" })[0]);
  await screen.findByRole("heading", { level: 1, name: "My Money" });
  window.history.back();
  expect(await screen.findByRole("heading", { level: 1, name: "Rahul" })).toBeInTheDocument();
});

test("an unknown address goes to Home", async () => {
  window.history.replaceState(null, "", "/no-such-page");
  render(<App />);
  expect(await screen.findByRole("heading", { level: 1, name: "Rahul" })).toBeInTheDocument();
  expect(window.location.pathname).toBe("/");
});

test("Add entry opens My Money with the form ready, from any page", async () => {
  const user = userEvent.setup();
  render(<StrictMode><App /></StrictMode>); // StrictMode = React's development double-check, as in the real app
  await screen.findByRole("heading", { level: 1, name: "Rahul" });
  await user.click(screen.getAllByRole("button", { name: "Add entry" })[0]);
  expect(await screen.findByRole("form", { name: "Add entry" })).toBeInTheDocument();
  expect(window.location.pathname).toBe("/money");
});

test("editing the profile has its own address and Cancel returns to the profile", async () => {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: "Rahul" });
  await user.click(screen.getAllByRole("link", { name: "Profile" })[0]);
  await user.click(await screen.findByRole("button", { name: "Edit my profile" }));
  expect(await screen.findByText(/Step 1 of 4/)).toBeInTheDocument();
  expect(window.location.pathname).toBe("/profile/edit");
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Your profile" })).toBeInTheDocument();
});

test("no unfinished pages are offered inside the app", async () => {
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: "Rahul" });
  expect(screen.queryByText(/coming soon/i)).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /Ask ArthSaathi/ })).not.toBeInTheDocument();
});

test("sign out is on the profile page", async () => {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: "Rahul" });
  await user.click(screen.getAllByRole("link", { name: "Profile" })[0]);
  await screen.findByRole("heading", { level: 1, name: "Your profile" });
  await user.click(within(screen.getByRole("main")).getByRole("button", { name: "Sign out" }));
  await waitFor(() => expect(auth.signOut).toHaveBeenCalledTimes(1));
});

test("the side panel (computer) also has the account box with sign out", async () => {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: "Rahul" });
  const sidePanelSignOut = screen.getAllByRole("button", { name: "Sign out" }).find((b) => !screen.getByRole("main").contains(b))!;
  expect(screen.getByText("rahul@example.com")).toBeInTheDocument();
  await user.click(sidePanelSignOut);
  await waitFor(() => expect(auth.signOut).toHaveBeenCalledTimes(1));
});

test("the 6-month chart is a smooth area chart that describes itself", async () => {
  summaryBody = { total_income: 28000, total_expenses: 14000, remaining: 14000, savings_rate_percent: 50, entry_count: 4 };
  trendBody = [{ month: "2026-10", income: 0, expenses: 1200, remaining: -1200 }, { month: "2026-11", income: 28000, expenses: 14000, remaining: 14000 }];
  render(<App />);
  const chart = await screen.findByRole("img", { name: /Money received and spent over the last 6 months/ });
  expect(chart.getAttribute("aria-label")).toContain("Received ₹28,000, Spent ₹14,000");
  expect(chart.querySelectorAll("path").length).toBe(3); // 2 lines + 1 soft fill
});

test("spending donut shows the top 5 and groups the rest", () => {
  const cats = ["rent", "food", "groceries", "transport", "medical", "shopping", "family"].map((c, i) => ({ category: c, spent: 1000 - i * 100, share_percent: 0 }));
  const segments = spendingSegments(cats);
  expect(segments.map((s) => s.label)).toEqual(["Rent", "Food", "Groceries", "Transport", "Medical", "Everything else"]);
  expect(segments[5].value).toBe(500 + 400); // shopping + family
});

test("Goals is in the menu and opens the goals page", async () => {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: "Rahul" });
  await user.click(screen.getAllByRole("link", { name: "Goals" })[0]);
  expect(await screen.findByRole("heading", { level: 1, name: "Goals" })).toBeInTheDocument();
  expect(window.location.pathname).toBe("/goals");
  expect(await screen.findByText("What are you saving for?")).toBeInTheDocument();
});

// ---------- Milestone 6: the dashboard ----------

const LAPTOP = { id: "g1", name: "Laptop", target_amount: 60000, saved_amount: 15000, progress_percent: 25, completed: false };

test("Home and the Saathi panel share one dashboard request", async () => {
  render(<App />);
  await screen.findByText("Let's start your month");
  await within(screen.getByRole("complementary", { name: "Saathi panel" })).findByRole("button", { name: /Create your first savings goal/ });
  expect(dashboardCalls).toBe(1);
});

test("an empty month shows the usual month from the profile, clearly labelled", async () => {
  profileBody = { monthly_income: 28000, monthly_expenses: 20000, monthly_savings: 3000, monthly_emi: 2000, emergency_fund: null };
  render(<App />);
  const region = await screen.findByRole("region", { name: "This month" });
  expect(within(region).getByText("From your profile")).toBeInTheDocument();
  expect(within(region).getByText("₹28,000")).toBeInTheDocument();
  expect(within(region).getByText("₹20,000")).toBeInTheDocument();
  expect(within(region).getByText("₹3,000")).toBeInTheDocument();
  expect(within(region).getByText("₹2,000")).toBeInTheDocument();
});

test("the overview adds budget left and loan EMIs only when they exist", async () => {
  summaryBody = { total_income: 28000, total_expenses: 14000, remaining: 14000, savings_rate_percent: 50, entry_count: 4, budget_total: 19000, budget_spent: 17800, budget_remaining: 1200 };
  profileBody = { monthly_income: 28000, monthly_expenses: 20000, monthly_savings: null, monthly_emi: 2000, emergency_fund: null };
  render(<App />);
  const region = await screen.findByRole("region", { name: "This month" });
  expect(within(region).getByText("Budget left")).toBeInTheDocument();
  expect(within(region).getByText("₹1,200")).toBeInTheDocument();
  expect(within(region).getByText("of your ₹19,000 budget")).toBeInTheDocument();
  expect(within(region).getByText("a month, from your profile")).toBeInTheDocument();
});

test("no budget and no EMIs means no such cards (nothing is invented)", async () => {
  summaryBody = { total_income: 28000, total_expenses: 14000, remaining: 14000, savings_rate_percent: 50, entry_count: 4 };
  render(<App />);
  const region = await screen.findByRole("region", { name: "This month" });
  expect(within(region).queryByText(/Budget left|Over budget|Loan EMIs/)).not.toBeInTheDocument();
});

test("insights show the server's sentences with what each is based on", async () => {
  insightsBody = [
    { id: "over-shopping", tone: "warn", text: "Shopping is ₹800 over its ₹3,000 budget.", basis: "Your November budget and the spending you recorded." },
    { id: "kept", tone: "good", text: "You've kept ₹14,000 of the ₹28,000 you received in November (50%).", basis: "Money received minus money spent, from your recorded entries." },
  ];
  render(<App />);
  const region = await screen.findByRole("region", { name: "What your numbers say" });
  expect(within(region).getAllByRole("listitem")).toHaveLength(2);
  expect(within(region).getByText("Shopping is ₹800 over its ₹3,000 budget.")).toBeInTheDocument();
  expect(within(region).getByText("Your November budget and the spending you recorded.")).toBeInTheDocument();
});

test("with no insights, that card is not shown at all", async () => {
  render(<App />);
  await screen.findByText("Let's start your month");
  expect(screen.queryByText("What your numbers say")).not.toBeInTheDocument();
});

test("goals on Home show progress, how many more there are, and link to all goals", async () => {
  goalsBody = { active: [LAPTOP], active_count: 3, reached_count: 1 };
  const user = userEvent.setup();
  render(<App />);
  const region = await screen.findByRole("region", { name: "Your goals" });
  expect(within(region).getByText("Laptop")).toBeInTheDocument();
  expect(within(region).getByText("₹15,000 of ₹60,000 · 25%")).toBeInTheDocument();
  expect(within(region).getByRole("progressbar", { name: "Laptop progress" })).toHaveAttribute("aria-valuenow", "25");
  expect(within(region).getByText("And 2 more in progress.")).toBeInTheDocument();
  await user.click(within(region).getByRole("link", { name: /All goals/ }));
  expect(await screen.findByRole("heading", { level: 1, name: "Goals" })).toBeInTheDocument();
});

test("with no goals, Home offers to create one", async () => {
  const user = userEvent.setup();
  render(<App />);
  const region = await screen.findByRole("region", { name: "Your goals" });
  expect(within(region).getByText(/No goals yet/)).toBeInTheDocument();
  expect(within(region).queryByRole("link", { name: /All goals/ })).not.toBeInTheDocument();
  await user.click(within(region).getByRole("button", { name: "Create a goal" }));
  expect(window.location.pathname).toBe("/goals");
});

test("when every goal is reached, Home says so", async () => {
  goalsBody = { active: [], active_count: 0, reached_count: 2 };
  render(<App />);
  const region = await screen.findByRole("region", { name: "Your goals" });
  expect(within(region).getByText("You've reached all 2 of your goals.")).toBeInTheDocument();
});

test("a Saathi step opens the right page, and 'add' steps open the form", async () => {
  const user = userEvent.setup();
  render(<App />);
  const panel = await screen.findByRole("complementary", { name: "Saathi panel" });
  await user.click(await within(panel).findByRole("button", { name: "Add what you received and spent in November" }));
  expect(await screen.findByRole("form", { name: "Add entry" })).toBeInTheDocument();
  expect(window.location.pathname).toBe("/money");
});

test("if the dashboard can't load, Home says so and Try again works", async () => {
  failDashboard = true;
  const user = userEvent.setup();
  render(<App />);
  expect(await screen.findByText(/could not reach the database/)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Let's start your month")).toBeInTheDocument();
});
