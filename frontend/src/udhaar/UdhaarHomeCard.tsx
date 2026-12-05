import { ArrowRight, NotebookPen } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { t, tx } from "../i18n";
import { api } from "../lib/api";
import { rupees } from "../profile/types";
import { Card, cn } from "../ui/components";
import type { Overview } from "./types";

const TONE = { ok: "text-muted", near: "text-warn", reached: "text-danger", over: "text-danger" };

/**
 * On Home: what the person owes on udhaar, so "money left this month" is never the whole story.
 * Hidden until they have a shop, and hidden if it can't load (Home works without it).
 */
export function UdhaarHomeCard() {
  const [overview, setOverview] = useState<Overview | null>(null);

  useEffect(() => {
    let alive = true;
    api<Overview>("/udhaar").then((o) => alive && setOverview(o)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  if (!overview || !Array.isArray(overview.shops) || overview.shops.length === 0) return null;
  const owing = overview.shops.filter((s) => s.balance > 0).length;
  if (overview.total_owed === 0 && !overview.limit) return null;

  return (
    <section aria-labelledby="udhaar-home-title">
      <Card className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h2 id="udhaar-home-title" className="flex items-center gap-2 font-semibold"><NotebookPen size={16} aria-hidden="true" className="text-accent" />{t("Udhaar")}</h2>
          <Link to="/udhaar" className="flex items-center gap-1 text-sm text-muted transition hover:text-text">{t("Open")} <ArrowRight size={14} aria-hidden="true" /></Link>
        </div>
        <p className="text-sm">
          {overview.total_owed > 0
            ? owing === 1
              ? tx("You owe {amount} at 1 shop. This is not yet counted in your spending.", { amount: <b>{rupees(overview.total_owed)}</b> })
              : tx("You owe {amount} at {count} shops. This is not yet counted in your spending.", { amount: <b>{rupees(overview.total_owed)}</b>, count: owing })
            : t("You don't owe any shop right now.")}
        </p>
        {overview.limit && <p className={cn("text-sm", TONE[overview.limit.status])}>{overview.limit.message}</p>}
      </Card>
    </section>
  );
}
