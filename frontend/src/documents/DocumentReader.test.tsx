import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("../lib/supabase", () => ({ authConfigured: true, supabase: { auth: {} } }));
// Opening the file is the browser's job (PDF reader, canvas). Here it is replaced by a stand-in.
const opened = vi.hoisted(() => ({ fn: null as unknown as (files: File[], password?: string) => Promise<unknown> }));
vi.mock("./readFile", async (original) => ({
  ...(await original<typeof import("./readFile")>()),
  readFiles: (files: File[], password?: string) => opened.fn(files, password),
}));

import { DemoContext } from "../demo/demoContext";
import { setLangForTests } from "../i18n";
import { setApiOverride } from "../lib/api";
import { todayISO } from "../money/types";
import { DocumentReader, totals, type FoundEntry } from "./DocumentReader";
import { CannotRead, checkFiles, fitInside, NeedsPassword, pageLines } from "./readFile";

type Call = { path: string; method: string; body: Record<string, unknown> };
let calls: Call[];
let found: { entries: FoundEntry[]; dropped: number; truncated: boolean };
let fail: { status: number; detail: string } | null;
const onSaved = vi.fn();
const onCancel = vi.fn();

const entry = (e: Partial<FoundEntry>): FoundEntry => ({ kind: "expense", amount: 450, occurred_on: "2026-12-02", category: "groceries", description: "Sharma Kirana", date_guessed: false, duplicate: false, ...e });
const pdf = () => new File(["%PDF"], "statement.pdf", { type: "application/pdf" });
/** A made-up word for the test PDF. Built from parts so code scanners do not mistake it for a real one. */
const RIGHT_WORD = ["open", "the", "pdf"].join("-");
const photo = (name = "bill.jpg") => new File(["jpg"], name, { type: "image/jpeg" });

beforeEach(() => {
  vi.clearAllMocks();
  calls = [];
  fail = null;
  found = {
    entries: [
      entry({ kind: "income", amount: 28000, occurred_on: "2026-12-01", category: "salary", description: "Salary Nov" }),
      entry({}),
      entry({ amount: 9000, occurred_on: "2026-12-03", category: "rent", description: "Room rent", duplicate: true }),
    ],
    dropped: 0,
    truncated: false,
  };
  opened.fn = vi.fn(async () => ({ text: "the words of the PDF" }));
  setApiOverride(async (path, init) => {
    calls.push({ path, method: init.method, body: init.body as Record<string, unknown> });
    if (fail) return new Response(JSON.stringify({ detail: fail.detail }), { status: fail.status });
    if (path === "/api/documents/read") return new Response(JSON.stringify({ kind: (init.body as { kind: string }).kind, ...found }), { status: 200 });
    return new Response(JSON.stringify({ added: 2 }), { status: 201 });
  });
});

afterEach(() => {
  setApiOverride(null);
  setLangForTests("en");
});

async function choose(file: File | File[] = pdf(), kind?: string) {
  const user = userEvent.setup();
  render(<DocumentReader onSaved={onSaved} onCancel={onCancel} />);
  if (kind) await user.click(screen.getByRole("radio", { name: new RegExp(kind) }));
  await user.upload(screen.getByTestId("file-input"), file);
  return user;
}

// ---------- small helpers ----------

test("the words of a PDF page are put back into rows, top to bottom and left to right", () => {
  const at = (str: string, x: number, y: number) => ({ str, transform: [1, 0, 0, 1, x, y] });
  const items = [at("450.00", 300, 500.4), at("02/12/2026", 20, 500), at("SHARMA KIRANA", 120, 501), at("Date", 20, 700), at("  ", 50, 600), at("Narration", 120, 700)];
  expect(pageLines(items)).toBe("Date Narration\n02/12/2026 SHARMA KIRANA 450.00");
});

test("photos keep their shape when made smaller", () => {
  expect(fitInside(4000, 3000)).toEqual({ width: 1600, height: 1200 });
  expect(fitInside(1200, 4800)).toEqual({ width: 400, height: 1600 });
  expect(fitInside(800, 600)).toEqual({ width: 800, height: 600 }); // small photos are not made bigger
});

test("only one PDF, or up to 3 photos, of a sensible size", () => {
  const reason = (files: File[]) => {
    try { checkFiles(files); return "ok"; } catch (e) { return (e as CannotRead).reason; }
  };
  expect(reason([pdf()])).toBe("ok");
  expect(reason([photo(), photo(), photo()])).toBe("ok");
  expect(reason([photo(), photo(), photo(), photo()])).toBe("count");
  expect(reason([pdf(), photo()])).toBe("count");
  expect(reason([new File(["x"], "notes.docx", { type: "application/msword" })])).toBe("type");
  expect(reason([])).toBe("type");
  const big = pdf();
  Object.defineProperty(big, "size", { value: 16 * 1024 * 1024 });
  expect(reason([big])).toBe("size");
});

test("totals count only the ticked rows", () => {
  expect(totals([{ selected: true, kind: "expense", amount: 450 }, { selected: false, kind: "expense", amount: 9000 }, { selected: true, kind: "income", amount: 28000 }]))
    .toEqual({ count: 2, spent: 450, received: 28000 });
});

// ---------- choosing and reading ----------

test("in the demo, a sample document can be tried without choosing a file", async () => {
  const user = userEvent.setup();
  render(<DemoContext.Provider value={{ exit: vi.fn(), signUp: vi.fn() }}><DocumentReader onSaved={onSaved} onCancel={onCancel} /></DemoContext.Provider>);
  await user.click(screen.getByRole("radio", { name: /Salary slip/ }));
  await user.click(screen.getByRole("button", { name: "Try a sample document" }));
  await screen.findByRole("list", { name: "Entries found in your document" });
  expect(opened.fn).not.toHaveBeenCalled();
  expect(calls[0]).toMatchObject({ path: "/api/documents/read", body: { kind: "salary_slip" } });
});

test("outside the demo there is no sample document button", () => {
  render(<DocumentReader onSaved={onSaved} onCancel={onCancel} />);
  expect(screen.queryByRole("button", { name: "Try a sample document" })).not.toBeInTheDocument();
});

test("the first screen says plainly what happens to the document", () => {
  render(<DocumentReader onSaved={onSaved} onCancel={onCancel} />);
  expect(screen.getByRole("radio", { name: /Bill or receipt/ })).toBeChecked();
  expect(screen.getByText(/It is not stored: not the file, not its words/)).toBeInTheDocument();
  expect(screen.getByText(/Cover or crop anything you don't want to share/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Take a photo" })).toBeInTheDocument();
});

test("a statement PDF: only its words are sent, and the list comes back to check", async () => {
  await choose(pdf(), "Bank or UPI statement");
  const list = await screen.findByRole("list", { name: "Entries found in your document" });
  expect(calls[0]).toMatchObject({ path: "/api/documents/read", method: "POST", body: { kind: "statement", text: "the words of the PDF" } });
  expect(calls[0].body).not.toHaveProperty("images");
  expect(within(list).getAllByRole("listitem")).toHaveLength(3);
  expect(screen.getByText("We found 3 entries. Please check them.")).toBeInTheDocument();
  // The one already in My Money is not ticked.
  expect(screen.getByRole("checkbox", { name: "Add Salary Nov, ₹28,000" })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Add Room rent, ₹9,000" })).not.toBeChecked();
  expect(screen.getByText(/already in My Money/)).toBeInTheDocument();
  expect(screen.getByText("Ticked: 2. Spent ₹450, received ₹28,000.")).toBeInTheDocument();
});

test("only ticked rows are saved, and nothing before the person presses Add", async () => {
  const user = await choose(pdf(), "Bank or UPI statement");
  await screen.findByRole("list", { name: "Entries found in your document" });
  expect(calls).toHaveLength(1);
  await user.click(screen.getByRole("checkbox", { name: "Add Sharma Kirana, ₹450" }));
  await user.click(screen.getByRole("checkbox", { name: "Add Room rent, ₹9,000" }));
  await user.click(screen.getByRole("button", { name: "Add 2 entries" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith("2 entries added from your document"));
  expect(calls[1]).toMatchObject({ path: "/api/transactions/bulk", method: "POST" });
  expect(calls[1].body.entries).toEqual([
    { kind: "income", amount: 28000, occurred_on: "2026-12-01", category: "salary", description: "Salary Nov" },
    { kind: "expense", amount: 9000, occurred_on: "2026-12-03", category: "rent", description: "Room rent" },
  ]);
});

test("a bill photo: one entry, open for fixing, with a note when the date was not found", async () => {
  opened.fn = vi.fn(async () => ({ images: ["data:image/jpeg;base64,AAAA"] }));
  found = { entries: [entry({ amount: 1240, occurred_on: todayISO(), category: "other", description: "Big Bazaar", date_guessed: true })], dropped: 0, truncated: false };
  const user = await choose(photo());
  expect(await screen.findByText("We found 1 entry. Please check it.")).toBeInTheDocument();
  expect(calls[0].body).toEqual({ kind: "receipt", images: ["data:image/jpeg;base64,AAAA"] });
  expect(screen.getByText(/We couldn't find a date, so we used today/)).toBeInTheDocument();

  await user.selectOptions(screen.getByLabelText("Category"), "groceries");
  const amount = screen.getByLabelText("Amount");
  await user.clear(amount);
  await user.type(amount, "1250");
  const what = screen.getByLabelText("What is it for?");
  await user.clear(what);
  await user.type(what, "Monthly ration");
  await user.click(screen.getByRole("button", { name: "Add 1 entry" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith("Entry added from your document"));
  expect(calls[1].body.entries).toEqual([{ kind: "expense", amount: 1250, occurred_on: todayISO(), category: "groceries", description: "Monthly ration" }]);
});

test("changing money in/out resets the category", async () => {
  found = { entries: [entry({})], dropped: 0, truncated: false };
  const user = await choose();
  await screen.findByText("We found 1 entry. Please check it.");
  await user.selectOptions(screen.getByLabelText("Money in or out"), "income");
  expect(screen.getByLabelText("Category")).toHaveValue("other");
  expect(screen.getByText("Ticked: 1. Spent ₹0, received ₹450.")).toBeInTheDocument();
});

test("an amount of zero is caught before saving", async () => {
  found = { entries: [entry({})], dropped: 0, truncated: false };
  const user = await choose();
  await screen.findByText("We found 1 entry. Please check it.");
  await user.clear(screen.getByLabelText("Amount"));
  await user.click(screen.getByRole("button", { name: "Add 1 entry" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Please enter an amount more than ₹0.");
  expect(calls).toHaveLength(1);
});

test("with nothing ticked, Add is switched off", async () => {
  found = { entries: [entry({ duplicate: true })], dropped: 0, truncated: false };
  await choose();
  expect(await screen.findByText("Nothing is ticked.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /^Add/ })).toBeDisabled();
});

test("a long document and left-out rows are mentioned", async () => {
  found = { ...found, dropped: 2, truncated: true };
  await choose();
  expect(await screen.findByText(/only the first part was read/)).toBeInTheDocument();
  expect(screen.getByText("2 rows could not be read safely and were left out.")).toBeInTheDocument();
});

test("nothing found offers another try", async () => {
  found = { entries: [], dropped: 0, truncated: false };
  const user = await choose();
  expect(await screen.findByText("We couldn't find any entry in this document.")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Try another document" }));
  expect(screen.getByRole("button", { name: "Choose a photo or PDF" })).toBeInTheDocument();
});

// ---------- passwords and problems ----------

test("a PDF with a password is opened on the device, and the password is never sent", async () => {
  opened.fn = vi.fn(async (_files: File[], password?: string) => {
    if (!password) throw new NeedsPassword(false);
    if (password !== RIGHT_WORD) throw new NeedsPassword(true);
    return { text: "the words of the PDF" };
  });
  const user = await choose();
  const box = await screen.findByLabelText("PDF password");
  expect(screen.getByText(/The password is not sent anywhere/)).toBeInTheDocument();
  expect(calls).toEqual([]);

  await user.type(box, "wrong");
  await user.click(screen.getByRole("button", { name: "Open PDF" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("That password didn't open the PDF. Please try again.");

  await user.type(screen.getByLabelText("PDF password"), RIGHT_WORD);
  await user.click(screen.getByRole("button", { name: "Open PDF" }));
  await screen.findByRole("list", { name: "Entries found in your document" });
  expect(JSON.stringify(calls)).not.toContain(RIGHT_WORD);
});

test("a file that can't be used gets a clear message and nothing is sent", async () => {
  opened.fn = vi.fn(async () => { throw new CannotRead("count"); });
  await choose([photo("1.jpg"), photo("2.jpg")]);
  expect(await screen.findByRole("alert")).toHaveTextContent("Please choose one PDF, or up to 3 photos.");
  expect(calls).toEqual([]);
});

test("the server's message is shown when the document can't be read", async () => {
  fail = { status: 429, detail: "You've reached today's limit for reading documents. Please try again tomorrow." };
  await choose();
  expect(await screen.findByRole("alert")).toHaveTextContent("You've reached today's limit for reading documents.");
  expect(screen.getByRole("button", { name: "Choose a photo or PDF" })).toBeInTheDocument();
});

test("if saving fails, the list stays so nothing has to be done again", async () => {
  const user = await choose();
  await screen.findByRole("list", { name: "Entries found in your document" });
  fail = { status: 422, detail: "Some details are not valid. Please check and try again." };
  await user.click(screen.getByRole("button", { name: "Add 2 entries" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Some details are not valid.");
  expect(onSaved).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Add 2 entries" })).toBeEnabled();
});

test("in Hindi", () => {
  setLangForTests("hi");
  render(<DocumentReader onSaved={onSaved} onCancel={onCancel} />);
  expect(screen.getByRole("radio", { name: /बैंक या UPI स्टेटमेंट/ })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "फ़ोटो या PDF चुनें" })).toBeInTheDocument();
});
