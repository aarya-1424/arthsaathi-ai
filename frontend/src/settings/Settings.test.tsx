import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
  updateUser: vi.fn(),
  signInWithPassword: vi.fn(),
}));
vi.mock("../lib/supabase", () => ({ authConfigured: true, supabase: { auth } }));
const assign = vi.hoisted(() => vi.fn());
vi.mock("../lib/leave", () => ({ leaveTo: assign }));

import App from "../App";
import { entriesCsv, exportName, type ExportEntry } from "./exportData";

const PROFILE = {
  display_name: "Rahul",
  onboarding_complete: true,
  financial: {
    occupation: "salaried", age_range: null, state: null, monthly_income: 28000, income_source: null, monthly_expenses: 20000,
    monthly_savings: null, monthly_emi: null, dependents: null, emergency_fund: null, goals: [], other_goal: null, knowledge_level: "beginner",
  },
};
const EXPORT = {
  app: "ArthSaathi", format_version: 1, exported_at: "2026-12-02T10:00:00+00:00",
  account: { email: "rahul@example.com", name: "Rahul", created_at: null }, profile: PROFILE.financial,
  entries: [
    { kind: "income", amount: 28000, occurred_on: "2026-11-01", category: "salary", description: "Salary", notes: null },
    { kind: "expense", amount: 450, occurred_on: "2026-11-10", category: "food", description: "Lunch", notes: null },
  ],
  budgets: [], goals: [], ai: { insights_turned_on: false, saved_insights: [], daily_use: [] },
};

let calls: { url: string; method: string; body: unknown }[];
let deleteAnswer: { ok: boolean; status: number; body: unknown };
let exportFails: boolean;
let saved: { name: string; text: string; type: string }[];

beforeEach(() => {
  vi.clearAllMocks();
  auth.getSession.mockResolvedValue({ data: { session: { access_token: "t", user: { email: "rahul@example.com" } } } });
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  auth.updateUser.mockResolvedValue({ error: null });
  auth.signInWithPassword.mockResolvedValue({ error: null });
  auth.signOut.mockResolvedValue({ error: null });
  calls = [];
  deleteAnswer = { ok: true, status: 200, body: { deleted: true } };
  exportFails = false;
  saved = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
    if (url === "/api/profile") return ok(PROFILE);
    if (url === "/api/ai/settings") return ok({ enabled: false, decided: true, available: true });
    if (url === "/api/account/export") return exportFails ? { ok: false, status: 503, json: async () => ({ detail: "We could not reach the database. Please try again in a moment." }) } : ok(EXPORT);
    if (url === "/api/account/delete") return { ok: deleteAnswer.ok, status: deleteAnswer.status, json: async () => deleteAnswer.body };
    throw new Error(`unexpected ${url}`);
  }));
  // Capture "saved" files instead of really downloading them.
  const blobs = new Map<string, Blob>();
  vi.stubGlobal("URL", Object.assign(URL, {
    createObjectURL: (b: Blob) => { const id = `blob:${blobs.size}`; blobs.set(id, b); return id; },
    revokeObjectURL: () => undefined,
  }));
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    const blob = blobs.get(this.href);
    if (blob) void blob.text().then((text) => saved.push({ name: this.download, text, type: blob.type }));
  });
});

async function openSettings() {
  window.history.replaceState(null, "", "/settings");
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: "Settings" });
}

test("Settings is reached from the Profile page", async () => {
  const user = userEvent.setup();
  window.history.replaceState(null, "", "/profile");
  render(<App />);
  // The first render loads the app code, which can be slow on a busy machine.
  await user.click(await screen.findByRole("button", { name: "Settings" }, { timeout: 5000 }));
  expect(await screen.findByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument();
});

test("Settings shows the account, the AI switch, data download and account deletion", async () => {
  await openSettings();
  expect(within(screen.getByRole("main")).getByText("rahul@example.com")).toBeInTheDocument();
  expect(await screen.findByRole("switch", { name: "AI insights" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Download everything" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Entries for Excel" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Delete my account" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
});

// ---------- download ----------

test("'Download everything' saves one file with all the person's data", async () => {
  const user = userEvent.setup();
  await openSettings();
  await user.click(screen.getByRole("button", { name: "Download everything" }));
  await waitFor(() => expect(saved).toHaveLength(1));
  expect(saved[0].name).toMatch(/^arthsaathi-data-\d{4}-\d{2}-\d{2}\.json$/);
  expect(JSON.parse(saved[0].text)).toEqual(EXPORT);
  expect(await screen.findByText("Download started")).toBeInTheDocument();
  expect(calls.filter((c) => c.url === "/api/account/export").map((c) => c.method)).toEqual(["GET"]);
});

test("'Entries for Excel' saves a simple table", async () => {
  const user = userEvent.setup();
  await openSettings();
  await user.click(screen.getByRole("button", { name: "Entries for Excel" }));
  await waitFor(() => expect(saved).toHaveLength(1));
  expect(saved[0].name).toMatch(/^arthsaathi-entries-.*\.csv$/);
  expect(saved[0].text).toContain("Date,Type,Category,Amount (rupees),Description,Notes");
  expect(saved[0].text).toContain('"2026-11-10","Spent","food",450,"Lunch",');
});

test("if the download can't be prepared, Settings says so and nothing is saved", async () => {
  const user = userEvent.setup();
  exportFails = true;
  await openSettings();
  await user.click(screen.getByRole("button", { name: "Download everything" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("We could not reach the database");
  expect(saved).toEqual([]);
});

test("the Excel table is safe and readable", () => {
  const rows: ExportEntry[] = [
    { kind: "income", amount: 28000, occurred_on: "2026-11-01", category: "salary", description: null, notes: null },
    { kind: "expense", amount: 450, occurred_on: "2026-11-10", category: "food", description: 'Lunch, "special"', notes: "=HYPERLINK(\"http://evil\")" },
    { kind: "expense", amount: 30, occurred_on: "2026-11-11", category: "other", description: "+91 call", notes: "-5 discount\n@home" },
  ];
  const csv = entriesCsv(rows);
  expect(csv.charCodeAt(0)).toBe(0xfeff); // tells Excel the file is UTF-8
  const lines = csv.slice(1).trimEnd().split("\r\n");
  expect(lines[1]).toBe('"2026-11-01","Received","salary",28000,,');
  expect(lines[2]).toBe('"2026-11-10","Spent","food",450,"Lunch, ""special""","\'=HYPERLINK(""http://evil"")"'); // quotes doubled, formula defused
  expect(lines[3]).toContain(`"'+91 call","'-5 discount`);
  expect(entriesCsv([])).toBe("﻿Date,Type,Category,Amount (rupees),Description,Notes\r\n");
  expect(exportName("data", new Date(2026, 11, 2))).toBe("arthsaathi-data-2026-12-02");
});

// ---------- change password ----------

test("changing the password needs 8 characters typed the same twice", async () => {
  const user = userEvent.setup();
  await openSettings();
  await user.click(screen.getByRole("button", { name: "Change password" }));
  const dialog = await screen.findByRole("dialog", { name: "Change password" });

  await user.type(within(dialog).getByLabelText("New password"), "short");
  await user.click(within(dialog).getByRole("button", { name: "Save new password" }));
  expect(within(dialog).getByRole("alert")).toHaveTextContent("at least 8 characters");

  await user.clear(within(dialog).getByLabelText("New password"));
  await user.type(within(dialog).getByLabelText("New password"), "a-good-password");
  await user.type(within(dialog).getByLabelText("Type it again"), "a-different-one");
  await user.click(within(dialog).getByRole("button", { name: "Save new password" }));
  expect(within(dialog).getByRole("alert")).toHaveTextContent("don't match");
  expect(auth.updateUser).not.toHaveBeenCalled();

  await user.clear(within(dialog).getByLabelText("Type it again"));
  await user.type(within(dialog).getByLabelText("Type it again"), "a-good-password");
  await user.click(within(dialog).getByRole("button", { name: "Save new password" }));
  await waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith({ password: "a-good-password" }));
  expect(await screen.findByText("Password changed")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("if the password can't be changed, the form stays open and says so", async () => {
  const user = userEvent.setup();
  auth.updateUser.mockResolvedValue({ error: { message: "weak password" } });
  await openSettings();
  await user.click(screen.getByRole("button", { name: "Change password" }));
  const dialog = await screen.findByRole("dialog", { name: "Change password" });
  await user.type(within(dialog).getByLabelText("New password"), "password1");
  await user.type(within(dialog).getByLabelText("Type it again"), "password1");
  await user.click(within(dialog).getByRole("button", { name: "Save new password" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("We couldn't change your password");
});

// ---------- delete account ----------

async function openDelete(user: ReturnType<typeof userEvent.setup>) {
  await openSettings();
  await user.click(screen.getByRole("button", { name: "Delete my account" }));
  return screen.findByRole("dialog", { name: "Delete your account?" });
}

test("deleting needs the password and the word DELETE before the button works", async () => {
  const user = userEvent.setup();
  const dialog = await openDelete(user);
  const button = within(dialog).getByRole("button", { name: "Delete my account forever" });
  expect(within(dialog).getByText(/We cannot bring it back/)).toBeInTheDocument();
  expect(button).toBeDisabled();
  await user.type(within(dialog).getByLabelText("Your password"), "my-password");
  expect(button).toBeDisabled();
  await user.type(within(dialog).getByLabelText("Type DELETE to confirm"), "delete");
  expect(button).toBeDisabled(); // must be exact
  await user.clear(within(dialog).getByLabelText("Type DELETE to confirm"));
  await user.type(within(dialog).getByLabelText("Type DELETE to confirm"), "DELETE");
  expect(button).toBeEnabled();
  expect(calls.some((c) => c.url === "/api/account/delete")).toBe(false);
});

test("a confirmed delete checks the password, deletes, signs out on this device and says goodbye", async () => {
  const user = userEvent.setup();
  const dialog = await openDelete(user);
  await user.type(within(dialog).getByLabelText("Your password"), "my-password");
  await user.type(within(dialog).getByLabelText("Type DELETE to confirm"), "DELETE");
  await user.click(within(dialog).getByRole("button", { name: "Delete my account forever" }));

  await waitFor(() => expect(assign).toHaveBeenCalledWith("/?deleted=1"));
  expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "rahul@example.com", password: "my-password" });
  expect(calls.filter((c) => c.url === "/api/account/delete")).toEqual([{ url: "/api/account/delete", method: "POST", body: { confirm: "DELETE" } }]);
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  // the password check comes before the delete
  expect(auth.signInWithPassword.mock.invocationCallOrder[0]).toBeLessThan(auth.signOut.mock.invocationCallOrder[0]);
});

test("a wrong password deletes nothing", async () => {
  const user = userEvent.setup();
  auth.signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
  const dialog = await openDelete(user);
  await user.type(within(dialog).getByLabelText("Your password"), "wrong");
  await user.type(within(dialog).getByLabelText("Type DELETE to confirm"), "DELETE");
  await user.click(within(dialog).getByRole("button", { name: "Delete my account forever" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("That password is not correct.");
  expect(calls.some((c) => c.url === "/api/account/delete")).toBe(false);
  expect(assign).not.toHaveBeenCalled();
  expect(auth.signOut).not.toHaveBeenCalled();
});

test("if the server refuses, the person stays signed in and sees why", async () => {
  const user = userEvent.setup();
  deleteAnswer = { ok: false, status: 403, body: { detail: "Please enter your password again to delete your account." } };
  const dialog = await openDelete(user);
  await user.type(within(dialog).getByLabelText("Your password"), "my-password");
  await user.type(within(dialog).getByLabelText("Type DELETE to confirm"), "DELETE");
  await user.click(within(dialog).getByRole("button", { name: "Delete my account forever" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("Please enter your password again");
  expect(assign).not.toHaveBeenCalled();
  expect(auth.signOut).not.toHaveBeenCalled();
});

test("'Keep my account' closes the form without doing anything", async () => {
  const user = userEvent.setup();
  const dialog = await openDelete(user);
  await user.click(within(dialog).getByRole("button", { name: "Keep my account" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(auth.signInWithPassword).not.toHaveBeenCalled();
});
