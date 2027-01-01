# PennyPath — Personal & Shared Expense Tracker

**Live Application:** [https://pennypath-et.vercel.app](https://pennypath-et.vercel.app)

PennyPath is a full-stack personal finance and group expense-splitting web application built with **Angular 22**, **FastAPI**, **SQLAlchemy**, **PostgreSQL (Neon)**, and **Vercel Serverless**. Track private personal cash flows, split shared bills with roommates or groups, generate filtered reports, scan paper receipts, and log transactions in plain English.

---

## Key Features

### Personal Finance & Effective Spend Accounting
- **My Expenses Hub:** Interactive monthly Calendar view, Daily CashBook Ledger, and full Table view with search, filtering, and PDF/CSV export.
- **Cash In & Cash Out Logging:** Record personal income or expenses in `INR (₹)`, attach receipt images, and see your real-time remaining budget.
- **True Personal Accounting:** **My Expenses**, **Dashboard**, and **Individual Reports** calculate *effective personal spend* (`Personal expenses + Your split share from group bills`) so you always see what you actually owe or spent.

### Sharing Hub & Debt Simplification
- **Shared Rooms & Groups:** Create sharing groups, manage member slots, invite roommates, and track shared category totals and per-member balances.
- **Flexible Split Modes:** Split shared bills by **Equal**, **Exact (`₹`)**, **Percentage (`%`)**, or **Shares** across selected members.
- **Edit & Audit History:** Bill creators/payers can edit or delete shared bills, and every change is logged in the group activity feed.
- **Peer-to-Peer Settlements:** Minimum-transfer debt simplification shows only balances involving the logged-in user and supports recording settlements with screenshot proofs.

### Scoped Categories & Custom Category Picker
- **Personal vs. Group Isolation:** Custom categories created from **Add Expense** (personal) are private to your account, while categories created inside a group are scoped exclusively to that group.
- **Inline `+ Add New Category`:** Create categories with custom names and color swatches directly from both the **Add Expense** modal and group **Enter New Shared Bill** modal.

### AI Tools & Receipt Scanning
- **AI Magic Entry:** Parse natural language sentences such as *"Paid ₹500 at Biryani for group apartment"* or *"Spent ₹450 on dinner yesterday at KFC"*, detect personal vs. group scope with a scope selector (LOV), and confirm before saving.
- **Smart Receipt Scanner:** On-device OCR (`Tesseract.js`) and server receipt parser extract merchant, total amount, `DD/MM/YYYY` date, and suggested category from uploaded bills or camera photos.

### Analytics, Budgets & Reports
- **Budgets & Smart Recommendations:** Set category and monthly budgets with progress alerts and one-click Apply or Dismiss (`✕`) smart recommendations.
- **Reports & Analytics:** Switch between **Individual** and **Group** report scopes, filter by **Particular Date**, **Custom Range**, or presets (`1M`, `3M`, `6M`, `1Y`, `ALL`), inspect interactive Chart.js visualizations, and export CSV reports with standardized `DD/MM/YYYY` dates.

### UI/UX, Themes & Onboarding
- **Emerald Fintech Design System:** Clean Tailwind CSS v4 + custom design tokens with **Emerald** as the default theme and an optional **Theme Configurator** (primary palette, surface mode, Aura/Lara/Nora presets).
- **Mobile-Responsive Experience:** Slide-out navigation drawer, responsive summary cards, stacked mobile transaction cards, and quick-action bar.
- **Interactive Onboarding & Help Guide:** First-time guided tour highlighting key workflows plus an in-app Help Guide.
- **Optional Email & Welcome Notifications:** Email is optional at sign-up (can be added/updated anytime in **Profile & Settings**); when provided, new accounts receive a welcome email via **Resend API** or **SMTP**.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Angular 22 (`22.3.4`), TypeScript, Tailwind CSS v4, Chart.js, Tesseract.js, Material Symbols |
| **Backend** | FastAPI (Python 3.12), SQLAlchemy, Pydantic v2, PyJWT, Passlib/bcrypt |
| **Database** | PostgreSQL (`psycopg` v3 on Neon DB in production) / SQLite (zero-config local dev) |
| **Deployment** | Vercel (`sin1` region) — Static Angular SPA + Python Serverless `/api/*` via `api/index.py` |
| **Email (Optional)** | Resend HTTPS API or SMTP (`smtp.gmail.com`) |

---

## Quick Demo Accounts

No sign-up is required to explore the app — click **Try Demo User (Alex Rivera)** or switch roommates directly from the login page at [https://pennypath-et.vercel.app](https://pennypath-et.vercel.app):

- **Alex Rivera:** `demo_alex` / `Demo@1234`
- **Priya Sharma:** `demo_priya` / `Demo@1234`
- **Rohan Verma:** `demo_rohan` / `Demo@1234`

---

## Local Development Setup

### Prerequisites
- **Node.js** `22.x` or `24.x` (`npm` included)
- **Python** `3.11+`

### 1. Clone & Configure Environment (Optional)
```bash
git clone https://github.com/SAITEJA-012/pennypath-expense-tracker.git
cd pennypath-expense-tracker
cp .env.example backend/.env
```
By default, local development requires no external services and uses `backend/pennypath.db` (SQLite), auto-creating tables and seeding demo data on startup.

### 2. Start Backend (`http://127.0.0.1:8000`)
```bash
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS/Linux:
# source venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
- Interactive Swagger API docs: `http://127.0.0.1:8000/docs`

### 3. Start Frontend (`http://127.0.0.1:4200`)
```bash
cd frontend
npm install
npm start
```
The Angular dev server (`proxy.conf.json`) automatically proxies `/api/*` requests to `http://127.0.0.1:8000`.

---

## Production Deployment (Vercel + Neon PostgreSQL)

The repository is configured via [`vercel.json`](./vercel.json) and [`api/index.py`](./api/index.py) to deploy both the Angular SPA and FastAPI backend in a single Vercel project (`sin1` region):

- **Environment Variables in Vercel:**
  - `DATABASE_URL` *(required for persistent storage)*: Neon PostgreSQL connection string (`postgresql://...`)
  - `SECRET_KEY` *(recommended)*: Strong random JWT signing secret
  - `APP_URL`: `https://pennypath-et.vercel.app`
  - `EMAIL_FROM` + `RESEND_API_KEY` *(or `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`)*: Optional welcome email delivery
  - `GEMINI_API_KEY`: Optional Gemini enhancement for AI parsing

---

## Running Backend Tests

```bash
cd backend
venv\Scripts\python -m pytest -v
```
