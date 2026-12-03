/**
 * Apply a .sql file to the MySQL database in .env.
 *
 *   node scripts/run-sql.mjs schema/mysql.sql
 *
 * Exists so the schema and seeds can be applied without the mysql CLI, and so
 * triggers/views (which contain semicolons inside BEGIN … END) are sent as one
 * batch with multipleStatements enabled.
 */
import "dotenv/config";
import fs from "node:fs";
import mysql from "mysql2/promise";

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/run-sql.mjs <file.sql>");
  process.exit(1);
}

const sql = fs.readFileSync(file, "utf8");
const connection = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD ?? "",
  database: process.env.DB_NAME,
  multipleStatements: true,
  charset: "utf8mb4",
});

try {
  await connection.query(sql);
  console.log(`Applied ${file}`);
} finally {
  await connection.end();
}
