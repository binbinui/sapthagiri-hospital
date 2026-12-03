import { Hono } from "hono";
import { attachUser, requireAuth } from "./auth";
import type { AppEnv } from "./env";
import { authRoutes } from "./routes/auth";
import { patientRoutes } from "./routes/patients";
import { appointmentRoutes, recordRoutes } from "./routes/clinical";
import { billingRoutes, pharmacyRoutes } from "./routes/pharmacy";
import { adminRoutes } from "./routes/admin";
import { portalRoutes } from "./routes/portal";

const app = new Hono<AppEnv>();

app.use("*", attachUser);

app.get("/api/health", (c) => c.json({ ok: true, service: "sapthagiri-hospital" }));

app.route("/api/auth", authRoutes);
app.route("/api/patients", patientRoutes);
app.route("/api/records", recordRoutes);
app.route("/api/appointments", appointmentRoutes);
app.route("/api/billing", billingRoutes);
app.route("/api/pharmacy", pharmacyRoutes);
app.route("/api", adminRoutes);
app.route("/api", portalRoutes);

app.all("/api/*", (c) => c.json({ error: "Endpoint not found" }, 404));

// Everything else is the static client; src/server/node.ts serves it.

app.onError((err, c) => {
  console.error("Unhandled error:", err);
  return c.json({ error: "Something went wrong on the server" }, 500);
});

app.notFound((c) => c.json({ error: "Not found" }, 404));

export default app;
