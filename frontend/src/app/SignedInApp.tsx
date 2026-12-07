import { Home as HomeIcon, Landmark, LogOut, NotebookPen, Pencil, Plus, Settings, Target, User, Wallet } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { GoalsPage } from "../goals/GoalsPage";
import { HomePage } from "../home/HomePage";
import { t } from "../i18n";
import { SaathiPanel } from "../home/SaathiPanel";
import { api, ApiError } from "../lib/api";
import { supabase } from "../lib/supabase";
import { MoneyPage } from "../money/MoneyPage";
import { ProfileWizard } from "../profile/ProfileWizard";
import { SettingsPage } from "../settings/SettingsPage";
import { AGE_RANGES, GOALS, INCOME_SOURCES, KNOWLEDGE_LEVELS, OCCUPATIONS, rupees, type Profile } from "../profile/types";
import { useDemo } from "../demo/demoContext";
import { DemoBanner } from "../demo/DemoBanner";
import { PageLink } from "../demo/PageLink";
import { SchemesPage } from "../schemes/SchemesPage";
import { UdhaarPage } from "../udhaar/UdhaarPage";
import { AppShell } from "../ui/AppShell";
import { Button, Card } from "../ui/components";
import { useToast } from "../ui/overlays";
import { addedMessage, type Applied } from "../money/recurring";
import { LogoMark } from "../ui/Logo";
import { FullScreen } from "./FullScreen";

/**
 * Everything a signed-in user sees. Loaded only after sign-in, so the landing page stays light.
 * Pages have real addresses: /  /money  /udhaar  /goals  /schemes  /profile  /profile/edit  /settings
 * (Ask ArthSaathi joins the menu when it is built.)
 */
const NAV = [
  { to: "/", label: "Home", icon: HomeIcon },
  { to: "/money", label: "My Money", icon: Wallet },
  { to: "/udhaar", label: "Udhaar", icon: NotebookPen },
  { to: "/goals", label: "Goals", icon: Target },
  { to: "/schemes", label: "Schemes", icon: Landmark },
  { to: "/profile", label: "Profile", icon: User },
];

/** The label for a saved answer, in the language in use (labels are kept in English in the option lists). */
function label(list: { value: string; label: string }[], value: string | null): string | null {
  if (!value) return null;
  const found = list.find((o) => o.value === value)?.label;
  return found ? t(found) : value;
}

/** Signs out. In the demo, "signing out" means leaving the demo. */
function useSignOut() {
  const demo = useDemo();
  return () => (demo ? demo.exit() : void supabase.auth.signOut());
}

function ProfilePage({ profile, onEdit, onSettings }: { profile: Profile; onEdit: () => void; onSettings: () => void }) {
  const { session } = useAuth();
  const signOut = useSignOut();
  const demo = useDemo();
  const f = profile.financial!;
  const rows: [string, string | null][] = [
    [t("Name"), profile.display_name],
    [t("Email"), session?.user.email ?? null],
    [t("Occupation"), label(OCCUPATIONS, f.occupation)],
    [t("Age range"), label(AGE_RANGES, f.age_range)],
    [t("State"), f.state],
    [t("Monthly income"), rupees(f.monthly_income)],
    [t("Income from"), label(INCOME_SOURCES, f.income_source)],
    [t("Monthly expenses"), rupees(f.monthly_expenses)],
    [t("Monthly savings"), f.monthly_savings !== null ? rupees(f.monthly_savings) : null],
    [t("Loan EMIs"), f.monthly_emi !== null ? rupees(f.monthly_emi) : null],
    [t("Dependents"), f.dependents !== null ? String(f.dependents) : null],
    [t("Emergency savings"), f.emergency_fund !== null ? rupees(f.emergency_fund) : null],
    [t("Comfort with money"), label(KNOWLEDGE_LEVELS, f.knowledge_level)],
  ];
  const goals = f.goals.map((g) => (g === "other" && f.other_goal ? f.other_goal : label(GOALS, g)));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("Your profile")}</h1>
      <Card className="flex flex-col gap-1">
        <dl className="grid gap-x-6 sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 border-b border-line py-3 text-sm">
              <dt className="text-muted">{k}</dt>
              <dd className="text-right">{v ?? <span className="text-muted">{t("Not shared")}</span>}</dd>
            </div>
          ))}
        </dl>
        {goals.length > 0 && (
          <div className="pt-3 text-sm">
            <p className="mb-2 text-muted">{t("Goals")}</p>
            <div className="flex flex-wrap gap-2">
              {goals.map((g) => <span key={g} className="rounded-full border border-line bg-ink-800 px-3 py-1">{g}</span>)}
            </div>
          </div>
        )}
      </Card>
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" onClick={onEdit}><Pencil size={16} aria-hidden="true" />{t("Edit my profile")}</Button>
        <Button onClick={onSettings}><Settings size={16} aria-hidden="true" />{t("Settings")}</Button>
        <Button variant="ghost" onClick={signOut}><LogOut size={16} aria-hidden="true" />{demo ? t("Leave demo") : t("Sign out")}</Button>
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <PageLink to="/privacy" className="underline-offset-4 hover:text-text hover:underline">{t("Privacy")}</PageLink>
        <PageLink to="/terms" className="underline-offset-4 hover:text-text hover:underline">{t("Terms")}</PageLink>
        <PageLink to="/disclaimer" className="underline-offset-4 hover:text-text hover:underline">{t("Disclaimer")}</PageLink>
      </p>
    </div>
  );
}

/** After 5 seconds, explain the wait: the free server sleeps when unused and takes up to a minute to wake. */
function SlowHint() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setShow(true), 5000);
    return () => clearTimeout(id);
  }, []);
  if (!show) return null;
  return (
    <p role="status" className="max-w-xs text-sm text-muted">
      {t("Waking up the server. The first visit after a break can take up to a minute.")}
    </p>
  );
}

function AccountBox({ name }: { name: string | null }) {
  const { session } = useAuth();
  const signOut = useSignOut();
  const demo = useDemo();
  const display = name || session?.user.email?.split("@")[0] || t("You");
  return (
    <div className="flex items-center gap-3">
      <Link to="/profile" aria-label={t("{name}, view profile", { name: display })} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1 text-left transition hover:bg-ink-850">
        <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink-800 font-semibold text-text">
          {display.slice(0, 1).toUpperCase()}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{display}</span>
          <span className="block truncate text-xs text-muted">{session?.user.email}</span>
        </span>
      </Link>
      <button type="button" aria-label={demo ? t("Leave demo") : t("Sign out")} onClick={signOut} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-ink-850 hover:text-danger">
        <LogOut size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

export default function SignedInApp() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  const demo = useDemo();
  const [toast, showToast] = useToast(6000);

  const load = useCallback(() => {
    setError("");
    // Repeating entries (salary, rent, EMIs) that are due are added first, at the same time as the
    // profile loads, so every page already shows them. If this fails, the app still opens.
    const applied = api<Applied>("/recurring/apply", { method: "POST" }).catch(() => null);
    Promise.all([api<Profile>("/profile"), applied])
      .then(([p, a]) => {
        setProfile(p);
        const message = a && Array.isArray(a.added) ? addedMessage(a.added) : null;
        if (message) showToast(message);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : t("Something went wrong. Please try again.")));
  }, [showToast]);

  useEffect(load, [load]);

  useEffect(() => {
    if (typeof window.scrollTo === "function") window.scrollTo({ top: 0 });
  }, [location.pathname]);

  if (error) {
    return (
      <FullScreen>
        <p role="alert">{error}</p>
        <Button onClick={load}>{t("Try again")}</Button>
      </FullScreen>
    );
  }
  if (!profile) {
    return (
      <FullScreen>
        <LogoMark size={44} />
        <p className="text-muted">{t("Loading your profile...")}</p>
        <SlowHint />
      </FullScreen>
    );
  }

  if (!profile.onboarding_complete) {
    return <ProfileWizard initial={profile} mode="onboarding" onSaved={(p) => { setProfile(p); navigate("/", { replace: true }); }} />;
  }
  if (location.pathname === "/profile/edit") {
    return (
      <ProfileWizard
        initial={profile}
        mode="edit"
        onSaved={(p) => { setProfile(p); navigate("/profile"); }}
        onCancel={() => navigate("/profile")}
      />
    );
  }

  const showSaathi = location.pathname === "/" || location.pathname === "/money";
  const adding = Boolean((location.state as { add?: boolean } | null)?.add);

  return (
    <AppShell
      items={NAV.map((item) => ({ ...item, label: t(item.label) }))}
      action={{ label: t("Add entry"), icon: Plus, onClick: () => navigate("/money", { state: { add: true } }) }}
      side={showSaathi ? <SaathiPanel key={location.key} /> : undefined}
      account={<AccountBox name={profile.display_name} />}
      banner={demo ? <DemoBanner /> : undefined}
    >
      <Routes>
        <Route path="/" element={<HomePage profile={profile} />} />
        {/* key: pressing "Add entry" while already on this page opens the form again */}
        <Route path="/money" element={<MoneyPage key={location.key} startAdding={adding} />} />
        <Route path="/udhaar" element={<UdhaarPage />} />
        <Route path="/goals" element={<GoalsPage />} />
        <Route path="/schemes" element={<SchemesPage profile={profile.financial!} />} />
        <Route path="/profile" element={<ProfilePage profile={profile} onEdit={() => navigate("/profile/edit")} onSettings={() => navigate("/settings")} />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {toast}
    </AppShell>
  );
}
