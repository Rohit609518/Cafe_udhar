# My Cafe Ledger — Complete Cafe Udhaar Management System

A full-stack, mobile-first, PWA-installable Cafe Udhaar Management System built with **React**, **Node.js/Express**, and **MongoDB Atlas**. Track every corporate client's daily tea & coffee cup consumption, locked per-transaction prices, partial/full payments, real-time pending udhaar, monthly Excel/CSV reports, and printable account statements.

---

## Project Structure

```text
Cafe_udhar/
  backend/
    config/
      db.js              # Secure MongoDB Atlas connection manager
    middleware/
      auth.js            # JWT verification & protected route guard
      errorHandler.js    # Centralized API error handling
      sanitize.js        # MongoDB operator & regex sanitization
    models/
      Admin.js           # Admin model (bcryptjs hashed password)
      Company.js         # Company model with indexes & validation
      Entry.js           # Tea/Coffee entries with price snapshots
      Payment.js         # Payments (Cash / UPI / Bank)
    routes/
      auth.js            # One-time setup, login, /me, logout
      company.js         # CRUD + safe archive + unified ledger
      entries.js         # Daily tea/coffee entries CRUD + totals
      payments.js        # Payments + overpayment confirmation guard
      reports.js         # Dashboard, monthly, company statement & CSV
    tests/
      api.test.js        # Unit, security, model & route tests
    utils/
      calculations.js    # Pure math, date ranges, aggregations, CSV
    .env.example         # Backend environment template
    render.yaml          # Render deployment blueprint
    server.js            # Express entrypoint (Helmet, CORS, rate limits)
    package.json

  frontend/
    public/
      icons/             # PWA icons (SVG + 192px + 512px PNG)
      manifest.json      # Web App Manifest (installable PWA)
      sw.js              # Service Worker (never caches /api calls)
    src/
      components/        # Sidebar/mobile nav, modals, chart, filters, icons
      context/           # AuthContext & ToastContext
      pages/             # Login, Dashboard, Companies, Detail, Entries, Payments, Reports
      services/          # Axios API client & formatting helpers
      App.js
      App.css
      index.js
    .env.example         # Frontend environment template
    vercel.json          # Vercel SPA rewrite configuration
    vite.config.js
    package.json

  README.md
```

---

## Features

- **Single Admin Authentication**: One-time setup registration (`/api/auth/register` locks permanently after the first admin is created), `bcryptjs` password hashing (12 rounds), JWT access tokens, session persistence, logout, and protected dashboard routes.
- **Dashboard Overview**: 6 KPI cards (Total Companies, Total Tea Cups, Total Coffee Cups, Total Sales, Payments Received, Pending Udhaar), Today & This Month snapshots, interactive 6-month Sales vs Payments chart, Tea vs Coffee revenue split, Payment Method meters, company-wise summary table, and recent activity feed.
- **Company Management**: Add, edit, search, filter by status, view full transaction ledger with running balance, and **safe archival** when deleting a company that has transaction history.
- **Tea & Coffee Entries**: Automatic real-time calculation (`Tea Cups × Tea Price + Coffee Cups × Coffee Price`), optional per-company default rates, and **price snapshotting** saved on every entry so future rate changes never affect past bills.
- **Payments & Udhaar Guard**: Full or partial payments via **Cash / UPI / Bank**, real-time pending balance calculation (`Total Sales − Total Payments Received`), and **explicit confirmation required** before accepting any payment greater than the pending balance.
- **Monthly Reports & Printing**: Filter by **Today**, **This Month**, **Previous Month**, **Specific Month**, or **Custom Date Range**; daily breakdown chart; company-wise report; **Excel/CSV export** (UTF-8 BOM + formula-injection protection); and clean **print-friendly company statements**.
- **Mobile-First PWA**: Responsive sidebar + fixed mobile bottom navigation + installable Progressive Web App with offline shell caching and 192×192 / 512×512 PNG icons.

---

## 1. Local Setup

### Prerequisites
- Node.js `>= 18`
- A **MongoDB Atlas** cluster (or local MongoDB for development)

### Backend Setup

```bash
cd backend
npm install
```

Create or verify `backend/.env` (use `backend/.env.example` as a guide):

```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/my_cafe_ledger?retryWrites=true&w=majority
JWT_SECRET=<your_64_char_random_hex_secret>
JWT_EXPIRES_IN=7d
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000
DEFAULT_TEA_PRICE=10
DEFAULT_COFFEE_PRICE=20
```

Generate a strong JWT secret with Node:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Start the backend API:

```bash
npm run dev
```

Verify health: `GET http://localhost:5000/api/health`

### Frontend Setup

```bash
cd frontend
npm install
```

Optional: create `frontend/.env` (in local dev Vite proxies `/api` to `http://localhost:5000` automatically):

```env
VITE_API_URL=http://localhost:5000/api
```

> **Security:** Never place `MONGO_URI`, `JWT_SECRET`, or any database credentials in `frontend/.env`.

Start the React frontend:

```bash
npm run dev
```

Open `http://localhost:5173`. On your first visit, the app detects no admin exists and opens the **One-Time Admin Setup** form.

---

## 2. MongoDB Atlas Setup & Security

1. Sign in to [MongoDB Atlas](https://www.mongodb.com/atlas) and create a free M0 cluster.
2. Under **Database Access**, create a dedicated database user with a strong random password and **Read and write to any database** (scoped to `my_cafe_ledger` if preferred).
3. Under **Network Access**, allow only your trusted IPs (your dev IP, and Render's outbound IPs — avoid leaving `0.0.0.0/0` open unless required for your PaaS tier, and always enforce strong credentials + TLS).
4. Copy the connection string (`mongodb+srv://...`), append `/my_cafe_ledger?retryWrites=true&w=majority`, and set it as `MONGO_URI` in `backend/.env` and Render Environment Variables.

### Database Indexes Included
Mongoose automatically defines indexes on startup (`autoIndex: true`):
- `Admin`: unique `{ email: 1 }`
- `Company`: `{ name: 1 }`, `{ status: 1, name: 1 }`, `{ phone: 1 }`
- `Entry`: `{ company: 1, date: -1 }`, `{ date: -1 }`, `{ createdAt: -1 }`
- `Payment`: `{ company: 1, date: -1 }`, `{ date: -1 }`, `{ method: 1, date: -1 }`

---

## 3. REST API Reference

| Area | Method & Path | Auth | Description |
| --- | --- | --- | --- |
| Health | `GET /api/health` | Public | API health status |
| Auth | `GET /api/auth/setup-status` | Public | Checks whether admin setup is done |
| Auth | `POST /api/auth/register` | Public (1-time) | Creates the single admin account (returns `403` after first admin) |
| Auth | `POST /api/auth/login` | Public | Logs in admin & returns JWT |
| Auth | `GET /api/auth/me` | JWT | Returns authenticated admin profile |
| Auth | `POST /api/auth/logout` | JWT | Logout confirmation |
| Companies | `GET /api/companies` | JWT | List companies with search, status filter & aggregated udhaar |
| Companies | `POST /api/companies` | JWT | Create company |
| Companies | `GET /api/companies/:id` | JWT | Company details, summary & complete ledger history |
| Companies | `PUT /api/companies/:id` | JWT | Update company |
| Companies | `DELETE /api/companies/:id` | JWT | Archives if transactions exist; deletes permanently otherwise |
| Entries | `GET /api/entries` | JWT | List entries with company/date/search filters & totals |
| Entries | `POST /api/entries` | JWT | Create entry (auto-calculates & locks prices) |
| Entries | `PUT /api/entries/:id` | JWT | Update entry & recalculate totals |
| Entries | `DELETE /api/entries/:id` | JWT | Delete entry & return updated balance |
| Payments | `GET /api/payments` | JWT | List payments with method/company/date filters |
| Payments | `POST /api/payments` | JWT | Record payment (`409` if overpayment without `confirmOverpayment: true`) |
| Payments | `DELETE /api/payments/:id` | JWT | Delete payment & return updated balance |
| Reports | `GET /api/reports/dashboard` | JWT | Dashboard KPIs, 6-month chart, mix & recent activity |
| Reports | `GET /api/reports/monthly` | JWT | Monthly/custom report & company-wise breakdown |
| Reports | `GET /api/reports/company/:id` | JWT | Printable company statement with opening/closing balance |
| Reports | `GET /api/reports/export/csv` | JWT | Download Excel-compatible UTF-8 CSV report |

---

## 4. Testing

Run the automated backend unit, security, CORS, Helmet, JWT, and Mongoose validation tests:

```bash
npm run test:backend
```

Build the production React bundle:

```bash
npm run build:frontend
```

---

## 5. Production Deployment

### Backend on Render
1. Push this repository to GitHub (confirm `.env` is ignored via `.gitignore`).
2. Create a new **Web Service** on Render pointing to `backend/` (or deploy using `backend/render.yaml`).
3. Configure:
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
4. Set environment variables in Render Dashboard:
   - `NODE_ENV=production`
   - `MONGO_URI=<your MongoDB Atlas URI>`
   - `JWT_SECRET=<strong 64+ char random string>`
   - `ALLOWED_ORIGINS=https://your-vercel-app.vercel.app`
   - `DEFAULT_TEA_PRICE=10`
   - `DEFAULT_COFFEE_PRICE=20`

### Frontend on Vercel
1. Import the same repository into Vercel.
2. Set **Root Directory** to `frontend`.
3. Vercel auto-detects Vite (`Build Command: npm run build`, `Output Directory: dist`). `frontend/vercel.json` is already included for React Router SPA routes.
4. Add environment variable:
   - `VITE_API_URL=https://your-render-service.onrender.com/api`
5. Deploy, then copy your live Vercel URL into Render's `ALLOWED_ORIGINS` variable and redeploy the backend if needed.

---

## 6. Installing as a Mobile App (PWA)
- **Android (Chrome)**: Open your deployed Vercel URL → tap the browser menu (`⋮`) → **Add to Home screen / Install app**.
- **iPhone (Safari)**: Open the URL in Safari → tap **Share** → **Add to Home Screen**.
