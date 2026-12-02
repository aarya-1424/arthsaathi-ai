import { rupees } from "../profile/types";
import { longDate } from "../ui/fields";

/** How this month's udhaar compares with the limit the person set. Worked out on the server. */
export type LimitStatus = {
  limit: number;
  taken: number;
  left: number;
  over_by: number;
  used_percent: number;
  status: "ok" | "near" | "reached" | "over";
  message: string;
};

export type Shop = { id: string; name: string; bought: number; paid: number; balance: number; entry_count: number; last_on: string | null };

export type Overview = { month: string; total_owed: number; taken_this_month: number; limit: LimitStatus | null; shops: Shop[] };

/** One line in a shop's notebook: something bought on credit, or money paid back. */
export type Line = {
  id: string;
  kind: "purchase" | "payment";
  amount: number;
  item: string | null;
  occurred_on: string;
  created_at: string;
  edited_at: string | null;
  in_money: boolean; // this payment is also an expense in My Money
};

export type ShopDetail = { shop: Shop; entries: Line[] };

export const MAX_UDHAAR = 10_000_000;

/** "2 Dec, 7:14 pm": when a line was written down. */
export function addedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/** Compares the person's own total with the total the shopkeeper says. A plain subtraction, explained in words. */
export function compareTotals(mine: number, shopkeeper: number): { difference: number; tone: "match" | "shop-more" | "shop-less"; text: string } {
  const difference = shopkeeper - mine;
  if (difference === 0) return { difference, tone: "match", text: `Both totals match: ${rupees(mine)}.` };
  if (difference > 0) {
    return {
      difference, tone: "shop-more",
      text: `The shop's total is ${rupees(difference)} more than your list (${rupees(shopkeeper)} against your ${rupees(mine)}). Go through your list together to find what is different.`,
    };
  }
  return {
    difference, tone: "shop-less",
    text: `The shop's total is ${rupees(-difference)} less than your list (${rupees(shopkeeper)} against your ${rupees(mine)}). You may have written something twice.`,
  };
}

/** The notebook as plain text, to show or send to the shopkeeper. Oldest line first. */
export function statementText(detail: ShopDetail): string {
  const { shop, entries } = detail;
  const lines = [...entries].reverse().map((e) =>
    e.kind === "purchase" ? `${longDate(e.occurred_on)}: ${e.item ?? "Item"} ${rupees(e.amount)}` : `${longDate(e.occurred_on)}: Paid ${rupees(e.amount)}`,
  );
  const balance = shop.balance >= 0 ? `To pay: ${rupees(shop.balance)}` : `Paid extra: ${rupees(-shop.balance)}`;
  return [
    `Udhaar at ${shop.name}`,
    "(my own record, kept in ArthSaathi)",
    "",
    ...lines,
    "",
    `Bought: ${rupees(shop.bought)}`,
    `Paid: ${rupees(shop.paid)}`,
    balance,
  ].join("\n");
}
