import { Languages } from "lucide-react";
import { cn } from "../ui/components";
import { useLanguage } from "./index";

/**
 * Switches between English and Hindi. It always shows the OTHER language, written in that language,
 * so a person who reads only Hindi can find it: "हिन्दी" on the English site, "English" on the Hindi site.
 */
export function LanguageToggle({ className }: { className?: string }) {
  const { lang, setLang } = useLanguage();
  const next = lang === "hi" ? "en" : "hi";
  return (
    <button
      type="button"
      lang={next}
      onClick={() => setLang(next)}
      aria-label={next === "hi" ? "हिन्दी में देखें (Switch to Hindi)" : "Switch to English (अंग्रेज़ी में देखें)"}
      className={cn(
        "inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line px-3 text-sm text-muted transition hover:border-line-strong hover:text-text",
        className,
      )}
    >
      <Languages size={16} aria-hidden="true" />
      {next === "hi" ? "हिन्दी" : "English"}
    </button>
  );
}
