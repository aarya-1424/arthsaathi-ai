<p align="center">
  <img src="docs/assets/banner.svg" alt="ArthSaathi: your money, finally understood" width="100%">
</p>

<h1 align="center">ArthSaathi</h1>

<p align="center"><b>A money companion for India's middle class.</b></p>

<p align="center">
ArthSaathi helps people see where their money goes, set budgets they can keep, plan savings goals, and understand
their month in plain English. Every number is worked out by tested code, and the optional AI insights are checked
against the person's own records before they see them. <i>Arth</i> means money, <i>Saathi</i> means companion.
</p>

<p align="center">
  <a href="https://arthsaathi-ai.vercel.app"><img alt="Open ArthSaathi" src="https://img.shields.io/badge/OPEN%20ARTHSAATHI-arthsaathi--ai.vercel.app-ff6a2b?style=for-the-badge"></a>
  <a href="https://arthsaathi-ai.vercel.app/demo"><img alt="Try the demo, no sign-up" src="https://img.shields.io/badge/TRY%20THE%20DEMO-no%20sign--up-141414?style=for-the-badge"></a>
</p>

<p align="center">
  <img alt="Personal project" src="https://img.shields.io/badge/Personal%20project-live-ff6a2b?style=flat-square">
  <img alt="React" src="https://img.shields.io/badge/React-19-141414?style=flat-square&logo=react">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-141414?style=flat-square&logo=typescript">
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-Python-141414?style=flat-square&logo=fastapi">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-141414?style=flat-square&logo=supabase">
  <img alt="Groq" src="https://img.shields.io/badge/Groq-AI%20insights-141414?style=flat-square">
  <img alt="Tests" src="https://img.shields.io/badge/tests-581%20passing-141414?style=flat-square">
</p>

<p align="center">
  <a href="#what-is-arthsaathi">Overview</a> ·
  <a href="#the-journey">Journey</a> ·
  <a href="#what-it-can-do">Capabilities</a> ·
  <a href="#how-ai-insights-stay-honest">AI insights</a> ·
  <a href="#how-it-is-built">Architecture</a> ·
  <a href="#privacy-and-safety">Privacy</a> ·
  <a href="#run-it-yourself">Run it</a>
</p>

---

## At a Glance

<table>
  <tr>
    <td width="50%" valign="top"><sub><b>THE PRODUCT</b></sub><br>A personal finance web app: record money in and out, set budgets, plan goals, and get a dashboard with charts, insights and next steps.</td>
    <td width="50%" valign="top"><sub><b>THE PROBLEM</b></sub><br>Most middle-class families in India never get simple, honest help with money. Apps either sell products or bury people in jargon.</td>
  </tr>
  <tr>
    <td valign="top"><sub><b>THE APPROACH</b></sub><br>All money maths in plain, tested code. AI only chooses and words what matters, and every sentence is checked against the user's own numbers.</td>
    <td valign="top"><sub><b>THE STACK</b></sub><br>React · TypeScript · Vite · Tailwind CSS · Python · FastAPI · Pydantic · Supabase (Postgres + Auth + RLS) · Groq · Vercel · Render</td>
  </tr>
  <tr>
    <td valign="top"><sub><b>WHO IT IS FOR</b></sub><br>Salaried earners, families, students and self-employed people who want to understand their money without a finance degree.</td>
    <td valign="top"><sub><b>LIVE</b></sub><br><a href="https://arthsaathi-ai.vercel.app">arthsaathi-ai.vercel.app</a><br>Use <b>Try the demo</b> to explore a full sample account without signing up.</td>
  </tr>
</table>

> [!NOTE]
> ArthSaathi is an educational and planning tool. It is not a SEBI-registered adviser, a chartered accountant, a bank or a
> government body. It does not recommend financial products, and the app says so wherever it gives guidance.

<details>
<summary><b>Contents</b></summary>

- [What is ArthSaathi](#what-is-arthsaathi)
- [The journey](#the-journey)
- [What it can do](#what-it-can-do)
- [How AI insights stay honest](#how-ai-insights-stay-honest)
- [How it is built](#how-it-is-built)
- [Privacy and safety](#privacy-and-safety)
- [Run it yourself](#run-it-yourself)
- [Project status](#project-status)

</details>

---

## What is ArthSaathi

ArthSaathi is a money companion in your browser. You tell it a little about yourself, record what you receive and spend,
set budgets and savings goals, and it shows you, in plain words, how your month is really going and what to do next.

**Why it exists.** Most people learn money the hard way. They overspend without noticing, save without a plan, and are
offered products before anyone helps them understand their own numbers.

**Who it is for.** First, earners and families who want a clear picture of their month. Second, students and first-time
earners building habits early. It speaks simple English, with Hindi support planned.

**How it differs from a typical money app.**

| A typical money app | ArthSaathi |
|---|---|
| Shows totals and leaves you to work out what they mean | Says what your numbers mean, with the reason under every insight |
| Recommends funds, cards or loans | Never recommends a financial product; talks about habits and choices |
| AI that can invent numbers | AI only words facts the server worked out; any number not in your records is removed |
| Same advice for everyone | Fits insights to your work, dependents, goals and experience with money |
| Needs your bank login | Only knows what you type in; never asks for bank passwords, UPI PIN or OTPs |

---

## The Journey

Seven steps take a person from first visit to a month they understand.

<p align="center">
  <img src="docs/assets/journey.svg" alt="The ArthSaathi journey in seven steps" width="100%">
</p>

| Step | | What happens |
|---|---|---|
| 01 | **Tell us about you** | A short 4-step setup: occupation, income and expenses, savings, EMIs, dependents, goals, comfort with money. Optional questions can be skipped. |
| 02 | **Record money in and out** | Add income and expenses in seconds, with categories and Indian digit grouping. Entries are grouped by day. |
| 03 | **Set monthly budgets** | A limit per category. Each one shows as on track, close to the limit, or over. |
| 04 | **Plan savings goals** | Target, date and monthly saving. ArthSaathi works out progress, the amount needed each month, and when you would get there. |
| 05 | **The dashboard** | What is left this month, 6-month chart, budgets, goals, and up to four insights, each with what it is based on. |
| 06 | **AI insights (opt-in)** | With permission, AI connects your spending, budgets, goals and situation into personal insights. Every amount is checked first. |
| 07 | **Act on next steps** | Up to three next steps, each opening the right page, so the plan turns into action. |

---

## What It Can Do

<table>
  <tr>
    <td width="33%" valign="top"><b>📊 Dashboard</b><br><sub>Money left this month, received, spent, budget left and EMIs, a 6-month chart and your top goals, all on one page.</sub></td>
    <td width="33%" valign="top"><b>💸 My Money</b><br><sub>Income and expense entries by day, category icons, a spending donut and a month-by-month trend with a month picker.</sub></td>
    <td width="33%" valign="top"><b>🎯 Budgets</b><br><sub>Monthly limits per category with clear on track, near and over states. Warnings come first.</sub></td>
  </tr>
  <tr>
    <td valign="top"><b>🏁 Savings goals</b><br><sub>Progress, amount still needed, suggested monthly saving, estimated finish month, on track or not, and "add money".</sub></td>
    <td valign="top"><b>💡 Insights</b><br><sub>Plain-rule insights such as overspending, more or less than last month, biggest expense and emergency cover, each with its reason.</sub></td>
    <td valign="top"><b>✨ AI insights</b><br><sub>Personal insights and next steps written by AI (Groq) from verified facts, opt-in, with a daily limit and a safe fallback.</sub></td>
  </tr>
  <tr>
    <td valign="top"><b>🧭 Saathi panel</b><br><sub>Up to three next steps chosen from your own data, each opening the right page or form.</sub></td>
    <td valign="top"><b>▶️ Try the demo</b><br><sub>A full sample person with six months of data, open to anyone at <code>/demo</code>. Runs in the browser; nothing is saved.</sub></td>
    <td valign="top"><b>🔒 Privacy and legal</b><br><sub>Plain-language Privacy Policy, Terms and Disclaimer, an AI on/off switch, and turning AI off deletes saved AI text.</sub></td>
  </tr>
</table>

---

## How AI Insights Stay Honest

The AI never does money maths and never sees who you are. The work is split on purpose:

| Step | Done by | What happens |
|---|---|---|
| 1 | **Your permission** | AI is off until you turn it on. Nothing is sent before that. |
| 2 | **Our code** | Builds the facts: totals, categories, budgets, goal plans, emergency cover. Same tested maths as the rest of the app. |
| 3 | **Groq** | Chooses what matters most for you and writes short sentences, as strict JSON. |
| 4 | **Our code** | Checks every sentence: any number not in your facts, shorthand like "5k" or "half", product or investing talk, links or markup, and the sentence is dropped. |
| 5 | **Our code** | If too little passes, asks the AI once more with the reasons. If AI is off, down or over its limit, you see the plain-rule insights instead. |

Your name, email, state, notes and entry descriptions are never sent. Goal names are cleaned before they go out. Each person
gets a daily limit enforced inside the database, and the same numbers are never sent twice.

So a person never sees an AI guess like *"you could save ₹2,000 more"*. They see *"Shopping is ₹800 over its ₹3,000
budget so far"*, with the line *"Your November budget and the spending you recorded"* underneath.

---

## How It Is Built

<p align="center">
  <img src="docs/assets/architecture.svg" alt="How ArthSaathi is built" width="100%">
</p>

| Part | What it is | Tech |
|---|---|---|
| `frontend/` | The website people use | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, own SVG charts, Vitest |
| `backend/` | The API: money maths, budgets, goals, dashboard, AI insights | Python 3.12, FastAPI, Pydantic, httpx, pytest |
| `supabase/` | Database and sign-in | Postgres with row-level security, Supabase Auth (email and password), SQL migrations |
| Groq | Optional AI insights | `openai/gpt-oss-120b`, strict JSON output, server-side checks |
| Hosting | Website on Vercel, API on Render | GitHub Actions runs every test on each pull request |

**Security built in.** The API verifies every Supabase login token (signature, issuer, audience, expiry) and talks to the
database with the user's own token, so row-level security decides what anyone can read. No all-powerful service key is used.
The website sends a strict Content Security Policy, and validation errors never echo back what was typed.

---

## Privacy and Safety

- **No bank login, ever.** ArthSaathi only knows what you type in. It never asks for bank passwords, UPI PIN, OTPs or card details.
- **Your data is yours.** Each account can only read and change its own rows, enforced inside the database.
- **AI is a choice.** Off until you turn it on, with a switch on your Profile page. Turning it off deletes the saved AI text.
- **AI is fenced in.** Only server-worked facts go out, with no name, email or state, and every sentence is checked before you see it.
- **No product selling.** No funds, cards, loans or insurance are recommended, and no promises of returns.
- **No ads, no tracking.** No advertising or analytics cookies.

Full details are in the Privacy Policy, Terms and Disclaimer inside the app. They are plain-language first versions awaiting legal review.

---

## Run It Yourself

**Backend** (Python 3.12, in `backend/`):

```bash
python -m venv .venv
.venv\Scripts\activate         # Windows  (macOS/Linux: source .venv/bin/activate)
pip install -r requirements-dev.txt
copy ..\.env.example .env      # then fill in your Supabase values (GROQ_API_KEY is optional)
uvicorn app.main:app --reload --port 8000
```

API docs: http://127.0.0.1:8000/docs

**Frontend** (Node 20+, in `frontend/`):

```bash
npm install
copy .env.example .env.local   # then add your Supabase URL and publishable key
npm run dev
```

Open http://localhost:5173. Database tables are in `supabase/migrations/`.

**Tests**

```bash
cd backend && pytest
cd frontend && npm test && npm run build
```

Deployment steps are in [`docs/DEPLOY.md`](docs/DEPLOY.md), and the full build history is in [`docs/PROJECT_STATUS.md`](docs/PROJECT_STATUS.md).

---

## Project Status

- ✅ Email sign-in, 4-step profile setup, profile editing
- ✅ Income and expense tracking, categories, monthly budgets
- ✅ Savings goals with progress, monthly plan and finish estimate
- ✅ Dashboard with 6-month chart, insights and next steps
- ✅ AI insights with Groq: opt-in, checked, daily limits, safe fallback
- ✅ Public demo with a full sample account, no sign-up
- ✅ Privacy Policy, Terms and Disclaimer; security headers; 581 automated tests
- ⏳ Ask ArthSaathi: a chat assistant for money questions
- ⏳ Hindi and Hinglish
- ⏳ Settings, data export and account deletion
- ⏳ Learning hub and government scheme finder from official sources
- ⏳ Legal review of the policy pages

---

<p align="center">
  <sub>ArthSaathi is an independent personal project. Built so that understanding your money is not only for those who can pay an adviser.</sub>
</p>
