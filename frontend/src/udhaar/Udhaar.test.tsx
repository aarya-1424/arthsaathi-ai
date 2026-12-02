import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("../lib/supabase", () => ({ authConfigured: true, supabase: { auth: {} } }));

import { sampleResponse, startSampleData } from "../demo/sampleData";
import { setApiOverride } from "../lib/api";
import { UdhaarPage } from "./UdhaarPage";
import { compareTotals, statementText, type ShopDetail } from "./types";

/**
 * These tests click through the real page. Behind it sits the demo's pretend server (the same
 * rules as the real server, which has its own tests), and every call is recorded.
 */
let calls: { path: string; method: string; body: unknown }[];
type User = ReturnType<typeof userEvent.setup>;

beforeEach(async () => {
  startSampleData({ aiOn: false });
  calls = [];
  setApiOverride((url, init) => {
    calls.push({ path: url.replace("/api", ""), method: init.method, body: init.body });
    return sampleResponse(url, init);
  });
  // Start from an empty notebook so the tests do not depend on today's date.
  await sampleResponse("/api/udhaar/shops/u1", { method: "DELETE" });
  await sampleResponse("/api/udhaar/limit", { method: "PUT", body: { monthly_limit: null } });
});

afterEach(() => setApiOverride(null));

function open() {
  render(<MemoryRouter><UdhaarPage /></MemoryRouter>);
}

async function addShop(user: User, name = "Sharma Kirana") {
  await user.type(await screen.findByLabelText("Shop name"), name);
  await user.click(screen.getByRole("button", { name: "Add shop" }));
  return screen.findByRole("region", { name: `${name} notebook` });
}

async function setLimit(user: User, amount: string) {
  await user.click(screen.getByRole("button", { name: /Set a monthly limit|Change limit/ }));
  const dialog = await screen.findByRole("dialog", { name: "Monthly udhaar limit" });
  await user.clear(within(dialog).getByLabelText("My limit for a month"));
  await user.type(within(dialog).getByLabelText("My limit for a month"), amount);
  await user.click(within(dialog).getByRole("button", { name: "Save limit" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
}

async function addItem(user: User, item: string, amount: string) {
  await user.click(screen.getByRole("button", { name: "Add item" }));
  const dialog = await screen.findByRole("dialog");
  if (item) await user.type(within(dialog).getByLabelText("What did you buy?"), item);
  await user.type(within(dialog).getByLabelText("How much?"), amount);
  await user.click(within(dialog).getByRole("button", { name: "Add to udhaar" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
}

const summary = () => screen.getByRole("region", { name: "Udhaar summary" });

test("a new person is invited to add their shop, and then gets an empty notebook", async () => {
  const user = userEvent.setup();
  open();
  expect(await screen.findByRole("heading", { name: "Start your udhaar notebook" })).toBeInTheDocument();
  expect(within(summary()).getByText("₹0", { selector: ".sr-only" })).toBeInTheDocument();
  const notebook = await addShop(user);
  expect(within(notebook).getByText("Nothing written yet.")).toBeInTheDocument();
  expect(within(notebook).getByRole("button", { name: "Compare" })).toBeDisabled();
  expect(calls).toContainEqual({ path: "/udhaar/shops", method: "POST", body: { name: "Sharma Kirana" } });
});

test("each thing bought is written down with its amount and time, and the total grows", async () => {
  const user = userEvent.setup();
  open();
  const notebook = await addShop(user);
  await addItem(user, "Maggi", "30");
  await addItem(user, "Rice 2 kg", "140");
  expect(await within(notebook).findByText("Rice 2 kg")).toBeInTheDocument();
  expect(within(notebook).getByText("Maggi")).toBeInTheDocument();
  expect(within(notebook).getByText("₹140")).toBeInTheDocument();
  expect(within(notebook).getAllByText(/^Written /)).toHaveLength(2);
  await waitFor(() => expect(within(summary()).getByText("₹170", { selector: ".sr-only" })).toBeInTheDocument());
  expect(within(notebook).getByText("₹170", { selector: "b" })).toBeInTheDocument(); // "To pay"
  const sent = calls.find((c) => c.path.endsWith("/purchases"))!.body as Record<string, unknown>;
  expect(sent).toMatchObject({ item: "Maggi", amount: 30 });
  expect(String(sent.occurred_on)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

test("the monthly limit warns when close, says when reached, then shows how far over", async () => {
  const user = userEvent.setup();
  open();
  await addShop(user);
  await setLimit(user, "1000");
  expect(await within(summary()).findByText(/₹1,000 left of your ₹1,000 udhaar limit/)).toBeInTheDocument();

  await addItem(user, "Groceries", "500");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument(); // well under: quiet

  await addItem(user, "Atta", "300"); // ₹800: ₹200 below the limit
  expect(await screen.findByRole("alert")).toHaveTextContent(/close to your udhaar limit.*only ₹200 left of ₹1,000/);

  await addItem(user, "Oil", "200"); // ₹1,000
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/You've reached your ₹1,000 udhaar limit/));

  await addItem(user, "Snacks", "500"); // ₹1,500
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/You planned ₹1,000 of udhaar.*now at ₹1,500, which is ₹500 over/));
  expect(within(summary()).getByText("₹1,500 of ₹1,000")).toBeInTheDocument();
  expect(within(summary()).getByRole("progressbar", { name: "Udhaar used of your monthly limit" })).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Close this alert" }));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(within(summary()).getByText(/which is ₹500 over/)).toBeInTheDocument(); // the summary still says it
});

test("the limit can be changed or removed", async () => {
  const user = userEvent.setup();
  open();
  await addShop(user);
  await setLimit(user, "2000");
  await user.click(screen.getByRole("button", { name: "Change limit" }));
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Remove limit" }));
  expect(await screen.findByRole("button", { name: "Set a monthly limit" })).toBeInTheDocument();
  expect(calls.filter((c) => c.path === "/udhaar/limit").map((c) => c.body)).toEqual([{ monthly_limit: 2000 }, { monthly_limit: null }]);
});

test("an item needs an amount, and can be saved without a name", async () => {
  const user = userEvent.setup();
  open();
  const notebook = await addShop(user);
  await user.click(screen.getByRole("button", { name: "Add item" }));
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: "Add to udhaar" }));
  expect(within(dialog).getByRole("alert")).toHaveTextContent("Please enter how much it cost.");
  expect(calls.some((c) => c.path.endsWith("/purchases"))).toBe(false);
  await user.type(within(dialog).getByLabelText("How much?"), "45");
  await user.click(within(dialog).getByRole("button", { name: "Add to udhaar" }));
  expect(await within(notebook).findByText("Item")).toBeInTheDocument();
});

test("a corrected line is marked as edited", async () => {
  const user = userEvent.setup();
  open();
  const notebook = await addShop(user);
  await addItem(user, "Maggi", "30");
  await user.click(await within(notebook).findByRole("button", { name: "Change Maggi, ₹30" }));
  const dialog = await screen.findByRole("dialog", { name: "Change item" });
  expect(within(dialog).getByText(/marked "edited"/)).toBeInTheDocument();
  await user.clear(within(dialog).getByLabelText("How much?"));
  await user.type(within(dialog).getByLabelText("How much?"), "35");
  await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
  expect(await within(notebook).findByText("edited")).toBeInTheDocument();
  expect(within(notebook).getByText("₹35", { selector: "span" })).toBeInTheDocument();
});

test("paying clears the balance and is added to My Money unless the person says no", async () => {
  const user = userEvent.setup();
  open();
  const notebook = await addShop(user);
  await addItem(user, "Month's items", "1500");
  await user.click(within(notebook).getByRole("button", { name: "Pay" }));
  const dialog = await screen.findByRole("dialog", { name: "Pay Sharma Kirana" });
  expect(within(dialog).getByText(/You owe Sharma Kirana ₹1,500/)).toBeInTheDocument();
  expect(within(dialog).getByLabelText("How much did you pay?")).toHaveValue("1,500"); // filled in with what is owed
  expect(within(dialog).getByRole("checkbox", { name: /Also add this to My Money/ })).toBeChecked();
  await user.click(within(dialog).getByRole("button", { name: "Save payment" }));

  expect(await within(notebook).findByText("All paid. Nothing to pay right now.")).toBeInTheDocument();
  expect(within(notebook).getByText("Paid to shop")).toBeInTheDocument();
  expect(within(notebook).getByText(/also in My Money/)).toBeInTheDocument();
  expect(calls.find((c) => c.path.endsWith("/payments"))!.body).toMatchObject({ amount: 1500, add_to_money: true, category: "groceries" });
  await waitFor(() => expect(within(summary()).getByText("₹0", { selector: ".sr-only" })).toBeInTheDocument());
});

test("a part payment can be kept out of My Money", async () => {
  const user = userEvent.setup();
  open();
  const notebook = await addShop(user);
  await addItem(user, "Items", "900");
  await user.click(within(notebook).getByRole("button", { name: "Pay" }));
  const dialog = await screen.findByRole("dialog");
  await user.clear(within(dialog).getByLabelText("How much did you pay?"));
  await user.type(within(dialog).getByLabelText("How much did you pay?"), "400");
  await user.click(within(dialog).getByRole("checkbox", { name: /Also add this to My Money/ }));
  expect(within(dialog).queryByLabelText("Count it as")).not.toBeInTheDocument();
  await user.click(within(dialog).getByRole("button", { name: "Save payment" }));
  expect(await within(notebook).findByText("₹500", { selector: "b" })).toBeInTheDocument();
  expect(calls.find((c) => c.path.endsWith("/payments"))!.body).toMatchObject({ amount: 400, add_to_money: false });
});

test("compare shows the gap between the person's list and the shopkeeper's total", async () => {
  const user = userEvent.setup();
  open();
  const notebook = await addShop(user);
  await addItem(user, "Items", "1500");
  await user.click(within(notebook).getByRole("button", { name: "Compare" }));
  const dialog = await screen.findByRole("dialog", { name: "Compare with the shop" });
  await user.type(within(dialog).getByLabelText("Shopkeeper's total"), "1800");
  expect(within(dialog).getByRole("status")).toHaveTextContent("The shop's total is ₹300 more than your list (₹1,800 against your ₹1,500).");
  await user.clear(within(dialog).getByLabelText("Shopkeeper's total"));
  await user.type(within(dialog).getByLabelText("Shopkeeper's total"), "1500");
  expect(within(dialog).getByRole("status")).toHaveTextContent("Both totals match: ₹1,500.");
  const before = calls.length;
  await user.click(within(dialog).getByRole("button", { name: "Done" }));
  expect(calls.length).toBe(before); // comparing saves nothing
});

test("the list can be shared as plain text", async () => {
  const user = userEvent.setup();
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  open();
  const notebook = await addShop(user);
  await addItem(user, "Maggi", "30");
  await user.click(within(notebook).getByRole("button", { name: "Share list" }));
  await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
  const text = writeText.mock.calls[0][0] as string;
  expect(text).toContain("Udhaar at Sharma Kirana");
  expect(text).toContain("Maggi ₹30");
  expect(text).toContain("To pay: ₹30");
  expect(await screen.findByText(/List copied/)).toBeInTheDocument();
});

test("a line can be deleted after confirming", async () => {
  const user = userEvent.setup();
  open();
  const notebook = await addShop(user);
  await addItem(user, "Maggi", "30");
  await user.click(await within(notebook).findByRole("button", { name: "Delete Maggi, ₹30" }));
  const dialog = await screen.findByRole("dialog", { name: "Delete this line?" });
  expect(within(dialog).getByText(/removes "Maggi" \(₹30\) from your list/)).toBeInTheDocument();
  await user.click(within(dialog).getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(within(notebook).queryByText("Maggi")).not.toBeInTheDocument());
  expect(calls.some((c) => c.method === "DELETE" && c.path.startsWith("/udhaar/entries/"))).toBe(true);
});

test("a second shop keeps its own notebook, and the top total adds both", async () => {
  const user = userEvent.setup();
  open();
  await addShop(user);
  await addItem(user, "Rice", "300");
  await user.click(screen.getByRole("button", { name: "Add shop" }));
  const dialog = await screen.findByRole("dialog", { name: "Add a shop" });
  await user.type(within(dialog).getByLabelText("Shop name"), "College Canteen");
  await user.click(within(dialog).getByRole("button", { name: "Add shop" }));
  const canteen = await screen.findByRole("region", { name: "College Canteen notebook" });
  await addItem(user, "Lunch", "80");
  expect(await within(canteen).findByText("Lunch")).toBeInTheDocument();
  expect(within(canteen).queryByText("Rice")).not.toBeInTheDocument();
  await waitFor(() => expect(within(summary()).getByText("₹380", { selector: ".sr-only" })).toBeInTheDocument());
  expect(within(summary()).getByText("You owe, across 2 shops")).toBeInTheDocument();
  await user.click(within(screen.getByRole("group", { name: "Your shops" })).getByRole("button", { name: /Sharma Kirana/ }));
  expect(await within(await screen.findByRole("region", { name: "Sharma Kirana notebook" })).findByText("Rice")).toBeInTheDocument();
});

test("the demo person has a filled-in notebook with a limit", async () => {
  startSampleData({ aiOn: true });
  open();
  const notebook = await screen.findByRole("region", { name: "Sharma Kirana Store notebook" });
  expect(within(notebook).getByText("Paid to shop")).toBeInTheDocument();
  expect(within(notebook).getByText("Cooking oil")).toBeInTheDocument();
  expect(within(summary()).getByText(/udhaar limit|of udhaar for/)).toBeInTheDocument();
});

// ---------- the small pure helpers ----------

test("compareTotals explains the difference in words", () => {
  expect(compareTotals(1500, 1800)).toMatchObject({ difference: 300, tone: "shop-more" });
  expect(compareTotals(1500, 1200)).toMatchObject({ difference: -300, tone: "shop-less" });
  expect(compareTotals(1500, 1200).text).toContain("₹300 less than your list");
  expect(compareTotals(0, 0)).toMatchObject({ difference: 0, tone: "match" });
});

test("statementText lists lines oldest first with the totals", () => {
  const detail: ShopDetail = {
    shop: { id: "s", name: "Sharma Kirana", bought: 170, paid: 50, balance: 120, entry_count: 3, last_on: "2026-12-03" },
    entries: [
      { id: "3", kind: "payment", amount: 50, item: null, occurred_on: "2026-12-03", created_at: "", edited_at: null, in_money: true },
      { id: "2", kind: "purchase", amount: 140, item: "Rice 2 kg", occurred_on: "2026-12-02", created_at: "", edited_at: null, in_money: false },
      { id: "1", kind: "purchase", amount: 30, item: null, occurred_on: "2026-12-01", created_at: "", edited_at: null, in_money: false },
    ],
  };
  const lines = statementText(detail).split("\n");
  expect(lines[0]).toBe("Udhaar at Sharma Kirana");
  expect(lines[3]).toMatch(/1 Dec 2026: Item ₹30$/);
  expect(lines[4]).toMatch(/2 Dec 2026: Rice 2 kg ₹140$/);
  expect(lines[5]).toMatch(/3 Dec 2026: Paid ₹50$/);
  expect(lines.slice(-3)).toEqual(["Bought: ₹170", "Paid: ₹50", "To pay: ₹120"]);
  expect(statementText({ ...detail, shop: { ...detail.shop, balance: -20 } })).toContain("Paid extra: ₹20");
});
