import { Mic, Square } from "lucide-react";
import { useState } from "react";
import { t } from "../i18n";
import { savedVoiceLanguage, saveVoiceLanguage, useVoice, voiceSupported, type VoiceLanguage } from "../udhaar/voice";
import { cn } from "../ui/components";

/**
 * The mic box shown at the top of a form (Udhaar "Add item", My Money "Add entry").
 * The person taps, speaks once, and `onHeard` gets the words, which the form uses to fill its boxes.
 * Nothing is saved here. Hidden on browsers that can't turn speech into text.
 */
export function VoicePanel(props: {
  onHeard: (text: string) => void;
  heard: string; // what was last heard, shown back so the person can check it
  exampleEnglish: string; // already translated, e.g. t('Like: "Maggi 30 rupees"')
  exampleHindi: string; // shown when the person speaks Hindi, e.g. 'जैसे: "मैगी तीस रुपये"'
}) {
  const [language, setLanguage] = useState<VoiceLanguage>(savedVoiceLanguage);
  const voice = useVoice(props.onHeard);
  if (!voiceSupported()) return null;

  const choose = (next: VoiceLanguage) => {
    setLanguage(next);
    saveVoiceLanguage(next);
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-ink-950 p-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={voice.listening ? t("Stop listening") : t("Speak instead of typing")}
          aria-pressed={voice.listening}
          onClick={() => (voice.listening ? voice.stop() : voice.start(language))}
          className={cn(
            "flex h-14 w-14 shrink-0 items-center justify-center rounded-full transition active:scale-95",
            voice.listening ? "animate-pulse bg-danger text-white" : "bg-accent text-on-accent hover:bg-accent-hover",
          )}
        >
          {voice.listening ? <Square size={20} aria-hidden="true" /> : <Mic size={22} aria-hidden="true" />}
        </button>
        <div className="min-w-0 text-sm">
          <p className="font-semibold" role="status">{voice.listening ? t("Listening...") : t("Tap and say it")}</p>
          <p className="text-muted">{language === "hi-IN" ? props.exampleHindi : props.exampleEnglish}</p>
        </div>
      </div>
      <div className="flex gap-2 text-xs" role="group" aria-label={t("Language you will speak")}>
        {([["en-IN", "English"], ["hi-IN", "हिन्दी / Hinglish"]] as const).map(([value, text]) => (
          <button
            key={value}
            type="button"
            aria-pressed={language === value}
            onClick={() => choose(value)}
            className={cn("min-h-8 rounded-full border px-3 transition", language === value ? "border-accent bg-accent/15 font-semibold text-text" : "border-line text-muted hover:text-text")}
          >
            {text}
          </button>
        ))}
      </div>
      {props.heard && <p className="text-xs text-muted">{t("I heard: \"{heard}\". Check the boxes below before you save.", { heard: props.heard })}</p>}
      {voice.error && <p role="alert" className="text-sm text-danger">{voice.error}</p>}
    </div>
  );
}
