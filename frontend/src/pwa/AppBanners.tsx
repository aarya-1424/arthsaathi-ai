import { RefreshCw, WifiOff } from "lucide-react";
import { t } from "../i18n";
import { Button } from "../ui/components";
import { useOnline, useUpdate } from "./pwa";

const bar = "pointer-events-auto mx-auto flex w-full max-w-xl items-center gap-3 rounded-2xl border border-line-strong bg-ink-800 px-4 py-3 text-sm text-text shadow-lg";

/** Small messages at the top of every screen: "you're offline" and "a new version is ready". */
export function AppBanners() {
  const online = useOnline();
  const { apply, later } = useUpdate();
  if (online && !apply) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex flex-col gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      {!online && (
        <div role="status" className={bar}>
          <WifiOff size={18} aria-hidden="true" className="shrink-0 text-warn" />
          <p>{t("You're offline. ArthSaathi needs the internet to load and save your numbers. It will work again once you're connected.")}</p>
        </div>
      )}
      {apply && (
        <div role="status" className={bar}>
          <RefreshCw size={18} aria-hidden="true" className="shrink-0 text-accent" />
          <p className="flex-1">{t("A new version of ArthSaathi is ready.")}</p>
          <Button variant="ghost" className="min-h-9 px-3" onClick={later}>{t("Later")}</Button>
          <Button variant="primary" className="min-h-9 px-4" onClick={apply}>{t("Refresh")}</Button>
        </div>
      )}
    </div>
  );
}
