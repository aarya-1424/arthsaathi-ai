import { registerSW } from "virtual:pwa-register";
import { announceUpdate, listenForInstall } from "./pwa";

/** Start-up: catch Chrome's install offer and register the service worker (the part that lets the app open offline). */
export function startApp() {
  listenForInstall();
  const update = registerSW({
    onNeedRefresh: () => announceUpdate(() => void update(true)),
  });
}
