import { Download, KeyRound, Trash2 } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthProvider";
import { useDemo } from "../demo/demoContext";
import { PageLink } from "../demo/PageLink";
import { api, ApiError } from "../lib/api";
import { leaveTo } from "../lib/leave";
import { supabase } from "../lib/supabase";
import { AiSettingsCard } from "../profile/AiSettingsCard";
import { Button, Card, fieldClass } from "../ui/components";
import { Sheet, useToast } from "../ui/overlays";
import { downloadFile, entriesCsv, exportName, fetchAccountExport } from "./exportData";

const MIN_PASSWORD = 8;
const linkClass = "underline-offset-4 hover:text-text hover:underline";

/**
 * Settings: the person's account, their AI choice and their data.
 * They can change their password, download everything we hold, or delete it all.
 */
export function SettingsPage() {
  const { session } = useAuth();
  const demo = useDemo();
  const [toast, showToast] = useToast();
  const [sheet, setSheet] = useState<"password" | "delete" | null>(null);
  const email = session?.user.email ?? "";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-muted">Your account, your choices and your data.</p>
      </div>

      <Card className="flex flex-col gap-4">
        <h2 className="font-semibold">Account</h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 text-sm">
            <p className="text-muted">{demo ? "Signed in as" : "Email"}</p>
            <p className="truncate">{email}</p>
          </div>
          {!demo && (
            <Button onClick={() => setSheet("password")}><KeyRound size={16} aria-hidden="true" />Change password</Button>
          )}
        </div>
      </Card>

      <AiSettingsCard />

      <DataCard onDone={showToast} />

      <Card className="flex flex-col gap-3 border-danger/30">
        <h2 className="font-semibold">Delete account</h2>
        <p className="text-sm text-muted">
          Deletes your account and everything stored with it: your profile, entries, budgets, goals and any AI text. This cannot be undone.
        </p>
        {demo ? (
          <p className="text-sm text-muted">This is a demo, so there is no account to delete.</p>
        ) : (
          <div><Button variant="danger" onClick={() => setSheet("delete")}><Trash2 size={16} aria-hidden="true" />Delete my account</Button></div>
        )}
      </Card>

      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <PageLink to="/privacy" className={linkClass}>Privacy</PageLink>
        <PageLink to="/terms" className={linkClass}>Terms</PageLink>
        <PageLink to="/disclaimer" className={linkClass}>Disclaimer</PageLink>
      </p>

      {sheet === "password" && (
        <ChangePassword onClose={() => setSheet(null)} onSaved={() => { setSheet(null); showToast("Password changed"); }} />
      )}
      {sheet === "delete" && <DeleteAccount email={email} onClose={() => setSheet(null)} />}
      {toast}
    </div>
  );
}

function DataCard({ onDone }: { onDone: (message: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const download = async (kind: "data" | "entries") => {
    setBusy(true);
    setError("");
    try {
      const data = await fetchAccountExport();
      if (kind === "data") downloadFile(`${exportName("data")}.json`, JSON.stringify(data, null, 2), "application/json");
      else downloadFile(`${exportName("entries")}.csv`, entriesCsv(data.entries), "text/csv;charset=utf-8");
      onDone("Download started");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "We couldn't prepare your download. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-semibold">Your data</h2>
      <p className="text-sm text-muted">
        Download a copy of everything ArthSaathi stores for you. The file is made for you on the spot and saved to this device.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button disabled={busy} onClick={() => download("data")}><Download size={16} aria-hidden="true" />Download everything</Button>
        <Button disabled={busy} onClick={() => download("entries")}><Download size={16} aria-hidden="true" />Entries for Excel</Button>
      </div>
      <p className="text-xs text-muted">
        "Download everything" is one file with your profile, entries, budgets, goals and AI text. "Entries for Excel" is a simple table of your income and spending.
      </p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </Card>
  );
}

function ChangePassword({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = useId();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (password.length < MIN_PASSWORD) return setError(`Password must be at least ${MIN_PASSWORD} characters.`);
    if (password !== again) return setError("The two passwords don't match.");
    setBusy(true);
    setError("");
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) setError("We couldn't change your password. Please choose a stronger one, or sign out and in again and retry.");
    else onSaved();
  }

  return (
    <Sheet title="Change password" onClose={onClose}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5 text-sm">
          <label htmlFor={`${id}-new`}>New password</label>
          <input id={`${id}-new`} className={fieldClass} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          <p className="text-xs text-muted">At least {MIN_PASSWORD} characters.</p>
        </div>
        <div className="flex flex-col gap-1.5 text-sm">
          <label htmlFor={`${id}-again`}>Type it again</label>
          <input id={`${id}-again`} className={fieldClass} type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" />
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant="primary" disabled={busy}>{busy ? "Please wait..." : "Save new password"}</Button>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Sheet>
  );
}

function DeleteAccount({ email, onClose }: { email: string; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = useId();
  const ready = password.length > 0 && word.trim() === "DELETE";

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    setError("");
    // Step 1: prove it is really you. The database only deletes for a login made with the password just now.
    const { error: wrong } = await supabase.auth.signInWithPassword({ email, password });
    if (wrong) {
      setBusy(false);
      return setError("That password is not correct.");
    }
    // Step 2: delete.
    try {
      await api("/account/delete", { method: "POST", body: { confirm: "DELETE" } });
    } catch (err) {
      setBusy(false);
      return setError(err instanceof ApiError ? err.message : "We could not delete your account just now. Please try again.");
    }
    // Step 3: forget the login on this device and say goodbye on the front page.
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    leaveTo("/?deleted=1");
  }

  return (
    <Sheet title="Delete your account?" onClose={onClose}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          This permanently deletes your profile, every entry, budget and goal, and any AI text saved for you. We cannot bring it back.
          If you want a copy, close this and use "Download everything" first.
        </p>
        <div className="flex flex-col gap-1.5 text-sm">
          <label htmlFor={`${id}-password`}>Your password</label>
          <input id={`${id}-password`} className={fieldClass} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </div>
        <div className="flex flex-col gap-1.5 text-sm">
          <label htmlFor={`${id}-word`}>Type DELETE to confirm</label>
          <input id={`${id}-word`} className={fieldClass} value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant="danger" disabled={busy || !ready}>{busy ? "Deleting..." : "Delete my account forever"}</Button>
          <Button variant="ghost" onClick={onClose}>Keep my account</Button>
        </div>
      </form>
    </Sheet>
  );
}
