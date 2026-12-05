/**
 * Hindi and English for the whole website.
 *
 * How it works:
 *  - Text is written in English in the code and wrapped in t(): t("Add entry").
 *  - In Hindi mode, t() looks the English text up in the Hindi dictionary (./hi/*.ts).
 *    Anything missing falls back to English, so the site never shows a blank.
 *  - Values go in braces: t("You owe {amount}", { amount: rupees(1500) }).
 *  - For text with bold parts or links inside, use tx(), which can put React elements into the braces.
 *  - Call t() while drawing the page (inside a component or a function it calls), never at the top
 *    of a file, so it picks up the language chosen at that moment.
 *
 * The chosen language is remembered on the device, sent to the server with every request (X-Lang),
 * and set on <html lang>, so screen readers read Hindi correctly.
 */
import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { HI } from "./hi";

export type Lang = "en" | "hi";
type Vars = Record<string, string | number>;

const STORAGE_KEY = "arthsaathi.lang";

function storedLang(): Lang {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "hi" || saved === "en") return saved;
  } catch {
    /* private mode */
  }
  return "en";
}

let current: Lang = typeof window === "undefined" ? "en" : storedLang();

/** The language in use right now. */
export function getLang(): Lang {
  return current;
}

/** "en-IN" or "hi-IN", for dates and numbers. */
export function locale(): string {
  return current === "hi" ? "hi-IN" : "en-IN";
}

function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
}

/** The text in the language in use. */
export function t(english: string, vars?: Vars): string {
  const text = current === "hi" ? HI[english] ?? english : english;
  return fill(text, vars);
}

/** Like t(), but braces may hold React elements: tx("You owe {amount}", { amount: <b>₹1,500</b> }). */
export function tx(english: string, parts: Record<string, ReactNode>): ReactNode {
  const text = current === "hi" ? HI[english] ?? english : english;
  return text.split(/(\{\w+\})/g).map((piece, i) => {
    const name = /^\{(\w+)\}$/.exec(piece)?.[1];
    return <Fragment key={i}>{name && name in parts ? parts[name] : piece}</Fragment>;
  });
}

type LanguageState = { lang: Lang; setLang: (lang: Lang) => void };
const LanguageContext = createContext<LanguageState>({ lang: "en", setLang: () => undefined });

/**
 * Wraps the whole site. Changing the language redraws everything below it in the new language.
 * (Open forms close when that happens; the language is not something people change mid-task.)
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(current);

  useEffect(() => {
    document.documentElement.lang = lang === "hi" ? "hi" : "en";
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    current = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* private mode: the choice lasts until the page is closed */
    }
    setLangState(next);
  }, []);

  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return (
    <LanguageContext.Provider value={value}>
      <Fragment key={lang}>{children}</Fragment>
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageState {
  return useContext(LanguageContext);
}

/** For tests: switch language without the provider. */
export function setLangForTests(lang: Lang) {
  current = lang;
}
