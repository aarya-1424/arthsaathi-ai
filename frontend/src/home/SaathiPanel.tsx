import { ChevronRight, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { t } from "../i18n";
import { currentMonth } from "../money/types";
import { Card, Skeleton } from "../ui/components";
import { aiReady, useAiInsights } from "./aiInsights";
import { fetchDashboard, type DashboardAction } from "./dashboard";

/**
 * The companion panel: up to three next steps, chosen on the server from the user's own data.
 * With AI turned on, the AI-written steps (already checked by the server) replace them when they arrive.
 */
export function SaathiPanel() {
  const navigate = useNavigate();
  const [ruleActions, setActions] = useState<DashboardAction[] | null>(null);
  const [failed, setFailed] = useState(false);
  const ai = useAiInsights(currentMonth());
  const fromAi = aiReady(ai) && ai.actions.length > 0;
  const actions = fromAi ? ai.actions : ruleActions;

  useEffect(() => {
    let alive = true;
    fetchDashboard(currentMonth())
      .then((d) => alive && setActions(d.actions))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <Card variant="glass" className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent/15 text-accent"><Sparkles size={18} aria-hidden="true" /></span>
        <div>
          <p className="font-semibold">{t("Your Saathi")}</p>
          <p className="text-xs text-muted">{t("Next steps for you")}</p>
        </div>
      </div>
      {!actions && !failed && (
        <div role="status" aria-label={t("Looking at your month")} className="flex flex-col gap-2">
          <Skeleton className="h-12 rounded-xl" />
          <Skeleton className="h-12 rounded-xl" />
        </div>
      )}
      {failed && <p className="text-sm text-muted">{t("Next steps will show here once we can load your month.")}</p>}
      {actions && actions.length > 0 && (
        <ul className="flex flex-col gap-2 text-sm">
          {actions.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => navigate(a.to, a.add ? { state: { add: true } } : undefined)}
                className="flex w-full items-center gap-3 rounded-xl border border-line px-3 py-3 text-left transition hover:border-line-strong hover:bg-ink-800 active:scale-[0.99]"
              >
                <span className="flex-1">{a.text}</span>
                <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">
        {fromAi ? t("Suggested by AI from your own numbers, and checked by ArthSaathi.") : t("Based on what you've recorded, your goals and your profile.")}
      </p>
    </Card>
  );
}
