import { Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchAiSettings, saveAiSettings, type AiSettings } from "../home/aiInsights";
import { t } from "../i18n";
import { Card, cn } from "../ui/components";

/** The on/off switch for AI-written insights (on the Settings page). Off means nothing about the person is sent to the AI. */
export function AiSettingsCard() {
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    fetchAiSettings()
      .then((s) => alive && setSettings(s))
      .catch(() => undefined); // the card simply stays hidden
    return () => {
      alive = false;
    };
  }, []);

  const toggle = () => {
    if (!settings || busy) return;
    setBusy(true);
    setError("");
    saveAiSettings(!settings.enabled)
      .then(setSettings)
      .catch(() => setError(t("We couldn't save your choice. Please try again.")))
      .finally(() => setBusy(false));
  };

  // Shown only when it can do something: AI is set up on the server, or the person has it on and may want it off.
  if (!settings || (!settings.available && !settings.enabled)) return null;
  const on = settings.enabled;

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent"><Sparkles size={18} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <h2 id="ai-setting-title" className="font-semibold">{t("AI insights")}</h2>
          <p id="ai-setting-help" className="mt-1 text-sm text-muted">
            {t("Lets AI write the insights and next steps on your Home page from your totals, budgets, goals and profile answers.")}{" "}
            {t("Your name, email and state are never sent. Turning this off also deletes the AI text saved for you.")}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="ai-setting-title"
          aria-describedby="ai-setting-help"
          disabled={busy}
          onClick={toggle}
          className={cn(
            "relative mt-1 h-7 w-12 shrink-0 rounded-full border transition disabled:opacity-50",
            on ? "border-accent bg-accent" : "border-line-strong bg-ink-800",
          )}
        >
          <span aria-hidden="true" className={cn("absolute top-0.5 h-5.5 w-5.5 rounded-full bg-white transition-all", on ? "left-[1.4rem]" : "left-0.5")} />
        </button>
      </div>
      <p role="status" className="text-xs text-muted">
        {on ? t("On") : t("Off")}
        {on && !settings.available && ` · ${t("AI isn't available right now, so you'll see ArthSaathi's standard insights.")}`}
      </p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </Card>
  );
}
