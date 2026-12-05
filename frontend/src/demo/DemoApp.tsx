import { lazy, Suspense } from "react";
import { MemoryRouter } from "react-router-dom";
import { FullScreen } from "../app/FullScreen";
import { DemoAuthProvider } from "../auth/AuthProvider";
import { t } from "../i18n";
import { setApiOverride } from "../lib/api";
import { LogoMark } from "../ui/Logo";
import { DemoContext, type DemoControls } from "./demoContext";
import { sampleResponse, startSampleData } from "./sampleData";

/**
 * The public demo at /demo: the real app, filled with a sample person's data.
 * Every call is answered in the browser from sample data. Nothing reaches our server,
 * no account is used, and everything resets on refresh.
 */
startSampleData({ aiOn: true });
setApiOverride(sampleResponse);

const SignedInApp = lazy(() => import("../app/SignedInApp"));

const controls: DemoControls = {
  exit: () => window.location.assign("/"),
  signUp: () => window.location.assign("/?signup=1"),
};

export default function DemoApp() {
  return (
    <DemoContext.Provider value={controls}>
      {/* The demo keeps its pages in memory, so the address stays /demo. */}
      <MemoryRouter>
        <DemoAuthProvider email={t("Demo account")}>
          <Suspense fallback={<FullScreen><LogoMark size={44} /></FullScreen>}>
            <SignedInApp />
          </Suspense>
        </DemoAuthProvider>
      </MemoryRouter>
    </DemoContext.Provider>
  );
}
