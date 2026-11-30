/**
 * DEVELOPMENT ONLY. A pretend server with SAMPLE data, so the signed-in screens can be previewed
 * without a real account. It answers /api/* calls in the browser; nothing is sent anywhere.
 * It is never included in the live app (see main.tsx).
 */
import { currentMonth, shiftMonth } from "../money/types";

type Row = { id: string; kind: "income" | "expense"; amount: number; occurred_on: string; category: string; description: string | null; notes: string | null; created_at: string };

const PROFILE = {
  display_name: "Rahul",
  onboarding_complete: true,
  financial: {
    occupation: "salaried", age_range: "25_34", state: "Maharashtra", monthly_income: 28000, income_source: "salary",
    monthly_expenses: 20000, monthly_savings: 3000, monthly_emi: 0, dependents: 2, emergency_fund: null,
    goals: ["emergency_fund", "save_money", "buy_gadget"], other_goal: null, knowledge_level: "beginner",
  },
};

let rows: Row[] = [];
let budgets: Record<string, { category: string; amount: number }[]> = {};

function seed() {
  const now = currentMonth();
  const plan: [number, [string, number, string][]][] = [
    [-5, [["rent", 8000, "Rent"], ["food", 5200, "Food"], ["transport", 1400, "Metro"], ["family", 5000, "Sent home"]]],
    [-4, [["rent", 8000, "Rent"], ["food", 4800, "Food"], ["shopping", 2600, "Clothes"], ["family", 5000, "Sent home"]]],
    [-3, [["rent", 8000, "Rent"], ["food", 6100, "Food"], ["medical", 1800, "Doctor"], ["family", 5000, "Sent home"]]],
    [-2, [["rent", 8000, "Rent"], ["food", 4400, "Food"], ["entertainment", 1500, "Movie"], ["family", 5000, "Sent home"]]],
    [-1, [["rent", 8000, "Rent"], ["food", 5000, "Food"], ["transport", 1600, "Metro"], ["family", 5000, "Sent home"]]],
    [0, [["rent", 8000, "Rent"], ["food", 4500, "Groceries and lunch"], ["transport", 1500, "Metro card"], ["shopping", 3800, "Shoes"], ["family", 5000, "Sent home"]]],
  ];
  rows = [];
  let n = 0;
  for (const [offset, spends] of plan) {
    const m = shiftMonth(now, offset);
    rows.push({ id: `s${n++}`, kind: "income", amount: 28000, occurred_on: `${m}-01`, category: "salary", description: "Salary", notes: null, created_at: "" });
    const extra = [0, 4500, 0, 2500, 6000, 3000][offset + 5]; // some months have freelance income
    if (extra) rows.push({ id: `s${n++}`, kind: "income", amount: extra, occurred_on: `${m}-20`, category: "freelance", description: "Weekend project", notes: null, created_at: "" });
    spends.forEach(([category, amount, description], i) =>
      rows.push({ id: `s${n++}`, kind: "expense", amount, occurred_on: `${m}-${String(3 + i * 4).padStart(2, "0")}`, category, description, notes: null, created_at: "" }));
  }
  goals = [
    { id: "g1", name: "Emergency fund", target_amount: 100000, saved_amount: 42000, target_date: `${shiftMonth(now, 10)}-28`, monthly_contribution: 6000, priority: "high", notes: null, created_at: "1" },
    { id: "g2", name: "Laptop", target_amount: 60000, saved_amount: 15000, target_date: `${shiftMonth(now, 4)}-28`, monthly_contribution: 5000, priority: "medium", notes: "For my design course", created_at: "2" },
    { id: "g3", name: "Trip home for Diwali", target_amount: 12000, saved_amount: 12000, target_date: null, monthly_contribution: null, priority: "low", notes: null, created_at: "3" },
  ];
  budgets = { [now]: [{ category: "food", amount: 5000 }, { category: "rent", amount: 8000 }, { category: "shopping", amount: 3000 }, { category: "transport", amount: 3000 }] };
}

type SampleGoal = { id: string; name: string; target_amount: number; saved_amount: number; target_date: string | null; monthly_contribution: number | null; priority: string; notes: string | null; created_at: string };
let goals: SampleGoal[] = [];

/** A rough copy of the server's goal maths, ONLY so the preview has something to show. The real maths lives on the server. */
function withProgress(g: SampleGoal) {
  const now = new Date();
  const remaining = Math.max(0, g.target_amount - g.saved_amount);
  const completed = remaining === 0;
  let months_left: number | null = null;
  let overdue = false;
  if (g.target_date && !completed) {
    const [y, m, d] = g.target_date.split("-").map(Number);
    if (new Date(y, m - 1, d + 1) <= now) overdue = true;
    else months_left = Math.max(1, (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth()));
  }
  const months_needed = g.monthly_contribution && !completed ? Math.ceil(remaining / g.monthly_contribution) : null;
  return {
    ...g, remaining, completed, overdue, months_left,
    progress_percent: Math.round((Math.min(g.saved_amount, g.target_amount) * 1000) / g.target_amount) / 10,
    suggested_monthly: months_left ? Math.ceil(remaining / months_left) : null,
    months_needed,
    estimated_completion: months_needed ? shiftMonth(currentMonth(), months_needed) : null,
    on_track: months_needed === null ? null : months_left !== null ? months_needed <= months_left : overdue ? false : null,
  };
}

function status(limit: number, spent: number) {
  return spent > limit ? "over" : spent * 100 >= limit * 80 ? "near" : "ok";
}
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part * 1000) / whole) / 10 : null);

function summary(month: string) {
  const mine = rows.filter((r) => r.occurred_on.startsWith(month));
  const prev = rows.filter((r) => r.occurred_on.startsWith(shiftMonth(month, -1)));
  const income = mine.filter((r) => r.kind === "income").reduce((s, r) => s + r.amount, 0);
  const spent = mine.filter((r) => r.kind === "expense").reduce((s, r) => s + r.amount, 0);
  const byCat: Record<string, number> = {};
  mine.filter((r) => r.kind === "expense").forEach((r) => (byCat[r.category] = (byCat[r.category] ?? 0) + r.amount));
  const limits = budgets[month] ?? [];
  const b = limits.map((l) => ({ category: l.category, limit: l.amount, spent: byCat[l.category] ?? 0, remaining: l.amount - (byCat[l.category] ?? 0), used_percent: pct(byCat[l.category] ?? 0, l.amount) ?? 0, status: status(l.amount, byCat[l.category] ?? 0) }));
  const prevSpent = prev.filter((r) => r.kind === "expense").reduce((s, r) => s + r.amount, 0);
  return {
    month, total_income: income, total_expenses: spent, remaining: income - spent, savings_rate_percent: pct(income - spent, income),
    entry_count: mine.length,
    categories: Object.entries(byCat).sort((x, y) => y[1] - x[1]).map(([category, s]) => ({ category, spent: s, share_percent: pct(s, spent) ?? 0 })),
    budgets: b, budget_total: b.reduce((s, x) => s + x.limit, 0), budget_spent: b.reduce((s, x) => s + x.spent, 0),
    budget_remaining: b.reduce((s, x) => s + x.remaining, 0),
    comparison: prev.length ? { previous_income: 0, previous_expenses: prevSpent, expense_change: spent - prevSpent } : null,
  };
}

/** A rough stand-in for the server's dashboard, ONLY for the preview. The real rules live on the server and are tested there. */
function sampleDashboard(month: string) {
  const s = summary(month);
  const all = goals.map(withProgress);
  const active = all.filter((g) => !g.completed);
  const f = PROFILE.financial;
  const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  const insights: { id: string; tone: string; text: string; basis: string }[] = [];
  for (const b of s.budgets.filter((x) => x.status === "over").slice(0, 2)) {
    insights.push({ id: `over-${b.category}`, tone: "warn", text: `${b.category[0].toUpperCase()}${b.category.slice(1)} is ${money(-b.remaining)} over its ${money(b.limit)} budget.`, basis: "Your budget and the spending you recorded." });
  }
  if (s.total_income > 0 && s.remaining > 0) {
    insights.push({ id: "kept", tone: "good", text: `You've kept ${money(s.remaining)} of the ${money(s.total_income)} you received this month (${s.savings_rate_percent}%).`, basis: "Money received minus money spent, from your recorded entries." });
  }
  if (s.comparison && s.comparison.expense_change > 0) {
    insights.push({ id: "more", tone: "info", text: `You've spent ${money(s.comparison.expense_change)} more than last month.`, basis: "Compares your recorded spending in both months. This month isn't over yet, so this can still change." });
  }
  const paced = active.find((g) => g.monthly_contribution && g.estimated_completion);
  if (paced) {
    const [y, m] = paced.estimated_completion!.split("-").map(Number);
    const when = new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    insights.push({ id: "pace", tone: "info", text: `At ${money(paced.monthly_contribution!)} a month, you could reach "${paced.name}" around ${when}.`, basis: "Assumes you save the same amount every month, and doesn't count any interest." });
  }
  const actions = [];
  if (s.entry_count === 0) actions.push({ id: "first-entry", text: "Add what you received and spent this month", to: "/money", add: true });
  const over = s.budgets.find((x) => x.status === "over");
  if (over) actions.push({ id: "review", text: `Review your ${over.category[0].toUpperCase()}${over.category.slice(1)} spending`, to: "/money", add: false });
  if (all.length === 0) actions.push({ id: "first-goal", text: "Create your first savings goal", to: "/goals", add: false });
  if (actions.length === 0) actions.push({ id: "profile", text: "Keep your profile up to date", to: "/profile", add: false });
  return {
    month, summary: s,
    trend: Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5)).map((m) => {
      const x = summary(m);
      return { month: m, income: x.total_income, expenses: x.total_expenses, remaining: x.remaining };
    }),
    goals: { active: active.slice(0, 3), active_count: active.length, reached_count: all.length - active.length },
    profile: { monthly_income: f.monthly_income, monthly_expenses: f.monthly_expenses, monthly_savings: f.monthly_savings, monthly_emi: f.monthly_emi, emergency_fund: f.emergency_fund },
    insights: insights.slice(0, 4),
    actions: actions.slice(0, 3),
  };
}

// The preview starts with AI off and not yet asked, so the opt-in card can be seen. Nothing here calls a real AI.
let aiEnabled = false;
let aiDecided = false;

/** SAMPLE "AI" sentences for the preview only, built from the sample numbers. The real ones are written by the AI and checked on the server. */
function sampleAiDashboard(month: string) {
  if (!aiEnabled) return { status: "off", decided: aiDecided, available: true };
  const s = summary(month);
  const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  const name = (c: string) => `${c[0].toUpperCase()}${c.slice(1)}`;
  const insights: { id: string; tone: string; text: string; basis: string }[] = [];
  const over = s.budgets.find((b) => b.status === "over");
  const near = s.budgets.find((b) => b.status === "near" && b.remaining > 0);
  if (over) {
    insights.push({
      id: "ai-1", tone: "warn",
      text: `${name(over.category)} is ${money(-over.remaining)} over its ${money(over.limit)} budget${near ? `, and ${name(near.category)} has only ${money(near.remaining)} left` : ""}. With ${PROFILE.financial.dependents} people depending on you, slowing down here keeps the rest of your month comfortable.`,
      basis: "Your budgets, the spending you recorded and your profile.",
    });
  }
  const active = goals.map(withProgress).filter((g) => !g.completed);
  const top = active[0];
  if (top && s.remaining > 0) {
    insights.push({
      id: "ai-2", tone: "good",
      text: `You've kept ${money(s.remaining)} so far, which is more than the ${money(top.monthly_contribution ?? 0)} you plan to put into "${top.name}" each month. You're in a good place to keep that promise to yourself.`,
      basis: "Your entries for this month and your goal plan.",
    });
  }
  if (top && top.estimated_completion) {
    insights.push({
      id: "ai-3", tone: "info",
      text: `"${top.name}" is ${top.progress_percent}% done. Since it is your most important goal, try to save for it before any extra shopping.`,
      basis: "Your goal progress and priorities.",
    });
  }
  const actions = [
    ...(over ? [{ id: "ai-step-1", text: `Review your ${name(over.category)} spending`, to: "/money", add: false }] : []),
    ...(top ? [{ id: "ai-step-2", text: `Add this month's saving to "${top.name}"`, to: "/goals", add: false }] : []),
  ];
  return insights.length ? { status: "ready", insights, actions, generated_at: null } : { status: "empty" };
}

const reply = (body: unknown, status = 200) => Promise.resolve(new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

export function installSampleApi() {
  seed();
  const realFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith("/api/")) return realFetch(input, init);
    const u = new URL(url, window.location.origin);
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const month = u.searchParams.get("month") ?? "";

    if (u.pathname === "/api/profile") {
      // #/design-onboarding previews the first-time questions for a brand-new user.
      if (window.location.hash === "#/design-onboarding" && method === "GET") {
        return reply({ display_name: "Rahul", financial: null, onboarding_complete: false });
      }
      if (method === "PUT") return reply({ display_name: body.display_name, financial: body, onboarding_complete: true });
      return reply(PROFILE);
    }
    if (u.pathname === "/api/dashboard") return reply(sampleDashboard(month));
    if (u.pathname === "/api/dashboard/ai") return reply(sampleAiDashboard(month));
    if (u.pathname === "/api/ai/settings") {
      if (method === "PUT") {
        aiEnabled = body.enabled === true;
        aiDecided = true;
      }
      return reply({ enabled: aiEnabled, decided: aiDecided, available: true });
    }
    if (u.pathname === "/api/money/summary") return reply(summary(month));
    if (u.pathname === "/api/money/trend") {
      const end = u.searchParams.get("end") ?? currentMonth();
      const count = Number(u.searchParams.get("months") ?? 6);
      return reply(Array.from({ length: count }, (_, i) => shiftMonth(end, i - count + 1)).map((m) => {
        const s = summary(m);
        return { month: m, income: s.total_income, expenses: s.total_expenses, remaining: s.remaining };
      }));
    }
    if (u.pathname === "/api/goals" && method === "GET") {
      const order = { high: 0, medium: 1, low: 2 } as Record<string, number>;
      return reply(goals.map(withProgress).sort((a, b) => Number(a.completed) - Number(b.completed) || order[a.priority] - order[b.priority]));
    }
    if (u.pathname === "/api/goals" && method === "POST") {
      const row = { ...body, id: `g${Date.now()}`, created_at: new Date().toISOString() };
      goals.push(row);
      return reply(withProgress(row), 201);
    }
    if (u.pathname.startsWith("/api/goals/")) {
      const goalId = u.pathname.split("/").pop();
      if (method === "DELETE") {
        goals = goals.filter((x) => x.id !== goalId);
        return reply(null, 204);
      }
      goals = goals.map((x) => (x.id === goalId ? { ...x, ...body } : x));
      return reply(withProgress(goals.find((x) => x.id === goalId)!));
    }
    if (u.pathname === "/api/budgets") {
      if (method === "PUT") budgets[month] = body.limits;
      return reply({ month, limits: budgets[month] ?? [] });
    }
    if (u.pathname === "/api/transactions" && method === "GET") {
      return reply({ month, entries: rows.filter((r) => r.occurred_on.startsWith(month)).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)), truncated: false });
    }
    if (u.pathname === "/api/transactions" && method === "POST") {
      const row = { ...body, id: `n${Date.now()}`, created_at: new Date().toISOString() };
      rows.push(row);
      return reply(row, 201);
    }
    const id = u.pathname.split("/").pop();
    if (method === "PUT") {
      rows = rows.map((r) => (r.id === id ? { ...r, ...body } : r));
      return reply(rows.find((r) => r.id === id));
    }
    if (method === "DELETE") {
      rows = rows.filter((r) => r.id !== id);
      return reply(null, 204);
    }
    return reply({ detail: "Not in the sample preview" }, 404);
  };
}
