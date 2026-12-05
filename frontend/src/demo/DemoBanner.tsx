import { ArrowRight, PlayCircle } from "lucide-react";
import { t } from "../i18n";
import { Button } from "../ui/components";
import { useDemo } from "./demoContext";

/** Shown at the top of every page in the demo, so nobody mistakes sample numbers for real ones. */
export function DemoBanner() {
  const demo = useDemo();
  if (!demo) return null;
  return (
    <section
      aria-label={t("Demo")}
      className="flex flex-col gap-3 rounded-2xl border border-accent/40 bg-accent/10 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <PlayCircle size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
        <div>
          <p className="text-sm font-semibold">{t("You're viewing a demo")}</p>
          <p className="text-sm text-muted">
            {t("Rahul is a sample person and every number is sample data. Try anything. Nothing is saved, and it resets when you leave or refresh.")}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Button variant="primary" onClick={demo.signUp}>{t("Create my account")} <ArrowRight size={16} aria-hidden="true" /></Button>
        <Button variant="ghost" onClick={demo.exit}>{t("Leave demo")}</Button>
      </div>
    </section>
  );
}
