import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("../lib/supabase", () => ({ authConfigured: true, supabase: { auth: {} } }));

import { setApiOverride } from "../lib/api";
import { PurchaseForm } from "./forms";
import type { Shop } from "./types";
import { parseSpoken } from "./voice";

// ---------- turning spoken words into an item and an amount ----------

test.each([
  ["Maggi 30 rupees", "Maggi", 30],
  ["maggi 30", "Maggi", 30],
  ["30 rupees ki Maggi", "Maggi", 30],
  ["Maggi ka 30 rupaye", "Maggi", 30],
  ["rice 2 kg 140 rupees", "Rice 2 kg", 140], // the number next to "rupees" is the price, not the 2
  ["rice 2 kg 140", "Rice 2 kg", 140], // without "rupees": the last number
  ["₹45 tea and biscuits", "Tea and biscuits", 45],
  ["tea and biscuits rs 45", "Tea and biscuits", 45],
  ["Rs. 60 bread", "Bread", 60],
  ["monthly groceries 1,500 rupees", "Monthly groceries", 1500],
  ["मैगी 30 रुपये", "मैगी", 30],
  ["दूध ४५ रुपये", "दूध", 45], // Hindi digits
  ["30 रुपये की मैगी", "मैगी", 30],
  ["Maggi thirty rupees", "Maggi", 30],
  ["atta pachas rupaye", "Atta", 50],
  ["250 rupees", "", 250], // just an amount is fine
  ["Maggi 30 rupees.", "Maggi", 30],
  ["  Maggi   30   rupees  ", "Maggi", 30],
  ["chips 20.50 rupees", "Chips", 20], // whole rupees only
])("%s -> item %j, amount %j", (spoken, item, amount) => {
  expect(parseSpoken(spoken)).toEqual({ item, amount });
});

test.each([
  ["Maggi", "Maggi"], // no amount heard: the person types it
  ["", ""],
  ["a packet of biscuits", "A packet of biscuits"],
  ["Maggi 0 rupees", "Maggi"], // zero is not an amount
  ["house 99999999 rupees", "House"], // far too large
])("%s has no usable amount", (spoken, item) => {
  expect(parseSpoken(spoken)).toEqual({ item, amount: null });
});

test("a very long sentence is cut to what the notebook can hold", () => {
  expect(parseSpoken(`${"word ".repeat(60)} 30 rupees`).item.length).toBeLessThanOrEqual(120);
});

// ---------- the mic button in the form ----------

const SHOP: Shop = { id: "s1", name: "Sharma Kirana", bought: 0, paid: 0, balance: 0, entry_count: 0, last_on: null };

class FakeRecognition {
  static last: FakeRecognition | null = null;
  lang = "";
  interimResults = true;
  maxAlternatives = 0;
  continuous = true;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onend: (() => void) | null = null;
  started = false;
  aborted = false;
  constructor() { FakeRecognition.last = this; }
  start() { this.started = true; }
  abort() { this.aborted = true; this.onend?.(); }
  say(text: string) { act(() => { this.onresult?.({ results: [[{ transcript: text }]] }); this.onend?.(); }); }
  fail(error: string) { act(() => { this.onerror?.({ error }); this.onend?.(); }); }
}

let sent: unknown[];
const onSaved = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  FakeRecognition.last = null;
  (window as unknown as Record<string, unknown>).webkitSpeechRecognition = FakeRecognition;
  sent = [];
  setApiOverride(async (_path, init) => {
    sent.push(init.body);
    return new Response(JSON.stringify({ entry: {}, limit: null, alert: null }), { status: 201 });
  });
});

afterEach(() => {
  delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
  setApiOverride(null);
});

const form = (editing = false) =>
  render(<PurchaseForm shop={SHOP} onSaved={onSaved} onCancel={() => undefined}
    editing={editing ? { id: "e1", kind: "purchase", amount: 30, item: "Maggi", occurred_on: "2026-12-01", created_at: "", edited_at: null, in_money: false } : undefined} />);

test("saying it fills the boxes, and nothing is saved until the person presses the button", async () => {
  const user = userEvent.setup();
  form();
  await user.click(screen.getByRole("button", { name: "Speak instead of typing" }));
  expect(screen.getByRole("button", { name: "Stop listening" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByText("Listening...")).toBeInTheDocument();
  const mic = FakeRecognition.last!;
  expect([mic.started, mic.lang, mic.interimResults, mic.continuous]).toEqual([true, "en-IN", false, false]);

  mic.say("Maggi 30 rupees");
  expect(screen.getByLabelText("What did you buy?")).toHaveValue("Maggi");
  expect(screen.getByLabelText("How much?")).toHaveValue("30");
  expect(screen.getByText(/I heard: "Maggi 30 rupees"/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Speak instead of typing" })).toBeInTheDocument(); // the mic closed by itself
  expect(sent).toEqual([]);

  await user.click(screen.getByRole("button", { name: "Add to udhaar" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(sent[0]).toMatchObject({ item: "Maggi", amount: 30 });
});

test("what was heard can be corrected by typing before saving", async () => {
  const user = userEvent.setup();
  form();
  await user.click(screen.getByRole("button", { name: "Speak instead of typing" }));
  FakeRecognition.last!.say("Maggie 13 rupees");
  await user.clear(screen.getByLabelText("How much?"));
  await user.type(screen.getByLabelText("How much?"), "30");
  await user.click(screen.getByRole("button", { name: "Add to udhaar" }));
  await waitFor(() => expect(sent[0]).toMatchObject({ item: "Maggie", amount: 30 }));
});

test("if no amount was heard, the item is kept and the person is asked to type the amount", async () => {
  const user = userEvent.setup();
  form();
  await user.click(screen.getByRole("button", { name: "Speak instead of typing" }));
  FakeRecognition.last!.say("a packet of biscuits");
  expect(screen.getByLabelText("What did you buy?")).toHaveValue("A packet of biscuits");
  expect(screen.getByLabelText("How much?")).toHaveValue("");
  expect(screen.getByRole("alert")).toHaveTextContent("I couldn't hear the amount. Please type it.");
});

test("Hindi can be chosen, and the choice is remembered on this device", async () => {
  const user = userEvent.setup();
  const first = form();
  const languages = screen.getByRole("group", { name: "Language you will speak" });
  await user.click(within(languages).getByRole("button", { name: "हिन्दी / Hinglish" }));
  await user.click(screen.getByRole("button", { name: "Speak instead of typing" }));
  expect(FakeRecognition.last!.lang).toBe("hi-IN");
  FakeRecognition.last!.say("दूध ४५ रुपये");
  expect(screen.getByLabelText("What did you buy?")).toHaveValue("दूध");
  expect(screen.getByLabelText("How much?")).toHaveValue("45");
  first.unmount();
  form();
  expect(within(screen.getByRole("group", { name: "Language you will speak" })).getByRole("button", { name: "हिन्दी / Hinglish" })).toHaveAttribute("aria-pressed", "true");
});

test.each([
  ["not-allowed", /microphone is blocked/],
  ["no-speech", /didn't hear anything/],
  ["network", /needs the internet/],
  ["something-new", /Voice didn't work this time/],
])("when the mic fails with %s, a plain message is shown and typing still works", async (code, message) => {
  const user = userEvent.setup();
  form();
  await user.click(screen.getByRole("button", { name: "Speak instead of typing" }));
  FakeRecognition.last!.fail(code);
  expect(screen.getByRole("alert")).toHaveTextContent(message);
  await user.type(screen.getByLabelText("How much?"), "20");
  await user.click(screen.getByRole("button", { name: "Add to udhaar" }));
  await waitFor(() => expect(sent[0]).toMatchObject({ amount: 20 }));
});

test("tapping the mic again stops listening, and closing the form closes the mic", async () => {
  const user = userEvent.setup();
  const view = form();
  await user.click(screen.getByRole("button", { name: "Speak instead of typing" }));
  await user.click(screen.getByRole("button", { name: "Stop listening" }));
  expect(FakeRecognition.last!.aborted).toBe(true);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument(); // stopping is not an error
  await user.click(screen.getByRole("button", { name: "Speak instead of typing" }));
  const open = FakeRecognition.last!;
  view.unmount();
  expect(open.aborted).toBe(true);
});

test("phones without voice support simply don't show the mic", () => {
  delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
  form();
  expect(screen.queryByRole("button", { name: "Speak instead of typing" })).not.toBeInTheDocument();
  expect(screen.getByLabelText("What did you buy?")).toBeInTheDocument();
});

test("the mic is for adding, not for correcting an old line", () => {
  form(true);
  expect(screen.queryByRole("button", { name: "Speak instead of typing" })).not.toBeInTheDocument();
});
