import { Pause, Pencil, Play, Plus, Repeat, Trash2 } from "lucide-react";
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { t } from "../i18n";
import { api, ApiError } from "../lib/api";
import { rupees } from "../profile/types";
import { Button, cn, fieldClass, Skeleton } from "../ui/components";
import { AmountInput, selectClass } from "../ui/fields";
import { categoryIcon } from "./categoryIcons";
import { EntryForm } from "./EntryForm";
import { addedMessage, dayText, everyMonth, ruleTitle, shortDate, type Applied, type RecurringRule } from "./recurring";
import { categoryLabel, EXPENSE_CATEGORIES, INCOME_CATEGORIES, MAX_ENTRY, todayISO } from "./types";

type View = { type: "list" } | { type: "add" } | { type: "edit"; rule: RecurringRule };
type Saved = { rule: RecurringRule } & Applied;

/**
 * The list of repeating entries (salary, rent, EMIs, bills), shown in a pop-up from My Money.
 * Changing one only changes future entries; entries already added stay as they are.
 * `onChanged` tells My Money to show a message and load again (new entries may have been added).
 */
export function RecurringManager(props: { onChanged: (message: string) => void; onClose: () => void }) {
  const [rules, setRules] = useState<RecurringRule[] | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>({ type: "list" });
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; text: string } | null>(null);
  const { onChanged } = props;

  const load = useCallback(async () => {
    setError("");
    try {
      setRules((await api<{ rules: RecurringRule[] }>("/recurring")).rules);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Something went wrong. Please try again."));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const done = useCallback((message: string, added: Applied["added"] = []) => {
    setView({ type: "list" });
    setConfirmDelete(null);
    onChanged(addedMessage(added) ?? message);
    load();
  }, [load, onChanged]);

  async function pauseOrResume(r: RecurringRule) {
    setRowError(null);
    try {
      const { added } = await api<Saved>(`/recurring/${r.id}`, {
        method: "PUT",
        body: { kind: r.kind, amount: r.amount, category: r.category, description: r.description, day_of_month: r.day_of_month, active: !r.active },
      });
      done(r.active ? t("Paused. Nothing will be added until you resume it.") : t("Resumed"), added);
    } catch (e) {
      setRowError({ id: r.id, text: e instanceof ApiError ? e.message : t("Something went wrong. Please try again.") });
    }
  }

  async function remove(r: RecurringRule) {
    setRowError(null);
    try {
      await api(`/recurring/${r.id}`, { method: "DELETE" });
      done(t("Repeating entry deleted"));
    } catch (e) {
      setRowError({ id: r.id, text: e instanceof ApiError ? e.message : t("Could not delete. Please try again.") });
    }
  }

  if (view.type === "add") {
    return <EntryForm repeat defaultDate={todayISO()} onSaved={() => done(t("Repeating entry saved"))} onCancel={() => setView({ type: "list" })} />;
  }
  if (view.type === "edit") {
    return <RuleForm rule={view.rule} onSaved={(added) => done(t("Changes saved. They apply from the next entry."), added)} onCancel={() => setView({ type: "list" })} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        {t("Add salary, rent, EMIs or bills once. ArthSaathi adds them to My Money by itself every month, on their date.")}
      </p>
      {error && (
        <div role="alert" className="flex flex-col items-start gap-2 text-sm">
          <p>{error}</p>
          <Button onClick={load}>{t("Try again")}</Button>
        </div>
      )}
      {!rules && !error && <div role="status" aria-label={t("Loading repeating entries")} className="flex flex-col gap-2"><Skeleton className="h-16" /><Skeleton className="h-16" /></div>}
      {rules && rules.length === 0 && <p className="text-sm">{t("Nothing repeats yet.")}</p>}
      {rules && rules.length > 0 && (
        <ul className="flex flex-col divide-y divide-line" aria-label={t("Repeating entries")}>
          {rules.map((r) => {
            const Icon = categoryIcon(r.kind, r.category);
            const title = ruleTitle(r);
            return (
              <li key={r.id} className="flex flex-col gap-2 py-3 text-sm">
                <div className={cn("flex items-center gap-3", !r.active && "opacity-60")}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-ink-800 text-muted">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{title}</span>
                    <span className="truncate text-xs text-muted">
                      {r.active ? `${everyMonth(r.day_of_month)} · ${t("Next: {date}", { date: shortDate(r.next_on) })}` : t("Paused")}
                    </span>
                  </span>
                  <span className={cn("shrink-0 font-semibold", r.kind === "income" ? "text-success" : "text-text")}>
                    {r.kind === "income" ? "+" : "−"}{rupees(r.amount)}
                  </span>
                </div>
                {confirmDelete === r.id ? (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <span>{t("Stop this repeating entry? Entries already added will stay.")}</span>
                    <Button variant="danger" className="min-h-9 px-4" onClick={() => remove(r)}>{t("Yes, delete")}</Button>
                    <Button variant="ghost" className="min-h-9 px-4" onClick={() => setConfirmDelete(null)}>{t("No")}</Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button className="min-h-9 px-3" aria-label={t("Change {title}", { title })} onClick={() => setView({ type: "edit", rule: r })}>
                      <Pencil size={14} aria-hidden="true" />{t("Edit")}
                    </Button>
                    <Button className="min-h-9 px-3" aria-label={r.active ? t("Pause {title}", { title }) : t("Resume {title}", { title })} onClick={() => pauseOrResume(r)}>
                      {r.active ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}{r.active ? t("Pause") : t("Resume")}
                    </Button>
                    <Button variant="danger" className="min-h-9 px-3" aria-label={t("Delete {title}", { title })} onClick={() => setConfirmDelete(r.id)}>
                      <Trash2 size={14} aria-hidden="true" />{t("Delete")}
                    </Button>
                  </div>
                )}
                {rowError?.id === r.id && <p role="alert" className="text-right text-danger">{rowError.text}</p>}
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex gap-2 pt-1">
        <Button variant="ghost" onClick={props.onClose}>{t("Close")}</Button>
        <Button variant="primary" className="flex-1" onClick={() => setView({ type: "add" })}>
          <Plus size={16} aria-hidden="true" />{t("Add a repeating entry")}
        </Button>
      </div>
    </div>
  );
}

/** Change a repeating entry: amount, category, what it's for, and the day of the month. */
function RuleForm(props: { rule: RecurringRule; onSaved: (added: Applied["added"]) => void; onCancel: () => void }) {
  const r = props.rule;
  const [amount, setAmount] = useState(String(r.amount));
  const [category, setCategory] = useState(r.category);
  const [description, setDescription] = useState(r.description ?? "");
  const [day, setDay] = useState(r.day_of_month);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const ids = { amount: useId(), category: useId(), day: useId(), description: useId() };
  const categories = r.kind === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    if (saving) return;
    const value = Number(amount);
    if (!amount || value <= 0) return setError(t("Please enter an amount more than ₹0."));
    if (value > MAX_ENTRY) return setError(t("That amount looks too large. Please check it."));
    if (!category) return setError(t("Please choose a category."));
    setError("");
    setSaving(true);
    try {
      const { added } = await api<Saved>(`/recurring/${r.id}`, {
        method: "PUT",
        body: { kind: r.kind, amount: value, category, description: description.trim() || null, day_of_month: day, active: r.active },
      });
      props.onSaved(added);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Something went wrong. Please try again."));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4" aria-label={t("Change repeating entry")}>
      <p className="flex items-center gap-2 text-sm text-muted">
        <Repeat size={14} aria-hidden="true" />
        {r.kind === "income" ? t("Money received every month") : t("Money spent every month")} · {categoryLabel(r.kind, r.category)}
      </p>
      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor={ids.amount}>{t("Amount")}</label>
        <AmountInput id={ids.amount} value={amount} onChange={setAmount} placeholder="0" className="min-h-14 text-2xl font-semibold" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5 text-sm">
          <label htmlFor={ids.category}>{t("Category")}</label>
          <select id={ids.category} className={selectClass} value={category} onChange={(ev) => setCategory(ev.target.value)}>
            <option value="">{t("Choose one")}</option>
            {categories.map((c) => <option key={c.value} value={c.value}>{t(c.label)}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1.5 text-sm">
          <label htmlFor={ids.day}>{t("Day of the month")}</label>
          <select id={ids.day} className={selectClass} value={day} onChange={(ev) => setDay(Number(ev.target.value))}>
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{dayText(d)}</option>)}
          </select>
        </div>
      </div>
      {day > 28 && <p className="text-xs text-muted">{t("In shorter months, it is added on the last day.")}</p>}
      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor={ids.description}>{t("What is it for?")} <span className="text-muted">{t("(optional)")}</span></label>
        <input id={ids.description} className={fieldClass} maxLength={120} value={description} onChange={(ev) => setDescription(ev.target.value)} />
      </div>
      <p className="text-xs text-muted">{t("Entries already added stay as they are. Edit them in My Money if needed.")}</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex gap-2 pt-1">
        <Button variant="ghost" onClick={props.onCancel}>{t("Back")}</Button>
        <Button type="submit" variant="primary" disabled={saving} className="flex-1">{saving ? t("Saving...") : t("Save changes")}</Button>
      </div>
    </form>
  );
}
