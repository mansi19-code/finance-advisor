# Personal Finance Advisor Bot

An AI-powered, full-stack personal finance management platform engineered with **Flask**, **SQLAlchemy**, **Chart.js**, and **Google Gemini AI**. The application empowers individuals to track income and expenditures, enforce monthly category budgets, monitor savings milestones, and gain data-driven financial guidance.

---

## Overview

**Personal Finance Advisor Bot** bridges the gap between passive expense tracking and proactive financial planning. Combining an intuitive fintech dashboard with an analytical AI advisor, the platform transforms raw transaction logs into clear, actionable advice regarding savings velocity, overspending identification, and budget adherence.

---

## Problem Statement

Managing personal finances often fails due to:
* **Fragmented tracking:** Spreadsheets and note apps are tedious and disconnected from visual analytics.
* **Lack of budget visibility:** Users only realize they have overspent after credit card billing cycles close.
* **Passive numbers without insights:** Raw expense logs do not answer strategic questions like *"Where is my money going?"*, *"How much do I need to save monthly for my emergency fund?"*, or *"Can I afford my travel goal?"*.

---

## Solution

The platform provides a centralized, private financial hub that:
1. **Unifies Cash Flow:** Records multi-source income (Salary, Freelance, Dividends) and itemized expenses across standard categories.
2. **Enforces Proactive Budgets:** Compares monthly spending against configurable thresholds, delivering real-time utilization progress bars and textual alerts (Healthy, Near Limit, Over Budget).
3. **Paces Savings Milestones:** Automatically computes required monthly savings contributions based on deadlines and balances.
4. **Delivers AI-Driven Guidance:** Sends synthesized financial snapshots to Google Gemini AI (with a built-in deterministic offline fallback engine) for personalized recommendations.

---

## Features

### 🔐 Secure Authentication & Data Isolation
* User registration and login with strong password hashing via Werkzeug (`generate_password_hash`, `check_password_hash`).
* Session-based authentication using Flask-Login.
* **Strict tenant data isolation:** All database queries are filtered explicitly by the authenticated user's ID.

### 📊 Modern Fintech Dashboard
* **5 Metric Cards:** Total Income, Total Expenses, Net Savings, Remaining Budget, and Savings Rate.
* **AI Quick Insight Banner:** Automatically synthesizes current month spending and alerts users of notable shifts or budget overruns.
* **4 Interactive Chart.js Visualizations:**
  1. *Category Outflow Breakdown* (Doughnut chart with percentage share).
  2. *Income vs. Expenses & Savings* (Comparative bar chart).
  3. *Monthly Spending Trend* (Trailing 6-month historical curve).
  4. *Budget vs. Actual Spending* (Category-by-category threshold comparison).
* **Recent Activity Feed:** Unified chronological timeline of recent inflows and outflows.
* **Quick Action Modals:** Instantly record expenses or income from anywhere on the dashboard.

### 💵 Income Management
* Log earnings with amount, source, date, category (Salary, Freelance, Allowance, Business, Other), and descriptions.
* Filter by month, search across descriptions and sources, and perform inline editing and deletion.

### 🧾 Expense Tracking
* Classify expenses across 10 categories (Food, Rent, Transport, Education, Healthcare, Entertainment, Shopping, Bills & Utilities, Travel, Other).
* Record payment methods (UPI, Credit Card, Debit Card, Cash, Bank Transfer).
* Multi-parameter search, category filter, month filter, and sorting by date or amount.
* Monetary validation ensuring non-negative, valid numbers.

### 🎯 Monthly Budgeting System
* Configure budget caps per category for specific months and years.
* Visual progress bars with multi-state accessible indicators:
  * **Healthy Spending:** Utilization < 75% (Green)
  * **Near Budget Limit:** Utilization 75% – 100% (Amber)
  * **Over Budget:** Utilization > 100% (Red)
* Summary cards tracking total budgeted, total spent, and overall pool remaining.

### 🏆 Savings Goals Tracker
* Set milestone goals (e.g. Emergency Fund, New Laptop, Vacation).
* Define target amounts, current saved balances, and target completion dates.
* **Automated Monthly Pace Calculator:** Computes remaining amount and divides by remaining months to display the required monthly contribution.
* **Direct Goal Deposits:** Quickly contribute funds to any goal with instant progress bar updates and completion badges.

### 🤖 AI Financial Advisor (Google Gemini & Intelligent Fallback)
* Evaluates real financial data: income, expenses, category breakdown, budget utilization, and savings goals.
* Preset audit chips (e.g., *"How can I save more this month?"*, *"Identify potential overspending"*, *"Audit my budget allocations"*).
* Custom inquiry input for interactive questions.
* **Dual Engine Architecture:**
  * **Live Mode:** Queries Google Gemini 2.5 Flash / 1.5 Flash using structured JSON generation.
  * **Local Analytical Engine:** Deterministic rule-based engine that evaluates data, alerts on budget overruns, applies the 50/30/20 rule, and benchmarks savings without requiring an API key or internet access.
* Mandatory educational disclaimer banner included on every advice report.

### 📈 Monthly Financial Reports & Statements
* Comprehensive statement for any selected month.
* Computes highest and lowest spending categories.
* Month-over-Month (MoM) comparison (% shift in income and expenses).
* Daily spending trajectory curve and itemized category distribution table.
* **Print / Export to PDF:** Formatted with `@media print` stylesheets to generate clean, printer-friendly reports directly from the browser.

### 🎨 Fintech Design System
* Curated dark-first palette with emerald and cyan accents.
* Light mode toggle with persistent preference in `localStorage`.
* Currency selector (₹ INR, $ USD, € EUR, £ GBP).
* Responsive layout: Fixed collapsible sidebar on desktop, off-canvas drawer on mobile.
* Toast notification system and confirmation dialogs for destructive actions.

---

## Tech Stack

### Backend
* **Python 3.10+** (Tested on Python 3.12)
* **Flask 3.1+**
* **Flask-SQLAlchemy 3.1+**
* **Flask-Login 0.6+**
* **Flask-CORS 5.0+**
* **python-dotenv**
* **SQLite 3**

### Frontend
* **HTML5 Semantic Markup**
* **Vanilla CSS3** (Custom design tokens, glassmorphism, responsive grid/flexbox)
* **Vanilla JavaScript (ES6+)** (Fetch API, DOM manipulation, asynchronous state management)
* **Chart.js 4.4+**

### Artificial Intelligence
* **Google Gemini API** (`gemini-2.5-flash` / `gemini-1.5-flash`)
* **Local Fallback Financial Engine**

### Testing & Development
* **pytest 8+**
* **Git & GitHub**

---

## System Architecture

```mermaid
graph TD
    A[Client Browser - Desktop & Mobile] -->|HTTP / REST API| B[Flask Application Server]
    B -->|User Session / Auth| C[Flask-Login & Werkzeug]
    B -->|ORM Queries| D[(SQLite Database: instance/finance.db)]
    B -->|Financial Context Aggregator| E[AI Service: app/ai_service.py]
    E -->|GEMINI_API_KEY Present| F[Google Gemini API]
    E -->|No API Key / Network Down| G[Local Financial Analysis Engine]
    F -->|Structured JSON Advice| B
    G -->|Deterministic Rules & Insights| B
    B -->|Jinja2 Templates & JSON APIs| A
```

---

## Project Structure

```text
personal-finance-advisor/
│
├── app/
│   ├── __init__.py           # Flask app factory, extension initialization, blueprints
│   ├── models.py             # SQLAlchemy models (User, Income, Expense, Budget, SavingsGoal)
│   ├── routes.py             # Web templates & REST API endpoints
│   ├── ai_service.py         # Gemini API integration & local fallback analytical engine
│   ├── utils.py              # Financial calculations, validation, status indicators
│   ├── templates/
│   │   ├── base.html         # Base layout with sidebar, navbar, toasts, and modals
│   │   ├── login.html        # Authentication sign-in
│   │   ├── register.html     # User registration with currency selection
│   │   ├── dashboard.html    # Main dashboard with cards, charts, and activity
│   │   ├── expenses.html     # Expense management with filters and sorting
│   │   ├── income.html       # Income management with month/type filters
│   │   ├── budget.html       # Monthly category budgets and progress meters
│   │   ├── savings.html      # Milestone tracking and monthly contribution pacing
│   │   ├── reports.html      # Financial statements, MoM comparison, print view
│   │   └── ai_advisor.html   # AI financial analysis and interactive audit assistant
│   │
│   └── static/
│       ├── css/
│       │   └── style.css     # Complete fintech design system and responsive styles
│       ├── js/
│       │   ├── dashboard.js  # Dashboard chart rendering and metrics
│       │   ├── expenses.js   # Expense table CRUD, filtering, and sorting
│       │   ├── income.js     # Income CRUD and month filtering
│       │   ├── budget.js     # Budget cards, progress meters, and upsert
│       │   ├── savings.js    # Savings goals, progress, and deposits
│       │   ├── reports.js    # Report generator and chart rendering
│       │   └── advisor.js    # AI advisor queries, loading states, and advice rendering
│       └── assets/
│
├── instance/
│   └── finance.db            # SQLite database file (created automatically)
│
├── tests/
│   ├── conftest.py           # In-memory database fixtures and isolated test clients
│   ├── test_auth.py          # Registration, password hashing, and login tests
│   ├── test_expenses.py      # Expense CRUD, validation, and user isolation tests
│   ├── test_budget.py        # Budget calculations and accessible status indicators
│   ├── test_savings.py       # Savings goal pacing, deposits, and reports tests
│   └── test_ai.py            # AI fallback behavior and structured prompt tests
│
├── .env.example              # Environment variables template
├── .gitignore                # Git exclusions (venv, db, pycache, .env)
├── requirements.txt          # Python dependencies
├── pytest.ini                # Pytest configuration
├── run.py                    # Application entry point
├── seed_demo_data.py         # Realistic demo dataset seeder
└── README.md                 # Complete documentation
```

---

## Installation

### Prerequisites
* **Python 3.10** or higher
* **Git**

### 1. Clone the Repository
```bash
git clone https://github.com/your-username/personal-finance-advisor.git
cd personal-finance-advisor
```

### 2. Create and Activate Virtual Environment

**On Windows:**
```powershell
python -m venv venv
.\venv\Scripts\activate
```

**On macOS / Linux:**
```bash
python3 -m venv venv
source venv/bin/activate
```

### 3. Install Dependencies
```bash
pip install -r requirements.txt
```

---

## Environment Variables

Copy the `.env.example` file to create your local `.env`:

```bash
cp .env.example .env
```

Edit `.env` to configure your keys:

```ini
# Flask Configuration
SECRET_KEY=your_strong_random_secret_key_here
FLASK_DEBUG=True
PORT=5000

# Google Gemini API Key (Optional: App falls back to local engine if omitted)
GEMINI_API_KEY=your_gemini_api_key_here
```

> **Note:** If `GEMINI_API_KEY` is not provided, the application will automatically run using its built-in **Local Analytical Engine**, generating real, data-driven financial advice with zero setup required.

---

## Database Setup

The database initializes automatically when running the application.

To populate the application with a rich, realistic sample financial profile:

```bash
python seed_demo_data.py
```

This creates a demo account:
* **Username:** `demouser`
* **Password:** `demo123`

---

## Running the Application

Start the Flask development server:

```bash
python run.py
```

Open your browser and navigate to:
```
http://127.0.0.1:5000
```

---

## API Documentation

All protected endpoints require an active session cookie (via `/api/auth/login`).

### Authentication
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Register a new user account |
| `POST` | `/api/auth/login` | Authenticate user and initiate session |
| `POST` | `/api/auth/logout` | Terminate active user session |
| `GET` | `/api/auth/me` | Fetch currently authenticated user profile |
| `PUT` | `/api/auth/currency` | Update user currency preference (₹, $, €, £) |

### Income Management
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/income` | List user incomes (Query: `month=YYYY-MM`, `type`, `search`) |
| `POST` | `/api/income` | Create a new income record |
| `GET` | `/api/income/<id>` | Fetch single income record |
| `PUT` | `/api/income/<id>` | Update an existing income record |
| `DELETE` | `/api/income/<id>` | Delete an income record |

### Expense Tracking
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/expenses` | List expenses (Query: `month`, `category`, `search`, `sort_by`, `sort_order`) |
| `POST` | `/api/expenses` | Record a new expense |
| `GET` | `/api/expenses/<id>` | Fetch single expense record |
| `PUT` | `/api/expenses/<id>` | Update an existing expense record |
| `DELETE` | `/api/expenses/<id>` | Delete an expense record |

### Budget Management
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/budgets` | Fetch monthly category budgets & utilization (Query: `month`, `year`) |
| `POST` | `/api/budgets` | Create or update (upsert) a category budget limit |
| `DELETE` | `/api/budgets/<id>` | Delete a budget record |

### Savings Goals
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/savings-goals` | List all savings goals with monthly required calculations |
| `POST` | `/api/savings-goals` | Create a new savings goal |
| `GET` | `/api/savings-goals/<id>` | Fetch single savings goal details |
| `PUT` | `/api/savings-goals/<id>` | Update savings goal metadata or target |
| `POST` | `/api/savings-goals/<id>/deposit` | Contribute funds directly to a goal |
| `DELETE` | `/api/savings-goals/<id>` | Delete a savings goal |

### Dashboard & Analytics
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/dashboard` | Dashboard metrics, 4 Chart.js datasets, and recent transactions |
| `GET` | `/api/reports/<year>/<month>` | Monthly financial statement, MoM shifts, and category audit |
| `POST` | `/api/ai/advice` | Run comprehensive AI audit for given month and query |
| `GET` | `/api/ai/quick-insight` | Retrieve fast single-sentence insight for dashboard banner |

---

## Testing

The project includes an automated test suite with **27 unit and integration tests** verifying registration, login, monetary validation, calculation formulas, budget utilization, user data isolation, and AI fallback behavior.

To run the tests:

```bash
pytest -v
```

Expected output:
```text
tests/test_ai.py::test_build_financial_context PASSED
tests/test_ai.py::test_ai_fallback_empty_data PASSED
tests/test_ai.py::test_ai_fallback_with_overspending PASSED
tests/test_ai.py::test_ai_advice_api_endpoint PASSED
tests/test_ai.py::test_ai_quick_insight_endpoint PASSED
tests/test_auth.py::test_user_registration PASSED
tests/test_auth.py::test_user_registration_duplicate_username PASSED
tests/test_auth.py::test_user_registration_duplicate_email PASSED
tests/test_auth.py::test_user_registration_short_password PASSED
tests/test_auth.py::test_user_login_success PASSED
tests/test_auth.py::test_user_login_invalid_credentials PASSED
tests/test_auth.py::test_unauthorized_access_redirect PASSED
tests/test_auth.py::test_logout PASSED
tests/test_budget.py::test_budget_calculations_unit PASSED
tests/test_budget.py::test_set_and_update_budget_api PASSED
tests/test_budget.py::test_delete_budget PASSED
tests/test_expenses.py::test_create_expense_success PASSED
tests/test_expenses.py::test_reject_negative_expense PASSED
tests/test_expenses.py::test_reject_missing_category PASSED
tests/test_expenses.py::test_update_expense PASSED
tests/test_expenses.py::test_delete_expense PASSED
tests/test_expenses.py::test_expense_user_data_isolation PASSED
tests/test_expenses.py::test_expense_filtering_and_sorting PASSED
tests/test_savings.py::test_savings_calculations_unit PASSED
tests/test_savings.py::test_monthly_saving_requirement PASSED
tests/test_savings.py::test_savings_goals_crud_and_deposit PASSED
tests/test_savings.py::test_income_crud_and_reports PASSED

======================= 27 passed in 4.99s =======================
```

---

## Security

* **Password Security:** Passwords hashed with salted PBKDF2/SHA-256 before storage.
* **Strict Tenant Isolation:** Every database query filters by `user_id = current_user.id`.
* **Input Sanitization & Monetary Validation:** Rejects negative monetary values and validates date strings.
* **Zero API Keys in Source:** All sensitive credentials loaded from `.env`, which is strictly ignored by Git.

---

## Future Enhancements

The following roadmap items represent potential future extensions:
* Predictive spending analytics using machine learning time-series models.
* Advanced financial health scoring index (0–100 score).
* Automatic recurring subscription detection.
* CSV and PDF transaction export/import.
* Open Banking API integration for automated bank transaction sync.
* Multi-currency conversion via live exchange rates.
* Native mobile application (React Native or Flutter).

---

## Disclaimer

> **Important:** The recommendations and insights provided by the AI Financial Advisor and the built-in analytical engine are intended strictly for **educational and informational purposes**. They do not constitute certified financial, legal, tax, or investment advice. Always consult a certified financial planner or fiduciary advisor before making major financial commitments.

---

## License

This project is licensed under the **MIT License**.
