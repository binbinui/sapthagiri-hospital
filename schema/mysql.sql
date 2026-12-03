-- ============================================================================
-- Sapthagiri Hospital — MySQL 8 schema (the backend now runs on Node + mysql2).
-- The only schema: 13 tables, 4 triggers and 4 views for the Node backend.
-- Apply with:  npm run db:schema      (uses DB_* from .env)
-- ============================================================================

CREATE TABLE IF NOT EXISTS departments (
  dept_id       INT AUTO_INCREMENT PRIMARY KEY,
  dept_name     VARCHAR(120) NOT NULL UNIQUE,
  floor_number  INT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -------------------------------------------------------------------- doctors
CREATE TABLE IF NOT EXISTS doctors (
  doctor_id         INT AUTO_INCREMENT PRIMARY KEY,
  full_name         VARCHAR(160) NOT NULL,
  specialization    VARCHAR(120) NOT NULL,
  phone             VARCHAR(20) NOT NULL UNIQUE,
  consultation_fee  DECIMAL(10,2) NOT NULL DEFAULT 0,
  dept_id           INT NULL,
  username          VARCHAR(60) NULL UNIQUE,
  CONSTRAINT fk_doctors_dept FOREIGN KEY (dept_id) REFERENCES departments(dept_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ------------------------------------------------------------------- patients
CREATE TABLE IF NOT EXISTS patients (
  patient_id        INT AUTO_INCREMENT PRIMARY KEY,
  dob               DATE NOT NULL,
  gender            VARCHAR(10) NOT NULL CHECK (gender IN ('Male','Female','Other')),
  blood_group       VARCHAR(6) NULL,
  phone             VARCHAR(20) NOT NULL,
  address           VARCHAR(255) NULL,
  registration_date DATETIME DEFAULT CURRENT_TIMESTAMP,
  username          VARCHAR(60) NULL UNIQUE,
  first_name        VARCHAR(80) NOT NULL,
  last_name         VARCHAR(80) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------- rooms
CREATE TABLE IF NOT EXISTS rooms (
  room_id       INT AUTO_INCREMENT PRIMARY KEY,
  room_number   VARCHAR(20) NOT NULL UNIQUE,
  room_type     VARCHAR(20) NOT NULL CHECK (room_type IN ('General Ward','Private','ICU')),
  daily_charge  DECIMAL(10,2) NOT NULL,
  is_available  TINYINT NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ------------------------------------------------------------ medical_records
CREATE TABLE IF NOT EXISTS medical_records (
  record_id      INT AUTO_INCREMENT PRIMARY KEY,
  patient_id     INT NOT NULL,
  doctor_id      INT NOT NULL,
  visit_date     DATETIME NOT NULL,
  -- E2E ciphertext: "<iv>.<ciphertext>" base64url, sealed in the browser.
  diagnosis      TEXT NULL,
  prescription   TEXT NULL,
  room_id        INT NULL,
  discharge_date DATETIME NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_records_patient (patient_id),
  INDEX idx_records_doctor (doctor_id),
  INDEX idx_records_room (room_id),
  CONSTRAINT fk_records_patient FOREIGN KEY (patient_id) REFERENCES patients(patient_id),
  CONSTRAINT fk_records_doctor  FOREIGN KEY (doctor_id)  REFERENCES doctors(doctor_id),
  CONSTRAINT fk_records_room    FOREIGN KEY (room_id)    REFERENCES rooms(room_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------------- appointments
CREATE TABLE IF NOT EXISTS appointments (
  appointment_id   INT AUTO_INCREMENT PRIMARY KEY,
  patient_id       INT NOT NULL,
  doctor_id        INT NOT NULL,
  appointment_date DATETIME NOT NULL,
  status           VARCHAR(12) NOT NULL DEFAULT 'Scheduled'
                   CHECK (status IN ('Scheduled','Completed','Cancelled')),
  notes            VARCHAR(255) NULL,
  INDEX idx_appt_patient (patient_id),
  INDEX idx_appt_doctor (doctor_id),
  CONSTRAINT fk_appt_patient FOREIGN KEY (patient_id) REFERENCES patients(patient_id) ON DELETE CASCADE,
  CONSTRAINT fk_appt_doctor  FOREIGN KEY (doctor_id)  REFERENCES doctors(doctor_id)  ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -------------------------------------------------------------------- billing
CREATE TABLE IF NOT EXISTS billing (
  bill_id        INT AUTO_INCREMENT PRIMARY KEY,
  patient_id     INT NOT NULL,
  record_id      INT NULL,
  total_amount   DECIMAL(10,2) NOT NULL DEFAULT 0,
  payment_status VARCHAR(10) NOT NULL DEFAULT 'Pending' CHECK (payment_status IN ('Pending','Paid')),
  bill_date      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  bill_type      VARCHAR(15) NOT NULL DEFAULT 'Consultation'
                 CHECK (bill_type IN ('Consultation','Pharmacy','Other')),
  notes          VARCHAR(255) NULL,
  INDEX idx_billing_patient (patient_id),
  -- MySQL has no partial index: the generated column is NULL for pharmacy
  -- bills, so only one consultation bill can exist per record.
  consultation_record_id INT GENERATED ALWAYS AS
    (IF(bill_type = 'Consultation', record_id, NULL)) STORED,
  UNIQUE KEY ux_billing_consultation_record (consultation_record_id),
  CONSTRAINT fk_billing_patient FOREIGN KEY (patient_id) REFERENCES patients(patient_id),
  CONSTRAINT fk_billing_record  FOREIGN KEY (record_id)  REFERENCES medical_records(record_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ----------------------------------------------------------- access_audit_log
CREATE TABLE IF NOT EXISTS access_audit_log (
  log_id            INT AUTO_INCREMENT PRIMARY KEY,
  actor_user        VARCHAR(60) NOT NULL,
  action_type       VARCHAR(60) NOT NULL,
  target_patient_id INT NOT NULL,
  action_timestamp  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_patient (target_patient_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================================
-- Additive tables
-- ============================================================================

-- Login identities. Credentials are created fresh for this application.
CREATE TABLE IF NOT EXISTS users (
  user_id             INT AUTO_INCREMENT PRIMARY KEY,
  role                VARCHAR(15) NOT NULL
                      CHECK (role IN ('admin','doctor','nurse','receptionist','pharmacist','patient')),
  username            VARCHAR(60) NOT NULL UNIQUE,
  -- The sign-in identifier can also be a mobile number or an email; each may
  -- belong to one login only, and one person cannot be signed in twice.
  phone               VARCHAR(20) NULL UNIQUE,
  email               VARCHAR(160) NULL UNIQUE,
  password_hash       VARCHAR(255) NOT NULL,
  password_salt       VARCHAR(64) NOT NULL,
  full_name           VARCHAR(160) NOT NULL,
  patient_id          INT NULL,
  doctor_id           INT NULL,
  -- E2E identity: ECDH P-256 public JWK and the private JWK sealed with a
  -- key derived from the user's password (PBKDF2). The server can never
  -- open wrapped_private_key.
  public_key          TEXT NULL,
  wrapped_private_key TEXT NULL,
  kdf_salt            VARCHAR(64) NULL,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_patient (patient_id),
  INDEX idx_users_doctor (doctor_id),
  CONSTRAINT fk_users_patient FOREIGN KEY (patient_id) REFERENCES patients(patient_id) ON DELETE CASCADE,
  CONSTRAINT fk_users_doctor  FOREIGN KEY (doctor_id)  REFERENCES doctors(doctor_id)  ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Exactly one live login per person: a row exists while the person is signed
-- in, and a second sign-in is refused until that row is gone (sign-out, idle
-- expiry or an admin release). The session cookie is only honoured while its
-- id matches this row and the row has been used within the idle window.
CREATE TABLE IF NOT EXISTS user_sessions (
  user_id      INT PRIMARY KEY,
  session_id   VARCHAR(64) NOT NULL UNIQUE,
  signed_in_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- Bumped by activity; an idle login is released so a closed browser cannot
  -- lock its owner out for the full cookie lifetime.
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at   DATETIME NOT NULL,
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- One AES-256 record key per medical record, wrapped for each person allowed
-- to read it: the patient and the treating doctor. Envelopes only.
CREATE TABLE IF NOT EXISTS record_key_envelopes (
  record_id            INT NOT NULL,
  recipient_type       VARCHAR(10) NOT NULL CHECK (recipient_type IN ('patient','doctor')),
  recipient_id         INT NOT NULL,
  ephemeral_public_key TEXT NOT NULL,
  iv                   VARCHAR(64) NOT NULL,
  wrapped_key          TEXT NOT NULL,
  key_salt             VARCHAR(64) NOT NULL,
  created_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (record_id, recipient_type, recipient_id),
  CONSTRAINT fk_envelopes_record FOREIGN KEY (record_id) REFERENCES medical_records(record_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Pharmacy inventory.
CREATE TABLE IF NOT EXISTS medicines (
  medicine_id   INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(160) NOT NULL,
  category      VARCHAR(80) NOT NULL DEFAULT 'General',
  unit          VARCHAR(20) NOT NULL DEFAULT 'tablet',
  unit_price    DECIMAL(10,2) NOT NULL CHECK (unit_price >= 0),
  stock_qty     INT NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  reorder_level INT NOT NULL DEFAULT 10,
  is_active     TINYINT NOT NULL DEFAULT 1,
  UNIQUE KEY ux_medicines_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Every dispense row moves stock and appends to a bill (see the triggers).
CREATE TABLE IF NOT EXISTS medicine_dispense (
  dispense_id  INT AUTO_INCREMENT PRIMARY KEY,
  patient_id   INT NOT NULL,
  record_id    INT NULL,
  medicine_id  INT NOT NULL,
  quantity     INT NOT NULL CHECK (quantity > 0),
  unit_price   DECIMAL(10,2) NOT NULL,
  dispensed_by VARCHAR(60) NOT NULL,
  dispensed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_dispense_patient (patient_id),
  CONSTRAINT fk_dispense_patient  FOREIGN KEY (patient_id)  REFERENCES patients(patient_id),
  CONSTRAINT fk_dispense_record   FOREIGN KEY (record_id)   REFERENCES medical_records(record_id),
  CONSTRAINT fk_dispense_medicine FOREIGN KEY (medicine_id) REFERENCES medicines(medicine_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Itemised lines of a bill (consultation, room, each medicine...).
CREATE TABLE IF NOT EXISTS bill_items (
  bill_item_id INT AUTO_INCREMENT PRIMARY KEY,
  bill_id      INT NOT NULL,
  description  VARCHAR(160) NOT NULL,
  item_type    VARCHAR(20) NOT NULL DEFAULT 'Medicine',
  ref_id       INT NULL,
  quantity     INT NOT NULL DEFAULT 1,
  unit_price   DECIMAL(10,2) NOT NULL DEFAULT 0,
  amount       DECIMAL(10,2) NOT NULL DEFAULT 0,
  INDEX idx_bill_items_bill (bill_id),
  CONSTRAINT fk_bill_items_bill FOREIGN KEY (bill_id) REFERENCES billing(bill_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================================
-- Triggers (MySQL syntax)
-- ============================================================================

DROP TRIGGER IF EXISTS trg_occupy_room_on_admission;
CREATE TRIGGER trg_occupy_room_on_admission
AFTER INSERT ON medical_records
FOR EACH ROW
BEGIN
  IF NEW.room_id IS NOT NULL AND NEW.discharge_date IS NULL THEN
    UPDATE rooms SET is_available = 0 WHERE room_id = NEW.room_id;
  END IF;
END;

-- Freeing the room and raising the consultation + room-charge bill on discharge.
DROP TRIGGER IF EXISTS trg_discharge_and_bill;
CREATE TRIGGER trg_discharge_and_bill
AFTER UPDATE ON medical_records
FOR EACH ROW
BEGIN
  IF NEW.discharge_date IS NOT NULL AND OLD.discharge_date IS NULL THEN
    UPDATE rooms SET is_available = 1 WHERE room_id = NEW.room_id;

    INSERT INTO billing (patient_id, record_id, total_amount, payment_status, bill_type, notes)
    SELECT NEW.patient_id,
           NEW.record_id,
           IFNULL((SELECT consultation_fee FROM doctors WHERE doctor_id = NEW.doctor_id), 0)
             + IFNULL((SELECT daily_charge FROM rooms WHERE room_id = NEW.room_id), 0)
               * GREATEST(1, DATEDIFF(NEW.discharge_date, NEW.visit_date)),
           'Pending',
           'Consultation',
           'Consultation fee + room charges'
    WHERE NOT EXISTS (
      SELECT 1 FROM billing WHERE record_id = NEW.record_id AND bill_type = 'Consultation'
    );
  END IF;
END;

-- Stock guard: dispensing more than is on the shelf aborts the statement.
DROP TRIGGER IF EXISTS trg_dispense_stock;
CREATE TRIGGER trg_dispense_stock
BEFORE INSERT ON medicine_dispense
FOR EACH ROW
BEGIN
  IF IFNULL((SELECT stock_qty FROM medicines WHERE medicine_id = NEW.medicine_id), 0) < NEW.quantity THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'insufficient medicine stock';
  END IF;
END;

-- Dispensing automatically produces (or extends) the patient's pharmacy bill,
-- line by line, and decrements inventory.
DROP TRIGGER IF EXISTS trg_dispense_bill;
CREATE TRIGGER trg_dispense_bill
AFTER INSERT ON medicine_dispense
FOR EACH ROW
BEGIN
  UPDATE medicines
     SET stock_qty = stock_qty - NEW.quantity
   WHERE medicine_id = NEW.medicine_id;

  -- Open one pending pharmacy bill per (patient, visit) if none exists.
  IF NOT EXISTS (
    SELECT 1 FROM billing b
     WHERE b.patient_id = NEW.patient_id
       AND b.bill_type = 'Pharmacy'
       AND b.payment_status = 'Pending'
       AND IFNULL(b.record_id, -1) = IFNULL(NEW.record_id, -1)
  ) THEN
    INSERT INTO billing (patient_id, record_id, total_amount, payment_status, bill_type, notes)
    VALUES (NEW.patient_id, NEW.record_id, 0, 'Pending', 'Pharmacy', 'Pharmacy dispensing');
  END IF;

  SET @pharmacy_bill = (
    SELECT b.bill_id FROM billing b
     WHERE b.patient_id = NEW.patient_id
       AND b.bill_type = 'Pharmacy'
       AND b.payment_status = 'Pending'
       AND IFNULL(b.record_id, -1) = IFNULL(NEW.record_id, -1)
     ORDER BY b.bill_id DESC LIMIT 1
  );

  -- Append this dispense as an itemised line.
  INSERT INTO bill_items (bill_id, description, item_type, ref_id, quantity, unit_price, amount)
  SELECT @pharmacy_bill,
         CONCAT(m.name, ' (', m.unit, ')'),
         'Medicine',
         m.medicine_id,
         NEW.quantity,
         NEW.unit_price,
         NEW.quantity * NEW.unit_price
    FROM medicines m
   WHERE m.medicine_id = NEW.medicine_id;

  -- Recompute the bill total from its lines.
  UPDATE billing
     SET total_amount = (SELECT IFNULL(SUM(amount), 0) FROM bill_items WHERE bill_id = @pharmacy_bill)
   WHERE bill_id = @pharmacy_bill;
END;

-- ============================================================================
-- Views — read models the API queries directly
-- ============================================================================

CREATE OR REPLACE VIEW v_doctor_schedule AS
SELECT a.appointment_id,
       a.appointment_date,
       DATE(a.appointment_date) AS appointment_day,
       a.status,
       a.notes,
       d.doctor_id,
       d.full_name AS doctor_name,
       d.specialization,
       p.patient_id,
       CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
       p.phone
  FROM appointments a
  JOIN doctors  d ON d.doctor_id = a.doctor_id
  JOIN patients p ON p.patient_id = a.patient_id;

CREATE OR REPLACE VIEW v_patient_history AS
SELECT r.record_id,
       r.patient_id,
       CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
       r.doctor_id,
       d.full_name AS doctor_name,
       d.specialization,
       r.visit_date,
       r.discharge_date,
       CASE WHEN IFNULL(r.diagnosis, '')    = '' THEN 0 ELSE 1 END AS has_diagnosis,
       CASE WHEN IFNULL(r.prescription, '') = '' THEN 0 ELSE 1 END AS has_prescription,
       r.room_id,
       rm.room_number
  FROM medical_records r
  JOIN patients p ON p.patient_id = r.patient_id
  JOIN doctors  d ON d.doctor_id = r.doctor_id
  LEFT JOIN rooms rm ON rm.room_id = r.room_id;

CREATE OR REPLACE VIEW v_patient_balance AS
SELECT p.patient_id,
       CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
       IFNULL(SUM(CASE WHEN b.payment_status = 'Pending' THEN b.total_amount END), 0) AS outstanding,
       IFNULL(SUM(CASE WHEN b.payment_status = 'Paid'    THEN b.total_amount END), 0) AS settled,
       COUNT(CASE WHEN b.payment_status = 'Pending' THEN 1 END) AS pending_bills
  FROM patients p
  LEFT JOIN billing b ON b.patient_id = p.patient_id
 GROUP BY p.patient_id;

CREATE OR REPLACE VIEW v_low_stock AS
SELECT medicine_id, name, category, unit, stock_qty, reorder_level, unit_price
  FROM medicines
 WHERE is_active = 1
   AND stock_qty <= reorder_level;

-- ============================================================================
-- Visit requests — a patient asks for a slot, the front desk confirms it.
-- Approving one creates the matching `appointments` row (appointment_id below).
-- ============================================================================

CREATE TABLE IF NOT EXISTS appointment_requests (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE OR REPLACE VIEW v_request_queue AS
SELECT r.request_id, r.patient_id, r.doctor_id, r.preferred_at, r.reason, r.status,
       r.appointment_id, r.decided_by, r.decided_at, r.decision_note, r.created_at,
       CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
       p.phone,
       d.full_name AS doctor_name,
       d.specialization
  FROM appointment_requests r
  JOIN patients p ON p.patient_id = r.patient_id
  LEFT JOIN doctors d ON d.doctor_id = r.doctor_id;
