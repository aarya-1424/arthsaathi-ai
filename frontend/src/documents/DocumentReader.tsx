import { Camera, FileText, FileUp, Landmark, Pencil, Receipt, ShieldCheck } from "lucide-react";
import { useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useDemo } from "../demo/demoContext";
import { t } from "../i18n";
import { api, ApiError } from "../lib/api";
import { categoryLabel, dayLabel, EXPENSE_CATEGORIES, INCOME_CATEGORIES, MAX_ENTRY, todayISO, type Kind } from "../money/types";
import { rupees } from "../profile/types";
import { Button, cn, fieldClass } from "../ui/components";
import { AmountInput, DateField, selectClass } from "../ui/fields";
import { CannotRead, NeedsPassword, readFiles, type DocumentContent } from "./readFile";

export type DocumentKind = "receipt" | "statement" | "salary_slip";
export type FoundEntry = {
  kind: Kind;
  amount: number;
  occurred_on: string;
  category: string;
  description: string | null;
  date_guessed: boolean; // the document had no date, so today was used
  duplicate: boolean; // an entry like this is already in My Money
};
type ReadResult = { kind: DocumentKind; entries: FoundEntry[]; dropped: number; truncated: boolean };
type Row = FoundEntry & { id: number; selected: boolean };

type Step =
  | { name: "choose" }
  | { name: "password"; files: File[]; wrong: boolean }
  | { name: "reading" }
  | { name: "review"; rows: Row[]; dropped: number; truncated: boolean };

const KINDS: { value: DocumentKind; icon: typeof Receipt; title: string; hint: string }[] = [
  { value: "receipt", icon: Receipt, title: "Bill or receipt", hint: "A shop bill, electricity bill or medical bill. Adds one entry." },
  { value: "statement", icon: Landmark, title: "Bank or UPI statement", hint: "A statement from your bank, PhonePe, Google Pay or Paytm. Adds many entries at once." },
  { value: "salary_slip", icon: FileText, title: "Salary slip", hint: "Adds your take-home salary as money received." },
];

const FILE_PROBLEMS: Record<CannotRead["reason"], string> = {
  type: "Please choose a photo (JPG or PNG) or a PDF.",
  size: "That file is too large. Please choose a smaller one.",
  count: "Please choose one PDF, or up to 3 photos.",
  broken: "We couldn't open that file. Please try another one, or take a photo.",
};

/** What the person sees after choosing: the totals of the ticked rows. */
export function totals(rows: { selected: boolean; kind: Kind; amount: number }[]) {
  const chosen = rows.filter((r) => r.selected);
  const sum = (kind: Kind) => chosen.filter((r) => r.kind === kind).reduce((s, r) => s + r.amount, 0);
  return { count: chosen.length, spent: sum("expense"), received: sum("income") };
}

/**
 * "Add from a document": the person chooses a bill, a statement or a salary slip, ArthSaathi reads it,
 * and the person checks the list before anything is saved. The document itself is never stored.
 */
export function DocumentReader(props: { onSaved: (message: string) => void; onCancel: () => void }) {
  const [kind, setKind] = useState<DocumentKind>("receipt");
  const [step, setStep] = useState<Step>({ name: "choose" });
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const cameraInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const groupId = useId();
  const demo = useDemo();

  async function read(files: File[], password?: string) {
    setError("");
    setStep({ name: "reading" });
    let content: DocumentContent;
    try {
      content = await readFiles(files, password);
    } catch (e) {
      if (e instanceof NeedsPassword) return setStep({ name: "password", files, wrong: e.wrong });
      setError(t(FILE_PROBLEMS[e instanceof CannotRead ? e.reason : "broken"]));
      return setStep({ name: "choose" });
    }
    await send(content);
  }

  async function send(content: DocumentContent) {
    setError("");
    setStep({ name: "reading" });
    try {
      const result = await api<ReadResult>("/documents/read", { method: "POST", body: { kind, ...content } });
      const rows = result.entries.map((e, id) => ({ ...e, id, selected: !e.duplicate }));
      setEditing(rows.length === 1 ? 0 : null);
      setStep({ name: "review", rows, dropped: result.dropped, truncated: result.truncated });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Something went wrong. Please try again."));
      setStep({ name: "choose" });
    }
  }

  function onChosen(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ""; // so the same file can be chosen again
    if (files.length) read(files);
  }

  if (step.name === "reading") {
    return (
      <div role="status" className="flex flex-col items-center gap-3 py-10 text-center">
        <span className="h-10 w-10 animate-spin rounded-full border-2 border-line border-t-accent" aria-hidden="true" />
        <p className="font-semibold">{t("Reading your document...")}</p>
        <p className="text-sm text-muted">{t("This can take up to a minute. Please keep this open.")}</p>
      </div>
    );
  }

  if (step.name === "password") {
    return <PasswordForm wrong={step.wrong} onOpen={(password) => read(step.files, password)} onBack={() => setStep({ name: "choose" })} />;
  }

  if (step.name === "review") {
    const { rows } = step;
    const sum = totals(rows);
    const change = (id: number, patch: Partial<Row>) => setStep({ ...step, rows: rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

    const save = async () => {
      if (saving || sum.count === 0) return;
      const chosen = rows.filter((r) => r.selected);
      if (chosen.some((r) => !(r.amount > 0 && r.amount <= MAX_ENTRY))) return setError(t("Please enter an amount more than ₹0."));
      if (chosen.some((r) => !r.occurred_on || r.occurred_on > todayISO())) return setError(t("A date can't be in the future. Please check the dates."));
      setError("");
      setSaving(true);
      try {
        await api("/transactions/bulk", {
          method: "POST",
          body: { entries: chosen.map(({ kind: k, amount, occurred_on, category, description }) => ({ kind: k, amount, occurred_on, category, description: description?.trim() || null })) },
        });
        props.onSaved(sum.count === 1 ? t("Entry added from your document") : t("{count} entries added from your document", { count: sum.count }));
      } catch (e) {
        setError(e instanceof ApiError ? e.message : t("Something went wrong. Please try again."));
        setSaving(false);
      }
    };

    if (rows.length === 0) {
      return (
        <div className="flex flex-col gap-4">
          <p>{t("We couldn't find any entry in this document.")}</p>
          <p className="text-sm text-muted">{t("Check that you chose the right kind of document, or try a clearer photo. You can always add the entry by typing.")}</p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={props.onCancel}>{t("Close")}</Button>
            <Button variant="primary" className="flex-1" onClick={() => setStep({ name: "choose" })}>{t("Try another document")}</Button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-4">
        <div>
          <p className="font-semibold">{rows.length === 1 ? t("We found 1 entry. Please check it.") : t("We found {count} entries. Please check them.", { count: rows.length })}</p>
          <p className="mt-1 text-sm text-muted">{t("AI can misread a document. Untick anything that is wrong, or fix it with Edit. Nothing is saved until you press Add.")}</p>
        </div>
        {step.truncated && <p className="rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm">{t("This document is long, so only the first part was read. To add the rest, upload it in smaller parts, for example one month at a time.")}</p>}
        {step.dropped > 0 && <p className="text-sm text-muted">{t("{count} rows could not be read safely and were left out.", { count: step.dropped })}</p>}

        <ul className="flex flex-col divide-y divide-line" aria-label={t("Entries found in your document")}>
          {rows.map((r) => {
            const title = r.description || categoryLabel(r.kind, r.category);
            return (
              <li key={r.id} className="flex flex-col gap-2 py-3 text-sm">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    className="h-5 w-5 shrink-0 accent-[var(--color-accent)]"
                    checked={r.selected}
                    onChange={(e) => change(r.id, { selected: e.target.checked })}
                    aria-label={t("Add {title}, {amount}", { title, amount: rupees(r.amount) })}
                  />
                  <span className={cn("flex min-w-0 flex-1 flex-col", !r.selected && "opacity-60")}>
                    <span className="truncate font-medium">{title}</span>
                    <span className="truncate text-xs text-muted">{dayLabel(r.occurred_on)} · {categoryLabel(r.kind, r.category)}</span>
                  </span>
                  <span className={cn("shrink-0 font-semibold", r.kind === "income" ? "text-success" : "text-text", !r.selected && "opacity-60")}>
                    {r.kind === "income" ? "+" : "−"}{rupees(r.amount)}
                  </span>
                  <Button className="min-h-9 shrink-0 px-3" aria-label={t("Change {title}", { title })} aria-expanded={editing === r.id} onClick={() => setEditing(editing === r.id ? null : r.id)}>
                    <Pencil size={14} aria-hidden="true" />{t("Edit")}
                  </Button>
                </div>
                {r.duplicate && <p className="text-xs text-warn">{t("An entry with this date and amount is already in My Money, so it is not ticked.")}</p>}
                {r.date_guessed && <p className="text-xs text-warn">{t("We couldn't find a date, so we used today. Please check it.")}</p>}
                {editing === r.id && <RowEditor row={r} onChange={(patch) => change(r.id, patch)} />}
              </li>
            );
          })}
        </ul>

        <p className="text-sm" aria-live="polite">
          {sum.count === 0
            ? t("Nothing is ticked.")
            : t("Ticked: {count}. Spent {spent}, received {received}.", { count: sum.count, spent: rupees(sum.spent), received: rupees(sum.received) })}
        </p>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex gap-2">
          <Button variant="ghost" onClick={props.onCancel}>{t("Cancel")}</Button>
          <Button variant="primary" className="flex-1" disabled={saving || sum.count === 0} onClick={save}>
            {saving ? t("Saving...") : sum.count === 1 ? t("Add 1 entry") : t("Add {count} entries", { count: sum.count })}
          </Button>
        </div>
      </div>
    );
  }

  // Step 1: what kind of document, and the file.
  return (
    <div className="flex flex-col gap-4">
      <div role="radiogroup" aria-labelledby={groupId} className="flex flex-col gap-2">
        <p id={groupId} className="text-sm font-semibold">{t("What kind of document is it?")}</p>
        {KINDS.map((k) => (
          <label key={k.value} className={cn("flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition", kind === k.value ? "border-accent bg-accent/10" : "border-line hover:border-muted")}>
            <input type="radio" name={groupId} className="sr-only" checked={kind === k.value} onChange={() => setKind(k.value)} />
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-ink-800 text-muted"><k.icon size={18} aria-hidden="true" /></span>
            <span className="flex min-w-0 flex-col">
              <span className="font-medium">{t(k.title)}</span>
              <span className="text-xs text-muted">{t(k.hint)}</span>
            </span>
          </label>
        ))}
      </div>

      <div className="flex flex-col gap-2 rounded-2xl border border-line bg-ink-950 p-4 text-xs text-muted">
        <p className="flex items-center gap-2 text-sm font-semibold text-text"><ShieldCheck size={16} aria-hidden="true" />{t("Before you choose a file")}</p>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>{t("ArthSaathi's AI service reads the document once to find the entries. It is not stored: not the file, not its words.")}</li>
          <li>{t("A PDF is opened on this device and only its words are sent. Account, card and phone numbers, PAN and email are hidden first.")}</li>
          <li>{t("A photo, or a scanned PDF, is sent as a picture. Cover or crop anything you don't want to share.")}</li>
          <li>{t("Nothing is added to My Money until you check the list and press Add.")}</li>
        </ul>
      </div>

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={onChosen} data-testid="camera-input" />
      <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple className="hidden" onChange={onChosen} data-testid="file-input" />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button variant="primary" className="flex-1" onClick={() => cameraInput.current?.click()}><Camera size={16} aria-hidden="true" />{t("Take a photo")}</Button>
        <Button className="flex-1" onClick={() => fileInput.current?.click()}><FileUp size={16} aria-hidden="true" />{t("Choose a photo or PDF")}</Button>
      </div>
      <p className="text-xs text-muted">{t("One PDF, or up to 3 photos of the same document. PDFs with a password work too.")}</p>
      {demo && (
        <div className="flex flex-col gap-2 rounded-2xl border border-dashed border-line p-4">
          <p className="text-xs text-muted">{t("No document handy? In the demo you can use a sample one. Nothing is sent to the AI here: the demo shows sample entries.")}</p>
          <div><Button onClick={() => send({ text: "" })}><FileText size={16} aria-hidden="true" />{t("Try a sample document")}</Button></div>
        </div>
      )}
      <div><Button variant="ghost" onClick={props.onCancel}>{t("Cancel")}</Button></div>
    </div>
  );
}

/** Fix one found entry before it is saved. */
function RowEditor({ row, onChange }: { row: Row; onChange: (patch: Partial<Row>) => void }) {
  const ids = { kind: useId(), amount: useId(), date: useId(), category: useId(), description: useId() };
  const categories = row.kind === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  return (
    <div className="grid gap-3 rounded-2xl border border-line bg-ink-950 p-3 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.kind}>{t("Money in or out")}</label>
        <select id={ids.kind} className={selectClass} value={row.kind} onChange={(e) => onChange({ kind: e.target.value as Kind, category: "other" })}>
          <option value="expense">{t("I spent")}</option>
          <option value="income">{t("I received")}</option>
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.amount}>{t("Amount")}</label>
        <AmountInput id={ids.amount} value={row.amount ? String(row.amount) : ""} onChange={(v) => onChange({ amount: Number(v) || 0 })} placeholder="0" />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.date}>{t("Date")}</label>
        <DateField id={ids.date} value={row.occurred_on} max={todayISO()} onChange={(v) => onChange({ occurred_on: v, date_guessed: false })} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.category}>{t("Category")}</label>
        <select id={ids.category} className={selectClass} value={row.category} onChange={(e) => onChange({ category: e.target.value })}>
          {categories.map((c) => <option key={c.value} value={c.value}>{t(c.label)}</option>)}
        </select>
      </div>
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <label htmlFor={ids.description}>{t("What is it for?")}</label>
        <input id={ids.description} className={fieldClass} maxLength={120} value={row.description ?? ""} onChange={(e) => onChange({ description: e.target.value })} />
      </div>
    </div>
  );
}

/** A PDF with a password: it is typed here and used on this device only. */
function PasswordForm(props: { wrong: boolean; onOpen: (password: string) => void; onBack: () => void }) {
  const [password, setPassword] = useState("");
  const id = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (password) props.onOpen(password);
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <p className="text-sm text-muted">{t("This PDF has a password. Type it to open the PDF here on your device. The password is not sent anywhere and is not saved.")}</p>
      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor={id}>{t("PDF password")}</label>
        <input id={id} type="password" className={fieldClass} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" autoFocus />
        <p className="text-xs text-muted">{t("Banks often use your date of birth, customer ID or part of your name and phone number. Your bank's email usually says which.")}</p>
      </div>
      {props.wrong && <p role="alert" className="text-sm text-danger">{t("That password didn't open the PDF. Please try again.")}</p>}
      <div className="flex gap-2">
        <Button variant="ghost" onClick={props.onBack}>{t("Back")}</Button>
        <Button type="submit" variant="primary" className="flex-1" disabled={!password}>{t("Open PDF")}</Button>
      </div>
    </form>
  );
}
