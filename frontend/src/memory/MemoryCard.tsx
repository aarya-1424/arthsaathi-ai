import { Brain, Check, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { t } from "../i18n";
import { api, ApiError } from "../lib/api";
import { Button, Card, fieldClass, Skeleton } from "../ui/components";
import { VoicePanel } from "../voice/VoicePanel";

export type Memory = { id: string; source: "you" | "noticed"; text: string; created_at: string };
export type Suggestion = { key: string; text: string };
type MemoryData = { memories: Memory[]; suggestions: Suggestion[]; limit: number };

export const MIN_TEXT = 3;
export const MAX_TEXT = 150;

const problem = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : t(fallback));

/** The same tidying the server does, so what the person sees is what gets saved. */
export function tidyNote(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/**
 * Settings: "What ArthSaathi remembers". The person can add notes about their life, say yes or no to
 * things ArthSaathi noticed in their entries, and see, change or delete everything remembered.
 * Remembered things are used only to write AI insights, and only while those are turned on.
 */
export function MemoryCard(props: { onDone: (message: string) => void }) {
  const [data, setData] = useState<MemoryData | null>(null);
  const [error, setError] = useState("");
  const [rowError, setRowError] = useState<{ id: string; text: string } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null); // a memory id, or "all"
  const { onDone } = props;

  const load = useCallback(async () => {
    setError("");
    try {
      setData(await api<MemoryData>("/memory"));
    } catch (e) {
      setError(problem(e, "Something went wrong. Please try again."));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const after = useCallback((message: string) => {
    setEditing(null);
    setConfirm(null);
    setRowError(null);
    onDone(message);
    return load();
  }, [load, onDone]);

  async function answer(s: Suggestion, keep: boolean) {
    setRowError(null);
    try {
      await api("/memory/suggestions", { method: "POST", body: { key: s.key, keep } });
      await after(keep ? t("Remembered") : t("OK, we won't remember that"));
    } catch (e) {
      setRowError({ id: s.key, text: problem(e, "Something went wrong. Please try again.") });
    }
  }

  async function remove(m: Memory) {
    setRowError(null);
    try {
      await api(`/memory/${m.id}`, { method: "DELETE" });
      await after(t("Forgotten"));
    } catch (e) {
      setRowError({ id: m.id, text: problem(e, "Could not delete. Please try again.") });
    }
  }

  async function forgetAll() {
    setRowError(null);
    try {
      await api("/memory", { method: "DELETE" });
      await after(t("Everything is forgotten"));
    } catch (e) {
      setRowError({ id: "all", text: problem(e, "Could not delete. Please try again.") });
    }
  }

  const notes = data?.memories.filter((m) => m.source === "you").length ?? 0;
  const full = data ? notes >= data.limit : false;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent"><Brain size={18} aria-hidden="true" /></span>
        <div className="min-w-0">
          <h2 className="font-semibold">{t("What ArthSaathi remembers")}</h2>
          <p className="mt-1 text-sm text-muted">
            {t("Tell ArthSaathi about your life, like who you support or what you are saving for. AI insights use this to give advice that fits you.")}
          </p>
        </div>
      </div>

      {error && (
        <div className="flex flex-col items-start gap-2 text-sm">
          <p>{error}</p>
          <Button onClick={load}>{t("Try again")}</Button>
        </div>
      )}
      {!data && !error && <div role="status" aria-label={t("Loading what ArthSaathi remembers")} className="flex flex-col gap-2"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>}

      {data && data.suggestions.length > 0 && (
        <section className="flex flex-col gap-2 rounded-2xl border border-accent/30 bg-accent/5 p-4" aria-labelledby="noticed-title">
          <h3 id="noticed-title" className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={14} aria-hidden="true" />{t("ArthSaathi noticed")}</h3>
          <p className="text-xs text-muted">{t("From your entries. Should we remember these?")}</p>
          <ul className="flex flex-col divide-y divide-line">
            {data.suggestions.map((s) => (
              <li key={s.key} className="flex flex-col gap-2 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
                <span>{s.text}</span>
                <span className="flex shrink-0 gap-2">
                  <Button variant="primary" className="min-h-9 px-3" aria-label={t("Yes, remember: {text}", { text: s.text })} onClick={() => answer(s, true)}>
                    <Check size={14} aria-hidden="true" />{t("Yes, remember")}
                  </Button>
                  <Button variant="ghost" className="min-h-9 px-3" aria-label={t("Don't remember: {text}", { text: s.text })} onClick={() => answer(s, false)}>
                    <X size={14} aria-hidden="true" />{t("No")}
                  </Button>
                </span>
                {rowError?.id === s.key && <p role="alert" className="text-danger">{rowError.text}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {data && (
        <>
          {data.memories.length === 0 ? (
            <p className="text-sm">{t("Nothing remembered yet.")}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line" aria-label={t("Things ArthSaathi remembers")}>
              {data.memories.map((m) => (
                <li key={m.id} className="flex flex-col gap-2 py-3 text-sm">
                  {editing === m.id ? (
                    <NoteForm
                      initial={m.text}
                      label={t("Change what is remembered")}
                      submit={t("Save changes")}
                      onCancel={() => setEditing(null)}
                      onSave={async (text) => {
                        await api(`/memory/${m.id}`, { method: "PUT", body: { text } });
                        await after(t("Changes saved"));
                      }}
                    />
                  ) : (
                    <>
                      <div className="flex flex-col gap-0.5">
                        <span className="break-words">{m.text}</span>
                        {m.source === "noticed" && <span className="text-xs text-muted">{t("Noticed by ArthSaathi")}</span>}
                      </div>
                      {confirm === m.id ? (
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <span>{t("Forget this?")}</span>
                          <Button variant="danger" className="min-h-9 px-4" onClick={() => remove(m)}>{t("Yes, forget")}</Button>
                          <Button variant="ghost" className="min-h-9 px-4" onClick={() => setConfirm(null)}>{t("No")}</Button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap justify-end gap-2">
                          <Button className="min-h-9 px-3" aria-label={t("Change: {text}", { text: m.text })} onClick={() => { setConfirm(null); setEditing(m.id); }}>
                            <Pencil size={14} aria-hidden="true" />{t("Edit")}
                          </Button>
                          <Button variant="danger" className="min-h-9 px-3" aria-label={t("Delete: {text}", { text: m.text })} onClick={() => { setEditing(null); setConfirm(m.id); }}>
                            <Trash2 size={14} aria-hidden="true" />{t("Delete")}
                          </Button>
                        </div>
                      )}
                      {rowError?.id === m.id && <p role="alert" className="text-right text-danger">{rowError.text}</p>}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}

          {full ? (
            <p className="text-sm text-muted">{t("You can keep up to {count} notes. Delete one to add another.", { count: data.limit })}</p>
          ) : (
            <NoteForm
              key={data.memories.length}
              voice
              label={t("Something to remember")}
              submit={t("Remember this")}
              onSave={async (text) => {
                await api("/memory", { method: "POST", body: { text } });
                await after(t("Remembered"));
              }}
            />
          )}

          <p className="text-xs text-muted">
            {t("Only used to write your AI insights, and only while they are turned on. The AI service gets these lines, never your name or email. You can change or delete them any time.")}
          </p>

          {data.memories.length > 0 && (
            confirm === "all" ? (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span>{t("Forget everything ArthSaathi remembers? This cannot be undone.")}</span>
                <Button variant="danger" className="min-h-9 px-4" onClick={forgetAll}>{t("Yes, forget everything")}</Button>
                <Button variant="ghost" className="min-h-9 px-4" onClick={() => setConfirm(null)}>{t("No")}</Button>
              </div>
            ) : (
              <div><Button variant="ghost" onClick={() => { setEditing(null); setConfirm("all"); }}><Trash2 size={16} aria-hidden="true" />{t("Forget everything")}</Button></div>
            )
          )}
          {rowError?.id === "all" && <p role="alert" className="text-sm text-danger">{rowError.text}</p>}
        </>
      )}
    </Card>
  );
}

/** One short note: typed (or said) by the person. Used to add a new one and to change one. */
function NoteForm(props: {
  initial?: string;
  label: string;
  submit: string;
  voice?: boolean;
  onSave: (text: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const [text, setText] = useState(props.initial ?? "");
  const [heard, setHeard] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const id = useId();
  const length = tidyNote(text).length;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    const clean = tidyNote(text);
    if (clean.length < MIN_TEXT) return setError(t("Please write a little more."));
    if (clean.length > MAX_TEXT) return setError(t("Please keep it under {count} characters.", { count: MAX_TEXT }));
    setError("");
    setSaving(true);
    try {
      await props.onSave(clean);
    } catch (err) {
      setError(problem(err, "Something went wrong. Please try again."));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      {props.voice && (
        <VoicePanel
          onHeard={(said) => { setHeard(said); setText(said.slice(0, MAX_TEXT)); setError(""); }}
          heard={heard}
          exampleEnglish={t("Like: \"I send 5,000 home every month\"")}
          exampleHindi='जैसे: "मैं हर महीने 5000 घर भेजता हूँ"'
        />
      )}
      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor={id}>{props.label}</label>
        <textarea
          id={id}
          className={`${fieldClass} min-h-20 py-2`}
          rows={2}
          maxLength={MAX_TEXT + 20}
          value={text}
          placeholder={props.initial ? undefined : t("For example: I send ₹5,000 home every month")}
          onChange={(e) => setText(e.target.value)}
        />
        <p className={`text-right text-xs ${length > MAX_TEXT ? "text-danger" : "text-muted"}`}>{length}/{MAX_TEXT}</p>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex gap-2">
        {props.onCancel && <Button variant="ghost" onClick={props.onCancel}>{t("Cancel")}</Button>}
        <Button type="submit" variant="primary" disabled={saving || length === 0} className={props.onCancel ? "flex-1" : ""}>
          {props.initial ? null : <Plus size={16} aria-hidden="true" />}{saving ? t("Saving...") : props.submit}
        </Button>
      </div>
    </form>
  );
}
