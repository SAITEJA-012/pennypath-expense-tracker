# ExpenseMate: Smart Expense Management Application

ExpenseMate is a modern full-stack web application designed for personal finance tracking and collaborative group/trip expense management. It features automated split calculation engines, debt settlement optimization (Min-Cash-Flow algorithm), and an offline-first AI natural language entry assistant.

---

## 🌟 Key Features

1. **Individual Expense Tracking:**
   - Record personal expenses with category, merchant, date, receipt uploads, and notes.
   - Set category limits and overall monthly budgets with alert thresholds.
   - Filter transactions by date range, category, and merchant.
   - One-click CSV export of transaction history.

2. **Group Expense Collaboration:**
   - Create groups for roommates, events, or trips with unique 8-character invite codes.
   - Invite friends using codes or member lookups.
   - Live member contribution and balance tracking.

3. **Trip Management:**
   - Plan vacations and road trips with destinations, start/end dates, and overall budget caps.
   - Dynamic budget progress tracking and spending evolution.

4. **Split & Settlement Engine:**
   - **4 Split Methods:**
     - **Equally**: Penny-accurate rounding guaranteed ($\sum \text{splits} == \text{total}$).
     - **Exact Amounts**: Explicit sums per member.
     - **Percentages**: Proportional division strictly summing to 100%.
     - **Shares / Weights**: Weight allocations based on contribution units.
   - **Debt Simplification Algorithm**:
     - Greedy Min-Cash-Flow minimization to reduce the number of cash transactions between group members.
     - Record confirmed settlement payments (UPI, Cash, Bank Transfer) with receipt reference.

5. **AI & Smart Financial Assistant:**
   - **Natural Language Parsing**: Convert sentences like *"Spent ₹450 on dinner yesterday at KFC"* directly into structured expenses.
   - **Smart Auto-Categorization**: Merchant and title keyword heuristic classification.
   - **Spending Insights**: Month-over-month pace alerts, top category detection, and health score (1–100).
   - **Duplicate Detection**: Flags potential double entries made within a 24-hour window.
   - **Offline-First Non-AI Fallback**: Functions 100% reliably out of the box with zero external API key requirements.

---

## 🛠️ Technology Stack

- **Frontend:** Angular 20, TypeScript, Angular Material / CDK, Chart.js, HTML5, Responsive Light Theme.
- **Backend:** Python 3.13, FastAPI, SQLAlchemy 2.0 ORM, Pydantic v2, PyJWT, Bcrypt password hashing.
- **Database:** SQLite (for zero-configuration local development out-of-the-box) & PostgreSQL (for production).
- **Testing:** Pytest, HTTPX TestClient, full test suites covering split math, debt simplification, and REST APIs.

---

## 🚀 Quick Start Guide

### Prerequisites
- Node.js (v20+ recommended)
- Python 3.10+ (Python 3.13 tested)

### 1. Backend Setup

```bash
# Navigate to backend directory
cd backend

# Create and activate Python virtual environment
py -m venv venv
venv\Scripts\activate       # On Windows
# source venv/bin/activate  # On macOS/Linux

# Install dependencies
pip install -r requirements.txt

# Run seed script to populate sample users, groups, trips, and expenses
python seeds/seed_data.py

# Start the FastAPI backend server (runs on http://localhost:8000)
uvicorn app.main:app --reload --port 8000
```

> **Interactive API Documentation (Swagger UI):**
> Once started, visit `http://localhost:8000/docs` to test all endpoints interactively.

### 2. Frontend Setup

```bash
# In a new terminal, navigate to frontend directory
cd frontend

# Install npm dependencies
npm install

# Start the Angular development server (runs on http://localhost:4200)
npm start
```

Open your browser and navigate to `http://localhost:4200`.

---

## 👥 Demo Accounts (Pre-Seeded)

The database seed script provides 5 ready-to-use demo accounts:

| Username | Email | Password | Role in Demo Trip |
| :--- | :--- | :--- | :--- |
| **alice** | `alice@example.com` | `Password123!` | Group Admin (Paid Accommodation ₹5,000) |
| **bob** | `bob@example.com` | `Password123!` | Member (Paid Food ₹2,000) |
| **charlie** | `charlie@example.com` | `Password123!` | Member (Paid Transport ₹1,500) |
| **david** | `david@example.com` | `Password123!` | Member (Paid Watersports ₹3,000) |
| **emma** | `emma@example.com` | `Password123!` | Member |

---

## 🧪 Running Automated Tests

Run the comprehensive pytest suite covering split calculations, penny rounding, min-cash-flow algorithm, and API endpoints:

```bash
# In the project root directory
backend\venv\Scripts\pytest.exe backend\tests -v
```

Expected result: `10 passed in ~1.8s`.

---

## 🐳 Docker Deployment

To launch the full stack (PostgreSQL + FastAPI + Angular + Nginx) with a single command:

```bash
docker-compose up --build
```

- Web UI: `http://localhost:4200`
- API & Docs: `http://localhost:8000/docs`
- PostgreSQL: `localhost:5432`

---

## 📐 Project Structure

```
├── backend/
│   ├── app/
│   │   ├── config.py           # Settings and environment loading
│   │   ├── database.py         # SQLAlchemy engine and session
│   │   ├── main.py             # FastAPI app and startup lifecycle
│   │   ├── models/             # User, Group, Trip, Expense, Settlement, Budget models
│   │   ├── schemas/            # Pydantic v2 validation models
│   │   ├── services/           # Auth, Split Engine, Settlement Engine, AI Engine
│   │   └── routers/            # Auth, Users, Expenses, Groups, Trips, Settlements, etc.
│   ├── seeds/
│   │   └── seed_data.py        # Database seed script with Goa trip & personal finances
│   ├── tests/
│   │   ├── conftest.py         # Pytest fixtures and test database setup
│   │   ├── test_splits.py      # Unit tests for 4 split methods and penny rounding
│   │   ├── test_settlements.py # Min-cash-flow debt simplification tests
│   │   └── test_api.py         # API integration tests
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/app/
│   │   ├── core/               # Guards, Interceptors, Models, Services
│   │   ├── shared/             # Navbar, Sidebar, QuickAddModal, AiModal
│   │   └── features/
│   │       ├── auth/           # Login, Register, Forgot Password
│   │       ├── dashboard/      # Financial Overview & Chart.js visualizations
│   │       ├── expenses/       # Personal & shared transactions table & filters
│   │       ├── groups/         # Group directory & group details
│   │       ├── trips/          # Trip planning & trip dashboards
│   │       ├── budgets/        # Budget limits & progress bars
│   │       ├── settlements/    # Settlement engine & transfer history
│   │       ├── analytics/      # Spending evolution & category reports
│   │       └── profile/        # User settings & currency preferences
│   ├── Dockerfile
│   └── nginx.conf
├── docker-compose.yml
├── .env.example
└── README.md
```
