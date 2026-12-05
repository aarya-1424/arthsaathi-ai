import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("../lib/supabase", () => ({ authConfigured: true, supabase: { auth: {} } }));

import { setLangForTests } from "../i18n";
import { setApiOverride } from "../lib/api";
import { MemoryCard, tidyNote } from "./MemoryCard";

type Call = { path: string; method: string; body: unknown };
let calls: Call[];
let data: { memories: Record<string, unknown>[]; suggestions: { key: string; text: string }[]; limit: number };
let failNext: { status: number; detail: string } | null;
const onDone = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  calls = [];
  failNext = null;
  data = {
    memories: [
      { id: "m1", source: "you", text: "I send ₹5,000 home every month", created_at: "1" },
      { id: "m2", source: "noticed", text: "You pay rent every month.", created_at: "2" },
    ],
    suggestions: [{ key: "salary_day:1", text: "Your salary comes on day 1 of every month." }],
    limit: 30,
  };
  setApiOverride(async (path, init) => {
    calls.push({ path, method: init.method, body: init.body });
    if (failNext && init.method !== "GET") {
      const f = failNext;
      failNext = null;
      return new Response(JSON.stringify({ detail: f.detail }), { status: f.status });
    }
    if (path === "/api/memory" && init.method === "GET") return new Response(JSON.stringify(data), { status: 200 });
    if (init.method === "DELETE") return new Response(null, { status: 204 });
    return new Response(JSON.stringify({ id: "new", source: "you", text: "x", created_at: "3" }), { status: 201 });
  });
});

afterEach(() => {
  setApiOverride(null);
  setLangForTests("en");
});

const sent = (method: string) => calls.filter((c) => c.method === method);

async function shown() {
  render(<MemoryCard onDone={onDone} />);
  return screen.findByRole("list", { name: "Things ArthSaathi remembers" });
}

test("notes are tidied the same way the server does", () => {
  expect(tidyNote("  I send\n 5,000   home ")).toBe("I send 5,000 home");
});

test("shows what is remembered, with noticed things marked, and the suggestions", async () => {
  const list = await shown();
  expect(within(list).getByText("I send ₹5,000 home every month")).toBeInTheDocument();
  expect(within(list).getByText("Noticed by ArthSaathi")).toBeInTheDocument();
  expect(screen.getByText("Your salary comes on day 1 of every month.")).toBeInTheDocument();
  expect(screen.getByText(/never your name or email/)).toBeInTheDocument();
});

test("saying yes or no to a suggestion", async () => {
  const user = userEvent.setup();
  await shown();
  await user.click(screen.getByRole("button", { name: "Yes, remember: Your salary comes on day 1 of every month." }));
  await waitFor(() => expect(onDone).toHaveBeenCalledWith("Remembered"));
  expect(sent("POST")[0]).toMatchObject({ path: "/api/memory/suggestions", body: { key: "salary_day:1", keep: true } });

  await user.click(screen.getByRole("button", { name: "Don't remember: Your salary comes on day 1 of every month." }));
  await waitFor(() => expect(sent("POST")[1]).toMatchObject({ body: { key: "salary_day:1", keep: false } }));
});

test("adding a note", async () => {
  const user = userEvent.setup();
  await shown();
  const box = screen.getByLabelText("Something to remember");
  await user.type(box, "  Saving   for a bike  ");
  expect(screen.getByText("17/150")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Remember this" }));
  await waitFor(() => expect(onDone).toHaveBeenCalledWith("Remembered"));
  expect(sent("POST")[0]).toMatchObject({ path: "/api/memory", body: { text: "Saving for a bike" } });
});

test("too short or too long is caught before sending", async () => {
  const user = userEvent.setup();
  await shown();
  const box = screen.getByLabelText("Something to remember");
  await user.type(box, "ab");
  await user.click(screen.getByRole("button", { name: "Remember this" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Please write a little more.");
  await user.clear(box);
  await user.type(box, "x".repeat(160));
  await user.click(screen.getByRole("button", { name: "Remember this" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Please keep it under 150 characters.");
  expect(sent("POST")).toEqual([]);
});

test("the server's message is shown when saving fails", async () => {
  const user = userEvent.setup();
  await shown();
  failNext = { status: 422, detail: "You can keep up to 30 notes. Delete one to add another." };
  await user.type(screen.getByLabelText("Something to remember"), "One more note");
  await user.click(screen.getByRole("button", { name: "Remember this" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("You can keep up to 30 notes.");
  expect(onDone).not.toHaveBeenCalled();
});

test("at the limit, the add box is replaced by a note", async () => {
  data.memories = Array.from({ length: 30 }, (_, i) => ({ id: `m${i}`, source: "you", text: `Note ${i}`, created_at: String(i) }));
  await shown();
  expect(screen.queryByLabelText("Something to remember")).not.toBeInTheDocument();
  expect(screen.getByText("You can keep up to 30 notes. Delete one to add another.")).toBeInTheDocument();
});

test("editing a note", async () => {
  const user = userEvent.setup();
  await shown();
  await user.click(screen.getByRole("button", { name: "Change: I send ₹5,000 home every month" }));
  const box = screen.getByLabelText("Change what is remembered");
  expect(box).toHaveValue("I send ₹5,000 home every month");
  await user.clear(box);
  await user.type(box, "I send ₹6,000 home every month");
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(onDone).toHaveBeenCalledWith("Changes saved"));
  expect(sent("PUT")[0]).toMatchObject({ path: "/api/memory/m1", body: { text: "I send ₹6,000 home every month" } });
});

test("deleting asks first", async () => {
  const user = userEvent.setup();
  await shown();
  await user.click(screen.getByRole("button", { name: "Delete: You pay rent every month." }));
  expect(sent("DELETE")).toEqual([]);
  await user.click(screen.getByRole("button", { name: "Yes, forget" }));
  await waitFor(() => expect(onDone).toHaveBeenCalledWith("Forgotten"));
  expect(sent("DELETE")[0].path).toBe("/api/memory/m2");
});

test("forget everything asks first", async () => {
  const user = userEvent.setup();
  await shown();
  await user.click(screen.getByRole("button", { name: "Forget everything" }));
  expect(screen.getByText("Forget everything ArthSaathi remembers? This cannot be undone.")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Yes, forget everything" }));
  await waitFor(() => expect(onDone).toHaveBeenCalledWith("Everything is forgotten"));
  expect(sent("DELETE")[0].path).toBe("/api/memory");
});

test("nothing remembered yet", async () => {
  data = { memories: [], suggestions: [], limit: 30 };
  render(<MemoryCard onDone={onDone} />);
  expect(await screen.findByText("Nothing remembered yet.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Forget everything" })).not.toBeInTheDocument();
});

test("in Hindi", async () => {
  setLangForTests("hi");
  render(<MemoryCard onDone={onDone} />);
  expect(await screen.findByRole("heading", { name: "ArthSaathi को क्या याद है" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "सब भूल जाओ" })).toBeInTheDocument();
});
