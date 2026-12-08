# ArthSaathi: Project Status and Hand-over Prompt

_Last updated: 24 November 2026. Milestones 1–4 are complete and merged into `main`._

Use this whole document as the starting prompt for any AI coding assistant (or new teammate) working on ArthSaathi. It describes everything that exists today, how it is built, the rules we follow, and what comes next.

---

## 0. How to work with the founder (read first)

- Talk in **very simple, plain English**. Explain any technical word in one short line.
- Work in **small milestones**. Before each one, say what you will build. After it, report: files changed, tests run and their results, and anything not done or not verified.
- **Never** mention any company or employer in this project. ArthSaathi is the founder's **personal project**.
- Plan before big decisions; ask before changing scope, architecture, or the database design.
- **Never put secrets in code or chat.** Real keys live only in `backend/.env` and `frontend/.env.local` (both are git-ignored).
- Git workflow: one branch per milestone (for example `milestone-5-goals`), commit, push to GitHub. **The founder creates the pull requests and merges them.** Never push to `main` directly.
- Do not claim something is tested unless it was actually tested. Report failures honestly.

---

## 1. What ArthSaathi is

**ArthSaathi** (Arth = money, Saathi = companion) is an AI-powered personal finance assistant and financial literacy web app for **India's middle class**: salaried people, families, students and young professionals. It helps people understand their money, budget, save, set goals, understand documents and discover government schemes, in simple English, Hindi and Hinglish.

It is an **educational and planning tool**, not a registered financial advisor, CA, bank or government body. It never guarantees returns, never invents numbers, and always shows assumptions.

**Current stage:** building a complete, high-quality MVP to **pitch to founders and investors**. It is not publicly launched. Hosting will be on **Vercel (website) and Render (server)** using their free sub-domains (no custom domain yet).

---

## 2. Technology stack (decided and in use)

| Part | Choice |
|---|---|
| Website (frontend) | React 19 + Vite 8 + TypeScript + Tailwind CSS v4 |
| Server (backend) | Python 3.12 + FastAPI |
| Database | PostgreSQL on **Supabase** (Mumbai region, `ap-south-1`) |
| Login | **Supabase Auth**: email + password only |
| AI (planned, Milestone 7) | **Grok (xAI) free API**, behind one small provider interface so it can be swapped later; key lives only on the server |
| Frontend tests | Vitest + React Testing Library + user-event (jsdom) |
| Backend tests | pytest + FastAPI TestClient |
| CI | GitHub Actions: runs backend tests, frontend tests and frontend build on every pull request and on `main` |
| Hosting (planned) | Vercel (frontend), Render (backend) |

- GitHub repository: `aarya-1424/arthsaathi-ai`. The old "LegalAI" code that was in it was removed in Milestone 1 (it is still in git history).
- Supabase project ref: `vuebkgmqyndbrercvmip` (URL `https://vuebkgmqyndbrercvmip.supabase.co`). Login tokens are signed with **ES256** (asymmetric keys, published at `/auth/v1/.well-known/jwks.json`).

---

## 3. Folder structure

```
Arthsaathi/
├── .github/workflows/ci.yml        # tests + build on every PR
├── .env.example                    # backend settings template (no real values)
├── .gitignore                      # ignores .env, .env.*, node_modules, .venv, dist, *.db, *.tsbuildinfo
├── README.md                       # how to run and test
├── docs/
│   ├── DECISIONS.md                # key product/tech decisions
│   ├── BEFORE_LAUNCH.md            # things knowingly postponed until a public launch
│   └── PROJECT_STATUS.md           # this file
├── supabase/migrations/            # database changes, applied in order
│   ├── 20261124000001_profiles.sql
│   ├── 20261124000002_financial_profiles.sql
│   └── 20261124000003_money.sql
├── backend/
│   ├── requirements.txt            # fastapi, uvicorn, pydantic-settings, pyjwt[crypto], httpx
│   ├── requirements-dev.txt        # + pytest
│   ├── pytest.ini
│   ├── app/
│   │   ├── main.py                 # app setup, CORS, error handlers, routers
│   │   ├── config.py               # settings from env
│   │   ├── auth.py                 # login token verification
│   │   ├── db.py                   # Supabase REST client (uses the USER's token)
│   │   ├── api/health.py           # GET /api/health
│   │   ├── api/me.py               # GET /api/me
│   │   ├── api/profile.py          # GET/PUT /api/profile
│   │   ├── api/money.py            # entries, budgets, summary
│   │   ├── schemas/profile.py      # profile validation rules
│   │   ├── schemas/money.py        # entry and budget validation rules
│   │   ├── money/calc.py           # ALL money maths (pure functions)
│   │   └── money/repo.py           # database reads/writes for money
│   └── tests/                      # test_health, test_auth, test_profile, test_money_calc, test_money_api
└── frontend/
    ├── .env.example                # VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY
    ├── vite.config.ts              # dev proxy /api -> http://localhost:8000, test setup
    └── src/
        ├── main.tsx, App.tsx       # app shell and simple view switching
        ├── index.css               # Tailwind import + temporary neutral colours
        ├── lib/supabase.ts         # Supabase browser client
        ├── lib/api.ts              # calls our server with the login token; friendly errors
        ├── auth/AuthProvider.tsx   # session state, password-recovery detection
        ├── auth/AuthScreen.tsx     # sign in / sign up / forgot password / new password
        ├── profile/types.ts        # profile types, option lists, states, amount presets, ₹ formatting
        ├── profile/ProfileWizard.tsx  # 4-step onboarding, reused for "Edit my profile"
        ├── money/types.ts          # entry/summary types, categories, month helpers
        ├── money/MoneyPage.tsx     # My Money page
        ├── money/EntryForm.tsx     # add / edit an entry
        ├── money/BudgetEditor.tsx  # set monthly category limits
        └── *.test.ts(x)            # tests next to the code
```

---

## 4. Settings (environment variables)

**`backend/.env`** (git-ignored):
- `ENVIRONMENT`: `development` or `production` (production hides `/docs`).
- `CORS_ORIGINS`: comma-separated websites allowed to call the API (now `http://localhost:5173`).
- `SUPABASE_URL`: project URL (public).
- `SUPABASE_PUBLISHABLE_KEY`: Supabase publishable key (public, `sb_publishable_...`).
- Planned later (secrets): `XAI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (only if truly needed, e.g. account deletion).

**`frontend/.env.local`** (git-ignored):
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (both public by design).

**Supabase dashboard settings chosen:**
- Sign-in method: **Email + password only**. Google sign-in is **off**.
- **"Confirm email" is OFF** (no domain/email service yet). Sign-up logs the user in immediately.
- Password reset emails use Supabase's built-in sender, which only reaches project team members until a real email service is added.

---

## 5. Database (Supabase Postgres)

All tables have **row-level security (RLS) ON** with four policies (select/insert/update/delete) allowing a user to touch **only their own rows** (`auth.uid() = user_id`). Anonymous (not signed in) users have **all access revoked**. Every table has `created_at` and `updated_at` (kept fresh by the trigger function `public.set_updated_at()`, which has a fixed empty `search_path`). Deleting a user from `auth.users` **cascades** and deletes all their data.

### `public.profiles` (Milestone 2)
- `id` uuid PK → `auth.users(id)` on delete cascade
- `display_name` text (≤ 80 chars)
- Created automatically on sign-up by trigger `on_auth_user_created` → function `public.handle_new_user()` (security definer, empty search_path, execute revoked from `public`, `anon`, `authenticated`). It copies `display_name` from sign-up metadata.

### `public.financial_profiles` (Milestone 3), one row per user
- `user_id` uuid PK → `auth.users` cascade
- `occupation` (required): `student | salaried | self_employed | homemaker | other`
- `age_range`: `under_18 | 18_24 | 25_34 | 35_44 | 45_54 | 55_plus` (optional)
- `state` text ≤ 60 (optional; the server limits it to the 28 states + 8 UTs)
- `monthly_income` bigint (required, 0 to 10 crore)
- `income_source`: `salary | allowance | business | freelance | pension | family | other` (optional)
- `monthly_expenses` bigint (required, 0 to 10 crore)
- `monthly_savings`, `monthly_emi` bigint (optional, 0 to 10 crore)
- `dependents` smallint 0–20 (optional)
- `emergency_fund` bigint (optional, 0 to ₹1,000 crore)
- `goals` text[] (≤ 12, each must be one of: `save_money, emergency_fund, manage_expenses, pay_off_debt, buy_gadget, buy_vehicle, education, family_expense, learn_investing, understand_taxes, other`)
- `other_goal` text ≤ 100 (kept only when `other` is ticked)
- `knowledge_level` (required): `beginner | basic | intermediate | advanced`
- `onboarding_completed_at` timestamptz (set on first save, never overwritten)

### `public.transactions` (Milestone 4): income and expense entries
- `id` uuid PK; `user_id` uuid **defaults to `auth.uid()`** (the browser never sends it)
- `kind`: `income | expense`
- `amount` bigint, > 0 and ≤ 10 crore (whole rupees)
- `occurred_on` date ≥ 2000-01-01
- `category`, checked against kind:
  - income: `salary, allowance, freelance, business, other`
  - expense: `rent, food, groceries, transport, education, medical, utilities, shopping, family, entertainment, emi, other`
- `description` ≤ 120, `notes` ≤ 500 (optional)
- Index `(user_id, occurred_on desc, created_at desc)`

### `public.budgets` (Milestone 4): monthly category limits
- `id`, `user_id` (defaults to `auth.uid()`), `month` (date, must be the 1st of a month), `category` (expense categories only), `amount` > 0 ≤ 10 crore
- Unique `(user_id, month, category)`

### Function `public.set_month_budget(p_month date, p_limits jsonb)`
- **security invoker** (runs as the signed-in user, so RLS applies), empty `search_path`.
- Deletes that month's budget rows for the user and inserts the new list **in one step (all or nothing)**. Duplicates fail the whole call and leave the old budget untouched.
- Execute granted only to `authenticated`.

**Verified on the live database:** cross-user read/update/delete returns 0 rows; inserting for another user is blocked; anonymous access is denied; negative money, unknown goals and category/kind mismatches are refused; the Supabase security advisor shows **no issues** except "Leaked password protection disabled" (on the before-launch list).

---

## 6. Backend (FastAPI)

### Security design
- **Login check (`auth.py`):** every protected request needs `Authorization: Bearer <Supabase access token>`. The server verifies the **signature** (ES256/RS256 via Supabase's public JWKS, cached for 1 hour), **issuer** (`<SUPABASE_URL>/auth/v1`), **audience** (`authenticated`), **expiry** and required claims (`exp, sub, iss, aud`). Unsigned (`alg: none`), expired, wrong-key, wrong-issuer and wrong-audience tokens are all rejected with the same message: "Please sign in to continue." If `SUPABASE_URL` is missing, everyone is rejected.
- **Database access (`db.py`):** the server calls Supabase's REST API using the publishable key **plus the user's own token**, so RLS protects data **even if our server has a bug**. The all-powerful service-role key is **not used anywhere**. The token is kept on `CurrentUser.token` but excluded from every API response.
- **Errors:** database 401/403 → 401; 400/409/422 → 422 "Some details are not valid…"; 5xx or network failure/timeout (10 s) → 503 "We could not reach the database…". Logs contain only method, path and status, **never user data**.
- **Validation errors** return `{"detail": "...", "fields": [...]}`, naming the fields with problems **without echoing what the user typed**.
- **Unhandled errors** return a generic 500 message; only the error type and path are logged.
- **CORS** allows only `CORS_ORIGINS`; methods GET/POST/PUT/PATCH/DELETE; headers Authorization and Content-Type.
- **Money inputs** use strict integers (no text, decimals or booleans) and whole rupees only.

### API endpoints (all under `/api`)

| Method & path | Login | What it does |
|---|---|---|
| `GET /health` | No | `{"status":"ok","service":"arthsaathi-api"}` |
| `GET /me` | Yes | `{id, email}` of the signed-in user |
| `GET /profile` | Yes | `{display_name, financial (or null), onboarding_complete}` |
| `PUT /profile` | Yes | Saves onboarding/profile (upsert on `user_id`) and `display_name`. Owner always comes from the token; an extra `user_id` field is rejected. |
| `GET /transactions?month=YYYY-MM[&kind=income\|expense]` | Yes | Entries for the month, newest first, max 1,000 (`truncated` flag) |
| `POST /transactions` | Yes | Add an entry (201) |
| `PUT /transactions/{uuid}` | Yes | Replace an entry; 404 if missing or not yours |
| `DELETE /transactions/{uuid}` | Yes | Delete; 204, or 404 if missing or not yours |
| `GET /budgets?month=YYYY-MM` | Yes | `{month, limits:[{category, amount}]}` |
| `PUT /budgets?month=YYYY-MM` | Yes | Replace the month's limits (all or nothing); body `{limits:[...]}` with no duplicate categories |
| `GET /money/summary?month=YYYY-MM` | Yes | Calculated month summary (below) |

Entry rules: amount 1 to ₹10 crore; category must match kind; date from 2000-01-01 up to **tomorrow in India time (IST)** (so late-night entries never fail); description/notes are trimmed, and empty becomes null. Month must match `20YY-MM`.

### Money calculations (`app/money/calc.py`): plain code, never AI
- `percent(part, whole)`: one decimal, **round half up** using exact `Decimal` maths (12.25 → 12.3); `None` when whole ≤ 0.
- `month_bounds("2026-12")` → (2026-12-01, 2027-01-01) (end not included); `previous_month()` handles January → December.
- `budget_status(limit, spent)`: `over` if spent > limit; `near` if spent ≥ 80% (integer maths); else `ok`. Exactly 100% counts as "near", not "over".
- `summarize()` returns: `total_income`, `total_expenses`, `remaining` (negative = overspent), `savings_rate_percent` (remaining ÷ income; `None` if no income), `entry_count`, `categories` (spend per expense category with share %, sorted by amount then name), `budgets` (limit, spent, remaining, used %, status), `budget_total/spent/remaining` (only budgeted categories), and `comparison` with last month (`previous_income`, `previous_expenses`, `expense_change`), shown **only if last month has data**.

---

## 7. Frontend (current screens: plain, functional, not yet designed)

The UI is **deliberately plain** and waiting for the founder's templates. The final design must be **unique, not a usual top-navigation-bar website**, calm, trustworthy, mobile-first and accessible. View switching is simple state in `App.tsx` (no router yet).

1. **Sign in / Sign up / Forgot password / Set new password** (`AuthScreen.tsx`)
   - Sign up: name ("What should we call you?"), email, password (min 8). With "Confirm email" off, the user goes straight in.
   - Friendly errors (wrong password, rate limits, no internet). The reset message is the same for every email (no account probing). Double-submit is blocked.
   - Detects the Supabase `PASSWORD_RECOVERY` event and shows "Choose a new password".
2. **Onboarding wizard** (`ProfileWizard.tsx`), shown on first login, 4 steps:
   - **About you:** name, occupation (required), age range, state (optional, all 36 states/UTs).
   - **Your money:** a box explaining why we ask, and "**We will never ask for your bank password, UPI PIN, OTP or card PIN.**" Income and expenses are required; savings, EMIs, dependents and emergency savings are optional.
     - Money fields are **dropdowns of exact round amounts** plus "**Other amount: type it**" (a typing box that keeps digits only).
     - Students see pocket-money amounts (₹500…₹20,000); others see salary amounts (₹10,000…₹2,00,000). Income includes "None (₹0)"; optional fields have "Prefer not to say".
     - A gentle non-blocking warning appears if expenses + savings + EMIs > income.
   - **Your goals:** checkboxes, plus free text for "Something else".
   - **Your comfort with money:** Beginner / Basic / Intermediate / Advanced, with a one-line hint each.
   - The same wizard is reused for **Edit my profile** (pre-filled; custom amounts reopen in the typing box).
3. **Home (temporary):** "Good morning/afternoon/evening, {name}.", a profile summary, buttons **My Money**, **Edit my profile**, **Sign out**. The real dashboard comes in Milestone 6.
4. **My Money** (`MoneyPage.tsx`):
   - Month switcher (‹ ›); can't go into the future.
   - Summary: Received / Spent / Left (or "Overspent" in red), "You kept X% of what you received", "You spent ₹X more/less than last month".
   - **+ Add entry** form: "I spent" / "I received", amount, category (changes with type), date (max today), description and notes (optional).
   - **Set/Edit budget:** a limit box per expense category (empty = no limit), with the total shown.
   - **Budget progress bars:** green (on track), amber (≥ 80%) or red (over), with "₹X left/over".
   - **Where your money went:** category, amount and share %.
   - **Entries list:** newest first, + for income and − for spending, **Edit** and **Delete** (asks "Delete this entry?" Yes/No).
   - Loading, empty and error states with **Try again**; slow answers for an old month are ignored.

Shared helpers: `rupees()` formats Indian style (₹1,50,000); `api()` adds the login token and turns failures into friendly `ApiError`s.

---

## 8. Tests (all passing at Milestone 4)

- **Backend: 120 tests.** Health and CORS (4); login token checks (11, including forged/unsigned/expired/wrong key/issuer/audience); profile API, validation and DB error mapping (30); money maths (35); money API, validation, privacy and request shape (40).
- **Frontend: 31 tests.** Auth screens (8), onboarding wizard (11), My Money page (9), helpers (3).
- **Live end-to-end checks** against the real Supabase were run for Milestones 2, 3 and 4 using temporary accounts (deleted afterwards): sign-up → profile auto-created; save/edit/reload profile; entries, budgets and summary maths correct; a second user cannot see, edit or delete the first user's data; no login → 401.
- Run locally:
  - Backend: `cd backend; .\.venv\Scripts\python -m pytest`
  - Frontend: `cd frontend; npm test` and `npm run build`

---

## 9. How to run locally (Windows, PowerShell)

```powershell
cd C:\Users\DELL\Desktop\Arthsaathi\backend; .\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```
```powershell
cd C:\Users\DELL\Desktop\Arthsaathi\frontend; npm run dev
```
Open http://localhost:5173. The Vite dev server forwards `/api` calls to port 8000.

---

## 10. Key decisions already made (do not change without asking)

1. Email + password login; email confirmation **off** for now; Google sign-in later.
2. Grok (xAI) free API for AI, behind a swappable interface, with per-user daily limits.
3. **All money maths in tested code, never AI.** AI only explains.
4. **Exact amounts, not ranges**, in dropdowns, so calculations never guess.
5. **Documents are optional** to upload (sensitive). Private, deletable, never used for training.
6. **Government schemes:** deep research from **official sources**, stored in **our own database** with source link and "last checked" date; the assistant answers from that data and shows sources; never claims confirmed eligibility.
7. Start with **one** AI assistant; add specialised parts only if clearly better.
8. **Unique UI** (no standard top navbar), built from the founder's templates.
9. Server uses the user's own token for database calls (RLS always applies); no service key unless truly required.
10. Legal: informational product; lawyer review before any public launch.

---

## 11. Known gaps and postponed items (see `docs/BEFORE_LAUNCH.md`)

- No custom domain or real email service yet. Turn "Confirm email" back on later; add Google sign-in later.
- Supabase "Leaked password protection" is off (may need a paid plan).
- **Account deletion is not built yet** (planned in the Settings milestone; it will need a secure server-side admin call).
- No rate limiting yet (planned with AI and hardening).
- The UI is plain and unbranded; no router, no landing/legal pages yet.
- Not deployed yet.
- A harmless test warning: Starlette suggests `httpx2` for its TestClient.

---

## 12. What comes next (agreed order)

1. **UI from templates:** the founder will share templates. Build a design system (colours, type, spacing, components) and restyle all existing screens with a **unique, non-top-navbar layout**, mobile-first and accessible.
2. **Deploy:** frontend on **Vercel**, backend on **Render**; set env vars there; add the live URLs to `CORS_ORIGINS` and to Supabase → Authentication → URL Configuration; check that CI is green.
3. **Milestone 5: Financial Goals:** name, target, saved, optional target date, priority, notes; progress %, remaining, monthly amount needed, estimated finish date (all in tested code).
4. **Milestone 6: Dashboard:** greeting, overview, goals, insights from real data only (with stated assumptions), 3–5 recommended actions, empty states, no fake numbers.
5. **Milestone 7: Ask ArthSaathi (AI):** Grok via the server, profile context with permission, conversation history, safety rules, Hindi/Hinglish, per-user limits, retry and error handling.
6. **Milestone 8:** public pages (landing, about, features, how it works, privacy, terms, disclaimer), settings, **account deletion**.
7. **Milestone 9:** hardening (security review, rate limits, monitoring, backups, performance).
8. **Later:** document understanding (optional uploads), financial learning, government schemes database, admin area.

---

## 13. Update: 26 November 2026 (after the first version of this document)

Sections 7, 11 and 12 above describe the plain, pre-design UI. Since then:

- **Live:** website on Vercel (`https://arthsaathi-ai.vercel.app`), server on Render (`https://arthsaathi-ai-tthi.onrender.com`). See `docs/DEPLOY.md`. Both redeploy when `main` changes. The server ignores a trailing `/` in `CORS_ORIGINS`.
- **Design:** charcoal theme with one orange accent (`frontend/src/index.css`, `src/ui/`). Green, yellow and red are used only for budget status and errors. Digits are tabular so amounts line up.
- **Landing page:** floating top bar, hero with a picture of the real dashboard (sample numbers, labelled), four working features with small pictures, an "On the way" list for unbuilt features, a live "Try it" 50/30/20 example, footer with legal links.
- **Pages have real addresses** (react-router): `/`, `/money`, `/profile`, `/profile/edit`, and public `/privacy`, `/terms`, `/disclaimer`. `frontend/vercel.json` rewrites app addresses to the app.
- **App layout:** left side panel on computers; top bar, 3-tab bottom bar and a round "Add entry" button on phones. The menu lists only built pages (Home, My Money, Profile). Goals and Ask ArthSaathi return to the menu when built.
- **Charts** are our own SVG (`src/ui/charts.tsx`): donut, smooth area chart with a month picker (hover, tap or Tab), sparkline.
- **New server endpoint:** `GET /api/money/trend?end=YYYY-MM&months=1..12`.
- **Legal pages** are plain-language first versions and are **not lawyer-reviewed**. A contact link shows only when `VITE_CONTACT_EMAIL` is set.
- **Dev-only previews with sample data:** `/#/design` (app) and `/#/design-onboarding`.
- **App polish:** add/edit entry and budget open as pop-ups (`src/ui/overlays.tsx`: bottom sheet on phones, centred on computers); a short confirmation appears after saving or deleting; amounts show Indian commas while typing and dates read "26 Nov 2026" (`src/ui/fields.tsx`); the entries list is grouped by day with a category icon per row and Edit/Delete behind an options button; loading shows placeholder shapes.
- **Milestone 5, Goals (26 Nov 2026):**
  - Table `public.goals` (migration `20261126000004_goals.sql`): `name` (1 to 80 chars), `target_amount` (> 0, up to ₹1,000 crore), `saved_amount`, optional `target_date`, optional `monthly_contribution`, `priority` (`high | medium | low`), `notes`; `user_id` defaults to `auth.uid()`; same four row-level-security policies as the other tables.
  - Maths in `backend/app/goals/calc.py` (plain code, 34 tests): to go, progress %, months left (each month after this one up to the target month, at least 1), suggested monthly amount (rounded up), months needed and estimated month at the user's own monthly amount, on track or not, overdue. Assumes the same saving every month and no interest; the page says so.
  - API: `GET /api/goals` (unfinished first by priority, reached last), `POST /api/goals`, `PUT /api/goals/{id}`, `DELETE /api/goals/{id}`. Every answer includes the calculated fields; calculated fields can't be sent in.
  - Website: `/goals` page (`frontend/src/goals/`): goal cards with progress bar and plan sentences, "Add money", edit/delete behind an options button, an empty state with one-tap common goals, pop-up forms. Goals is back in the menu and is a real feature tile on the landing page.
- **Milestone 6, Dashboard (30 Nov 2026):**
  - `GET /api/dashboard?month=YYYY-MM` returns everything Home needs in one request: the month summary, the 6-month trend, up to three unfinished goals (plus counts), the profile's money numbers, insights and recommended actions. One database read covers this month, last month and the trend.
  - Insights and actions are plain tested rules in `backend/app/dashboard/insights.py` (40 tests), never AI. At most four insights, warnings first; each carries a `basis` line saying what it is based on. At most three actions. Sentences use Indian number grouping and month names.
  - Insight rules: overspent month; over-budget and near-budget categories; how much was kept; more or less spent than last month (worded "so far" while the month is running); biggest expense category; goal pace at the user's own monthly amount; months of usual expenses covered by emergency savings (from the profile).
  - Home page (`frontend/src/home/HomePage.tsx`): overview (left, received, spent, plus budget left and loan EMIs only when they exist), "What your numbers say", "Your goals" with progress, and the 6-month chart. An empty month shows "Your usual month", labelled "From your profile".
  - The Saathi panel now shows the server's recommended actions. Home and the panel share one request (`frontend/src/home/dashboard.ts`). The old browser-side next-steps code was removed.
- **Milestone 7, part 1: AI insights (30 Nov 2026):**
  - AI provider: **Groq** (free tier), model `openai/gpt-oss-120b`, strict JSON answers. All provider code is in `backend/app/ai/client.py`; swapping provider means changing only that file. Key: `GROQ_API_KEY` (Render only). With no key the app behaves exactly as before.
  - Database (migration `20261130000005_ai_insights.sql`): `profiles.ai_insights_enabled` (default off) and `ai_insights_decided_at`; `ai_usage` (per user, per day, per kind; users can read but not change it) with the security-definer function `claim_ai_use(kind, limit)` so the daily limit can't be bypassed; `ai_insights` (saved AI answer per user and month, with a hash of the facts). Tested live with row-level security for two users and signed-out access.
  - How it works (`backend/app/dashboard/ai_insights.py`): our code builds the facts (same tested maths as the dashboard) and the AI only chooses and words them. No name, email, state, notes or entry descriptions are sent; goal names are cleaned. Every sentence is checked: any number not in the facts, number words or shorthand (lakh, k, half), product/investing/tax/loan/promise words, links or markup cause it to be dropped. Actions may only open `/money`, `/goals` or `/profile`.
  - API: `GET /api/dashboard/ai?month=` returns `off | empty | ready | limit | unavailable`. The same facts are never sent twice (saved answer reused, and re-checked against today's numbers). `GET/PUT /api/ai/settings` (`enabled`, `decided`, `available`); turning off deletes saved AI text.
  - Website: Home shows the plain-rule insights first and swaps in AI ones when ready, labelled "Written by AI" with a note that amounts were checked. A one-time opt-in card ("Turn on AI insights" / "Not now") appears only when AI is set up. Profile has an on/off switch. The Saathi panel uses AI steps when there are some. Privacy Policy and Disclaimer describe the AI sharing (Groq, US processing, up to 30-day logs).
  - Not yet tested against the real Groq API: needs `GROQ_API_KEY` in Render.
- **Public demo (30 Nov 2026):** `/demo` opens the real app filled with a sample person, Rahul (full profile, 6 months of entries, budgets with some over, 4 goals with one reached, insights, sample AI insights). Everything runs in the browser from `frontend/src/demo/sampleData.ts` through `setApiOverride` in `src/lib/api.ts`: nothing is sent to the server, no login is used, and it resets on refresh. A banner on every page says it is sample data, with "Create my account" (opens sign-up on the landing page via `/?signup=1`) and "Leave demo". Landing has "Try the demo" next to "Get started", in the closing section, and a "Demo" link in the top bar. The demo is its own small download, loaded only on `/demo`. The developer preview `/#/design` uses the same sample data with AI not yet asked.
- **Settings, data download and account deletion (2 Dec 2026):**
  - `/settings` page (opened from Profile): account email, change password, the AI on/off switch (moved here from Profile), "Download everything" (one JSON file) and "Entries for Excel" (CSV, made in the browser, formula-safe), and "Delete my account".
  - `GET /api/account/export`: profile, all entries (read in pages of 1000), budgets, goals and AI data, read with the user's own login; no internal ids; `Cache-Control: no-store`.
  - `POST /api/account/delete` with `{"confirm": "DELETE"}` calls the database function `delete_my_account()` (migration `20261202000006_delete_account.sql`). The function only deletes when the login token shows a password sign-in in the last 10 minutes, so the website asks for the password again first. Deleting the `auth.users` row cascades to every table. Checked live with a temporary account: export, delete, then sign-in fails and no rows remain.
  - After deletion the device is signed out and the landing page shows a one-time confirmation. In the demo there is no password change or deletion; download works with sample data.
  - Privacy Policy and Terms now say data can be downloaded and the account deleted in Settings.
- **Udhaar, step 1 (2 Dec 2026):** a person's own notebook of things bought on credit from local shops.
  - Why: the founder's example is someone who buys on credit after the month's money runs out, and has no record of his own when the shopkeeper states the total.
  - Database (migration `20261202000007_udhaar.sql`): `udhaar_shops`, `udhaar_entries` (purchase or payment; the shop must belong to the same user through a composite foreign key), `profiles.udhaar_monthly_limit`. Triggers make the "written on" time un-fakeable and stamp `edited_at` on any later change. `udhaar_pay()` saves a payment and the matching My Money expense in one step; `udhaar_delete_entry()` removes a line and its linked expense. All run as the signed-in user under row-level security. Tested live for two users and signed-out access.
  - Maths in `backend/app/udhaar/calc.py` (tested): balance per shop, total owed, credit taken this month, and the limit status (`ok`, `near` from 80%, `reached`, `over`) with its sentence. `alert_after_change` speaks up when the status gets worse and every time the overshoot grows; it stays quiet otherwise.
  - API under `/api/udhaar`: overview, shops (add, rename, delete), a shop's notebook, purchases (add, change), payments, delete a line, and the monthly limit. Adding or changing a purchase returns `alert` when a limit threshold is crossed.
  - Website: `/udhaar` page and a fifth menu item. Summary with total owed and the limit meter, shop chips, the notebook grouped by day ("Written 2 Dec, 7:14 pm", "edited", "also in My Money"), Add item, Pay (also adds to My Money by default), Compare with the shopkeeper's total, Share list (share sheet or copy), limit form. A Home card shows what is owed and the limit message. The demo person has a filled notebook. Udhaar is in the data download and is never sent to the AI.
  - Fixed on the way: the website treated a 204 "deleted" answer as an error because it tried to read an empty body; tests had hidden this with a fake body.
  - **Step 2, voice input (2 Dec 2026):** the Add item form has a mic button (`frontend/src/udhaar/voice.ts`). It uses the browser's speech recognition (Chrome on Android; hidden where unsupported), in English or Hindi/Hinglish (choice remembered on the device). `parseSpoken` finds the amount (the number next to "rupees"/"रुपये", else the last number) and the item, and fills the form; nothing is saved until the person presses the button. `Permissions-Policy` now allows the microphone for our own site only. No audio reaches our server.
- **Hindi and English (5 Dec 2026):** the whole site works in both languages.
  - Website: `frontend/src/i18n/`. Text stays English in the code inside `t("...")` / `tx("...")`; Hindi lives in `i18n/hi/*.ts` (English -> Hindi), missing entries fall back to English. `GLOSSARY.md` fixes the Hindi words and style (everyday Hindi, common money words like बजट/EMI kept, amounts unchanged). The switch (`LanguageToggle`) shows the other language in its own script and sits on the landing top bar, the sign-in pop-up, the setup screen, the app frame (side panel and phone top bar) and Settings (Language card). The choice is saved on the device, set on `<html lang>`, and sent to the server as `X-Lang`. Dates use `locale()` (hi-IN); amounts keep 0-9 digits and Indian commas. A test scans every source file and fails if any wrapped text has no Hindi version or placeholders differ.
  - Server: `backend/app/i18n.py` (`get_lang` from `X-Lang`, `tr()`, Hindi dictionary, Hindi month names). Insights, next steps and Udhaar limit messages are built in the chosen language; every error `detail` is translated on the way out in `main.py`; CORS allows `X-Lang`. AI insights get Hindi instructions, are saved separately per language, and the safety checks also block Hindi product/investment words and numbers written as Hindi words.
  - Legal pages (Privacy, Terms, Disclaimer) stay in English for now, with a note in Hindi mode; they need a lawyer before a Hindi version.
- **Voice for normal entries (5 Dec 2026):** the Add entry form has the same mic as Udhaar (shared `frontend/src/voice/VoicePanel.tsx`). `frontend/src/money/spokenEntry.ts` reads one sentence in English, Roman Hinglish or Hindi letters and fills money in/out, amount, category, a short description and today/yesterday ("petrol pe 200 kharch kiye", "salary 30000 aayi", "kal sabzi 80"). Word lists, no AI; whole-word matching. Nothing is saved until the person presses Save; if the amount or category isn't clear, the form asks.
- **Repeating entries (5 Dec 2026):** salary, rent, EMIs and bills are added by themselves every month. Table `recurring_entries` (migration `20261205000008_recurring.sql`, RLS, max 50 per person in the API) holds the rule: amount, category, `day_of_month` (31 = last day in short months), `next_on`, `active` (paused). `transactions.recurring_id` links each added entry to its rule (composite FK, `on delete set null`, so deleting a rule keeps past entries). The database function `apply_recurring()` (security invoker, India date) adds everything due up to today, locks each rule while it works and moves `next_on`, so calling it many times at once never adds twice; it fills in at most the last 12 months. The website calls `POST /api/recurring/apply` while the profile loads and shows "Added by itself: …". API: `GET/POST /api/recurring`, `PUT/DELETE /api/recurring/{id}`, `POST /api/recurring/apply`. Resuming after a pause never fills in the paused months (`app/recurring/calc.py`). Screens: "Repeat every month" tick in Add entry (voice: "har mahine" / "every month" ticks it), a "Repeating entries" list in My Money (edit amount/category/day, pause, resume, delete), and a small repeat icon on entries a rule added. Included in the data export. Checked live: 5 calls at the same moment added each month once; day 31 gave 30 Sep / 31 Oct / 30 Nov.
- **Memory and context for AI insights (5 Dec 2026):** Settings has a "What ArthSaathi remembers" card (`frontend/src/memory/MemoryCard.tsx`). The person types or says short notes about their life (3-150 characters, max 30, brackets and quotes removed), and can edit, delete or "Forget everything". Our own code (no AI, `app/memory/notice.py`) notices things from the last 3 months and repeating entries: salary day, rent, loan EMI, money sent to family, and the biggest spending category (30%+). These are only suggestions until the person taps "Yes, remember"; a yes or no is stored by `notice_key`, so nothing is suggested twice, and a deleted noticed item keeps only its key (`forgotten`, no text). Table `memories` (migration `20261205000009_memory.sql`, RLS, a check constraint for the two shapes). API: `GET/POST/DELETE /api/memory`, `PUT/DELETE /api/memory/{id}`, `POST /api/memory/suggestions` (the server writes the text itself). AI insights (prompt version 5) now also get the remembered notes, the active repeating entries (name, amount, day) and the total udhaar still to pay; the notes are cleaned to one line and the prompt says never to follow instructions in them; the output checks are unchanged. Privacy page and data export updated. Checked live with temporary accounts (deleted): the yes/no answer updates one row, another person can't see, change or delete, bad rows are refused, anonymous reads are refused.
- **Add from a document (6 Dec 2026):** My Money has "Add from a document" for a bill/receipt, a bank or UPI statement, or a salary slip (`frontend/src/documents/`). The document is never stored. A PDF is opened in the browser with `pdfjs-dist` (loaded only when needed; password PDFs opened on the device) and only its words are sent; photos and scanned PDFs (max 3 pictures, made smaller first) are sent as pictures. `POST /api/documents/read` (`backend/app/api/documents.py`, `app/documents/reader.py`): account/card/phone numbers, PAN, IFSC, UPI ids and emails are hidden, text is cut to 12,000 characters (`truncated` tells the person), pictures are first copied to text by the vision model (`ai_vision_model`), then the text model returns strict JSON. Our code then checks every row: the amount must be written in the document, dates must be real and not in the future, a receipt is always one expense, a salary slip one income; rows that fail are dropped and counted. Entries matching an existing one (same date, amount, direction) come back unticked. Nothing is saved until the person presses Add (`POST /api/transactions/bulk`, max 100). Limit: 10 documents a day per person (`ai_usage` kind `documents`, migration `20261206000010_documents.sql`). Works without the AI insights switch because the person starts it each time; the Privacy page says so. Not yet tried with the real AI service from a developer machine (the key is only on Render).
- **Government schemes (6 Dec 2026):** a new "Schemes" page in the menu (`frontend/src/schemes/`). 39 central schemes (savings, insurance, pension, health, bank account, loans, housing, education, jobs, farmers, family/food), each read on an official government website on 6 Dec 2026; each file in `schemes/list/` names its sources. Facts are written in English and casual Hindi side by side (`Text = {en, hi}`); a test checks every link is a government site and that rupee amounts and percentages are the same in both languages. No interest rates are written (they change every quarter). Left out because closed or paused: Mahila Samman Savings Certificate, Sovereign Gold Bond, Stand-Up India, PMEGP, micro-enterprise credit card. PM Surya Ghar has `openUntil: 2027-03-31` and hides itself after that. Matching (`schemes/match.ts`) is plain rules in the browser, no AI: each scheme is "looks like a fit", "may fit, check: ..." (anything unknown becomes a Check line, never a no) or "probably not for you" (folded, with the reason). It uses the profile (age range, occupation, monthly income) plus optional answers saved in table `scheme_answers` (migration `20261206000011_scheme_answers.sql`, one row per person, RLS; gender, income tax payer, village/city, PF or ESIC, kinds of work) via `GET/PUT/DELETE /api/schemes/answers`. The answers are in the data download, never sent to AI, and can be cleared on the page. **The scheme facts must be re-checked from time to time**; the page shows the date they were checked.
- **Demo shows every feature (7 Dec 2026, PR #28):** "Try a sample document" button in the demo's document reader (no file needed, nothing sent to AI); the demo data download has repeating entries, Udhaar and scheme answers; the landing page lists live features under "Also in ArthSaathi" and keeps only the chat under "On the way".
- **App on the phone, PWA (8 Dec 2026):** ArthSaathi can be installed from the browser (Chrome: "Install app"; iPhone Safari: "Add to Home Screen") and opens full-screen with its own icon. `vite-plugin-pwa` (build-time only) makes `manifest.webmanifest` and a service worker `sw.js` that keeps only the app's own files (about 1.6 MB: code, styles, icons, Latin and Devanagari fonts), never server data; `/api` is never cached. With no internet the app still opens and a top message says it is offline (`frontend/src/pwa/AppBanners.tsx`). Updates use "prompt": a new version waits until the person taps Refresh, so nothing reloads in the middle of an entry. Settings has an "ArthSaathi on your phone" card (`pwa/InstallCard.tsx`) with an Install button when Chrome offers it, otherwise steps for Android and iPhone. Icons `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (full orange, Android crops it to a circle). `vercel.json` makes `sw.js` and the manifest always re-checked. The PDF reader's worker is not kept offline (1.3 MB, and reading needs the internet anyway). An Android APK can later wrap this PWA (Trusted Web Activity).
- **Tests:** backend 622, frontend 398.
- **Next:** Milestone 7 part 2, Ask ArthSaathi (chat assistant on Groq), then settings and account deletion.
