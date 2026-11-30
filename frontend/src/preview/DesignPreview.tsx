import { lazy, Suspense } from "react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../auth/AuthProvider";
import { sampleResponse, startSampleData } from "../demo/sampleData";
import { setApiOverride } from "../lib/api";

/**
 * DEVELOPMENT ONLY: open http://localhost:5173/#/design
 * Shows the real signed-in app filled with SAMPLE data, with AI not yet asked (so the opt-in card shows).
 * #/design-onboarding shows the first-time questions instead. Nothing is saved or sent anywhere.
 * (The public demo at /demo uses the same sample data.)
 */
startSampleData({ aiOn: false });
setApiOverride((url, init) => {
  if (url === "/api/profile" && init.method === "GET" && window.location.hash === "#/design-onboarding") {
    return Promise.resolve(new Response(JSON.stringify({ display_name: "Rahul", financial: null, onboarding_complete: false }), { status: 200 }));
  }
  return sampleResponse(url, init);
});
const SignedInApp = lazy(() => import("../app/SignedInApp"));

export function DesignPreview() {
  return (
    <MemoryRouter>
      <AuthProvider>
        <div className="pointer-events-none fixed top-3 right-3 z-50 rounded-full bg-warn px-3 py-1 text-xs font-semibold text-[#1a1400]">
          Preview · sample data
        </div>
        <Suspense fallback={null}>
          <SignedInApp />
        </Suspense>
      </AuthProvider>
    </MemoryRouter>
  );
}
