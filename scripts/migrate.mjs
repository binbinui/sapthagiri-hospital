/**
 * Idempotent upgrade for databases created before the current schema.
 *
 *   node scripts/migrate.mjs      (npm run db:schema runs this for you)
 *
 * `schema/mysql.sql` uses CREATE TABLE IF NOT EXISTS, so it cannot add columns
 * to a table that already exists. This script brings an older database — the
 * one-login tables, the visit-request table, and the earlier college-template
 * `sapthagiri_hospital` dump — up to the shapes the app writes, leaving every
 * row in place.
 */
import "dotenv/config";
import mysql from "mysql2/promise";

const connection = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD ?? "",
  database: process.env.DB_NAME,
  charset: "utf8mb4",
});

const changes = [];

async function hasColumn(table, column) {
  const [rows] = await connection.query(
    `SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [table, column],
  );
  return rows.length > 0;
}

async function hasTable(table) {
  const [rows] = await connection.query(
    `SELECT 1 FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1`,
    [table],
  );
  return rows.length > 0;
}

/** The column's type and nullability, or null when it does not exist. */
async function columnInfo(table, column) {
  const [rows] = await connection.query(
    `SELECT DATA_TYPE, IS_NULLABLE FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [table, column],
  );
  return rows[0] ?? null;
}

/** True when an index with this name already exists on the table. */
async function hasIndex(table, indexName) {
  const [rows] = await connection.query(
    `SELECT 1 FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1`,
    [table, indexName],
  );
  return rows.length > 0;
}

/** Names of the unique indexes that include this column (PRIMARY excluded). */
async function uniqueIndexes(table, column) {
  const [rows] = await connection.query(
    `SELECT DISTINCT INDEX_NAME FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
        AND NON_UNIQUE = 0 AND INDEX_NAME <> 'PRIMARY'`,
    [table, column],
  );
  return rows.map((row) => row.INDEX_NAME);
}

try {
  if (!(await hasTable("users"))) {
    // `schema/mysql.sql` creates the identity tables; this script only brings
    // them up to date. Running it alone on an empty database is a no-op.
    console.log("No identity tables yet — run `npm run db:schema`, which applies the schema first.");
  } else {
    if (!(await hasColumn("users", "phone"))) {
      await connection.query(
        "ALTER TABLE users ADD COLUMN phone VARCHAR(20) NULL AFTER username, ADD UNIQUE KEY ux_users_phone (phone)",
      );
      changes.push("users.phone");
    }
    if (!(await hasColumn("users", "email"))) {
      await connection.query(
        "ALTER TABLE users ADD COLUMN email VARCHAR(160) NULL AFTER phone, ADD UNIQUE KEY ux_users_email (email)",
      );
      changes.push("users.email");
    }
    if (!(await hasTable("user_sessions"))) {
      await connection.query(
        `CREATE TABLE user_sessions (
           user_id      INT PRIMARY KEY,
           session_id   VARCHAR(64) NOT NULL UNIQUE,
           signed_in_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
           last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
           expires_at   DATETIME NOT NULL,
           CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
         ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
      );
      changes.push("user_sessions");
    } else if (!(await hasColumn("user_sessions", "last_seen_at"))) {
      // Idle expiry: any live login starts counting from now.
      await connection.query(
        "ALTER TABLE user_sessions ADD COLUMN last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER signed_in_at",
      );
      changes.push("user_sessions.last_seen_at");
    }
    if (!(await hasTable("appointment_requests"))) {
      // Visit requests: the patient asks, the front desk confirms (the approving
      // side creates the matching appointments row).
      await connection.query(`
        CREATE TABLE appointment_requests (
          request_id     INT AUTO_INCREMENT PRIMARY KEY,
          patient_id     INT NOT NULL,
          doctor_id      INT NULL,
          preferred_at   DATETIME NOT NULL,
          reason         VARCHAR(255) NULL,
          status         VARCHAR(10) NOT NULL DEFAULT 'Pending'
                         CHECK (status IN ('Pending','Approved','Declined')),
          appointment_id INT NULL,
          decided_by     VARCHAR(60) NULL,
          decided_at     DATETIME NULL,
          decision_note  VARCHAR(255) NULL,
          created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_requests_patient (patient_id),
          INDEX idx_requests_status (status),
          CONSTRAINT fk_requests_patient FOREIGN KEY (patient_id) REFERENCES patients(patient_id) ON DELETE CASCADE,
          CONSTRAINT fk_requests_doctor  FOREIGN KEY (doctor_id)  REFERENCES doctors(doctor_id)  ON DELETE SET NULL,
          CONSTRAINT fk_requests_appt    FOREIGN KEY (appointment_id) REFERENCES appointments(appointment_id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      changes.push("appointment_requests");
    }
  }

  /* -------------------------------------------------------------------------
   * Databases created from the older college-template dump: the tables exist,
   * but with the template's shapes. Each fix below is guarded, and none of them
   * deletes or rewrites a row.
   * ---------------------------------------------------------------------- */
  if (await hasTable("medical_records")) {
    // The template stored the sealed fields as VARBINARY(512): far too small
    // for an "<iv>.<ciphertext>" envelope, and mysql2 returns a Buffer rather
    // than the string the app splits. TEXT holds the envelope the app writes.
    for (const column of ["diagnosis", "prescription"]) {
      const info = await columnInfo("medical_records", column);
      if (info && !["text", "mediumtext", "longtext"].includes(info.DATA_TYPE)) {
        await connection.query(`ALTER TABLE medical_records MODIFY ${column} TEXT NULL`);
        changes.push(`medical_records.${column} to TEXT`);
      }
    }
    // The template used DATE; the app writes and reads a date and time.
    if ((await columnInfo("medical_records", "visit_date"))?.DATA_TYPE === "date") {
      await connection.query("ALTER TABLE medical_records MODIFY visit_date DATETIME NOT NULL");
      changes.push("medical_records.visit_date to DATETIME");
    }
    if ((await columnInfo("medical_records", "discharge_date"))?.DATA_TYPE === "date") {
      await connection.query("ALTER TABLE medical_records MODIFY discharge_date DATETIME NULL");
      changes.push("medical_records.discharge_date to DATETIME");
    }
  }

  if (await hasTable("billing")) {
    // The template required a record and allowed one bill per record. The app
    // keeps one consultation bill per record plus any number of pharmacy bills
    // (which have no record), so the unique key on record_id has to go and the
    // column has to accept NULL.
    if ((await columnInfo("billing", "record_id"))?.IS_NULLABLE === "NO") {
      await connection.query("ALTER TABLE billing MODIFY record_id INT NULL");
      changes.push("billing.record_id nullable");
    }
    // The template's unique index on record_id is also the index its foreign
    // key uses, so MySQL refuses to drop it until a plain index replaces it.
    if (!(await hasIndex("billing", "idx_billing_record")) && (await hasColumn("billing", "record_id"))) {
      await connection.query("ALTER TABLE billing ADD INDEX idx_billing_record (record_id)");
      changes.push("billing.idx_billing_record");
    }
    for (const indexName of await uniqueIndexes("billing", "record_id")) {
      await connection.query(`ALTER TABLE billing DROP INDEX \`${indexName}\``);
      changes.push(`billing unique key ${indexName}`);
    }
    if (!(await hasColumn("billing", "bill_type"))) {
      await connection.query(
        "ALTER TABLE billing ADD COLUMN bill_type VARCHAR(15) NOT NULL DEFAULT 'Consultation' AFTER payment_status",
      );
      changes.push("billing.bill_type");
    }
    if (!(await hasColumn("billing", "notes"))) {
      await connection.query("ALTER TABLE billing ADD COLUMN notes VARCHAR(255) NULL AFTER bill_type");
      changes.push("billing.notes");
    }
    if (!(await hasColumn("billing", "consultation_record_id"))) {
      await connection.query(
        `ALTER TABLE billing
           ADD COLUMN consultation_record_id INT GENERATED ALWAYS AS
             (IF(bill_type = 'Consultation', record_id, NULL)) STORED,
           ADD UNIQUE KEY ux_billing_consultation_record (consultation_record_id)`,
      );
      changes.push("billing.consultation_record_id");
    }
  }

  if (await hasTable("appointments") && !(await hasColumn("appointments", "notes"))) {
    await connection.query("ALTER TABLE appointments ADD COLUMN notes VARCHAR(255) NULL");
    changes.push("appointments.notes");
  }

  // The template's two views identify the signed-in person with MySQL's user(),
  // a database account name. The app signs people in with its own cookie, which
  // user() can never see, so those views would always return nothing. They are
  // replaced by the v_* views the API queries.
  const [templateViews] = await connection.query(
    `SELECT TABLE_NAME FROM information_schema.VIEWS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME IN ('vw_my_billing', 'vw_doctor_assigned_records')`,
  );
  for (const row of templateViews) {
    await connection.query(`DROP VIEW IF EXISTS \`${row.TABLE_NAME}\``);
    changes.push(`${row.TABLE_NAME} (MySQL user() view)`);
  }

  console.log(changes.length ? `Migrated: ${changes.join(", ")}` : "Already up to date");
} finally {
  await connection.end();
}
