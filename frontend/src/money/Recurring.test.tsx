import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("../lib/supabase", () => ({ authConfigured: true, supabase: { auth: {} } }));

import { setLangForTests } from "../i18n";
import { setApiOverride } from "../lib/api";
import { EntryForm } from "./EntryForm";
import { addedMessage, dayText, everyMonth, lastStartDate } from "./recurring";
import { RecurringManager } from "./RecurringManager";
import { parseSpokenEntry } from "./spokenEntry";
import { todayISO, type Entry } from "./types";

type Call = { path: string; method: string; body: unknown };
let calls: Call[];
let rules: Record<string, unknown>[];

beforeEach(() => {
  calls = [];
  rules = [
    { id: "r1", kind: "income", amount: 30000, category: "salary", description: "Salary", day_of_month: 1, next_on: "2027-01-01", active: true },
    { id: "r2", kind: "expense", amount: 9000, category: "rent", description: null, day_of_month: 5, next_on: "2026-12-05", active: false },
  ];
  setApiOverride(async (path, init) => {
    calls.push({ path, method: init.method, body: init.body });
    if (path === "/api/recurring" && init.method === "GET") return new Response(JSON.stringify({ rules }), { status: 200 });
    if (init.method === "DELETE") return new Response(null, { status: 204 });
    return new Response(JSON.stringify({ rule: rules[0], added: [] }), { status: 201 });
  });
});

afterEach(() => {
  setApiOverride(null);
  setLangForTests("en");
});

const entry = (e: Partial<Entry>): Entry => ({ id: "e", kind: "income", amount: 30000, occurred_on: "2026-12-01", category: "salary", description: "Salary", notes: null, created_at: "", ...e });

// ---------- small helpers ----------

test("days are written the way people say them", () => {
  expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(dayText)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "31st"]);
  expect(everyMonth(5)).toBe("Every month on the 5th");
  setLangForTests("hi");
  expect(everyMonth(5)).toBe("हर महीने 5 तारीख को");
});

test("the message after entries were added by themselves", () => {
  expect(addedMessage([])).toBeNull();
  expect(addedMessage([entry({})])).toBe("Added by itself: Salary, ₹30,000");
  expect(addedMessage([entry({ description: null, kind: "expense", category: "rent", amount: 9000 })])).toBe("Added by itself: Rent, ₹9,000");
  expect(addedMessage([entry({}), entry({ id: "x" })])).toBe("2 repeating entries were added by themselves.");
});

test("a repeating entry may start up to a year ahead", () => {
  expect(lastStartDate(new Date(2026, 11, 5))).toBe("2027-12-04");
});

test("saying 'har mahine' or 'every month' asks for it to repeat", () => {
  expect(parseSpokenEntry("har mahine rent 9000 dena hai")).toMatchObject({ monthly: true, category: "rent", amount: 9000 });
  expect(parseSpokenEntry("हर महीने सैलरी 30000 आती है")).toMatchObject({ monthly: true, kind: "income", category: "salary" });
  expect(parseSpokenEntry("salary 30000 every month")).toMatchObject({ monthly: true, description: null });
  expect(parseSpokenEntry("rent 9000").monthly).toBe(false);
});

// ---------- "Repeat every month" in Add entry ----------

test("ticking 'Repeat every month' saves a repeating entry instead of a one-time entry", async () => {
  const user = userEvent.setup();
  const onSaved = vi.fn();
  render(<EntryForm defaultDate={todayISO()} onSaved={onSaved} onCancel={() => undefined} />);
  expect(screen.getByLabelText(/^Notes/)).toBeInTheDocument();
  await user.click(screen.getByRole("radio", { name: "I received" }));
  await user.type(screen.getByLabelText("Amount"), "30000");
  await user.selectOptions(screen.getByLabelText("Category"), "salary");
  await user.type(screen.getByLabelText(/What was it for/), "Salary");
  await user.click(screen.getByRole("checkbox", { name: "Repeat every month" }));
  expect(screen.queryByLabelText(/^Notes/)).not.toBeInTheDocument(); // notes belong to one entry, not every month
  expect(screen.getByLabelText("First date")).toBeInTheDocument();
  expect(screen.getByText(/add it by itself on the \d+(st|nd|rd|th) of every month/)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Add" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith(true));
  expect(calls).toEqual([{ path: "/api/recurring", method: "POST", body: { kind: "income", amount: 30000, category: "salary", description: "Salary", start_on: todayISO() } }]);
});

test("without the tick, it is a normal one-time entry", async () => {
  const user = userEvent.setup();
  render(<EntryForm defaultDate={todayISO()} onSaved={vi.fn()} onCancel={() => undefined} />);
  await user.type(screen.getByLabelText("Amount"), "200");
  await user.selectOptions(screen.getByLabelText("Category"), "food");
  await user.click(screen.getByRole("button", { name: "Add" }));
  await waitFor(() => expect(calls[0]?.path).toBe("/api/transactions"));
});

test("changing an old entry has no repeat option", () => {
  render(<EntryForm editing={entry({})} defaultDate="2026-12-01" onSaved={vi.fn()} onCancel={() => undefined} />);
  expect(screen.queryByRole("checkbox", { name: "Repeat every month" })).not.toBeInTheDocument();
});

// ---------- the list of repeating entries ----------

async function openList() {
  const onChanged = vi.fn();
  render(<RecurringManager onChanged={onChanged} onClose={vi.fn()} />);
  const list = await screen.findByRole("list", { name: "Repeating entries" });
  return { onChanged, list, user: userEvent.setup() };
}

test("the list shows each repeating entry, its day and the next date", async () => {
  const { list } = await openList();
  const [salary, rent] = within(list).getAllByRole("listitem");
  expect(salary).toHaveTextContent("Salary");
  expect(salary).toHaveTextContent("Every month on the 1st · Next: 1 Jan");
  expect(salary).toHaveTextContent("+₹30,000");
  expect(rent).toHaveTextContent("Rent");
  expect(rent).toHaveTextContent("Paused");
});

test("pausing and resuming", async () => {
  const { user, onChanged } = await openList();
  await user.click(screen.getByRole("button", { name: "Pause Salary" }));
  await waitFor(() => expect(onChanged).toHaveBeenCalledWith("Paused. Nothing will be added until you resume it."));
  expect(calls.find((c) => c.method === "PUT")).toEqual({
    path: "/api/recurring/r1", method: "PUT",
    body: { kind: "income", amount: 30000, category: "salary", description: "Salary", day_of_month: 1, active: false },
  });
  await user.click(await screen.findByRole("button", { name: "Resume Rent" }));
  await waitFor(() => expect(onChanged).toHaveBeenCalledWith("Resumed"));
});

test("deleting asks first, and says past entries stay", async () => {
  const { user, onChanged } = await openList();
  await user.click(screen.getByRole("button", { name: "Delete Salary" }));
  expect(screen.getByText("Stop this repeating entry? Entries already added will stay.")).toBeInTheDocument();
  expect(calls.some((c) => c.method === "DELETE")).toBe(false);
  await user.click(screen.getByRole("button", { name: "Yes, delete" }));
  await waitFor(() => expect(onChanged).toHaveBeenCalledWith("Repeating entry deleted"));
  expect(calls.some((c) => c.method === "DELETE" && c.path === "/api/recurring/r1")).toBe(true);
});

test("changing the amount and the day", async () => {
  const { user, onChanged } = await openList();
  await user.click(screen.getByRole("button", { name: "Change Salary" }));
  const amount = screen.getByLabelText("Amount");
  await user.clear(amount);
  await user.type(amount, "32000");
  await user.selectOptions(screen.getByLabelText("Day of the month"), "31");
  expect(screen.getByText("In shorter months, it is added on the last day.")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(onChanged).toHaveBeenCalledWith("Changes saved. They apply from the next entry."));
  expect(calls.find((c) => c.method === "PUT")?.body).toEqual({ kind: "income", amount: 32000, category: "salary", description: "Salary", day_of_month: 31, active: true });
});

test("when a change adds entries straight away, the message says so", async () => {
  setApiOverride(async (_path, init) => {
    if (init.method === "GET") return new Response(JSON.stringify({ rules }), { status: 200 });
    return new Response(JSON.stringify({ rule: rules[1], added: [entry({ kind: "expense", category: "rent", description: null, amount: 9000 })] }), { status: 200 });
  });
  const { user, onChanged } = await openList();
  await user.click(screen.getByRole("button", { name: "Resume Rent" }));
  await waitFor(() => expect(onChanged).toHaveBeenCalledWith("Added by itself: Rent, ₹9,000"));
});

test("with nothing yet, the list explains what it is for", async () => {
  rules = [];
  render(<RecurringManager onChanged={vi.fn()} onClose={vi.fn()} />);
  expect(await screen.findByText("Nothing repeats yet.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Add a repeating entry" })).toBeInTheDocument();
});
