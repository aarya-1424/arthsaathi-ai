import { useCallback, useEffect, useRef, useState } from "react";
import { getLang, t } from "../i18n";

/**
 * Voice input for Udhaar: "Maggi 30 rupees" becomes item "Maggi" and amount 30.
 *
 * The phone's browser turns speech into text (in Chrome that is done by Google's speech service;
 * ArthSaathi never receives or stores any audio). We only read the text it gives back, and the
 * person always sees and can correct the result before saving.
 */

export type VoiceLanguage = "en-IN" | "hi-IN";

const CURRENCY = "rupees|rupee|rupaye|rupaiye|rupay|rupiya|rupya|rs\\.?|inr|₹|रुपये|रुपए|रुपया|रूपये|रु\\.?";
const FILLERS = /^(?:ka|ki|ke|का|की|के|for|of|worth|at|@|-|:|,|and|aur|और)\s+|\s+(?:ka|ki|ke|का|की|के|for|of|worth|at|@|-|:|,|only)$/gi;
const SMALL_WORDS: Record<string, number> = {
  ten: 10, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100,
  das: 10, bees: 20, tees: 30, chalis: 40, pachas: 50, sau: 100,
  दस: 10, बीस: 20, तीस: 30, चालीस: 40, पचास: 50, सौ: 100,
};
export const MAX_SPOKEN = 10_000_000;

/** Hindi digits (०-९) to 0-9, and "1,500" to "1500". */
function plainDigits(text: string): string {
  return text.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d))).replace(/(\d),(?=\d)/g, "$1");
}

/**
 * Finds the item and the amount in what was said. The amount is the number next to a word like
 * "rupees"; if there is none, the last number said. Everything else is the item.
 * amount is null when no usable number was heard, so the person can type it.
 */
export function parseSpoken(spoken: string): { item: string; amount: number | null } {
  const text = plainDigits(spoken).replace(/\s+/g, " ").trim();
  if (!text) return { item: "", amount: null };

  let match = new RegExp(`(?:${CURRENCY})\\s*(\\d+)(?:\\.\\d+)?|(\\d+)(?:\\.\\d+)?\\s*(?:${CURRENCY})(?![\\p{L}])`, "iu").exec(text);
  let amount: number | null = match ? Number(match[1] ?? match[2]) : null;
  let span: [number, number] | null = match ? [match.index, match.index + match[0].length] : null;

  if (amount === null) {
    // No "rupees" was heard: take the last number ("Maggi 30", "rice 2 kg 140").
    const numbers = [...text.matchAll(/\d+(?:\.\d+)?/g)];
    const last = numbers.at(-1);
    if (last) {
      amount = Math.trunc(Number(last[0]));
      span = [last.index, last.index + last[0].length];
    }
  }
  if (amount === null) {
    // A few round numbers people say as words ("Maggi thirty rupees").
    match = new RegExp(`(?:^|\\s)(${Object.keys(SMALL_WORDS).join("|")})\\s*(?:${CURRENCY})(?![\\p{L}])`, "iu").exec(text);
    if (match) {
      amount = SMALL_WORDS[match[1].toLowerCase()];
      span = [match.index, match.index + match[0].length];
    }
  }

  let item = span ? `${text.slice(0, span[0])} ${text.slice(span[1])}` : text;
  item = item.replace(/\s+/g, " ").trim();
  for (let i = 0; i < 3; i++) item = item.replace(FILLERS, "").trim(); // "30 rupees ki Maggi" -> "Maggi"
  item = item.replace(/[.,;:!?]+$/, "").trim();
  if (item) item = item[0].toUpperCase() + item.slice(1);

  if (amount !== null && (amount <= 0 || amount > MAX_SPOKEN)) amount = null;
  return { item: item.slice(0, 120), amount };
}

// ---------- listening ----------

type Recognition = {
  lang: string; interimResults: boolean; maxAlternatives: number; continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void; abort: () => void;
};

function recognitionClass(): (new () => Recognition) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function voiceSupported(): boolean {
  return typeof window !== "undefined" && recognitionClass() !== null;
}

/** English here; shown with t() when the error happens, so it follows the chosen language. */
const FRIENDLY: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it for this site in your browser, or type instead.",
  "service-not-allowed": "The microphone is blocked. Allow it for this site in your browser, or type instead.",
  "no-speech": "I didn't hear anything. Tap the mic and try again.",
  "audio-capture": "No microphone was found. You can type instead.",
  network: "Voice needs the internet. Check your connection, or type instead.",
};

/** Listens once and hands back the text. `listening` is true while the mic is open. */
export function useVoice(onHeard: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const current = useRef<Recognition | null>(null);
  const heard = useRef(onHeard);
  heard.current = onHeard;

  useEffect(() => () => current.current?.abort(), []); // close the mic if the form goes away

  const start = useCallback((lang: VoiceLanguage) => {
    const Class = recognitionClass();
    if (!Class) return;
    current.current?.abort();
    const r = new Class();
    r.lang = lang;
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.continuous = false;
    r.onresult = (e) => {
      const text = e.results[0]?.[0]?.transcript ?? "";
      if (text.trim()) heard.current(text.trim());
    };
    r.onerror = (e) => {
      if (e.error !== "aborted") setError(FRIENDLY[e.error] ? t(FRIENDLY[e.error]) : t("Voice didn't work this time. You can type instead."));
    };
    r.onend = () => {
      setListening(false);
      current.current = null;
    };
    current.current = r;
    setError("");
    setListening(true);
    try {
      r.start();
    } catch {
      setListening(false);
      setError(t("Voice didn't work this time. You can type instead."));
    }
  }, []);

  const stop = useCallback(() => current.current?.abort(), []);

  return { listening, error, start, stop };
}

const LANGUAGE_KEY = "arthsaathi.voice-language";

/** The voice language the person chose before. If they never chose, follow the app language. */
export function savedVoiceLanguage(): VoiceLanguage {
  const fallback: VoiceLanguage = getLang() === "hi" ? "hi-IN" : "en-IN";
  try {
    const saved = window.localStorage.getItem(LANGUAGE_KEY);
    if (saved === "hi-IN" || saved === "en-IN") return saved;
    return fallback;
  } catch {
    return fallback;
  }
}

export function saveVoiceLanguage(lang: VoiceLanguage) {
  try {
    window.localStorage.setItem(LANGUAGE_KEY, lang);
  } catch {
    /* private mode: the choice just isn't remembered */
  }
}
