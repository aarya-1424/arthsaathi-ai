import { ChevronDown, ExternalLink, Landmark, ListChecks } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { getLang, t } from "../i18n";
import { api, ApiError } from "../lib/api";
import type { FinancialProfile } from "../profile/types";
import { Button, Card, Chip, cn, Skeleton } from "../ui/components";
import { longDate } from "../ui/fields";
import { useToast } from "../ui/overlays";
import { todayISO } from "../money/types";
import { CHECKED_ON, openSchemes } from "./catalog";
import { matchAll, type Result } from "./match";
import { NO_ANSWERS, type Answers, type Category, type Text, type Work } from "./types";

/** The text in the language in use. */
export const pick = (text: Text) => (getLang() === "hi" ? text.hi : text.en);

const CATEGORIES: { value: Category; label: string }[] = [
  { value: "savings", label: "Savings" },
  { value: "insurance", label: "Insurance" },
  { value: "pension", label: "Pension" },
  { value: "health", label: "Health" },
  { value: "bank", label: "Bank account" },
  { value: "loans", label: "Loans and business" },
  { value: "housing", label: "Housing and home" },
  { value: "education", label: "Education" },
  { value: "jobs", label: "Jobs and skills" },
  { value: "farmers", label: "Farmers" },
  { value: "family", label: "Family and food" },
];

const WORK: { value: Work; label: string }[] = [
  { value: "farmer_with_land", label: "Farmer with my own land" },
  { value: "street_vendor", label: "Street vendor" },
  { value: "artisan", label: "Artisan or craftsperson" },
  { value: "unorganised_worker", label: "Daily-wage, gig or other unorganised work" },
  { value: "small_business", label: "My own small business" },
];

export function SchemesPage({ profile }: { profile: FinancialProfile }) {
  const [answers, setAnswers] = useState<Answers | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [category, setCategory] = useState<Category | null>(null);
  const [toast, showToast] = useToast();

  useEffect(() => {
    api<Answers>("/schemes/answers")
      .then((a) => { setAnswers(a); setEditing(a.updated_at === null); })
      .catch((e) => { setError(e instanceof ApiError ? e.message : t("Something went wrong. Please try again.")); setAnswers(NO_ANSWERS); });
  }, []);

  const results = useMemo(() => (answers ? matchAll(openSchemes(todayISO()), profile, answers) : []), [answers, profile]);
  const shown = results.filter((r) => category === null || r.scheme.category === category);
  const mayFit = shown.filter((r) => r.status !== "no");
  const notForYou = shown.filter((r) => r.status === "no");

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold"><Landmark size={24} aria-hidden="true" className="text-accent" />{t("Government schemes")}</h1>
        <p className="text-sm text-muted">{t("Central government schemes that may fit you, based on your profile. This is information, not advice: the official website decides who can join.")}</p>
        <p className="text-xs text-muted">{t("Details last checked on official websites: {date}.", { date: longDate(CHECKED_ON) })}</p>
      </header>

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {answers === null ? (
        <Skeleton className="h-40" />
      ) : editing ? (
        <AnswersForm
          start={answers}
          onSaved={(a, message) => { setAnswers(a); setEditing(false); showToast(message); }}
          onCancel={answers.updated_at === null ? undefined : () => setEditing(false)}
          onSkip={answers.updated_at === null ? () => setEditing(false) : undefined}
        />
      ) : (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm text-muted">
            {answers.updated_at === null ? t("Answer a few optional questions for better matches.") : t("Matches use your profile and your answers.")}
          </p>
          <Button onClick={() => setEditing(true)}><ListChecks size={16} aria-hidden="true" />{answers.updated_at === null ? t("Answer questions") : t("Change answers")}</Button>
        </Card>
      )}

      {answers !== null && (
        <>
          <div role="group" aria-label={t("Show schemes about")} className="flex flex-wrap gap-2">
            <Chip selected={category === null} onClick={() => setCategory(null)}>{t("All")}</Chip>
            {CATEGORIES.filter((c) => results.some((r) => r.scheme.category === c.value)).map((c) => (
              <Chip key={c.value} selected={category === c.value} onClick={() => setCategory(c.value)}>{t(c.label)}</Chip>
            ))}
          </div>

          <section aria-labelledby="may-fit" className="flex flex-col gap-3">
            <h2 id="may-fit" className="text-lg font-semibold">{t("May fit you ({count})", { count: mayFit.length })}</h2>
            {mayFit.length === 0 && <p className="text-sm text-muted">{t("Nothing here for now.")}</p>}
            <ul className="flex flex-col gap-3">
              {mayFit.map((r) => <SchemeCard key={r.scheme.id} result={r} />)}
            </ul>
          </section>

          {notForYou.length > 0 && (
            <details className="group rounded-2xl border border-line p-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold">
                {t("Probably not for you ({count})", { count: notForYou.length })}
                <ChevronDown size={18} aria-hidden="true" className="transition group-open:rotate-180" />
              </summary>
              <p className="mt-2 text-sm text-muted">{t("Based on your profile and answers. If something has changed, update them.")}</p>
              <ul className="mt-3 flex flex-col gap-3">
                {notForYou.map((r) => <SchemeCard key={r.scheme.id} result={r} />)}
              </ul>
            </details>
          )}
        </>
      )}
      {toast}
    </div>
  );
}

function SchemeCard({ result }: { result: Result }) {
  const { scheme, status, reasons } = result;
  const [open, setOpen] = useState(false);
  const detailsId = `scheme-${scheme.id}`;
  return (
    <li>
      <Card className={cn("flex flex-col gap-2 p-4", status === "no" && "opacity-80")}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="font-semibold">{pick(scheme.name)}</h3>
          {status === "fits" && <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-semibold text-success">{t("Looks like a fit")}</span>}
        </div>
        <p className="text-sm">{pick(scheme.short)}</p>
        {reasons.length > 0 && (
          <ul className="flex flex-col gap-1 text-sm text-muted">
            {reasons.map((reason) => (
              <li key={reason.en}>{status === "no" ? pick(reason) : t("Check: {condition}", { condition: pick(reason) })}</li>
            ))}
          </ul>
        )}
        <button type="button" aria-expanded={open} aria-controls={detailsId} onClick={() => setOpen(!open)} className="flex items-center gap-1 self-start text-sm font-semibold text-accent">
          {open ? t("Hide details") : t("Details and how to apply")}
          <ChevronDown size={16} aria-hidden="true" className={cn("transition", open && "rotate-180")} />
        </button>
        {open && (
          <div id={detailsId} className="flex flex-col gap-3 border-t border-line pt-3 text-sm">
            <div>
              <h4 className="font-semibold">{t("What you get")}</h4>
              <p className="text-muted">{pick(scheme.benefit)}</p>
            </div>
            {scheme.cost && (
              <div>
                <h4 className="font-semibold">{t("What you pay")}</h4>
                <p className="text-muted">{pick(scheme.cost)}</p>
              </div>
            )}
            <div>
              <h4 className="font-semibold">{t("How to apply")}</h4>
              <ol className="list-decimal pl-5 text-muted">
                {scheme.apply.map((step) => <li key={step.en}>{pick(step)}</li>)}
              </ol>
            </div>
            <a href={scheme.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 self-start font-semibold text-accent underline">
              {t("Official website")}<ExternalLink size={14} aria-hidden="true" />
              <span className="sr-only">{t("(opens in a new tab)")}</span>
            </a>
          </div>
        )}
      </Card>
    </li>
  );
}

type Choice<T> = { value: T; label: string };

function ChoiceRow<T extends string | boolean | null>(props: { legend: string; choices: Choice<T>[]; value: T; onChange: (v: T) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold">{props.legend}</legend>
      <div className="flex flex-wrap gap-2">
        {props.choices.map((c) => (
          <Chip key={String(c.value)} selected={props.value === c.value} onClick={() => props.onChange(c.value)}>{t(c.label)}</Chip>
        ))}
      </div>
    </fieldset>
  );
}

function AnswersForm(props: { start: Answers; onSaved: (a: Answers, message: string) => void; onCancel?: () => void; onSkip?: () => void }) {
  const [a, setA] = useState<Answers>(props.start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof Answers>(key: K, value: Answers[K]) => setA((old) => ({ ...old, [key]: value }));
  const toggleWork = (w: Work) => set("work", a.work.includes(w) ? a.work.filter((x) => x !== w) : [...a.work, w]);

  async function save() {
    setBusy(true);
    setError("");
    try {
      const { updated_at: _, ...body } = a;
      const saved = await api<Answers>("/schemes/answers", { method: "PUT", body });
      props.onSaved(saved, t("Answers saved"));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Something went wrong. Please try again."));
      setBusy(false);
    }
  }

  async function clear() {
    setBusy(true);
    setError("");
    try {
      await api("/schemes/answers", { method: "DELETE" });
      props.onSaved(NO_ANSWERS, t("Answers cleared"));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Something went wrong. Please try again."));
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-5 p-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">{t("A few optional questions")}</h2>
        <p className="text-sm text-muted">{t("Many schemes depend on these. Skip any question you like. Your answers are saved with your profile, used only on this page, and you can clear them at any time.")}</p>
      </div>
      <ChoiceRow legend={t("You are")} value={a.gender} onChange={(v) => set("gender", v)}
        choices={[{ value: "female", label: "A woman" }, { value: "male", label: "A man" }, { value: "other", label: "Non-binary or other" }, { value: null, label: "Prefer not to say" }]} />
      <ChoiceRow legend={t("Do you pay income tax?")} value={a.income_tax_payer} onChange={(v) => set("income_tax_payer", v)}
        choices={[{ value: true, label: "Yes" }, { value: false, label: "No" }, { value: null, label: "Not sure" }]} />
      <ChoiceRow legend={t("Where do you live?")} value={a.area} onChange={(v) => set("area", v)}
        choices={[{ value: "rural", label: "Village" }, { value: "urban", label: "City or town" }, { value: null, label: "Prefer not to say" }]} />
      <ChoiceRow legend={t("Does your salary have PF or ESIC cut from it?")} value={a.pf_or_esic} onChange={(v) => set("pf_or_esic", v)}
        choices={[{ value: true, label: "Yes" }, { value: false, label: "No" }, { value: null, label: "Not sure" }]} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">{t("Does any of this describe your work? Pick all that fit.")}</legend>
        <div className="flex flex-wrap gap-2">
          {WORK.map((w) => <Chip key={w.value} selected={a.work.includes(w.value)} onClick={() => toggleWork(w.value)}>{t(w.label)}</Chip>)}
        </div>
      </fieldset>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={busy} onClick={save}>{t("Save answers")}</Button>
        {props.onCancel && <Button disabled={busy} onClick={props.onCancel}>{t("Cancel")}</Button>}
        {props.onSkip && <Button disabled={busy} onClick={props.onSkip}>{t("Skip for now")}</Button>}
        {props.start.updated_at !== null && <Button variant="ghost" disabled={busy} onClick={clear}>{t("Clear my answers")}</Button>}
      </div>
    </Card>
  );
}
