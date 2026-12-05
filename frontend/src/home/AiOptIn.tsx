import { Check, Sparkles } from "lucide-react";
import { useState } from "react";
import { PageLink } from "../demo/PageLink";
import { t } from "../i18n";
import { Button, Card } from "../ui/components";
import { saveAiSettings } from "./aiInsights";

// Kept in English here and translated where shown (t() must run while drawing).
const POINTS = [
  "Sent to the AI: your totals for the month, budgets, goals and profile answers.",
  "Never sent: your name, your email or your state.",
  "Every rupee amount is checked against your own records before you see it.",
  "You can turn this off any time in Settings.",
];

/** Asks once whether the person wants AI-written insights. Nothing is sent to the AI before they say yes. */
export function AiOptIn() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const choose = (enabled: boolean) => {
    setBusy(true);
    setError("");
    saveAiSettings(enabled).catch(() => {
      setBusy(false);
      setError(t("We couldn't save your choice. Please try again."));
    });
  };

  return (
    <section aria-labelledby="ai-optin-title">
      <Card variant="highlight" className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent"><Sparkles size={18} aria-hidden="true" /></span>
          <div>
            <h2 id="ai-optin-title" className="font-semibold">{t("Want insights written just for you?")}</h2>
            <p className="mt-1 text-sm text-muted">
              {t("ArthSaathi can use AI to look at your month, your goals and your situation together, and tell you what matters most for you.")}
            </p>
          </div>
        </div>
        <ul className="flex flex-col gap-2 text-sm">
          {POINTS.map((p) => (
            <li key={p} className="flex gap-2">
              <Check size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-success" />
              <span>{t(p)}</span>
            </li>
          ))}
        </ul>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" disabled={busy} onClick={() => choose(true)}>{t("Turn on AI insights")}</Button>
          <Button variant="ghost" disabled={busy} onClick={() => choose(false)}>{t("Not now")}</Button>
          <PageLink to="/privacy" className="text-xs text-muted underline-offset-4 hover:text-text hover:underline">{t("How your data is used")}</PageLink>
        </div>
      </Card>
    </section>
  );
}
