import { ChevronLeft, ChevronRight, Ellipsis, Pencil, Plus, Repeat, ScanLine, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { DocumentReader } from "../documents/DocumentReader";
import { t } from "../i18n";
import { api, ApiError } from "../lib/api";
import { rupees } from "../profile/types";
import { AreaChart, CHART_COLOURS, Donut, Legend, type Segment } from "../ui/charts";
import { Button, Card, cn, Progress, Skeleton } from "../ui/components";
import { Sheet, useToast } from "../ui/overlays";
import { BudgetEditor } from "./BudgetEditor";
import { categoryIcon } from "./categoryIcons";
import { EntryForm } from "./EntryForm";
import { RecurringManager } from "./RecurringManager";
import {
  categoryLabel, currentMonth, dayHeading, monthLabel, shiftMonth, shortMonth, todayISO,
  type BudgetLimit, type Entry, type MonthTotal, type Summary,
} from "./types";

type Data = { summary: Summary; entries: Entry[]; truncated: boolean; budget: BudgetLimit[]; trend: MonthTotal[] | null };
type Panel = { type: "none" } | { type: "add" } | { type: "edit"; entry: Entry } | { type: "budget" } | { type: "recurring" } | { type: "document" };

/** English here; shown with t() so it follows the chosen language. */
const STATUS_TEXT = { ok: "On track", near: "Close to limit", over: "Over limit" };
const STATUS_COLOUR = { ok: "text-success", near: "text-warn", over: "text-danger" };
/** The two lines on the 6-month chart: money received (orange) and money spent (light grey, dashed). */
export function trendSeries(trend: MonthTotal[]) {
  return [
    { label: t("Received"), color: "#ff6a2b", values: trend.map((t) => t.income) },
    { label: t("Spent"), color: "#d6d3ce", values: trend.map((t) => t.expenses) },
  ];
}

/** Top 5 spending categories, and the rest grouped as "Everything else". */
export function spendingSegments(categories: Summary["categories"]): Segment[] {
  const top = categories.slice(0, 5).map((c, i) => ({ label: categoryLabel("expense", c.category), value: c.spent, color: CHART_COLOURS[i] }));
  const rest = categories.slice(5).reduce((s, c) => s + c.spent, 0);
  return rest > 0 ? [...top, { label: t("Everything else"), value: rest, color: CHART_COLOURS[5] }] : top;
}

/** Entries grouped by day, keeping their order (newest first). */
export function groupByDay(entries: Entry[]): { day: string; items: Entry[] }[] {
  const groups: { day: string; items: Entry[] }[] = [];
  for (const e of entries) {
    const last = groups[groups.length - 1];
    if (last && last.day === e.occurred_on) last.items.push(e);
    else groups.push({ day: e.occurred_on, items: [e] });
  }
  return groups;
}

export function MoneyPage(props: { startAdding?: boolean } = {}) {
  const thisMonth = currentMonth();
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [panel, setPanel] = useState<Panel>(props.startAdding ? { type: "add" } : { type: "none" });
  const [openRow, setOpenRow] = useState<string | null>(null); // which entry shows its Edit / Delete options
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [toast, showToast] = useToast();
  const latest = useRef(0); // ignore slow answers for a month the user already left

  const load = useCallback(async () => {
    const ticket = ++latest.current;
    setError("");
    try {
      const [summary, list, budget, trend] = await Promise.all([
        api<Summary>(`/money/summary?month=${month}`),
        api<{ entries: Entry[]; truncated: boolean }>(`/transactions?month=${month}`),
        api<{ limits: BudgetLimit[] }>(`/budgets?month=${month}`),
        // The chart is a bonus: if it fails, the rest of the page still works.
        api<MonthTotal[]>(`/money/trend?end=${month}&months=6`).catch(() => null),
      ]);
      if (ticket === latest.current) setData({ summary, entries: list.entries, truncated: list.truncated, budget: budget.limits, trend });
    } catch (e) {
      if (ticket === latest.current) setError(e instanceof ApiError ? e.message : t("Something went wrong. Please try again."));
    }
  }, [month]);

  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  const closePanel = useCallback(() => setPanel({ type: "none" }), []);

  /** Changing month closes any open form (it belonged to the month you were looking at). */
  function changeMonth(next: string) {
    closePanel();
    setOpenRow(null);
    setConfirmDelete(null);
    setMonth(next);
  }

  function saved(message: string) {
    closePanel();
    setOpenRow(null);
    showToast(message);
    load();
  }

  async function remove(id: string) {
    setDeleteError("");
    try {
      await api(`/transactions/${id}`, { method: "DELETE" });
      setConfirmDelete(null);
      setOpenRow(null);
      showToast(t("Entry deleted"));
      load();
    } catch (e) {
      setDeleteError(e instanceof ApiError ? e.message : t("Could not delete. Please try again."));
    }
  }

  const s = data?.summary;
  const hasTrendData = data?.trend?.some((t) => t.income > 0 || t.expenses > 0) ?? false;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">{t("My Money")}</h1>
        <nav aria-label={t("Choose month")} className="flex items-center gap-1 rounded-full border border-line bg-ink-850 p-1">
          <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-ink-800 hover:text-text active:scale-95"
            aria-label={t("Previous month")} onClick={() => changeMonth(shiftMonth(month, -1))}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <span className="min-w-36 text-center text-sm font-semibold">{monthLabel(month)}</span>
          <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-ink-800 hover:text-text active:scale-95 disabled:opacity-30 disabled:hover:bg-transparent"
            aria-label={t("Next month")} disabled={month >= thisMonth} onClick={() => changeMonth(shiftMonth(month, 1))}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </nav>
      </div>

      {error && (
        <Card role="alert" className="flex flex-col items-start gap-3">
          <p>{error}</p>
          <Button onClick={load}>{t("Try again")}</Button>
        </Card>
      )}

      {!data && !error && (
        <div role="status" aria-label={t("Loading your money")} className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            <Skeleton className="col-span-2 h-28 sm:col-span-1" />
            <Skeleton className="h-24 sm:h-28" />
            <Skeleton className="h-24 sm:h-28" />
          </div>
          <Skeleton className="h-11 w-56 rounded-full" />
          <Skeleton className="h-64" />
          <Skeleton className="h-48" />
        </div>
      )}

      {data && s && (
        <>
          {/* Phone: one wide card and two small ones side by side, so the summary fits on one screen. */}
          <section aria-label={t("Month summary")} className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            <Card variant="highlight" className="col-span-2 sm:col-span-3 lg:col-span-1">
              <p className="text-sm text-muted">{s.remaining < 0 ? t("Overspent") : t("Left")}</p>
              <p className={cn("mt-1 text-3xl font-semibold tracking-tight", s.remaining < 0 && "text-danger")}>{rupees(Math.abs(s.remaining))}</p>
              {s.savings_rate_percent !== null && s.remaining > 0 && (
                <p className="mt-2 text-sm text-success">{t("You kept {percent}% of what you received this month.", { percent: s.savings_rate_percent })}</p>
              )}
            </Card>
            <Card className="p-4 sm:p-5 lg:col-span-1">
              <p className="text-sm text-muted">{t("Received")}</p>
              <p className="mt-1 text-xl font-semibold sm:text-2xl">{rupees(s.total_income)}</p>
            </Card>
            <Card className="p-4 sm:p-5 lg:col-span-1">
              <p className="text-sm text-muted">{t("Spent")}</p>
              <p className="mt-1 text-xl font-semibold sm:text-2xl">{rupees(s.total_expenses)}</p>
              {s.comparison && s.comparison.expense_change !== 0 && (
                <p className="mt-1 text-xs text-muted">
                  {s.comparison.expense_change > 0
                    ? t("You spent {amount} more than last month.", { amount: rupees(Math.abs(s.comparison.expense_change)) })
                    : t("You spent {amount} less than last month.", { amount: rupees(Math.abs(s.comparison.expense_change)) })}
                </p>
              )}
            </Card>
          </section>

          <div className="flex flex-wrap gap-3">
            <Button variant="primary" onClick={() => setPanel({ type: "add" })}><Plus size={18} aria-hidden="true" />{t("Add entry")}</Button>
            <Button onClick={() => setPanel({ type: "document" })}><ScanLine size={16} aria-hidden="true" />{t("Add from a document")}</Button>
            <Button onClick={() => setPanel({ type: "budget" })}>{data.budget.length ? t("Edit budget") : t("Set budget")}</Button>
            <Button onClick={() => setPanel({ type: "recurring" })}><Repeat size={16} aria-hidden="true" />{t("Repeating entries")}</Button>
          </div>

          {(hasTrendData || s.categories.length > 0) && (
            <div className="grid gap-4 lg:grid-cols-5">
              {hasTrendData && data.trend && (
                <Card className={cn("flex flex-col gap-4", s.categories.length > 0 ? "lg:col-span-3" : "lg:col-span-5")}>
                  <h2 className="font-semibold">{t("Last 6 months")}</h2>
                  <AreaChart
                    label={t("Money received and spent over the last 6 months")}
                    labels={data.trend.map((t) => shortMonth(t.month))}
                    series={trendSeries(data.trend)}
                  />
                </Card>
              )}
              {s.categories.length > 0 && (
                <Card aria-label={t("Where your money went")} role="region" className={cn("flex flex-col gap-4", hasTrendData ? "lg:col-span-2" : "lg:col-span-5")}>
                  <h2 className="font-semibold">{t("Where your money went")}</h2>
                  <div className="flex flex-col items-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
                    <Donut
                      segments={spendingSegments(s.categories)}
                      label={t("Spending in {month}", { month: monthLabel(month) })}
                      size={150}
                      thickness={18}
                      center={<><span className="text-xs text-muted">{t("Spent")}</span><span className="font-semibold">{rupees(s.total_expenses)}</span></>}
                    />
                    <div className="w-full flex-1"><Legend segments={spendingSegments(s.categories)} /></div>
                  </div>
                </Card>
              )}
            </div>
          )}

          {s.budgets.length > 0 && (
            <section aria-label={t("Budget progress")}>
              <Card className="flex flex-col gap-5">
                <div>
                  <h2 className="font-semibold">{t("Budget")}</h2>
                  <p className="text-sm text-muted">
                    {s.budget_remaining >= 0
                      ? t("{amount} left of your {total} budget.", { amount: rupees(s.budget_remaining), total: rupees(s.budget_total) })
                      : t("{amount} over your {total} budget.", { amount: rupees(-s.budget_remaining), total: rupees(s.budget_total) })}
                  </p>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  {s.budgets.map((b) => (
                    <div key={b.category} className="flex flex-col gap-2 text-sm">
                      <div className="flex justify-between gap-2">
                        <span>{categoryLabel("expense", b.category)}</span>
                        <span className="text-muted">{t("{spent} of {limit}", { spent: rupees(b.spent), limit: rupees(b.limit) })}</span>
                      </div>
                      <Progress value={b.spent} max={b.limit} status={b.status} label={t("{category} budget used", { category: categoryLabel("expense", b.category) })} />
                      <span className={cn("text-xs", STATUS_COLOUR[b.status])}>
                        {b.remaining === 0 ? t("Limit reached") : t(STATUS_TEXT[b.status])} · {b.remaining >= 0 ? t("{amount} left", { amount: rupees(b.remaining) }) : t("{amount} over", { amount: rupees(-b.remaining) })}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </section>
          )}

          <section aria-label={t("Entries")}>
            <Card className="flex flex-col gap-4">
              <h2 className="font-semibold">{t("Entries")}</h2>
              {data.entries.length === 0 && (
                <p className="text-sm text-muted">
                  {t("Nothing recorded for {month} yet. Add what you received and what you spent to see where your money goes.", { month: monthLabel(month) })}
                </p>
              )}
              {data.truncated && <p className="text-sm text-muted">{t("Showing the latest 1,000 entries for this month.")}</p>}
              {groupByDay(data.entries).map((group) => (
                <div key={group.day} className="flex flex-col">
                  <h3 className="pb-1 text-xs font-semibold tracking-wide text-muted uppercase">{dayHeading(group.day)}</h3>
                  <ul className="flex flex-col divide-y divide-line">
                    {group.items.map((e) => {
                      const Icon = categoryIcon(e.kind, e.category);
                      const category = categoryLabel(e.kind, e.category);
                      const title = e.description || category;
                      const open = openRow === e.id;
                      return (
                        <li key={e.id} className="flex flex-col gap-2 py-3 text-sm">
                          <div className="flex items-center gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-ink-800 text-muted">
                              <Icon size={18} aria-hidden="true" />
                            </span>
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="flex min-w-0 items-center gap-1.5">
                                <span className="truncate font-medium">{title}</span>
                                {e.recurring_id && <Repeat size={12} className="shrink-0 text-muted" role="img" aria-label={t("Repeats every month")} />}
                              </span>
                              {e.description && <span className="truncate text-xs text-muted">{category}</span>}
                            </span>
                            <span className={cn("shrink-0 font-semibold", e.kind === "income" ? "text-success" : "text-text")}>
                              {e.kind === "income" ? "+" : "−"}{rupees(e.amount)}
                            </span>
                            <button
                              type="button"
                              aria-label={t("Options for {title}, {amount}", { title, amount: rupees(e.amount) })}
                              aria-expanded={open}
                              onClick={() => { setOpenRow(open ? null : e.id); setConfirmDelete(null); setDeleteError(""); }}
                              className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition hover:bg-ink-800 hover:text-text", open ? "bg-ink-800 text-text" : "text-muted")}
                            >
                              <Ellipsis size={18} aria-hidden="true" />
                            </button>
                          </div>
                          {open && confirmDelete !== e.id && (
                            <div className="flex justify-end gap-2">
                              <Button className="min-h-9 px-4" onClick={() => setPanel({ type: "edit", entry: e })}><Pencil size={14} aria-hidden="true" />{t("Edit")}</Button>
                              <Button variant="danger" className="min-h-9 px-4" onClick={() => setConfirmDelete(e.id)}><Trash2 size={14} aria-hidden="true" />{t("Delete")}</Button>
                            </div>
                          )}
                          {open && confirmDelete === e.id && (
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <span>{t("Delete this entry?")}</span>
                              <Button variant="danger" className="min-h-9 px-4" onClick={() => remove(e.id)}>{t("Yes, delete")}</Button>
                              <Button variant="ghost" className="min-h-9 px-4" onClick={() => { setConfirmDelete(null); setDeleteError(""); }}>{t("No")}</Button>
                              {deleteError && <span role="alert" className="text-danger">{deleteError}</span>}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </Card>
          </section>
        </>
      )}

      {/* Forms open as pop-ups, so the page underneath stays where it was. */}
      {panel.type === "add" && (
        <Sheet title={t("Add an entry")} onClose={closePanel}>
          <EntryForm defaultDate={month === thisMonth ? todayISO() : `${month}-01`} onSaved={(repeating) => saved(repeating ? t("Repeating entry saved") : t("Entry added"))} onCancel={closePanel} />
        </Sheet>
      )}
      {panel.type === "edit" && (
        <Sheet title={t("Change entry")} onClose={closePanel}>
          <EntryForm editing={panel.entry} defaultDate={panel.entry.occurred_on} onSaved={() => saved(t("Entry updated"))} onCancel={closePanel} />
        </Sheet>
      )}
      {panel.type === "budget" && data && (
        <Sheet title={t("Budget for {month}", { month: monthLabel(month) })} onClose={closePanel}>
          <BudgetEditor month={month} current={data.budget} onSaved={() => saved(t("Budget saved"))} onCancel={closePanel} />
        </Sheet>
      )}
      {panel.type === "document" && (
        <Sheet title={t("Add from a document")} onClose={closePanel}>
          <DocumentReader onSaved={saved} onCancel={closePanel} />
        </Sheet>
      )}
      {panel.type === "recurring" && (
        <Sheet title={t("Repeating entries")} onClose={closePanel}>
          <RecurringManager onClose={closePanel} onChanged={(message) => { showToast(message); load(); }} />
        </Sheet>
      )}
      {toast}
    </div>
  );
}
