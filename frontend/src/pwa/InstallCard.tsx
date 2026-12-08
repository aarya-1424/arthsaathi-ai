import { CheckCircle2, Smartphone } from "lucide-react";
import { t } from "../i18n";
import { Button, Card } from "../ui/components";
import { useInstall } from "./pwa";

/** Settings: put ArthSaathi on the home screen, like an app. */
export function InstallCard() {
  const { installed, canInstall, install } = useInstall();
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-semibold">{t("ArthSaathi on your phone")}</h2>
      {installed ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <CheckCircle2 size={16} aria-hidden="true" className="text-success" />
          {t("ArthSaathi is installed on this device.")}
        </p>
      ) : (
        <>
          <p className="text-sm text-muted">
            {t("Add ArthSaathi to your home screen. It opens like an app, without the browser bar, and tells you when a new version is ready.")}
          </p>
          {canInstall ? (
            <div><Button variant="primary" onClick={install}><Smartphone size={16} aria-hidden="true" />{t("Install ArthSaathi")}</Button></div>
          ) : (
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted">
              <li>{t("Android: open this site in Chrome, tap the ⋮ menu, then \"Install app\" or \"Add to Home screen\".")}</li>
              <li>{t("iPhone: open this site in Safari, tap the Share button, then \"Add to Home Screen\".")}</li>
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
