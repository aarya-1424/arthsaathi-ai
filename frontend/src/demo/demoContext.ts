import { createContext, useContext } from "react";

/** Present only inside the demo. Lets the app offer "Leave demo" and "Create my account". */
export type DemoControls = {
  exit: () => void; // back to the landing page
  signUp: () => void; // back to the landing page with the sign-up form open
};

export const DemoContext = createContext<DemoControls | null>(null);

/** null in the real app, the demo controls inside the demo. */
export function useDemo(): DemoControls | null {
  return useContext(DemoContext);
}
