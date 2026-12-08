import { useSyncExternalStore } from "react";

/**
 * ArthSaathi as an app on the phone (a PWA): installing it, knowing when a new version is ready,
 * and knowing when the phone is offline. Each piece is a tiny store that components read with a hook.
 */

type Listener = () => void;
function store<T>(initial: T) {
  let value = initial;
  const listeners = new Set<Listener>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      listeners.forEach((l) => l());
    },
    subscribe(l: Listener) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

// ---------- installing ----------

/** Chrome's install event. Not in TypeScript's own list, so described here. */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const installEvent = store<InstallEvent | null>(null);
const installed = store<boolean>(runningAsApp());

/** True when ArthSaathi was opened from its home-screen icon, not from a browser tab. */
export function runningAsApp(): boolean {
  if (typeof window === "undefined") return false;
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches ?? false;
  return standalone || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Called once at start-up, so Chrome's install offer is caught even before Settings is opened. */
export function listenForInstall() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // we show our own button instead of Chrome's small bar
    installEvent.set(e as InstallEvent);
  });
  window.addEventListener("appinstalled", () => {
    installEvent.set(null);
    installed.set(true);
  });
}

export type InstallState = { installed: boolean; canInstall: boolean; install: () => Promise<void> };

export function useInstall(): InstallState {
  const event = useSyncExternalStore(installEvent.subscribe, installEvent.get);
  const isInstalled = useSyncExternalStore(installed.subscribe, installed.get);
  return {
    installed: isInstalled,
    canInstall: event !== null && !isInstalled,
    async install() {
      if (!event) return;
      await event.prompt();
      const { outcome } = await event.userChoice;
      installEvent.set(null); // Chrome allows the offer only once
      if (outcome === "accepted") installed.set(true);
    },
  };
}

// ---------- new version ----------

const update = store<(() => void) | null>(null);

/** The service worker found a new version. apply() reloads the page onto it. */
export function announceUpdate(apply: () => void) {
  update.set(apply);
}

/** The reload function when a new version is waiting, otherwise null. */
export function useUpdate(): { apply: (() => void) | null; later: () => void } {
  const apply = useSyncExternalStore(update.subscribe, update.get);
  return { apply, later: () => update.set(null) };
}

// ---------- offline ----------

function subscribeOnline(l: Listener) {
  window.addEventListener("online", l);
  window.addEventListener("offline", l);
  return () => {
    window.removeEventListener("online", l);
    window.removeEventListener("offline", l);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine);
}

/** Only for tests: start again with nothing installed and no update waiting. */
export function resetForTests() {
  installEvent.set(null);
  installed.set(false);
  update.set(null);
}
