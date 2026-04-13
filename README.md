# 💰 FinTrack — Personal Finance Tracker


# YOUR PROJECT TITLE
#### Video Demo:  <https://youtu.be/hZrrSU0zRTQ>
#### Description: A full-stack web application for tracking income, expenses, budgets, and financial trends.

---

## 📋 PROJECT OUTLINE

### What the Software Does
FinTrack is a personal finance management web application that allows users to:
- Track all income and expense transactions
- Visualize spending patterns with interactive charts
- Set monthly budgets per category and monitor progress
- Search, filter, and manage transaction history
- Maintain secure, private per-user financial data

### Features
| Feature | Description |
|---|---|
| **User Authentication** | Secure register/login with password hashing (SHA-256), session management |
| **Dashboard & Charts** | Bar chart (income vs expenses trend), Doughnut chart (spending by category), summary stats |
| **CRUD Operations** | Create, Read, Update, Delete transactions and budget goals |
| **Search & Filter** | Search by title/notes, filter by type (income/expense), category, and month |
| **Budget Tracking** | Set monthly spending limits per category with progress bars |
| **Category Management** | 12 default categories auto-seeded on registration; add custom ones |

### Tech Stack
| Layer | Technology |
|---|---|
| **Frontend** | HTML5, CSS3, Vanilla JavaScript (ES2020+), Chart.js |
| **Backend** | Python 3.x, Flask (REST API) |
| **Database** | SQLite3 via Python's built-in `sqlite3` module |
| **Fonts** | Playfair Display + DM Sans (Google Fonts) |

---

## 🗃️ DATABASE SCHEMA (SQL)

```sql
-- Users table
CREATE TABLE users (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    username  TEXT UNIQUE NOT NULL,
    email     TEXT UNIQUE NOT NULL,
    password  TEXT NOT NULL,          -- SHA-256 hashed
    created   TEXT DEFAULT (datetime('now'))
);

-- Categories (income/expense types)
CREATE TABLE categories (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name    TEXT NOT NULL,
    type    TEXT NOT NULL CHECK(type IN ('income','expense')),
    color   TEXT DEFAULT '#6366f1',
    FOREIGN KEY(user_id) REFERENCES users(id)
);

-- Transactions
CREATE TABLE transactions (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    category_id INTEGER,
    title       TEXT NOT NULL,
    amount      REAL NOT NULL,
    type        TEXT NOT NULL CHECK(type IN ('income','expense')),
    date        TEXT NOT NULL,        -- YYYY-MM-DD
    notes       TEXT DEFAULT '',
    created     TEXT DEFAULT (datetime('now')),
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(category_id) REFERENCES categories(id)
);

-- Monthly Budgets
CREATE TABLE budgets (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    category_id INTEGER NOT NULL,
    amount      REAL NOT NULL,
    month       TEXT NOT NULL,        -- YYYY-MM
    UNIQUE(user_id, category_id, month),
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(category_id) REFERENCES categories(id)
);
```

---

## 🏗️ PROJECT STRUCTURE

```
fintrack/
├── app.py                  # Flask application (backend + REST API)
├── requirements.txt        # Python dependencies
├── fintrack.db             # SQLite database (auto-created on first run)
├── templates/
│   ├── login.html          # Login page
│   ├── register.html       # Registration page
│   └── dashboard.html      # Main application shell
└── static/
    └── js/
        └── app.js          # All frontend JavaScript logic
```

---

## 🚀 HOW TO RUN

### Prerequisites
- Python 3.8 or higher
- pip (Python package manager)

### Step-by-Step Setup

**1. Install dependencies**
```bash
pip install -r requirements.txt
```

**2. Start the server**
```bash
python app.py
```

**3. Open your browser**
```
http://localhost:5000
```

**4. Register an account** and start tracking!

---

## 🔌 REST API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/register` | Create new user account |
| POST | `/api/login` | Authenticate and start session |
| POST | `/api/logout` | End session |
| GET | `/api/me` | Get current user info |
| GET | `/api/transactions` | List transactions (with search/filter params) |
| POST | `/api/transactions` | Create transaction |
| PUT | `/api/transactions/:id` | Update transaction |
| DELETE | `/api/transactions/:id` | Delete transaction |
| GET | `/api/categories` | List user categories |
| POST | `/api/categories` | Create category |
| GET | `/api/summary` | Dashboard analytics for a month |
| GET | `/api/budgets` | Get budgets with spending progress |
| POST | `/api/budgets` | Set/update a budget |

### Query Parameters for `/api/transactions`
- `q` — search keyword
- `type` — `income` or `expense`
- `month` — `YYYY-MM` format
- `category` — category ID
- `limit`, `offset` — pagination

---

## 🔒 Security Notes
- Passwords are hashed with SHA-256 before storage
- Sessions are server-side (Flask session)
- All API endpoints verify user session before returning data
- Users can only see/edit their own data

---

## 📸 Pages

1. **Login** (`/login`) — Elegant dark sign-in screen
2. **Register** (`/register`) — Account creation with feature highlights
3. **Dashboard** (`/dashboard`) — Full SPA with:
   - Summary stats (income, expenses, net balance)
   - 6-month income vs expenses bar chart
   - Spending by category doughnut chart
   - Recent transactions table
   - Full transactions view with search & filter
   - Budget management with progress tracking


### Made By [Dave](https://github.com/davex-ai)