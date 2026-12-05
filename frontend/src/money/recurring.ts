import { getLang, locale, t } from "../i18n";
import { rupees } from "../profile/types";
import { categoryLabel, todayISO, type Entry, type Kind } from "./types";

/** A repeating entry: it adds a normal entry to My Money every month on its day. */
export type RecurringRule = {
  id: string;
  kind: Kind;
  amount: number;
  category: string;
  description: string | null;
  day_of_month: number; // 1-31; in shorter months the last day is used
  next_on: string; // YYYY-MM-DD, the next date an entry will be added
  active: boolean; // false = paused
};

/** What the server sends back after it added any due entries. */
export type Applied = { added: Entry[] };

/** "5th" in English, "5" in Hindi (the Hindi sentence says "5 तारीख"). */
export function dayText(day: number): string {
  if (getLang() === "hi") return String(day);
  const tens = day % 100;
  const suffix = tens >= 11 && tens <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[day % 10] ?? "th";
  return `${day}${suffix}`;
}

export function everyMonth(day: number): string {
  return t("Every month on the {day}", { day: dayText(day) });
}

/** "5 Jan" */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale(), { day: "numeric", month: "short" });
}

/** The furthest date a new repeating entry may start: a year from today (the server allows the same). */
export function lastStartDate(now: Date = new Date()): string {
  return todayISO(new Date(now.getFullYear() + 1, now.getMonth(), now.getDate() - 1));
}

export function ruleTitle(r: { kind: Kind; category: string; description: string | null }): string {
  return r.description || categoryLabel(r.kind, r.category);
}

/** The short message shown after entries were added by themselves. null when nothing was added. */
export function addedMessage(added: Entry[]): string | null {
  if (added.length === 0) return null;
  if (added.length === 1) {
    const e = added[0];
    return t("Added by itself: {what}, {amount}", { what: ruleTitle(e), amount: rupees(e.amount) });
  }
  return t("{count} repeating entries were added by themselves.", { count: added.length });
}
