import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("../lib/supabase", () => ({ authConfigured: true, supabase: { auth: {} } }));

import { setApiOverride } from "../lib/api";
import { EntryForm } from "./EntryForm";
import { parseSpokenEntry } from "./spokenEntry";
import { todayISO } from "./types";

// ---------- understanding a spoken entry ----------

test.each([
  ["petrol pe 200 kharch kiye", "expense", 200, "transport", "Petrol"],
  ["पेट्रोल पर 200 रुपये खर्च किए", "expense", 200, "transport", "पेट्रोल"],
  ["spent 450 on lunch", "expense", 450, "food", "Lunch"],
  ["Maggi 30", "expense", 30, "food", "Maggi"],
  ["auto 60 rupees", "expense", 60, "transport", "Auto"],
  ["dawai ke liye 250 diye", "expense", 250, "medical", "Dawai"],
  ["बिजली का बिल 900 भरा", "expense", 900, "utilities", "बिजली बिल"],
  ["ghar 5000 bheje", "expense", 5000, "family", "Ghar bheje"],
  ["room rent 9000 diya", "expense", 9000, "rent", "Room rent"],
  ["sabzi 80", "expense", 80, "groceries", "Sabzi"],
  ["bike ki emi 2500", "expense", 2500, "emi", "Bike emi"],
  ["salary 30000 aayi", "income", 30000, "salary", null],
  ["सैलरी 30000 आई", "income", 30000, "salary", null],
  ["mujhe 2000 freelance project ke mile", "income", 2000, "freelance", "Project"],
  ["pocket money 1500 mili", "income", 1500, "allowance", null],
  ["got 800 from dukaan sale", "income", 800, "business", "From dukaan sale"],
])("%s", (spoken, kind, amount, category, description) => {
  expect(parseSpokenEntry(spoken)).toMatchObject({ kind, amount, category, description });
});

test("yesterday and today are understood", () => {
  expect(parseSpokenEntry("kal sabzi 80").daysAgo).toBe(1);
  expect(parseSpokenEntry("कल दूध 60").daysAgo).toBe(1);
  expect(parseSpokenEntry("yesterday spent 100 on tea").daysAgo).toBe(1);
  expect(parseSpokenEntry("aaj chai 20").daysAgo).toBe(0);
  expect(parseSpokenEntry("chai 20").daysAgo).toBeNull();
  expect(parseSpokenEntry("kal sabzi 80").description).toBe("Sabzi"); // "kal" is not part of the item
});

test("when the sentence doesn't say, nothing is guessed", () => {
  expect(parseSpokenEntry("300")).toEqual({ kind: null, amount: 300, category: null, description: null, daysAgo: null, monthly: false });
  expect(parseSpokenEntry("something 120")).toMatchObject({ kind: null, category: null, amount: 120 });
  expect(parseSpokenEntry("petrol").amount).toBeNull();
});

test("words are matched whole, not inside other words", () => {
  expect(parseSpokenEntry("bus 40").category).toBe("transport");
  expect(parseSpokenEntry("busy day snacks 50").category).toBe("food"); // "bus" inside "busy" is not transport
  expect(parseSpokenEntry("Dalia 90").category).toBeNull(); // "dal" inside "Dalia" is not groceries
});

// ---------- the mic in the Add entry form ----------

class FakeRecognition {
  static last: FakeRecognition | null = null;
  lang = "";
  interimResults = true;
  maxAlternatives = 0;
  continuous = true;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onend: (() => void) | null = null;
  constructor() { FakeRecognition.last = this; }
  start() {}
  abort() { this.onend?.(); }
  say(text: string) { act(() => { this.onresult?.({ results: [[{ transcript: text }]] }); this.onend?.(); }); }
}

let sent: unknown[];
const onSaved = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  (window as unknown as Record<string, unknown>).webkitSpeechRecognition = FakeRecognition;
  sent = [];
  setApiOverride(async (_path, init) => {
    sent.push(init.body);
    return new Response(JSON.stringify({ id: "1" }), { status: 201 });
  });
});

afterEach(() => {
  delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
  setApiOverride(null);
});

const form = () => render(<EntryForm defaultDate={todayISO()} onSaved={onSaved} onCancel={() => undefined} />);

async function speak(text: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Speak instead of typing" }));
  FakeRecognition.last!.say(text);
  return user;
}

test("saying an expense fills the form, and it is saved only when the person presses Save", async () => {
  form();
  const user = await speak("petrol pe 200 kharch kiye");
  expect(screen.getByRole("radio", { name: "I spent" })).toBeChecked();
  expect(screen.getByLabelText("Amount")).toHaveValue("200");
  expect(screen.getByLabelText("Category")).toHaveValue("transport");
  expect(screen.getByDisplayValue("Petrol")).toBeInTheDocument();
  expect(screen.getByText(/I heard: "petrol pe 200 kharch kiye"/)).toBeInTheDocument();
  expect(sent).toEqual([]);

  await user.click(screen.getByRole("button", { name: /^(Save|Add)/ }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(sent[0]).toMatchObject({ kind: "expense", amount: 200, category: "transport", description: "Petrol", occurred_on: todayISO() });
});

test("saying money received switches the form to money in", async () => {
  form();
  await speak("salary 30000 aayi");
  expect(screen.getByRole("radio", { name: "I received" })).toBeChecked();
  expect(screen.getByLabelText("Amount")).toHaveValue("30,000");
  expect(screen.getByLabelText("Category")).toHaveValue("salary");
});

test("'kal' sets yesterday's date", async () => {
  form();
  const user = await speak("kal sabzi 80");
  await user.click(screen.getByRole("button", { name: /^(Save|Add)/ }));
  const now = new Date();
  await waitFor(() => expect(sent[0]).toMatchObject({ occurred_on: todayISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)), category: "groceries" }));
});

test("if the category isn't clear, the person is asked to pick one", async () => {
  form();
  await speak("something 120");
  expect(screen.getByLabelText("Amount")).toHaveValue("120");
  expect(screen.getByRole("alert")).toHaveTextContent("Please choose a category.");
});

test("if no amount was heard, the person is asked to type it", async () => {
  form();
  await speak("petrol");
  expect(screen.getByLabelText("Category")).toHaveValue("transport");
  expect(screen.getByRole("alert")).toHaveTextContent("I couldn't hear the amount. Please type it.");
});

test("the mic is only for adding, and hidden where the browser can't do voice", () => {
  const view = render(<EntryForm defaultDate={todayISO()} editing={{ id: "e1", kind: "expense", amount: 30, occurred_on: todayISO(), category: "food", description: null, notes: null, created_at: "" }} onSaved={onSaved} onCancel={() => undefined} />);
  expect(screen.queryByRole("button", { name: "Speak instead of typing" })).not.toBeInTheDocument();
  view.unmount();
  delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
  form();
  expect(screen.queryByRole("button", { name: "Speak instead of typing" })).not.toBeInTheDocument();
  expect(screen.getByLabelText("Amount")).toBeInTheDocument();
});
