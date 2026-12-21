# FINOVIX AI — Privacy-First Personal Finance Assistant

> 🏆 **3rd Prize Winner (₹3,500)** — Decathlon Online Hackathon (5-Member Team)

**FINOVIX AI** is a full-stack, privacy-first personal finance assistant and offline-capable Progressive Web App (PWA) built for everyday Indian users. It combines a browser-local financial ledger, a deterministic local analytics engine, interactive 3D visuals, NSE market candlestick charts, Indian financial fraud alerts, and a multilingual AI money coach (**FinoChat / AI Financial Copilot**) supporting **English, हिंदी, and Hinglish**.

![FINOVIX AI Landing Page](screenshots/landing.jpg)

---

## Architecture & Privacy Philosophy

FINOVIX AI uses a **hybrid local-first + cloud-AI architecture** designed so sensitive transaction records never leave the user's device:

- **100% Browser-Local Ledger:** Your financial ledger, budgets, expected payments, and individual transaction records are stored directly in your browser's local storage.
- **Zero-Latency Local Financial Engine:** Questions such as *"Where am I overspending?"*, *"Compare my spending with last month"*, and follow-ups like *"Which transactions caused it?"* (revealing exact transaction names, dates, and amounts) are computed deterministically on the client side without sending raw bank/UPI entries to an external server.
- **Opt-In AI Summary Sharing:** When chatting with **FinoChat** powered by **Google Gemini 3.5 Flash-Lite**, enabling **Include my FINOVIX summary** shares only locally aggregated totals, category breakdowns, budgets, and projected balances—never raw individual transactions or account credentials.

---

## Technology Stack

| Layer | Technologies & Implementation Details |
| :--- | :--- |
| **Backend & AI Integration** | **Node.js (v22+)** native ES Modules (`server.mjs`), native `--env-file` configuration, loopback-bound HTTP server (`127.0.0.1:3000`), **Google Gemini API (`gemini-3.5-flash-lite`)** with multi-turn context memory (up to 3 recent exchanges) |
| **Frontend & 3D Graphics** | **HTML5**, **CSS3** (custom light/dark theme design system with system & Inter typography), **Vanilla JavaScript (ES6+)**, **Spline 3D (`scene.splinecode`)** interactive WebGL hero canvas |
| **Data Visualization & Finance** | Custom interactive **NSE Candlestick Charts** (`1D`–`1Y` timeframes), 6-month **Cash Flow Area/Line Charts**, 30-day shortfall forecasting engine, manual portfolio tracker, and client-side statement/ledger **Parser (`parser/`)** |
| **PWA & Offline Storage** | **Service Worker (`sw.js`)** with versioned cache management, **Web App Manifest (`manifest.webmanifest`)**, browser `localStorage` persistence, and **JSON Import/Export** portability |
| **Localization & Security** | Custom multi-language **i18n engine (`i18n.js` + `locales/`)** supporting English, हिंदी, and Hinglish; client-side authentication flow (`auth.js`) with demo workspace isolation |

---

## Features & Product Walkthrough

### 1. Unified Financial Dashboard & 30-Day Cash Flow Forecast
- Real-time KPI cards tracking **Total Balance**, **Monthly Income**, **Monthly Expenses**, and **Total Savings** in Indian Rupees (`₹`).
- Interactive 6-month **Cash Flow** visualizer comparing income vs. expense trends alongside a **30-Day Cash Flow Forecast** that detects projected balance shortfalls early.
- Inline **FinoChat** quick-insight card highlighting actionable savings opportunities (e.g., category spending reduction targets).

![Dashboard Overview](screenshots/dashboard.jpg)

---

### 2. FinoChat — Multilingual AI Financial Copilot
- Answers general personal finance, credit, banking, and stock-market questions in **English, हिंदी, or Hinglish**, supporting contextual follow-ups within the same conversation thread.
- **Deterministic Local Spending Queries:**
  - Ask *"Where am I overspending?"* to inspect categories exceeding set budgets.
  - Ask *"Compare my spending with last month"* to compare recorded expenses through the exact same calendar day of each month.
  - Follow up with *"Which transactions caused it?"* to surface the exact transaction names, dates, and amounts driving the variance.
- **Market Concept Explainer:** Explains investing concepts (ETFs vs. mutual funds, FDs vs. RDs, credit card minimum vs. total due) and helps interpret stock quotes you paste, directing you to official exchange market-data pages when live feeds are disabled.

![FinoChat AI Assistant](screenshots/finochat.jpg)

---

### 3. Investment Insights & NSE Market Candles
- Interactive candlestick visualization (**Market candles**) supporting `1D`, `1W`, `1M`, `3M`, `6M`, and `1Y` timeframes across major NSE equities and indices (**Reliance**, **TCS**, **HDFC**, **Infosys**, **Nifty 50**) plus symbol search.
- Built-in **Manual Portfolio** tracker displaying invested capital, current valuation, absolute gain/loss, and percentage return.

![Investment Insights](screenshots/investments.jpg)

---

### 4. Scam Radar — Indian Financial Fraud Protection
- Dedicated security feed tracking ongoing financial scams across India, filterable by category: **UPI/QR**, **KYC**, **Digital arrest**, **Investment/Trading**, and **Loan apps**.
- Pairs real-world fraud scenarios with immediate, actionable safety rules (such as UPI PIN collect-request warnings and official bank KYC verification steps).

![Scam Radar](screenshots/scam-radar.jpg)

---

### 5. 3D Landing Experience, Localization & Demo Authentication
- Interactive **Spline 3D** landing page (`frontend/index.html`) with multi-language switching (`EN` / localized strings), privacy policy, and contact views.
- Dedicated sign-in screen (`frontend/login.html`) pre-configured with one-click demo workspace credentials for instant evaluation.

![Login Screen](screenshots/login.jpg)

---

### Prerequisites
- **Required:** **Node.js 22 or newer** (for running the local server) — *or open `dashboard_and_features/index.html` directly in any browser for zero-setup offline mode.*
- **Optional (only for cloud AI chat):** Your own free **Gemini API Key** from [Google AI Studio](https://aistudio.google.com/apikey). The dashboard, local spending analytics, cash flow forecast, candlestick charts, and Scam Radar all work completely without an API key.

---

## Repository Structure

```text
project_win/
├── frontend/                     # Public landing, 3D visuals, localization & auth
│   ├── locales/                  # Translation dictionaries for multi-language support
│   ├── app.js                    # Landing page interactivity & Spline scene controller
│   ├── auth.js                   # Login & demo workspace session logic
│   ├── i18n.js                   # Dynamic client-side internationalization engine
│   ├── index.html                # 3D hero landing page ("Know where every rupee goes")
│   ├── login.html                # User & demo workspace sign-in page
│   ├── nav.js                    # Responsive navigation & theme/language controls
│   ├── contact.html              # Contact & support page
│   ├── privacy.html              # Privacy-first data handling overview
│   ├── scene.splinecode          # Spline 3D scene asset
│   └── style.css                 # Core responsive styling & theme tokens
├── dashboard_and_features/       # Core finance app, Node.js server, parser & PWA
│   ├── assets/                   # UI icons, graphics & static media
│   ├── css/                      # Dashboard, charts, dark/light theme & modal styles
│   ├── js/                       # Local ledger engine, FinoChat client, charts & forecast logic
│   ├── parser/                   # Statement & transaction parsing utilities
│   ├── .env.example              # Environment variable template (GEMINI_API_KEY)
│   ├── index.html                # Main financial dashboard & PWA entry point
│   ├── manifest.webmanifest      # Progressive Web App manifest for mobile install
│   ├── package.json              # Node.js ES module project manifest
│   ├── server.mjs                # Loopback Node.js server & Gemini 3.5 Flash-Lite API proxy
│   └── sw.js                     # Service Worker for offline caching & asset versioning
├── screenshots/                  # Product UI walkthrough screenshots
├── .gitignore                    # Excludes .env, node_modules, OS files & proprietary fonts
└── README.md                     # Project documentation