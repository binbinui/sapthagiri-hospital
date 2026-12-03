/**
 * Node entry point. The same Hono app that used to run as a Worker now runs on
 * Node with a MySQL connection pool, and serves the built client from
 * dist/client. Start with `npm run server`.
 */

import "dotenv/config";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import mysql from "mysql2/promise";
import app from "./index";
import type { Env } from "./env";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name}. Copy .env.example to .env and fill it in.`);
    process.exit(1);
  }
  return value;
}

const pool = mysql.createPool({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: required("DB_USER"),
  password: process.env.DB_PASSWORD ?? "",
  database: required("DB_NAME"),
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_POOL_SIZE ?? 10),
  // Dates come back as strings ("2026-11-25 10:30:00"), matching the API's
  // existing shape, rather than JS Date objects.
  dateStrings: true,
  charset: "utf8mb4",
});

const env: Env = {
  DB: pool,
  SESSION_SECRET: required("SESSION_SECRET"),
};

// Static client first for everything that is not an API route.
app.use("*", serveStatic({ root: "./dist/client" }));
// Single-page fallback so deep links such as /#/portal still boot the client.
app.get("*", serveStatic({ path: "./dist/client/index.html" }));

const port = Number(process.env.PORT) || 8787;
const host = process.env.HOST ?? "127.0.0.1";

serve({ fetch: (req) => app.fetch(req, env), port, hostname: host }, (info) => {
  console.log(`Sapthagiri Hospital on http://${host}:${info.port} (MySQL ${process.env.DB_NAME})`);
});

pool
  .query("SELECT 1")
  .then(() => console.log("MySQL connection OK"))
  .catch((err: Error) => console.error("MySQL connection failed:", err.message));
