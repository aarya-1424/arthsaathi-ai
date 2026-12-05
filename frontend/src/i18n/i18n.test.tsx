import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test } from "vitest";
import { getLang, LanguageProvider, locale, setLangForTests, t, tx } from "./index";
import { LanguageToggle } from "./LanguageToggle";
import { HI } from "./hi";

afterEach(() => {
  setLangForTests("en");
  window.localStorage.clear();
});

// Every source file of the website, as text.
const SOURCES = import.meta.glob(["../**/*.ts", "../**/*.tsx", "!../**/*.test.ts", "!../**/*.test.tsx", "!../i18n/**", "!../preview/**"], {
  query: "?raw", import: "default", eager: true,
}) as Record<string, string>;

/** Every English text passed to t("...") or tx("...") in the code, with the file it is in. */
function wrappedTexts(): { text: string; file: string }[] {
  const found: { text: string; file: string }[] = [];
  const call = /\btx?\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\$]|\\.)*)`)/g;
  for (const [file, source] of Object.entries(SOURCES)) {
    for (const m of source.matchAll(call)) {
      const raw = m[1] ?? m[2] ?? m[3];
      found.push({ text: raw.replace(/\\(["'`\\])/g, "$1").replace(/\\n/g, "\n"), file });
    }
  }
  return found;
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test("every text shown on the website has a Hindi version", () => {
  const missing = wrappedTexts().filter(({ text }) => !(text in HI)).map(({ text, file }) => `${file}: ${text}`);
  expect([...new Set(missing)]).toEqual([]);
});

test("each Hindi text keeps the same {placeholders} as its English text", () => {
  const wrong = Object.entries(HI).filter(([en, hi]) => placeholders(en).join() !== placeholders(hi).join()).map(([en]) => en);
  expect(wrong).toEqual([]);
});

test("the Hindi dictionary has no empty or untranslated entries", () => {
  const bad = Object.entries(HI).filter(([en, hi]) => !hi.trim() || (hi === en && /[a-z]{4}/i.test(en.replace(/\{\w+\}|ArthSaathi|EMI|AI|PIN|OTP|UPI|SIP|PDF|CSV/g, ""))));
  expect(bad.map(([en]) => en)).toEqual([]);
});

test("the code has some wrapped text, so the scan above really ran", () => {
  expect(wrappedTexts().length).toBeGreaterThan(20);
});

test("t() fills in values and falls back to English for anything unknown", () => {
  expect(t("Try again")).toBe("Try again");
  setLangForTests("hi");
  expect(t("Try again")).toBe("फिर से कोशिश करें");
  expect(t("A sentence nobody translated")).toBe("A sentence nobody translated");
  expect(t("Hello {name}, {name}", { name: "Riya" })).toBe("Hello Riya, Riya");
  expect(locale()).toBe("hi-IN");
});

test("tx() can put elements inside a sentence", () => {
  render(<p>{tx("You owe {amount} today", { amount: <b>₹1,500</b> })}</p>);
  expect(screen.getByText("₹1,500").tagName).toBe("B");
});

test("the switch shows the other language, remembers the choice and marks the page language", async () => {
  const user = userEvent.setup();
  // Text must be made while a component draws, so it is redrawn when the language changes.
  function Message() {
    return <p>{t("Try again")}</p>;
  }
  render(<LanguageProvider><LanguageToggle /><Message /></LanguageProvider>);
  expect(screen.getByText("Try again")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /Switch to Hindi/ }));
  expect(screen.getByText("फिर से कोशिश करें")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Switch to English/ })).toHaveTextContent("English");
  expect(getLang()).toBe("hi");
  expect(window.localStorage.getItem("arthsaathi.lang")).toBe("hi");
  expect(document.documentElement.lang).toBe("hi");
  await user.click(screen.getByRole("button", { name: /Switch to English/ }));
  expect(screen.getByText("Try again")).toBeInTheDocument();
  expect(document.documentElement.lang).toBe("en");
});
