import { Mic, Square } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { t, tx } from "../i18n";
import { api, ApiError } from "../lib/api";
import { EXPENSE_CATEGORIES, todayISO } from "../money/types";
import { rupees } from "../profile/types";
import { Button, cn, fieldClass } from "../ui/components";
import { AmountInput, DateField, selectClass } from "../ui/fields";
import { compareTotals, MAX_UDHAAR, type LimitStatus, type Line, type Shop } from "./types";
import { parseSpoken, savedVoiceLanguage, saveVoiceLanguage, useVoice, voiceSupported, type VoiceLanguage } from "./voice";

const oops = (err: unknown) => (err instanceof ApiError ? err.message : t("Something went wrong. Please try again."));

type PurchaseAnswer = { entry: Line; limit: LimitStatus | null; alert: string | null };

/** Add something bought on credit, or correct it (when `editing` is given). */
export function PurchaseForm(props: { shop: Shop; editing?: Line; onSaved: (alert: string | null) => void; onCancel: () => void }) {
  const e = props.editing;
  const [item, setItem] = useState(e?.item ?? "");
  const [amount, setAmount] = useState(e ? String(e.amount) : "");
  const [date, setDate] = useState(e?.occurred_on ?? todayISO());
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const ids = { item: useId(), amount: useId(), date: useId() };
  const [heard, setHeard] = useState("");
  const [language, setLanguage] = useState<VoiceLanguage>(savedVoiceLanguage);
  // What was said fills the boxes below. Nothing is saved until the person presses the button.
  const voice = useVoice((text) => {
    const spoken = parseSpoken(text);
    setHeard(text);
    if (spoken.item) setItem(spoken.item);
    if (spoken.amount !== null) setAmount(String(spoken.amount));
    setError(spoken.amount === null ? t("I couldn't hear the amount. Please type it.") : "");
  });
  const canSpeak = !e && voiceSupported();

  function chooseLanguage(next: VoiceLanguage) {
    setLanguage(next);
    saveVoiceLanguage(next);
  }

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    if (saving) return;
    const value = Number(amount);
    if (!amount || value <= 0) return setError(t("Please enter how much it cost."));
    if (value > MAX_UDHAAR) return setError(t("That amount looks too large. Please check it."));
    if (!date) return setError(t("Please choose a date."));
    if (date > todayISO()) return setError(t("The date can't be in the future."));
    setError("");
    setSaving(true);
    try {
      const body = { item: item.trim() || null, amount: value, occurred_on: date };
      const answer = await api<PurchaseAnswer>(e ? `/udhaar/purchases/${e.id}` : `/udhaar/shops/${props.shop.id}/purchases`, { method: e ? "PUT" : "POST", body });
      props.onSaved(answer.alert);
    } catch (err) {
      setError(oops(err));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate aria-label={e ? t("Change item") : t("Add item")}>
      {canSpeak && (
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
              <p className="text-muted">{language === "hi-IN" ? 'जैसे: "मैगी तीस रुपये"' : t("Like: \"Maggi 30 rupees\"")}</p>
            </div>
          </div>
          <div className="flex gap-2 text-xs" role="group" aria-label={t("Language you will speak")}>
            {([["en-IN", "English"], ["hi-IN", "हिन्दी / Hinglish"]] as const).map(([value, text]) => (
              <button
                key={value}
                type="button"
                aria-pressed={language === value}
                onClick={() => chooseLanguage(value)}
                className={cn("min-h-8 rounded-full border px-3 transition", language === value ? "border-accent bg-accent/15 font-semibold text-text" : "border-line text-muted hover:text-text")}
              >
                {text}
              </button>
            ))}
          </div>
          {heard && <p className="text-xs text-muted">{t("I heard: \"{heard}\". Check the boxes below before you save.", { heard })}</p>}
          {voice.error && <p role="alert" className="text-sm text-danger">{voice.error}</p>}
        </div>
      )}
      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor={ids.item}>{t("What did you buy?")}</label>
        <input id={ids.item} className={fieldClass} value={item} onChange={(ev) => setItem(ev.target.value)} maxLength={120} placeholder={t("For example: Maggi, tea, rice 2 kg")} autoComplete="off" />
      </div>
      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor={ids.amount}>{t("How much?")}</label>
        <AmountInput id={ids.amount} value={amount} onChange={setAmount} maxDigits={8} placeholder="0" className="min-h-14 text-2xl font-semibold" />
      </div>
      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor={ids.date}>{t("When?")}</label>
        <DateField id={ids.date} value={date} onChange={setDate} max={todayISO()} />
      </div>
      {e && <p className="text-xs text-muted">{t("Changed lines are marked \"edited\", so your record stays honest.")}</p>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" disabled={saving}>{saving ? t("Saving...") : e ? t("Save changes") : t("Add to udhaar")}</Button>
        <Button variant="ghost" onClick={props.onCancel}>{t("Cancel")}</Button>
      </div>
    </form>
  );
}

/** Record money paid to the shop. By default it is also added to My Money, so it is never typed twice. */
export function PayForm(props: { shop: Shop; onSaved: () => void; onCancel: () => void }) {
  const owed = Math.max(0, props.shop.balance);
  const [amount, setAmount] = useState(owed ? String(owed) : "");
  const [date, setDate] = useState(todayISO());
  const [toMoney, setToMoney] = useState(true);
  const [category, setCategory] = useState("groceries");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const ids = { amount: useId(), date: useId(), category: useId() };

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    if (saving) return;
    const value = Number(amount);
    if (!amount || value <= 0) return setError(t("Please enter how much you paid."));
    if (value > MAX_UDHAAR) return setError(t("That amount looks too large. Please check it."));
    if (!date || date > todayISO()) return setError(t("Please choose today or an earlier date."));
    setError("");
    setSaving(true);
    try {
      await api(`/udhaar/shops/${props.shop.id}/payments`, { method: "POST", body: { amount: value, occurred_on: date, add_to_money: toMoney, category } });
      props.onSaved();
    } catch (err) {
      setError(oops(err));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate aria-label={t("Pay the shop")}>
      <p className="text-sm text-muted">{owed > 0 ? t("You owe {shop} {amount}. You can pay all of it or a part.", { shop: props.shop.name, amount: rupees(owed) }) : t("You don't owe {shop} anything right now.", { shop: props.shop.name })}</p>
      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor={ids.amount}>{t("How much did you pay?")}</label>
        <AmountInput id={ids.amount} value={amount} onChange={setAmount} maxDigits={8} placeholder="0" className="min-h-14 text-2xl font-semibold" />
      </div>
      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor={ids.date}>{t("When?")}</label>
        <DateField id={ids.date} value={date} onChange={setDate} max={todayISO()} />
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--color-accent)]" checked={toMoney} onChange={(ev) => setToMoney(ev.target.checked)} />
        <span>{t("Also add this to My Money as spending")}<span className="block text-xs text-muted">{t("So your month's totals stay right without typing it twice.")}</span></span>
      </label>
      {toMoney && (
        <div className="flex flex-col gap-1.5 text-sm">
          <label htmlFor={ids.category}>{t("Count it as")}</label>
          <select id={ids.category} className={selectClass} value={category} onChange={(ev) => setCategory(ev.target.value)}>
            {EXPENSE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{t(c.label)}</option>)}
          </select>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" disabled={saving}>{saving ? t("Saving...") : t("Save payment")}</Button>
        <Button variant="ghost" onClick={props.onCancel}>{t("Cancel")}</Button>
      </div>
    </form>
  );
}

/** Set, change or remove the monthly udhaar limit. */
export function LimitForm(props: { current: number | null; onSaved: () => void; onCancel: () => void }) {
  const [amount, setAmount] = useState(props.current ? String(props.current) : "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const id = useId();

  async function save(value: number | null) {
    if (saving) return;
    setError("");
    setSaving(true);
    try {
      await api("/udhaar/limit", { method: "PUT", body: { monthly_limit: value } });
      props.onSaved();
    } catch (err) {
      setError(oops(err));
      setSaving(false);
    }
  }

  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    const value = Number(amount);
    if (!amount || value <= 0) return setError(t("Please enter a limit more than ₹0."));
    if (value > MAX_UDHAAR) return setError(t("That amount looks too large. Please check it."));
    void save(value);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate aria-label={t("Monthly udhaar limit")}>
      <p className="text-sm text-muted">
        {t("Decide the most you want to take on credit in one month. ArthSaathi tells you when you are getting close, when you reach it, and how far past it you go.")}
      </p>
      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor={id}>{t("My limit for a month")}</label>
        <AmountInput id={id} value={amount} onChange={setAmount} maxDigits={8} placeholder="1,000" className="min-h-14 text-2xl font-semibold" />
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" disabled={saving}>{saving ? t("Saving...") : t("Save limit")}</Button>
        {props.current !== null && <Button variant="ghost" disabled={saving} onClick={() => void save(null)}>{t("Remove limit")}</Button>}
        <Button variant="ghost" onClick={props.onCancel}>{t("Cancel")}</Button>
      </div>
    </form>
  );
}

/** Type the shopkeeper's total and see how it compares with your own list. Nothing is saved. */
export function CompareForm(props: { shop: Shop; onClose: () => void }) {
  const [amount, setAmount] = useState("");
  const id = useId();
  const mine = Math.max(0, props.shop.balance);
  const result = amount ? compareTotals(mine, Number(amount)) : null;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{tx("Your list says you owe {shop} {amount}. What total does the shopkeeper say?", { shop: props.shop.name, amount: <b className="text-text">{rupees(mine)}</b> })}</p>
      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor={id}>{t("Shopkeeper's total")}</label>
        <AmountInput id={id} value={amount} onChange={setAmount} maxDigits={8} placeholder="0" className="min-h-14 text-2xl font-semibold" />
      </div>
      {result && (
        <p role="status" className={cn("rounded-xl border px-4 py-3 text-sm", result.tone === "match" ? "border-success/40 text-success" : "border-warn/40 text-text")}>
          {result.text}
        </p>
      )}
      <div><Button onClick={props.onClose}>{t("Done")}</Button></div>
    </div>
  );
}

/** Add a shop, or rename one. */
export function ShopForm(props: { editing?: Shop; onSaved: (shopId: string) => void; onCancel?: () => void; compact?: boolean }) {
  const [name, setName] = useState(props.editing?.name ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const id = useId();

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    if (saving) return;
    if (!name.trim()) return setError(t("Please type the shop's name."));
    setError("");
    setSaving(true);
    try {
      const shop = await api<{ id: string }>(props.editing ? `/udhaar/shops/${props.editing.id}` : "/udhaar/shops", { method: props.editing ? "PUT" : "POST", body: { name: name.trim() } });
      props.onSaved(shop.id);
    } catch (err) {
      setError(oops(err));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate aria-label={props.editing ? t("Rename shop") : t("Add shop")}>
      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor={id}>{t("Shop name")}</label>
        <input id={id} className={fieldClass} value={name} onChange={(ev) => setName(ev.target.value)} maxLength={60} placeholder={t("For example: Sharma Kirana Store")} autoComplete="off" />
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" disabled={saving}>{saving ? t("Saving...") : props.editing ? t("Save name") : t("Add shop")}</Button>
        {props.onCancel && <Button variant="ghost" onClick={props.onCancel}>{t("Cancel")}</Button>}
      </div>
    </form>
  );
}
