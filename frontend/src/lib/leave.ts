/** Leaves the app for another address with a full page load (used after sign-out style events). */
export function leaveTo(url: string) {
  window.location.assign(url);
}
