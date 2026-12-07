/**
 * SAMPLE data for the public demo (/demo) and the developer preview (/#/design).
 * A pretend person, "Rahul", with six months of entries, budgets, goals and a full profile, so every
 * feature has something to show. It all lives in the browser: nothing is sent to our server or saved.
 *
 * The small calculations here are rough copies of the server's rules, ONLY so the demo looks real.
 * The real maths lives on the server and is tested there.
 */
import { locale, t } from "../i18n";
import { currentMonth, shiftMonth, todayISO } from "../money/types";
import { type RecurringRule } from "../money/recurring";

type Row = { id: string; kind: "income" | "expense"; amount: number; occurred_on: string; category: string; description: string | null; notes: string | null; created_at: string; recurring_id?: string | null };
type Rule = RecurringRule;
type SampleGoal = { id: string; name: string; target_amount: number; saved_amount: number; target_date: string | null; monthly_contribution: number | null; priority: string; notes: string | null; created_at: string };

const PROFILE = {
  display_name: "Rahul",
  onboarding_complete: true,
  financial: {
    occupation: "salaried", age_range: "25_34", state: "Maharashtra", monthly_income: 32000, income_source: "salary",
    monthly_expenses: 24000, monthly_savings: 4000, monthly_emi: 2500, dependents: 2, emergency_fund: 45000,
    goals: ["emergency_fund", "save_money", "buy_gadget", "family_expense"], other_goal: null, knowledge_level: "beginner",
  },
};

let profile = structuredClone(PROFILE);
let rows: Row[] = [];
let budgets: Record<string, { category: string; amount: number }[]> = {};
let rules: Rule[] = [];
// What the sample person asked ArthSaathi to remember. Noticed ones keep the English text and are translated when shown.
type SampleMemory = { id: string; source: "you" | "noticed"; text: string | null; key: string | null; created_at: string };
let memories: SampleMemory[] = [];
const NOTICES: [string, string][] = [
  ["salary_day:1", "Your salary comes on day 1 of every month."],
  ["pays_rent", "You pay rent every month."],
  ["sends_family", "You send money to your family most months."],
];
let goals: SampleGoal[] = [];
let aiEnabled = false;
let aiDecided = false;

type UdhaarLine = { id: string; shop_id: string; kind: "purchase" | "payment"; amount: number; item: string | null; occurred_on: string; created_at: string; edited_at: string | null; in_money: boolean };
let udhaarShops: { id: string; name: string }[] = [];
let udhaarLines: UdhaarLine[] = [];
let udhaarLimit: number | null = null;
// The optional answers on the Schemes page. Start unanswered, like a new person.
const NO_SCHEME_ANSWERS = { gender: null, income_tax_payer: null, area: null, work: [] as string[], pf_or_esic: null, updated_at: null as string | null };
let schemeAnswers = { ...NO_SCHEME_ANSWERS };

const pad = (n: number) => String(n).padStart(2, "0");

/** Fills the sample world. aiOn: start with AI insights already turned on (the demo) or not yet asked (the preview). */
export function startSampleData(options: { aiOn: boolean }) {
  const now = currentMonth();
  const today = new Date().getDate();
  // [day, category, amount, description] for each month, oldest first.
  const plan: [number, string, number, string][][] = [
    [[3, "rent", 9000, "Room rent"], [5, "emi", 2500, "Bike loan EMI"], [8, "groceries", 2600, "Monthly groceries"], [12, "food", 2100, "Lunch at office"], [15, "transport", 1400, "Metro card"], [18, "family", 5000, "Sent home"], [24, "utilities", 900, "Phone and internet"]],
    [[3, "rent", 9000, "Room rent"], [5, "emi", 2500, "Bike loan EMI"], [8, "groceries", 2400, "Monthly groceries"], [12, "food", 2300, "Lunch at office"], [16, "shopping", 2600, "Clothes"], [18, "family", 5000, "Sent home"], [24, "utilities", 900, "Phone and internet"]],
    [[3, "rent", 9000, "Room rent"], [5, "emi", 2500, "Bike loan EMI"], [8, "groceries", 2700, "Monthly groceries"], [11, "medical", 1800, "Doctor visit"], [14, "food", 2400, "Lunch at office"], [18, "family", 5000, "Sent home"], [24, "utilities", 900, "Phone and internet"]],
    [[3, "rent", 9000, "Room rent"], [5, "emi", 2500, "Bike loan EMI"], [8, "groceries", 2500, "Monthly groceries"], [12, "food", 1900, "Lunch at office"], [17, "entertainment", 1500, "Movie with friends"], [18, "family", 5000, "Sent home"], [24, "utilities", 900, "Phone and internet"]],
    [[3, "rent", 9000, "Room rent"], [5, "emi", 2500, "Bike loan EMI"], [8, "groceries", 2600, "Monthly groceries"], [12, "food", 2200, "Lunch at office"], [15, "transport", 1600, "Metro card"], [18, "family", 5000, "Sent home"], [22, "education", 1200, "Online design course"], [24, "utilities", 900, "Phone and internet"]],
    [[2, "rent", 9000, "Room rent"], [3, "emi", 2500, "Bike loan EMI"], [4, "groceries", 2800, "Monthly groceries"], [6, "food", 3400, "Lunch and dinners out"], [7, "transport", 1500, "Metro card"], [9, "shopping", 3800, "Shoes for Diwali"], [10, "family", 5000, "Sent home"], [12, "utilities", 900, "Phone and internet"], [14, "entertainment", 700, "Cricket match tickets"]],
  ];
  const freelance = [0, 4500, 0, 2500, 6000, 3000]; // some months have a weekend project
  rows = [];
  let n = 0;
  plan.forEach((spends, i) => {
    const offset = i - 5;
    const m = shiftMonth(now, offset);
    const happened = (day: number) => offset < 0 || day <= today; // this month: only days that have passed
    rows.push({ id: `s${n++}`, kind: "income", amount: 32000, occurred_on: `${m}-01`, category: "salary", description: "Salary", notes: null, created_at: "" });
    const freelanceDay = offset < 0 ? 20 : 5;
    if (freelance[i] && happened(freelanceDay)) {
      rows.push({ id: `s${n++}`, kind: "income", amount: freelance[i], occurred_on: `${m}-${pad(freelanceDay)}`, category: "freelance", description: "Weekend design project", notes: null, created_at: "" });
    }
    for (const [day, category, amount, description] of spends) {
      if (happened(day)) rows.push({ id: `s${n++}`, kind: "expense", amount, occurred_on: `${m}-${pad(day)}`, category, description, notes: null, created_at: "" });
    }
  });
  // Salary, rent and the bike EMI repeat every month: their entries carry the rule's id.
  const nextOn = (day: number) => (day > today ? `${now}-${pad(day)}` : `${shiftMonth(now, 1)}-${pad(day)}`);
  rules = [
    { id: "r1", kind: "income", amount: 32000, category: "salary", description: "Salary", day_of_month: 1, next_on: nextOn(1), active: true },
    { id: "r2", kind: "expense", amount: 9000, category: "rent", description: "Room rent", day_of_month: 3, next_on: nextOn(3), active: true },
    { id: "r3", kind: "expense", amount: 2500, category: "emi", description: "Bike loan EMI", day_of_month: 5, next_on: nextOn(5), active: true },
  ];
  memories = [
    { id: "m1", source: "you", text: "I send ₹5,000 home to my parents every month.", key: null, created_at: "1" },
    { id: "m2", source: "you", text: "My sister starts college next year and I pay part of her fees.", key: null, created_at: "2" },
    { id: "m3", source: "noticed", text: "Your salary comes on day 1 of every month.", key: "salary_day:1", created_at: "3" },
  ];
  const ruleFor: Record<string, string> = { Salary: "r1", "Room rent": "r2", "Bike loan EMI": "r3" };
  rows = rows.map((r) => (r.description && ruleFor[r.description] ? { ...r, recurring_id: ruleFor[r.description] } : r));
  goals = [
    { id: "g1", name: "Emergency fund", target_amount: 100000, saved_amount: 45000, target_date: `${shiftMonth(now, 12)}-28`, monthly_contribution: 5000, priority: "high", notes: "Six months of expenses, slowly", created_at: "1" },
    { id: "g2", name: "Laptop for design work", target_amount: 60000, saved_amount: 15000, target_date: `${shiftMonth(now, 6)}-28`, monthly_contribution: 5000, priority: "medium", notes: "For freelance projects", created_at: "2" },
    { id: "g3", name: "Sister's college fees", target_amount: 40000, saved_amount: 8000, target_date: `${shiftMonth(now, 8)}-15`, monthly_contribution: 4000, priority: "high", notes: null, created_at: "3" },
    { id: "g4", name: "Trip home for Diwali", target_amount: 12000, saved_amount: 12000, target_date: null, monthly_contribution: null, priority: "low", notes: null, created_at: "4" },
  ];
  budgets = {
    [now]: [
      { category: "rent", amount: 9000 }, { category: "groceries", amount: 3000 }, { category: "food", amount: 3000 },
      { category: "transport", amount: 2000 }, { category: "shopping", amount: 3000 }, { category: "entertainment", amount: 1500 },
    ],
  };
  // Udhaar: last month's credit was paid on salary day; this month is close to the ₹1,000 limit.
  const prev = shiftMonth(now, -1);
  const at = (day: string, hour: number) => `${day}T${pad(hour)}:15:00+05:30`;
  const bought: [string, string, number, number][] = [
    [`${prev}-22`, "Tea and biscuits", 60, 18], [`${prev}-24`, "Rice 2 kg", 140, 19], [`${prev}-27`, "Cooking oil", 180, 20], [`${prev}-29`, "Eggs and bread", 120, 9],
  ];
  const thisMonth: [number, string, number, number][] = [[2, "Milk and bread", 85, 8], [4, "Maggi x4", 60, 21], [6, "Atta 5 kg", 240, 19], [9, "Soap and shampoo", 165, 18], [12, "Tea, sugar", 130, 9], [14, "Cold drink and chips", 90, 22], [17, "Dal 1 kg", 110, 19]];
  udhaarShops = [{ id: "u1", name: "Sharma Kirana Store" }];
  udhaarLines = bought.map(([day, item, amount, hour], i) => ({ id: `up${i}`, shop_id: "u1", kind: "purchase" as const, amount, item, occurred_on: day, created_at: at(day, hour), edited_at: null, in_money: false }));
  udhaarLines.push({ id: "upay", shop_id: "u1", kind: "payment", amount: 500, item: null, occurred_on: `${now}-01`, created_at: at(`${now}-01`, 11), edited_at: null, in_money: true });
  thisMonth.filter(([day]) => day <= today).forEach(([day, item, amount, hour], i) =>
    udhaarLines.push({ id: `ut${i}`, shop_id: "u1", kind: "purchase", amount, item, occurred_on: `${now}-${pad(day)}`, created_at: at(`${now}-${pad(day)}`, hour), edited_at: i === 2 ? at(`${now}-${pad(day)}`, hour + 1) : null, in_money: false }));
  udhaarLimit = 1000;
  schemeAnswers = { ...NO_SCHEME_ANSWERS };
  profile = structuredClone(PROFILE);
  aiEnabled = options.aiOn;
  aiDecided = options.aiOn;
}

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
const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const LABELS: Record<string, string> = { groceries: "Groceries", food: "Food", rent: "Rent", transport: "Transport", shopping: "Shopping", entertainment: "Entertainment", family: "Family", emi: "Loan EMIs", utilities: "Bills and utilities", medical: "Medical", education: "Education" };
/** Category name in the language in use (the English names are keys in the Hindi dictionary). */
const label = (c: string) => t(LABELS[c] ?? `${c[0].toUpperCase()}${c.slice(1)}`);
const monthName = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1).toLocaleDateString(locale(), { month: "long" });

function summary(month: string) {
  const mine = rows.filter((r) => r.occurred_on.startsWith(month));
  const prev = rows.filter((r) => r.occurred_on.startsWith(shiftMonth(month, -1)));
  const income = mine.filter((r) => r.kind === "income").reduce((s, r) => s + r.amount, 0);
  const spent = mine.filter((r) => r.kind === "expense").reduce((s, r) => s + r.amount, 0);
  const byCat: Record<string, number> = {};
  mine.filter((r) => r.kind === "expense").forEach((r) => (byCat[r.category] = (byCat[r.category] ?? 0) + r.amount));
  const limits = budgets[month] ?? [];
  const b = limits.map((l) => ({ category: l.category, limit: l.amount, spent: byCat[l.category] ?? 0, remaining: l.amount - (byCat[l.category] ?? 0), used_percent: pct(byCat[l.category] ?? 0, l.amount) ?? 0, status: status(l.amount, byCat[l.category] ?? 0) }));
  const prevIncome = prev.filter((r) => r.kind === "income").reduce((s, r) => s + r.amount, 0);
  const prevSpent = prev.filter((r) => r.kind === "expense").reduce((s, r) => s + r.amount, 0);
  return {
    month, total_income: income, total_expenses: spent, remaining: income - spent, savings_rate_percent: pct(income - spent, income),
    entry_count: mine.length,
    categories: Object.entries(byCat).sort((x, y) => y[1] - x[1]).map(([category, s]) => ({ category, spent: s, share_percent: pct(s, spent) ?? 0 })),
    budgets: b, budget_total: b.reduce((s, x) => s + x.limit, 0), budget_spent: b.reduce((s, x) => s + x.spent, 0),
    budget_remaining: b.reduce((s, x) => s + x.remaining, 0),
    comparison: prev.length ? { previous_income: prevIncome, previous_expenses: prevSpent, expense_change: spent - prevSpent } : null,
  };
}

function trend(end: string, count: number) {
  return Array.from({ length: count }, (_, i) => shiftMonth(end, i - count + 1)).map((m) => {
    const s = summary(m);
    return { month: m, income: s.total_income, expenses: s.total_expenses, remaining: s.remaining };
  });
}

function sampleDashboard(month: string) {
  const s = summary(month);
  const all = goals.map(withProgress);
  const order = { high: 0, medium: 1, low: 2 } as Record<string, number>;
  const active = all.filter((g) => !g.completed).sort((a, b) => order[a.priority] - order[b.priority]);
  const f = profile.financial;
  const insights: { id: string; tone: string; text: string; basis: string }[] = [];
  const name = monthName(month);
  for (const b of s.budgets.filter((x) => x.status === "over").slice(0, 2)) {
    insights.push({ id: `over-${b.category}`, tone: "warn", text: t("{category} is {amount} over its {limit} budget.", { category: label(b.category), amount: money(-b.remaining), limit: money(b.limit) }), basis: t("Your {month} budget and the spending you recorded.", { month: name }) });
  }
  if (s.total_income > 0 && s.remaining > 0) {
    insights.push({ id: "kept", tone: "good", text: t("You've kept {kept} of the {income} you received in {month} ({percent}%).", { kept: money(s.remaining), income: money(s.total_income), month: name, percent: s.savings_rate_percent ?? 0 }), basis: t("Money received minus money spent, from your recorded entries.") });
  }
  if (s.categories[0]) {
    const top = s.categories[0];
    insights.push({ id: "top-category", tone: "info", text: t("{category} is your biggest expense in {month}: {amount} ({percent}% of your spending).", { category: label(top.category), month: name, amount: money(top.spent), percent: top.share_percent }), basis: t("Based on the entries you recorded for {month}.", { month: name }) });
  }
  if (f.emergency_fund && f.monthly_expenses) {
    const months = Math.round((f.emergency_fund / f.monthly_expenses) * 10) / 10;
    insights.push({ id: "emergency-cover", tone: "info", text: t("Your emergency savings of {amount} would cover about {months} months of your usual expenses.", { amount: money(f.emergency_fund), months }), basis: t("Uses the {amount} monthly expenses from your profile.", { amount: money(f.monthly_expenses) }) });
  }
  const actions = [];
  if (s.entry_count === 0) actions.push({ id: "first-entry", text: t("Add what you received and spent in {month}", { month: name }), to: "/money", add: true });
  const over = s.budgets.find((x) => x.status === "over");
  if (over) actions.push({ id: "review", text: t("Review your {category} spending", { category: label(over.category) }), to: "/money", add: false });
  if (all.length === 0) actions.push({ id: "first-goal", text: t("Create your first savings goal"), to: "/goals", add: false });
  if (actions.length === 0) actions.push({ id: "profile", text: t("Keep your profile up to date"), to: "/profile", add: false });
  return {
    month, summary: s, trend: trend(month, 6),
    goals: { active: active.slice(0, 3), active_count: active.length, reached_count: all.length - active.length },
    profile: { monthly_income: f.monthly_income, monthly_expenses: f.monthly_expenses, monthly_savings: f.monthly_savings, monthly_emi: f.monthly_emi, emergency_fund: f.emergency_fund },
    insights: insights.slice(0, 4),
    actions: actions.slice(0, 3),
  };
}

/** Sample "AI" insights, built from the sample numbers, so the demo can show what the AI feature looks like. No real AI is called. */
function sampleAiDashboard(month: string) {
  if (!aiEnabled) return { status: "off", decided: aiDecided, available: true };
  const s = summary(month);
  const f = profile.financial;
  const insights: { id: string; tone: string; text: string; basis: string }[] = [];
  const over = s.budgets.filter((b) => b.status === "over");
  if (over.length) {
    const names = over.map((b) => t("{category} ({amount} over)", { category: label(b.category), amount: money(-b.remaining) })).join(` ${t("and")} `);
    insights.push({
      id: "ai-1", tone: "warn",
      text: t("{names} went past budget this month. With {count} people at home counting on the {amount} you send, keeping these in check protects that promise.", { names, count: f.dependents, amount: money(5000) }),
      basis: t("Your budgets, the spending you recorded and your profile."),
    });
  }
  const active = goals.map(withProgress).filter((g) => !g.completed);
  const sister = active.find((g) => g.id === "g3");
  if (sister && s.remaining > 0) {
    insights.push({
      id: "ai-2", tone: "good",
      text: t("You've kept {kept} so far this month. That already covers the {amount} you plan for \"{goal}\", your most important goal.", { kept: money(s.remaining), amount: money(sister.monthly_contribution ?? 0), goal: sister.name }),
      basis: t("Your entries for this month and your goal plan."),
    });
  }
  const fund = active.find((g) => g.id === "g1");
  if (fund) {
    insights.push({
      id: "ai-3", tone: "info",
      text: t("Your emergency savings of {amount} cover under 2 months of expenses. Many people aim for 3 to 6 months, so \"{goal}\" deserves its {monthly} every month.", { amount: money(f.emergency_fund ?? 0), goal: fund.name, monthly: money(fund.monthly_contribution ?? 0) }),
      basis: t("Your profile and your emergency fund goal."),
    });
  }
  const actions = [
    ...(over[0] ? [{ id: "ai-step-1", text: t("Review this month's {category} spending", { category: label(over[0].category) }), to: "/money", add: false }] : []),
    ...(sister ? [{ id: "ai-step-2", text: t("Add this month's saving to \"{goal}\"", { goal: sister.name }), to: "/goals", add: false }] : []),
    { id: "ai-step-3", text: t("Record today's spending before you forget"), to: "/money", add: true },
  ];
  return insights.length ? { status: "ready", insights, actions, generated_at: null } : { status: "empty" };
}

// ---------- udhaar (a rough copy of the server's rules, only for the demo) ----------

function udhaarLimitStatus(extra = 0) {
  if (!udhaarLimit) return null;
  const month = currentMonth();
  const taken = udhaarLines.filter((l) => l.kind === "purchase" && l.occurred_on.startsWith(month)).reduce((s, l) => s + l.amount, 0) + extra;
  const limit = udhaarLimit;
  const status = taken > limit ? "over" : taken === limit ? "reached" : taken * 100 >= limit * 80 ? "near" : "ok";
  const left = Math.max(0, limit - taken);
  const over_by = Math.max(0, taken - limit);
  const name = monthName(month);
  const message = {
    ok: t("{left} left of your {limit} udhaar limit for {month}.", { left: money(left), limit: money(limit), month: name }),
    near: t("You're close to your udhaar limit for {month}: only {left} left of {limit}.", { month: name, left: money(left), limit: money(limit) }),
    reached: t("You've reached your {limit} udhaar limit for {month}.", { limit: money(limit), month: name }),
    over: t("You planned {limit} of udhaar for {month}. You're now at {taken}, which is {over} over.", { limit: money(limit), month: name, taken: money(taken), over: money(over_by) }),
  }[status];
  return { limit, taken, left, over_by, used_percent: pct(taken, limit) ?? 0, status, message };
}

function udhaarShop(s: { id: string; name: string }) {
  const mine = udhaarLines.filter((l) => l.shop_id === s.id);
  const bought = mine.filter((l) => l.kind === "purchase").reduce((t, l) => t + l.amount, 0);
  const paid = mine.filter((l) => l.kind === "payment").reduce((t, l) => t + l.amount, 0);
  return { ...s, bought, paid, balance: bought - paid, entry_count: mine.length, last_on: mine.map((l) => l.occurred_on).sort().at(-1) ?? null };
}

function udhaarAlert(before: ReturnType<typeof udhaarLimitStatus>, after: ReturnType<typeof udhaarLimitStatus>) {
  const rank = { ok: 0, near: 1, reached: 2, over: 3 } as Record<string, number>;
  if (!after) return null;
  if (rank[after.status] > (before ? rank[before.status] : 0)) return after.message;
  if (after.status === "over" && (!before || after.over_by > before.over_by)) return after.message;
  return null;
}

function udhaarResponse(path: string, method: string, body: Record<string, unknown>): Promise<Response> | null {
  const parts = path.split("/").slice(3); // after /api/udhaar
  if (parts.length === 0) {
    const shops = udhaarShops.map(udhaarShop);
    const limit = udhaarLimitStatus();
    return reply({ month: currentMonth(), total_owed: shops.reduce((t, s) => t + Math.max(0, s.balance), 0), taken_this_month: limit?.taken ?? 0, limit, shops });
  }
  if (parts[0] === "limit" && method === "PUT") {
    udhaarLimit = (body.monthly_limit as number | null) ?? null;
    return reply({ limit: udhaarLimitStatus() });
  }
  if (parts[0] === "shops" && parts.length === 1 && method === "POST") {
    const shop = { id: `u${Date.now()}`, name: String(body.name) };
    udhaarShops.push(shop);
    return reply(udhaarShop(shop), 201);
  }
  if (parts[0] === "shops" && parts.length === 2) {
    const shop = udhaarShops.find((s) => s.id === parts[1]);
    if (!shop) return reply({ detail: t("We couldn't find that shop. It may have been deleted.") }, 404);
    if (method === "PUT") {
      shop.name = String(body.name);
      return reply(shop);
    }
    if (method === "DELETE") {
      udhaarShops = udhaarShops.filter((s) => s.id !== shop.id);
      udhaarLines = udhaarLines.filter((l) => l.shop_id !== shop.id);
      return reply(null, 204);
    }
    const entries = udhaarLines.filter((l) => l.shop_id === shop.id).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at));
    return reply({ shop: udhaarShop(shop), entries });
  }
  if (parts[0] === "shops" && parts[2] === "purchases" && method === "POST") {
    const before = udhaarLimitStatus();
    const line: UdhaarLine = { id: `ul${Date.now()}`, shop_id: parts[1], kind: "purchase", amount: Number(body.amount), item: (body.item as string | null) ?? null, occurred_on: String(body.occurred_on), created_at: new Date().toISOString(), edited_at: null, in_money: false };
    udhaarLines.push(line);
    const after = udhaarLimitStatus();
    return reply({ entry: line, limit: after, alert: udhaarAlert(before, after) }, 201);
  }
  if (parts[0] === "purchases" && method === "PUT") {
    const before = udhaarLimitStatus();
    const line = udhaarLines.find((l) => l.id === parts[1] && l.kind === "purchase");
    if (!line) return reply({ detail: t("We couldn't find that line. It may have been deleted.") }, 404);
    Object.assign(line, { amount: Number(body.amount), item: (body.item as string | null) ?? null, occurred_on: String(body.occurred_on), edited_at: new Date().toISOString() });
    const after = udhaarLimitStatus();
    return reply({ entry: line, limit: after, alert: udhaarAlert(before, after) });
  }
  if (parts[0] === "shops" && parts[2] === "payments" && method === "POST") {
    const shop = udhaarShops.find((s) => s.id === parts[1]);
    const toMoney = body.add_to_money !== false;
    const id = `ul${Date.now()}`;
    udhaarLines.push({ id, shop_id: parts[1], kind: "payment", amount: Number(body.amount), item: null, occurred_on: String(body.occurred_on), created_at: new Date().toISOString(), edited_at: null, in_money: toMoney });
    if (toMoney) rows.push({ id: `m${id}`, kind: "expense", amount: Number(body.amount), occurred_on: String(body.occurred_on), category: String(body.category ?? "groceries"), description: `Udhaar paid: ${shop?.name ?? "shop"}`, notes: null, created_at: new Date().toISOString() });
    return reply({ id, added_to_money: toMoney }, 201);
  }
  if (parts[0] === "entries" && method === "DELETE") {
    udhaarLines = udhaarLines.filter((l) => l.id !== parts[1]);
    rows = rows.filter((r) => r.id !== `m${parts[1]}`);
    return reply(null, 204);
  }
  return null;
}

const reply = (body: unknown, code = 200) =>
  Promise.resolve(new Response(code === 204 ? null : JSON.stringify(body), { status: code, headers: { "Content-Type": "application/json" } }));

/** Answers one call (like "/api/goals") from the sample data, the way our server would. */
export function sampleResponse(url: string, init: { method: string; body?: unknown }): Promise<Response> {
  const u = new URL(url, "http://demo.local");
  const { method } = init;
  const body = init.body as Record<string, unknown> & { limits?: { category: string; amount: number }[]; enabled?: boolean };
  const month = u.searchParams.get("month") ?? "";
  const path = u.pathname;

  if (path === "/api/profile") {
    if (method === "PUT") {
      const { display_name, ...financial } = body;
      profile = { display_name: (display_name as string) ?? null, onboarding_complete: true, financial } as typeof profile;
    }
    return reply(profile);
  }
  if (path === "/api/dashboard") return reply(sampleDashboard(month));
  if (path === "/api/dashboard/ai") return reply(sampleAiDashboard(month));
  if (path === "/api/ai/settings") {
    if (method === "PUT") {
      aiEnabled = body.enabled === true;
      aiDecided = true;
    }
    return reply({ enabled: aiEnabled, decided: aiDecided, available: true });
  }
  if (path === "/api/udhaar" || path.startsWith("/api/udhaar/")) {
    const answer = udhaarResponse(path, method, body ?? {});
    if (answer) return answer;
  }
  if (path === "/api/account/export") {
    return reply({
      app: "ArthSaathi", format_version: 1, exported_at: new Date().toISOString(), note: "SAMPLE data from the demo. All amounts are in whole rupees.",
      account: { email: null, name: profile.display_name, created_at: null }, profile: profile.financial,
      entries: [...rows].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on)).map(({ kind, amount, occurred_on, category, description, notes }) => ({ kind, amount, occurred_on, category, description, notes })),
      budgets: Object.entries(budgets).flatMap(([m, list]) => list.map((b) => ({ month: `${m}-01`, ...b }))),
      repeating_entries: rules.map(({ id: _id, ...r }) => r),
      goals: goals.map(({ id: _id, ...g }) => g),
      scheme_answers: schemeAnswers.updated_at ? schemeAnswers : null,
      udhaar: {
        monthly_limit: udhaarLimit,
        shops: udhaarShops.map((shop) => ({ name: shop.name })),
        lines: udhaarLines.map(({ shop_id, kind, amount, item, occurred_on, created_at, edited_at }) => ({ shop: udhaarShops.find((x) => x.id === shop_id)?.name ?? null, kind, amount, item, occurred_on, created_at, edited_at })),
      },
      remembered: memories.map((m) => ({ source: m.source, text: m.text && (m.source === "noticed" ? t(m.text) : m.text), forgotten: m.text === null, created_at: m.created_at })),
      ai: { insights_turned_on: aiEnabled, saved_insights: [], daily_use: [] },
    });
  }
  if (path === "/api/money/summary") return reply(summary(month));
  if (path === "/api/money/trend") return reply(trend(u.searchParams.get("end") ?? currentMonth(), Number(u.searchParams.get("months") ?? 6)));
  if (path === "/api/goals" && method === "GET") {
    const order = { high: 0, medium: 1, low: 2 } as Record<string, number>;
    return reply(goals.map(withProgress).sort((a, b) => Number(a.completed) - Number(b.completed) || order[a.priority] - order[b.priority] || a.created_at.localeCompare(b.created_at)));
  }
  if (path === "/api/goals" && method === "POST") {
    const row = { ...(body as unknown as SampleGoal), id: `g${Date.now()}`, created_at: new Date().toISOString() };
    goals.push(row);
    return reply(withProgress(row), 201);
  }
  if (path.startsWith("/api/goals/")) {
    const goalId = path.split("/").pop();
    if (method === "DELETE") {
      goals = goals.filter((x) => x.id !== goalId);
      return reply(null, 204);
    }
    goals = goals.map((x) => (x.id === goalId ? { ...x, ...(body as Partial<SampleGoal>) } : x));
    return reply(withProgress(goals.find((x) => x.id === goalId)!));
  }
  if (path === "/api/memory" || path.startsWith("/api/memory/")) return memoryResponse(path, method, body);
  if (path === "/api/schemes/answers") {
    if (method === "PUT") schemeAnswers = { ...NO_SCHEME_ANSWERS, ...(body as object), updated_at: new Date().toISOString() };
    if (method === "DELETE") { schemeAnswers = { ...NO_SCHEME_ANSWERS }; return Promise.resolve(new Response(null, { status: 204 })); }
    return reply(schemeAnswers);
  }
  if (path === "/api/documents/read") return documentResponse(String(body.kind));
  if (path === "/api/transactions/bulk") {
    const entries = (body.entries ?? []) as Omit<Row, "id" | "created_at" | "notes">[];
    entries.forEach((e, i) => rows.push({ ...e, notes: null, id: `d${Date.now()}${i}`, created_at: new Date().toISOString() }));
    return reply({ added: entries.length }, 201);
  }
  if (path === "/api/recurring/apply") return reply({ added: [] });
  if (path === "/api/recurring" && method === "GET") return reply({ rules: [...rules].sort((a, b) => Number(b.active) - Number(a.active) || a.next_on.localeCompare(b.next_on)) });
  if (path === "/api/recurring" && method === "POST") {
    const { start_on, ...rest } = body as unknown as Omit<Rule, "id" | "day_of_month" | "next_on" | "active"> & { start_on: string };
    const rule: Rule = { ...rest, id: `r${Date.now()}`, day_of_month: Number(start_on.slice(8, 10)), next_on: start_on, active: true };
    const added: Row[] = [];
    if (start_on <= todayISO()) {
      added.push({ id: `n${Date.now()}`, kind: rule.kind, amount: rule.amount, occurred_on: start_on, category: rule.category, description: rule.description, notes: null, created_at: new Date().toISOString(), recurring_id: rule.id });
      rows.push(...added);
      const [y, m] = start_on.split("-").map(Number);
      rule.next_on = `${shiftMonth(`${y}-${pad(m)}`, 1)}-${pad(Math.min(rule.day_of_month, 28))}`;
    }
    rules.push(rule);
    return reply({ rule, added }, 201);
  }
  if (path.startsWith("/api/recurring/")) {
    const id = path.split("/").pop();
    const rule = rules.find((r) => r.id === id);
    if (!rule) return reply({ detail: t("We couldn't find that repeating entry. It may have been deleted.") }, 404);
    if (method === "PUT") {
      Object.assign(rule, body);
      return reply({ rule, added: [] });
    }
    if (method === "DELETE") {
      rules = rules.filter((r) => r.id !== id);
      return reply(null, 204);
    }
  }
  if (path === "/api/budgets") {
    if (method === "PUT") budgets[month] = body.limits ?? [];
    return reply({ month, limits: budgets[month] ?? [] });
  }
  if (path === "/api/transactions" && method === "GET") {
    return reply({ month, entries: rows.filter((r) => r.occurred_on.startsWith(month)).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)), truncated: false });
  }
  if (path === "/api/transactions" && method === "POST") {
    const row = { ...(body as unknown as Row), id: `n${Date.now()}`, created_at: new Date().toISOString() };
    rows.push(row);
    return reply(row, 201);
  }
  if (path.startsWith("/api/transactions/")) {
    const id = path.split("/").pop();
    if (method === "PUT") {
      rows = rows.map((r) => (r.id === id ? { ...r, ...(body as Partial<Row>) } : r));
      return reply(rows.find((r) => r.id === id));
    }
    if (method === "DELETE") {
      rows = rows.filter((r) => r.id !== id);
      return reply(null, 204);
    }
  }
  return reply({ detail: t("This isn't available in the demo.") }, 404);
}

/** "What ArthSaathi remembers" in the demo: the same answers as the server, kept in the browser only. */
function memoryResponse(path: string, method: string, body: Record<string, unknown>): Promise<Response> {
  const shown = (m: SampleMemory) => ({ id: m.id, source: m.source, text: m.source === "noticed" ? t(m.text!) : m.text!, created_at: m.created_at });
  const answered = new Set(memories.map((m) => m.key));
  const notFound = () => reply({ detail: t("We couldn't find that. It may have been deleted.") }, 404);
  if (path === "/api/memory" && method === "GET") {
    return reply({
      memories: memories.filter((m) => m.text !== null).map(shown),
      suggestions: NOTICES.filter(([key]) => !answered.has(key)).map(([key, text]) => ({ key, text: t(text) })),
      limit: 30,
    });
  }
  if (path === "/api/memory" && method === "POST") {
    const m: SampleMemory = { id: `m${Date.now()}`, source: "you", text: String(body.text), key: null, created_at: new Date().toISOString() };
    memories.push(m);
    return reply(shown(m), 201);
  }
  if (path === "/api/memory" && method === "DELETE") {
    memories = memories.filter((m) => m.source === "noticed").map((m) => ({ ...m, text: null }));
    return reply(null, 204);
  }
  if (path === "/api/memory/suggestions") {
    const notice = NOTICES.find(([key]) => key === body.key);
    if (!notice) return reply({ detail: "That suggestion is no longer available." }, 404);
    const m: SampleMemory = { id: `m${Date.now()}`, source: "noticed", text: body.keep ? notice[1] : null, key: notice[0], created_at: new Date().toISOString() };
    memories.push(m);
    return reply({ memory: body.keep ? shown(m) : null });
  }
  const m = memories.find((x) => x.id === path.split("/").pop() && x.text !== null);
  if (!m) return notFound();
  if (method === "PUT") {
    m.text = String(body.text);
    return reply(shown(m));
  }
  if (method === "DELETE") {
    if (m.source === "you" && m.key === null) memories = memories.filter((x) => x !== m);
    else m.text = null;
    return reply(null, 204);
  }
  return notFound();
}

/** "Add from a document" in the demo: the chosen file is NOT read or sent anywhere. A sample result is shown instead. */
function documentResponse(kind: string): Promise<Response> {
  const today = new Date().getDate();
  const day = (d: number) => `${currentMonth()}-${pad(Math.max(1, Math.min(d, today)))}`;
  const found = (e: { kind: "income" | "expense"; amount: number; occurred_on: string; category: string; description: string }) => ({
    ...e, date_guessed: false,
    duplicate: rows.some((r) => r.occurred_on === e.occurred_on && r.amount === e.amount && r.kind === e.kind),
  });
  const entries =
    kind === "receipt" ? [found({ kind: "expense", amount: 1240, occurred_on: day(today), category: "groceries", description: "Big Bazaar" })]
    : kind === "salary_slip" ? [found({ kind: "income", amount: 32000, occurred_on: day(1), category: "salary", description: `Salary ${monthName(currentMonth())}` })]
    : [
        found({ kind: "income", amount: 32000, occurred_on: day(1), category: "salary", description: "Salary" }),
        found({ kind: "expense", amount: 9000, occurred_on: day(2), category: "rent", description: "Room rent" }),
        found({ kind: "expense", amount: 349, occurred_on: day(today - 2), category: "utilities", description: "Mobile recharge" }),
        found({ kind: "expense", amount: 180, occurred_on: day(today - 1), category: "transport", description: "Auto to office" }),
        found({ kind: "expense", amount: 620, occurred_on: day(today), category: "food", description: "Dinner with friends" }),
      ];
  return reply({ kind, entries, dropped: 0, truncated: false });
}
