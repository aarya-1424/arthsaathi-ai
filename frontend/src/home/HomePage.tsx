import { ArrowRight, Plus, Sparkles } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { ApiError } from "../lib/api";
import { trendSeries } from "../money/MoneyPage";
import { currentMonth, monthLabel, shortMonth } from "../money/types";
import { rupees, type Profile } from "../profile/types";
import { UdhaarHomeCard } from "../udhaar/UdhaarHomeCard";
import { AreaChart } from "../ui/charts";
import { Button, Card, cn, CountUpRupees, Progress, Skeleton } from "../ui/components";
import { useDemo } from "../demo/demoContext";
import { t } from "../i18n";
import { aiReady, useAiInsights } from "./aiInsights";
import { AiOptIn } from "./AiOptIn";
import { fetchDashboard, type Dashboard } from "./dashboard";

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? t("Good morning") : h < 17 ? t("Good afternoon") : t("Good evening");
}

const DOT = { good: "bg-success", info: "bg-muted", warn: "bg-warn" };
const linkClass = "flex items-center gap-1 text-sm text-muted transition hover:text-text";

/**
 * Home: the dashboard. Every number here comes from the server, worked out from the user's own
 * entries, budgets, goals and profile. Nothing is invented; empty parts say how to start.
 * The insights start as the server's plain-rule sentences. If the person has turned AI on, they are
 * swapped for AI-written ones (already checked by the server) as soon as those arrive.
 */
export function HomePage(props: { profile: Profile }) {
  const { session } = useAuth();
  const navigate = useNavigate();
  const month = currentMonth();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const ai = useAiInsights(month);
  const demo = useDemo();

  const load = useCallback(() => {
    setError("");
    fetchDashboard(month)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : t("Something went wrong. Please try again.")));
  }, [month]);

  useEffect(load, [load]);

  const name = props.profile.display_name || session?.user.email?.split("@")[0] || t("there");
  const addEntry = () => navigate("/money", { state: { add: true } });
  const s = data?.summary;
  const empty = s?.entry_count === 0;
  const hasTrend = data?.trend.some((t) => t.income > 0 || t.expenses > 0) ?? false;
  const p = data?.profile;
  const emi = p?.monthly_emi ?? 0;
  // Small cards under the big one: Received, Spent, plus Budget and EMIs when they exist (2, 3 or 4 cards).
  const extras = (s && s.budget_total > 0 ? 1 : 0) + (emi > 0 ? 1 : 0);
  const loneCard = extras === 1 ? "col-span-2 sm:col-span-1" : ""; // a third card fills the row on phones
  const fromAi = aiReady(ai);
  const insights = fromAi ? ai.insights : data?.insights ?? [];
  // Ask once, and only when AI is set up on the server. "Not now" is remembered.
  const askAboutAi = ai?.status === "off" && ai.available && !ai.decided;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-sm text-muted">{greeting()}</p>
        <h1 className="text-3xl font-semibold">{name}</h1>
        <p className="mt-1 text-muted">{t("Let's make your money work better for you.")}</p>
      </div>

      {error && (
        <Card role="alert" className="flex flex-col items-start gap-3">
          <p>{error}</p>
          <Button onClick={load}>{t("Try again")}</Button>
        </Card>
      )}
      {!data && !error && (
        <div role="status" aria-label={t("Loading your dashboard")} className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <Skeleton className="col-span-2 h-32" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
          <Skeleton className="h-40" />
          <Skeleton className="h-72" />
        </div>
      )}

      {data && s && empty && (
        <section aria-label={t("This month")} className="flex flex-col gap-3 sm:gap-4">
          <Card variant="highlight" className="flex flex-col items-start gap-4">
            <div>
              <p className="text-sm text-muted">{monthLabel(month)}</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight">{t("Let's start your month")}</p>
              <p className="mt-1 text-sm text-muted">{t("Add the money you received and spent. Rough amounts are fine. Your numbers and charts will appear here.")}</p>
            </div>
            <Button variant="primary" onClick={addEntry}><Plus size={18} aria-hidden="true" />{t("Add your first entry")}</Button>
          </Card>
          {p && (
            <Card className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-semibold">{t("Your usual month")}</h2>
                <span className="text-xs text-muted">{t("From your profile")}</span>
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
                <Fact label={t("Income")} value={rupees(p.monthly_income)} />
                <Fact label={t("Expenses")} value={rupees(p.monthly_expenses)} />
                {p.monthly_savings !== null && <Fact label={t("Savings")} value={rupees(p.monthly_savings)} />}
                {emi > 0 && <Fact label={t("Loan EMIs")} value={rupees(emi)} />}
              </dl>
            </Card>
          )}
        </section>
      )}

      {data && s && !empty && (
        <section aria-label={t("This month")} className={cn("grid grid-cols-2 gap-3 sm:gap-4", extras === 1 && "sm:grid-cols-3")}>
          <Card variant="highlight" className="col-span-full">
            <p className="text-sm text-muted">{s.remaining < 0 ? t("Overspent in {month}", { month: monthLabel(month) }) : t("Left in {month}", { month: monthLabel(month) })}</p>
            <CountUpRupees value={s.remaining} className={cn("mt-1 block text-4xl font-semibold tracking-tight", s.remaining < 0 && "text-danger")} />
            {s.savings_rate_percent !== null && s.remaining > 0 && (
              <p className="mt-2 text-sm text-success">{t("You kept {percent}% of what you received.", { percent: s.savings_rate_percent })}</p>
            )}
          </Card>
          <Card className="p-4 sm:p-5">
            <p className="text-sm text-muted">{t("Received")}</p>
            <p className="mt-1 text-xl font-semibold sm:text-2xl">{rupees(s.total_income)}</p>
          </Card>
          <Card className="p-4 sm:p-5">
            <p className="text-sm text-muted">{t("Spent")}</p>
            <p className="mt-1 text-xl font-semibold sm:text-2xl">{rupees(s.total_expenses)}</p>
          </Card>
          {s.budget_total > 0 && (
            <Card className={cn("p-4 sm:p-5", loneCard)}>
              <p className="text-sm text-muted">{s.budget_remaining >= 0 ? t("Budget left") : t("Over budget")}</p>
              <p className={cn("mt-1 text-xl font-semibold sm:text-2xl", s.budget_remaining < 0 && "text-danger")}>{rupees(Math.abs(s.budget_remaining))}</p>
              <p className="mt-1 text-xs text-muted">{t("of your {amount} budget", { amount: rupees(s.budget_total) })}</p>
            </Card>
          )}
          {emi > 0 && (
            <Card className={cn("p-4 sm:p-5", loneCard)}>
              <p className="text-sm text-muted">{t("Loan EMIs")}</p>
              <p className="mt-1 text-xl font-semibold sm:text-2xl">{rupees(emi)}</p>
              <p className="mt-1 text-xs text-muted">{t("a month, from your profile")}</p>
            </Card>
          )}
        </section>
      )}

      {data && <UdhaarHomeCard />}

      {data && askAboutAi && <AiOptIn />}

      {data && insights.length > 0 && (
        <section aria-labelledby="insights-title">
          <Card className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <h2 id="insights-title" className="font-semibold">{t("What your numbers say")}</h2>
              {fromAi && (
                <span className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-ink-800 px-2.5 py-1 text-xs text-muted">
                  <Sparkles size={12} aria-hidden="true" className="text-accent" />{t("Written by AI")}
                </span>
              )}
            </div>
            <ul className="flex flex-col gap-4">
              {insights.map((i) => (
                <li key={i.id} className="flex gap-3">
                  <span aria-hidden="true" className={cn("mt-2 h-2 w-2 shrink-0 rounded-full", DOT[i.tone])} />
                  <span className="flex flex-col gap-0.5">
                    <span className="text-sm">{i.text}</span>
                    <span className="text-xs text-muted">{i.basis}</span>
                  </span>
                </li>
              ))}
            </ul>
            {fromAi && (
              <p className="border-t border-line pt-3 text-xs text-muted">
                {demo
                  ? t("In the demo these are sample AI insights. In your own account, AI writes them from your numbers and ArthSaathi checks every amount. This is not financial advice.")
                  : t("AI chose and worded these from your own numbers. ArthSaathi checked every amount against your records. This is not financial advice.")}
              </p>
            )}
          </Card>
        </section>
      )}

      {data && (
        <section aria-labelledby="goals-title">
          <Card className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <h2 id="goals-title" className="font-semibold">{t("Your goals")}</h2>
              {data.goals.active_count + data.goals.reached_count > 0 && (
                <Link to="/goals" className={linkClass}>{t("All goals")} <ArrowRight size={14} aria-hidden="true" /></Link>
              )}
            </div>
            {data.goals.active.length > 0 && (
              <ul className="flex flex-col gap-4">
                {data.goals.active.map((g) => (
                  <li key={g.id} className="flex flex-col gap-2 text-sm">
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                      <span className="truncate font-medium">{g.name}</span>
                      <span className="shrink-0 text-muted">{t("{saved} of {target} · {percent}%", { saved: rupees(g.saved_amount), target: rupees(g.target_amount), percent: g.progress_percent })}</span>
                    </div>
                    <Progress value={g.saved_amount} max={g.target_amount} status="accent" label={t("{name} progress", { name: g.name })} />
                  </li>
                ))}
              </ul>
            )}
            {data.goals.active_count > data.goals.active.length && (
              <p className="text-xs text-muted">{t("And {count} more in progress.", { count: data.goals.active_count - data.goals.active.length })}</p>
            )}
            {data.goals.active_count === 0 && data.goals.reached_count > 0 && (
              <p className="text-sm text-success">
                {data.goals.reached_count === 1 ? t("You've reached your goal.") : t("You've reached all {count} of your goals.", { count: data.goals.reached_count })}
              </p>
            )}
            {data.goals.active_count + data.goals.reached_count === 0 && (
              <div className="flex flex-col items-start gap-3">
                <p className="text-sm text-muted">{t("No goals yet. Give your savings a purpose, like an emergency fund or a laptop.")}</p>
                <Button onClick={() => navigate("/goals")}><Plus size={16} aria-hidden="true" />{t("Create a goal")}</Button>
              </div>
            )}
          </Card>
        </section>
      )}

      {data && hasTrend && (
        <Card className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{t("Last 6 months")}</h2>
            <Link to="/money" className={linkClass}>{t("My Money")} <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
          <AreaChart
            label={t("Money received and spent over the last 6 months")}
            labels={data.trend.map((t) => shortMonth(t.month))}
            series={trendSeries(data.trend)}
          />
        </Card>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="mt-0.5 font-semibold">{value}</dd>
    </div>
  );
}
