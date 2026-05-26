require("dotenv").config();
const express    = require("express");
const cors       = require("cors");
const bodyParser = require("body-parser");
const cron       = require("node-cron");
const path       = require("path");

const {
  sendDailyReminders, sendDailySummaryToTrainer, checkAndSendRiskAlerts,
  sendWeeklyClientReports, sendWeeklyTrainerReport,
  sendMonthlyClientReports, sendMonthlyTrainerReport,
} = require("./scheduler");

const {
  getClients, addClient, updateClientStatus, updateClient,
  getAllCheckInsToday, getClientAnalytics, logMeasurement,
  getMeasurementsForClient, logCheckIn,
} = require("./db");
const { parseReply, buildConfirmationMessage } = require("./reports");
const { sendWhatsApp } = require("./whatsapp");

const app  = express();
const PORT = process.env.PORT || 3001;

// ─── MIDDLEWARE ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: false }));

// Serve front-end dashboard as static files
app.use(express.static(path.join(__dirname, "public")));

// ─── API KEY AUTH (protects write + trigger endpoints) ────────────────────────
const DASHBOARD_API_KEY = process.env.DASHBOARD_API_KEY || "";

function requireApiKey(req, res, next) {
  // If no key is configured, skip auth (dev mode)
  if (!DASHBOARD_API_KEY) return next();
  const key = req.headers["x-api-key"] || req.query.apiKey;
  if (key === DASHBOARD_API_KEY) return next();
  return res.status(401).json({ success: false, error: "Unauthorized — missing or invalid API key" });
}

// ─── HEALTH ───────────────────────────────────────────────────────────────────
app.get("/health", (_, res) => res.json({
  status: "ok",
  uptime: Math.floor(process.uptime()),
  version: "4.0.0",
}));

// ─── WEBHOOK: Twilio sends WhatsApp replies here ──────────────────────────────
app.post("/webhook/whatsapp", async (req, res) => {
  res.status(200).send("<Response></Response>"); // Always 200 to Twilio immediately
  const { From, Body } = req.body;
  if (!From || !Body) return;
  const phone = From.replace("whatsapp:", "");
  try {
    const clients = await getClients();
    const client  = clients.find((c) => c.phone === phone);
    if (!client) {
      await sendWhatsApp(phone, "Your number isn't registered. Contact your trainer. 🙏");
      return;
    }
    const parsed = parseReply(Body);
    if (!parsed.valid) {
      await sendWhatsApp(phone, `Couldn't understand that.\n${parsed.reason}`);
      return;
    }
    await logCheckIn({ clientId: client.id, clientName: client.name, phone, ...parsed });
    const analytics = await getClientAnalytics(phone);
    const confirm   = buildConfirmationMessage(client.name, parsed, analytics.currentStreak);
    await sendWhatsApp(phone, confirm);
  } catch (err) {
    console.error("[Webhook]", err.message);
  }
});

// ─── CLIENTS ──────────────────────────────────────────────────────────────────
app.get("/clients", async (_, res) => {
  try { res.json({ success: true, clients: await getClients() }); }
  catch (e) { res.status(500).json({ success: false, error: e.message }); }
});

app.post("/clients", requireApiKey, async (req, res) => {
  const { name, phone, goal, weight, height, targetWeight } = req.body;
  if (!name || !phone) return res.status(400).json({ success: false, error: "name and phone required" });
  try {
    const client = await addClient({
      name,
      phone: phone.startsWith("+") ? phone : `+${phone}`,
      goal, weight, height, targetWeight,
    });
    res.json({ success: true, client });
  } catch (e) { res.status(500).json({ success: false, error: e.message }); }
});

// Edit client details
app.patch("/clients/:phone", requireApiKey, async (req, res) => {
  try {
    await updateClient(decodeURIComponent(req.params.phone), req.body);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ success: false, error: e.message }); }
});

app.patch("/clients/:phone/deactivate", requireApiKey, async (req, res) => {
  try { await updateClientStatus(decodeURIComponent(req.params.phone), false); res.json({ success: true }); }
  catch (e) { res.status(500).json({ success: false, error: e.message }); }
});

app.patch("/clients/:phone/activate", requireApiKey, async (req, res) => {
  try { await updateClientStatus(decodeURIComponent(req.params.phone), true); res.json({ success: true }); }
  catch (e) { res.status(500).json({ success: false, error: e.message }); }
});

// ─── MANUAL CHECK-IN (from dashboard) ────────────────────────────────────────
app.post("/clients/:phone/checkin", requireApiKey, async (req, res) => {
  try {
    const phone   = decodeURIComponent(req.params.phone);
    const clients = await getClients();
    const client  = clients.find((c) => c.phone === phone);
    if (!client) return res.status(404).json({ success: false, error: "Client not found" });

    const { workoutDone = false, dietDone = false, waterDone = false, cardioDone = false } = req.body;
    await logCheckIn({ clientId: client.id, clientName: client.name, phone, workoutDone, dietDone, waterDone, cardioDone });
    res.json({ success: true });
  } catch (e) { res.status(500).json({ success: false, error: e.message }); }
});

// ─── MEASUREMENTS ─────────────────────────────────────────────────────────────
app.post("/clients/:phone/measurements", requireApiKey, async (req, res) => {
  try {
    await logMeasurement(decodeURIComponent(req.params.phone), req.body);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ success: false, error: e.message }); }
});

app.get("/clients/:phone/measurements", async (req, res) => {
  try {
    const data = await getMeasurementsForClient(decodeURIComponent(req.params.phone));
    res.json({ success: true, measurements: data });
  } catch (e) { res.status(500).json({ success: false, error: e.message }); }
});

// ─── ANALYTICS ────────────────────────────────────────────────────────────────
app.get("/analytics/dashboard", async (_, res) => {
  try {
    const clients = await getClients();
    const active  = clients.filter((c) => c.active);
    const today   = await getAllCheckInsToday();

    const clientStats = await Promise.all(active.map(async (c) => {
      const analytics = await getClientAnalytics(c.phone);
      return {
        ...c,
        analytics,
        today: today.find((t) => t.phone === c.phone) || null,
        hasCheckedInToday: !!today.find((t) => t.phone === c.phone),
      };
    }));

    const avgCons    = clientStats.length ? Math.round(clientStats.reduce((a, c) => a + c.analytics.monthly.consistency, 0) / clientStats.length) : 0;
    const bestStreak = clientStats.length ? Math.max(...clientStats.map((c) => c.analytics.currentStreak)) : 0;
    const highRisk   = clientStats.filter((c) => c.analytics.riskLevel === "HIGH").length;

    res.json({
      success: true,
      overview: {
        totalClients:          active.length,
        checkedInToday:        today.length,
        bothDoneToday:         today.filter((c) => c.workoutDone && c.dietDone).length,
        avgMonthlyConsistency: avgCons,
        bestStreak,
        highRiskCount:         highRisk,
        date: new Date().toISOString(),
      },
      clients: clientStats,
    });
  } catch (e) { res.status(500).json({ success: false, error: e.message }); }
});

app.get("/analytics/client/:phone", async (req, res) => {
  try {
    const analytics = await getClientAnalytics(decodeURIComponent(req.params.phone));
    res.json({ success: true, analytics });
  } catch (e) { res.status(500).json({ success: false, error: e.message }); }
});

app.get("/analytics/today", async (_, res) => {
  try {
    const [clients, checkIns] = await Promise.all([getClients(), getAllCheckInsToday()]);
    const active = clients.filter((c) => c.active);
    res.json({
      success: true,
      date: new Date().toISOString().split("T")[0],
      total: active.length, responded: checkIns.length,
      checkIns,
      notResponded: active.filter((c) => !checkIns.find((ci) => ci.phone === c.phone)).map((c) => ({ name: c.name, phone: c.phone })),
    });
  } catch (e) { res.status(500).json({ success: false, error: e.message }); }
});

// ─── MANUAL TRIGGERS (for testing / dashboard buttons) ───────────────────────
const triggers = {
  "reminders":         sendDailyReminders,
  "summary":           sendDailySummaryToTrainer,
  "risk-alerts":       checkAndSendRiskAlerts,
  "weekly-clients":    sendWeeklyClientReports,
  "weekly-trainer":    sendWeeklyTrainerReport,
  "monthly-clients":   sendMonthlyClientReports,
  "monthly-trainer":   sendMonthlyTrainerReport,
};
Object.entries(triggers).forEach(([name, fn]) => {
  app.post(`/trigger/${name}`, requireApiKey, async (_, res) => {
    try { res.json({ success: true, result: await fn() }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });
});

// ─── SPA FALLBACK — serve index.html for any unmatched GET ───────────────────
app.get("*", (req, res) => {
  // Only serve SPA for non-API routes
  if (req.path.startsWith("/api") || req.path.startsWith("/trigger") ||
      req.path.startsWith("/analytics") || req.path.startsWith("/clients") ||
      req.path.startsWith("/webhook") || req.path.startsWith("/health")) {
    return res.status(404).json({ success: false, error: "Not found" });
  }
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// ─── CRON SCHEDULE ────────────────────────────────────────────────────────────
// Times in UTC (IST = UTC + 5:30)
cron.schedule("30 2  * * *",   sendDailyReminders);          // 8:00 AM IST daily
cron.schedule("30 14 * * *",   checkAndSendRiskAlerts);      // 8:00 PM IST daily
cron.schedule("30 15 * * *",   sendDailySummaryToTrainer);   // 9:00 PM IST daily
cron.schedule("30 14 * * 0",   sendWeeklyClientReports);     // 8:00 PM IST Sunday
cron.schedule("30 15 * * 0",   sendWeeklyTrainerReport);     // 9:00 PM IST Sunday
cron.schedule("30 14 1 * *",   sendMonthlyClientReports);    // 8:00 PM IST 1st of month
cron.schedule("30 15 1 * *",   sendMonthlyTrainerReport);    // 9:00 PM IST 1st of month

app.listen(PORT, () => {
  console.log(`\n🚀 Trainer OS v4.0.0 running on port ${PORT}`);
  console.log(`   Dashboard: http://localhost:${PORT}`);
  console.log(`   Health:    http://localhost:${PORT}/health`);
  console.log(`   API:       http://localhost:${PORT}/analytics/dashboard\n`);
  console.log(`   Auth:      API key ${DASHBOARD_API_KEY ? "ENABLED" : "DISABLED (set DASHBOARD_API_KEY to enable)"}\n`);
});

module.exports = app;
