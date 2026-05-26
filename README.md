# 🏋️ Trainer OS — Client Management System

A full-stack WhatsApp-powered client management system for personal trainers. Built with Node.js, Google Sheets as a database, and Twilio for WhatsApp automation. Includes a premium dark-mode dashboard.

## ✨ Features

| Feature | Description |
|---|---|
| 📊 **Live Dashboard** | Overview of daily check-ins, streaks, consistency, and risk levels |
| 👥 **Client Management** | Add, edit, activate/deactivate clients |
| ✅ **Check-In Tracking** | WhatsApp bot + manual check-in logging |
| 📈 **Analytics** | Per-client charts (weekly, monthly, habits), insights, and risk scoring |
| 📏 **Measurements** | Log and track body measurements over time |
| ⚡ **WhatsApp Automation** | 7 automated reports: daily reminders, summaries, risk alerts, weekly/monthly reports |

---

## 🚀 Deploy to Render (Recommended)

### Step 1 — Fork to GitHub
Fork this repository to your own GitHub account.

### Step 2 — Set Up Google Sheets

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project (or use an existing one)
3. Enable the **Google Sheets API**
4. Go to **IAM & Admin → Service Accounts** → Create a service account
5. Grant it the **Editor** role
6. Create a JSON key → download the `.json` file
7. Create a new Google Sheet
8. Share the sheet with the service account's `client_email` (grant Editor access)
9. Run the setup script once to create tabs and headers:
   ```bash
   GOOGLE_SERVICE_ACCOUNT_JSON=$(cat your-key.json) GOOGLE_SHEET_ID=your_id node setup-sheets.js
   ```

### Step 3 — Set Up Twilio WhatsApp

1. Sign up at [twilio.com](https://www.twilio.com)
2. Go to **Messaging → Try WhatsApp** to activate the Sandbox
3. Have your clients send the sandbox join message (e.g., "join xyz")
4. Note your **Account SID**, **Auth Token**, and **Sandbox number** (`whatsapp:+14155238886`)

### Step 4 — Deploy on Render

#### Option A: One-Click via render.yaml
1. Go to [render.com](https://render.com) → **New → Blueprint**
2. Connect your GitHub repo
3. Render will detect `render.yaml` and set up the service automatically
4. Set all environment variables in the Render dashboard (see below)

#### Option B: Manual Service
1. **New → Web Service** → connect your GitHub repo
2. **Build command:** `npm install`
3. **Start command:** `npm start`
4. **Health check path:** `/health`

### Step 5 — Set Environment Variables in Render

Go to your service → **Environment** and add:

| Variable | Value |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Full contents of your service account JSON (minified to one line) |
| `GOOGLE_SHEET_ID` | The ID from your sheet URL |
| `TWILIO_ACCOUNT_SID` | From Twilio console |
| `TWILIO_AUTH_TOKEN` | From Twilio console |
| `TWILIO_WHATSAPP_FROM` | `whatsapp:+14155238886` (or your number) |
| `TRAINER_PHONE` | Your WhatsApp number e.g. `+919876543210` |
| `DASHBOARD_API_KEY` | Any secret string to protect the dashboard (optional) |

> **Tip:** To minify the service account JSON on Mac/Linux: `cat key.json | tr -d '\n'`

### Step 6 — Configure Twilio Webhook

1. In Twilio Console → **Messaging → Sandbox Settings**
2. Set **"A MESSAGE COMES IN"** webhook to:
   ```
   https://your-app-name.onrender.com/webhook/whatsapp
   ```
3. Method: `HTTP POST`

### Step 7 — Access the Dashboard

Open `https://your-app-name.onrender.com` in your browser.

If you set `DASHBOARD_API_KEY`, click **🔑 API Key** in the dashboard and enter it to enable write operations.

---

## 🔧 Local Development

```bash
# 1. Clone and install
git clone https://github.com/yourname/trainer-os.git
cd trainer-os
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env with your real credentials

# 3. (First time only) Set up Google Sheets tabs
node setup-sheets.js

# 4. Start the server
npm start
# → Dashboard: http://localhost:3001
# → Health:    http://localhost:3001/health
```

---

## 📡 API Reference

### Clients
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/clients` | Get all clients |
| `POST` | `/clients` | Add new client |
| `PATCH` | `/clients/:phone` | Edit client details |
| `PATCH` | `/clients/:phone/activate` | Activate client |
| `PATCH` | `/clients/:phone/deactivate` | Deactivate client |
| `POST` | `/clients/:phone/checkin` | Manual check-in |
| `POST` | `/clients/:phone/measurements` | Log measurement |
| `GET` | `/clients/:phone/measurements` | Get measurements |

### Analytics
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/analytics/dashboard` | Full dashboard data |
| `GET` | `/analytics/client/:phone` | Per-client deep analytics |
| `GET` | `/analytics/today` | Today's check-in summary |

### Automation Triggers
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/trigger/reminders` | Daily reminders to all clients |
| `POST` | `/trigger/summary` | Daily summary to trainer |
| `POST` | `/trigger/risk-alerts` | Risk alerts to trainer |
| `POST` | `/trigger/weekly-clients` | Weekly reports to clients |
| `POST` | `/trigger/weekly-trainer` | Weekly analytics to trainer |
| `POST` | `/trigger/monthly-clients` | Monthly reports to clients |
| `POST` | `/trigger/monthly-trainer` | Monthly overview to trainer |

> Protected endpoints require `X-Api-Key` header if `DASHBOARD_API_KEY` is set.

---

## 🕐 Cron Schedule (Auto-Runs on Render)

| Time (IST) | Task |
|---|---|
| 8:00 AM daily | Send daily check-in reminders to all clients |
| 8:00 PM daily | Check & send HIGH risk alerts to trainer |
| 9:00 PM daily | Send daily summary to trainer |
| 8:00 PM every Sunday | Send weekly reports to all clients |
| 9:00 PM every Sunday | Send weekly analytics to trainer |
| 8:00 PM on 1st of month | Send monthly transformation reports to clients |
| 9:00 PM on 1st of month | Send monthly overview to trainer |

---

## 🏗 Architecture

```
WhatsApp Clients
     ↕  Twilio
  server.js  ←─ Express REST API + Cron + Static Dashboard
   /    \
scheduler  reports.js (message builders)
   \    /
    db.js  ←─ Google Sheets (Clients, CheckIns, Measurements, Alerts)
```

---

## 📁 Project Structure

```
trainer-os/
├── server.js          # Express server, routes, cron jobs
├── db.js              # Google Sheets CRUD + Analytics Engine
├── scheduler.js       # Automation functions (reminders, reports)
├── reports.js         # WhatsApp message builders + reply parser
├── whatsapp.js        # Twilio wrapper
├── setup-sheets.js    # One-time Google Sheets tab setup
├── render.yaml        # Render Blueprint (one-click deploy)
├── .env.example       # Environment variable template
├── package.json
└── public/            # Front-end dashboard (served as static files)
    ├── index.html
    ├── style.css
    └── app.js
```
