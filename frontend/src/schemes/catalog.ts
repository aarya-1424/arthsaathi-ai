/**
 * The hand-checked list of central government schemes. Every fact was read on an official
 * government website on CHECKED_ON; each file in ./list says which sites. Re-check before relying on it later.
 */
import { LOANS } from "./list/loans";
import { PEOPLE } from "./list/people";
import { PROTECTION } from "./list/protection";
import { SAVINGS } from "./list/savings";
import type { Scheme } from "./types";

export const CHECKED_ON = "2026-12-06";

export const ALL_SCHEMES: Scheme[] = [...PROTECTION, ...SAVINGS, ...LOANS, ...PEOPLE];

/** Schemes still open on `today` (YYYY-MM-DD). One with an end date is hidden after it. */
export function openSchemes(today: string): Scheme[] {
  return ALL_SCHEMES.filter((s) => !s.openUntil || today <= s.openUntil);
}
