import { useId, useState, type FormEvent } from "react";
import { t } from "../i18n";
import { api, ApiError } from "../lib/api";
import { Button, cn, fieldClass } from "../ui/components";
import { AmountInput, DateField, selectClass } from "../ui/fields";
import { VoicePanel } from "../voice/VoicePanel";
import { dayText, lastStartDate } from "./recurring";
import { parseSpokenEntry } from "./spokenEntry";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, MAX_ENTRY, todayISO, type Entry, type EntryInput, type Kind } from "./types";

/**
 * The form for adding a new entry, or changing one (when `editing` is given). Shown inside a pop-up.
 * When adding, "Repeat every month" saves it as a repeating entry instead (salary, rent, EMIs, bills):
 * onSaved(true) is called then.
 */
export function EntryForm(props: { editing?: Entry; defaultDate: string; repeat?: boolean; onSaved: (repeating?: boolean) => void; onCancel: () => void }) {
  const e = props.editing;
  const [kind, setKind] = useState<Kind>(e?.kind ?? "expense");
  const [amount, setAmount] = useState(e ? String(e.amount) : "");
  const [category, setCategory] = useState(e?.category ?? "");
  const [date, setDate] = useState(e?.occurred_on ?? props.defaultDate);
  const [description, setDescription] = useState(e?.description ?? "");
  const [notes, setNotes] = useState(e?.notes ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [repeat, setRepeat] = useState(!e && Boolean(props.repeat));
  const ids = { amount: useId(), category: useId(), date: useId(), description: useId(), notes: useId(), repeat: useId() };
  const categories = kind === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const today = todayISO();
  const latest = repeat ? lastStartDate() : today; // a repeating entry may start on a later date

  function switchKind(next: Kind) {
    setKind(next);
    setCategory(""); // categories differ for money in and money out
  }

  // Voice: "petrol pe 200 kharch kiye" fills the boxes below. Nothing is saved until the person presses Save.
  const [heard, setHeard] = useState("");
  function onHeard(text: string) {
    const spoken = parseSpokenEntry(text);
    setHeard(text);
    if (spoken.kind && spoken.kind !== kind) switchKind(spoken.kind);
    if (spoken.amount !== null) setAmount(String(spoken.amount));
    if (spoken.category) setCategory(spoken.category);
    if (spoken.description) setDescription(spoken.description);
    if (spoken.daysAgo !== null) {
      const now = new Date();
      setDate(todayISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() - spoken.daysAgo)));
    }
    if (spoken.monthly) setRepeat(true);
    if (spoken.amount === null) setError(t("I couldn't hear the amount. Please type it."));
    else if (!spoken.category) setError(t("Please choose a category."));
    else setError("");
  }

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    if (saving) return;
    const value = Number(amount);
    if (!amount || value <= 0) return setError(t("Please enter an amount more than ₹0."));
    if (value > MAX_ENTRY) return setError(t("That amount looks too large. Please check it."));
    if (!category) return setError(t("Please choose a category."));
    if (!date) return setError(t("Please choose a date."));
    if (!repeat && date > today) return setError(t("The date can't be in the future."));
    if (repeat && date > latest) return setError(t("The first date must be within a year from today."));
    setError("");
    setSaving(true);
    if (repeat) {
      try {
        await api("/recurring", { method: "POST", body: { kind, amount: value, category, description: description.trim() || null, start_on: date } });
        props.onSaved(true);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t("Something went wrong. Please try again."));
        setSaving(false);
      }
      return;
    }
    const body: EntryInput = {
      kind, amount: value, category, occurred_on: date,
      description: description.trim() || null, notes: notes.trim() || null,
    };
    try {
      await api(e ? `/transactions/${e.id}` : "/transactions", { method: e ? "PUT" : "POST", body });
      props.onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Something went wrong. Please try again."));
      setSaving(false);
    }
  }

  const toggle = (value: Kind, text: string) => (
    <label
      className={cn(
        "flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-full text-sm transition",
        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
        kind === value ? "bg-ink-800 font-semibold text-text shadow-soft" : "text-muted hover:text-text",
      )}
    >
      <input type="radio" name="kind" className="sr-only" checked={kind === value} onChange={() => switchKind(value)} />
      {text}
    </label>
  );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate aria-label={e ? t("Change entry") : t("Add entry")}>
      {!e && (
        <VoicePanel
          onHeard={onHeard}
          heard={heard}
          exampleEnglish={t("Like: \"Spent 200 on petrol\" or \"Salary 30,000 aayi\"")}
          exampleHindi='जैसे: "पेट्रोल पर 200 खर्च किए" या "सैलरी 30000 आई"'
        />
      )}
      <fieldset className="flex gap-1 rounded-full border border-line bg-ink-950 p-1">
        <legend className="sr-only">{t("Money in or out?")}</legend>
        {toggle("expense", t("I spent"))}
        {toggle("income", t("I received"))}
      </fieldset>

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
          <label htmlFor={ids.date}>{repeat ? t("First date") : t("Date")}</label>
          <DateField id={ids.date} value={date} max={latest} min="2000-01-01" onChange={setDate} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor={ids.description}>{t("What was it for?")} <span className="text-muted">{t("(optional)")}</span></label>
        <input id={ids.description} className={fieldClass} maxLength={120} value={description} placeholder={t("Lunch with friends")} onChange={(ev) => setDescription(ev.target.value)} />
      </div>

      {!e && (
        <div className="flex flex-col gap-1 rounded-2xl border border-line bg-ink-950 p-3 text-sm">
          <label htmlFor={ids.repeat} className="flex min-h-8 cursor-pointer items-center gap-3 font-medium">
            <input id={ids.repeat} type="checkbox" className="h-5 w-5 accent-[var(--color-accent)]" checked={repeat} onChange={(ev) => setRepeat(ev.target.checked)} />
            {t("Repeat every month")}
          </label>
          <p className="pl-8 text-xs text-muted">
            {repeat && date
              ? t("ArthSaathi will add it by itself on the {day} of every month. Good for salary, rent, EMIs and bills.", { day: dayText(Number(date.slice(8, 10))) })
              : t("For salary, rent, EMIs and bills that come every month.")}
          </p>
        </div>
      )}

      {!repeat && <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor={ids.notes}>{t("Notes")} <span className="text-muted">{t("(optional)")}</span></label>
        <textarea id={ids.notes} className={`${fieldClass} py-2.5`} maxLength={500} rows={2} value={notes} onChange={(ev) => setNotes(ev.target.value)} />
      </div>}

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex gap-2 pt-1">
        <Button variant="ghost" onClick={props.onCancel}>{t("Cancel")}</Button>
        <Button type="submit" variant="primary" disabled={saving} className="flex-1">
          {saving ? t("Saving...") : e ? t("Save changes") : t("Add")}
        </Button>
      </div>
    </form>
  );
}
