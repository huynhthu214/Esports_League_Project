require("dotenv").config({ quiet: true });
const express = require("express");
const { randomUUID } = require("node:crypto");
const {
  connectSQL,
  connectMongo,
  getPool,
  getMongoDb,
} = require("./config/db");
const { verifyToken, requireAnalyst } = require("./middleware/authMiddleware");
const app = express();
app.disable("x-powered-by");
app.use(
  require("cors")({ origin: process.env.UI_ORIGIN || "http://localhost:5173" }),
);
app.use(express.json({ limit: "64kb" }));
app.use((req, res, next) => {
  req.requestId = randomUUID();
  res.set("X-Request-ID", req.requestId);
  next();
});
const api = express.Router();
api.get("/live", (_, res) => res.json({ status: "alive" }));
api.get("/health", async (_, res) => {
  const [sql, mongo] = await Promise.allSettled([
    Promise.resolve().then(() => getPool().request().query("SELECT 1")),
    Promise.resolve().then(() => getMongoDb().command({ ping: 1 })),
  ]);
  const ready = sql.status === "fulfilled",
    analytics = mongo.status === "fulfilled";
  res.status(ready ? 200 : 503).json({
    sql: ready,
    mongo: analytics,
    status: !ready ? "unavailable" : analytics ? "ok" : "degraded",
  });
});
const attempts = new Map();
setInterval(() => {
  for (const [ip, x] of attempts) if (x.until < Date.now()) attempts.delete(ip);
}, 60000).unref();
api.use(
  "/auth",
  (req, res, next) => {
    let entry = attempts.get(req.ip);
    if (!entry || entry.until < Date.now())
      attempts.set(req.ip, (entry = { count: 0, until: Date.now() + 60000 }));
    if (++entry.count > 15)
      return res.status(429).json({ message: "Try again in one minute" });
    if (!req.body || typeof req.body !== "object") return res.sendStatus(400);
    next();
  },
  require("./routes/authRoutes"),
);
api.use(
  "/analytics",
  verifyToken,
  requireAnalyst,
  (req, res, next) => {
    if (
      Object.values(req.query).some(
        (v) => typeof v !== "string" || v.length > 80,
      )
    )
      return res.sendStatus(400);
    next();
  },
  require("./routes/analyticsRoutes"),
);
// Preserve the atomic result & operations audit rows. Capture legacy writes separately.
api.use((req, res, next) => {
  const path = req.path;
  const legacy =
    /^\/admin\/(seasons|players|rosters|transfers)(\/|$)/.test(path) ||
    ["/ops/schedule", "/ops/activate", "/ops/teams"].includes(path);
  if (legacy && ["PUT", "POST", "PATCH", "DELETE"].includes(req.method)) {
    res.once("finish", async () => {
      if (!req.user) return;
      const target =
        req.body?.seasonId ||
        req.body?.season ||
        req.body?.match_id ||
        req.body?.teamId ||
        req.body?.playerId ||
        req.params?.id;
      try {
        const action =
          req.method +
          " " +
          path.split("/").slice(1, 3).join("/") +
          " " +
          res.statusCode;
        await require("./routes/center").audit(
          getPool(),
          req,
          action,
          typeof target === "string" && /^[\w-]{1,20}$/.test(target)
            ? target
            : "-",
        );
      } catch {
        console.warn("Legacy audit write unavailable", req.requestId);
      }
    });
  }
  next();
});
api.use("/league", require("./routes/competition").router);
api.use("/ops", require("./routes/operations"));
api.use("/admin", require("./routes/adminRoutes"));
app.use(["/api/v1", "/api"], api);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.status || 500).json({
    message: err.publicMessage || "Request failed",
    requestId: req.requestId,
  });
});
if (require.main === module) {
  if ((process.env.JWT_SECRET?.length || 0) < 32)
    throw Error("Set JWT_SECRET (32+ characters)");
  if (!/^EsportsV2(_[A-Za-z0-9]+)?$/.test(process.env.SQL_DATABASE))
    throw Error("Set SQL_DATABASE to a dedicated EsportsV2 name");
  app.listen(process.env.PORT || 5000);
  async function start() {
    try {
      await connectSQL();
    } catch {
      setTimeout(start, 5000);
    }
  }
  start();
  connectMongo();
}
module.exports = app;
