# Sapthagiri Super Speciality Hospital — demo

A working demo of a hospital workspace, a patient portal and an Android app for
Sapthagiri Super Speciality Hospital, Chikkabanavara. Everything patient-facing
is synthetic: no real record, bill or appointment is in this repository.

- **Web** — React client, served by the same Node server as the API.
- **API** — Hono on Node, MySQL 8 through `mysql2`.
- **Android** — Compose Multiplatform app in `mobile/` (offline, synthetic data).

## Requirements

- Node 20+
- MySQL 8 (local, or reachable over the network)

## Setup

```bash
cp .env.example .env          # then edit DB_* and SESSION_SECRET
npm install
npm run db:schema             # tables, triggers, views (idempotent)
npm run db:seed               # synthetic patients, doctors, records, stock
npm run build                 # builds dist/client
npm run server                # http://127.0.0.1:8787
```

`npm run db:schema` also runs `scripts/migrate.mjs` first, which brings an
existing database up to date (the one-login table, the visit request table, and
the reshapes described below) without touching data, before applying the schema
file itself.

### Upgrading the older template database

A database created from the earlier college-template dump (the `sapthagiri_hospital`
schema with its 9 tables) is upgraded by the same command, `npm run db:schema`:
it creates the tables the dump does not have (logins, sessions, key envelopes,
medicines, dispensing, itemised bill lines, visit requests), replaces the
triggers and views, and `scripts/migrate.mjs` reshapes the tables that already
existed — sealed fields to `TEXT`, a nullable `billing.record_id` with
`bill_type`/`notes`, `appointments.notes` — without deleting a row. Two things
this cannot bring back are listed under *Known limits*: that dump contains no
passwords and no encryption keys.

### A separate local MySQL instance (port 3307)

The demo data can live in its own MySQL instance inside this folder, so it never
touches a database already listening on port 3306. `.env` points at it
(`DB_PORT=3307`, `DB_USER=root`, empty `DB_PASSWORD`), and `DB_NAME` is
`sapthagiri_hospital`. The instance was initialised with
`mysqld --initialize-insecure` into the gitignored `.dbdata/` folder, so its
root password is empty and it is reachable only on `127.0.0.1`.

```bash
# start it (Windows MySQL 8 binaries, paths in git bash)
MYSQL_HOME="/c/Program Files/MySQL/MySQL Server 8.0"
"$MYSQL_HOME/bin/mysqld.exe" --no-defaults \
  --basedir="C:/Program Files/MySQL/MySQL Server 8.0" \
  --datadir="$(cygpath -w "$PWD/.dbdata")" \
  --port=3307 --bind-address=127.0.0.1 --skip-mysqlx

# stop it
"$MYSQL_HOME/bin/mysqladmin.exe" --no-defaults -h127.0.0.1 -P3307 -uroot shutdown

# open it in the client
"$MYSQL_HOME/bin/mysql.exe" --no-defaults -h127.0.0.1 -P3307 -uroot sapthagiri_hospital
```

To go back to the database configured before this instance, restore
`.env.before-3307`. The data directory (and its log in `.dblogs/`) is
checkout-local and gitignored; `.dbbackup/old-undo` holds disposable InnoDB
undo files from the first start.

Open http://127.0.0.1:8787 and use a demo login:

| Role        | Username   | Password    |
| ----------- | ---------- | ----------- |
| Admin       | `admin`    | `Admin@123` |
| Doctor      | `dr.rao`   | `Doctor@123`|
| Pharmacist  | `pharmacy` | `Pharma@123`|
| Front desk  | `frontdesk`| `Desk@123`  |
| Nurse       | `nurse1`   | `Nurse@123` |
| Patient     | `patient1` | `Patient@123`|

The sign-in screen also has one-tap demo chips that fill these in.

## What is enforced

- **One login per person, one device at a time.** `user_sessions` holds at most
  one live row per user. A second sign-in returns 409 with the time the other
  session started; because the password was correct, the sign-in screen offers
  *Sign out that device and continue*, which ends the old session and continues
  here. An administrator can also release it under **Administration → Signed in**.
- **Idle expiry.** A session unused for 15 minutes is released automatically;
  the client pings while someone is working and stops when they walk away.
- **Return to where you were.** If a session ends while someone is on a page,
  signing back in reopens that page.
- **Record access is audited.** Every record read, create and update is written
  to `access_audit_log`; the patient can read their own trail under
  **Profile → Who opened your records**.
- **End-to-end encryption.** Diagnoses and prescriptions are sealed in the
  browser to the patient and their treating doctor; administrators cannot read
  them.
- **Dispensing bills itself.** A dispense moves stock and appends to the
  patient's pharmacy bill in the same transaction (MySQL triggers).

## Patient portal

Home, records, bills, visits and profile. New in this iteration:

- **Visit requests** — the patient asks for a slot; it is *not* booked yet. The
  front desk (or the doctor) confirms or declines under **Appointments → Visit
  requests**, and confirming creates the appointment the patient sees straight
  away.
- **Session panel** — when this device signed in and the idle window, with a
  sign-out for this device.
- **Who opened your records** — the audit trail in plain language.
- **Print** — a bill or a visit summary prints (or saves as PDF) on a clean
  sheet with the hospital header, patient, itemised charges and totals. Use the
  browser's print dialog from the button in the bill or visit modal.

## Running it on a phone (reachable demo)

The default bind is `127.0.0.1`, so only this machine can reach it. To open the
demo from a phone or show it to someone else:

```bash
# 1. Expose the local port through a tunnel (no account needed)
cloudflared tunnel --url http://127.0.0.1:8787
#    or: ngrok http 8787
```

The tunnel prints a public `https://…` URL. Open that on the phone; the portal
installs to the home screen from the browser menu.

Cookies are marked `Secure` when the request arrived over HTTPS, including
behind the tunnel, because the server reads `X-Forwarded-Proto` before falling
back to the request URL. A plain-http local run still signs in normally. If you
publish on a fixed domain instead, put the same reverse-proxy header in front of
`npm run server` and set `HOST` when the proxy runs on another machine:

```
HOST=0.0.0.0
```

Only do that behind a proxy or firewall — the app has no rate limiting of its
own. Bind to `0.0.0.0` on Windows and the firewall will ask for permission.

## Checks

```bash
npm run typecheck     # client + server TypeScript
npm run build         # production client bundle
npm run auth:verify   # 30 single-login / idle-expiry assertions on a throwaway DB
```

`auth:verify` creates its own database (see the script) and needs MySQL running;
it never touches the configured `DB_NAME`.

## Android app

`mobile/` is a Compose Multiplatform app (Android, iOS, desktop targets) whose
patient screens use bundled synthetic data and need no server. The profile
screen shows the campus map and dials/mails/opens directions through the phone's
own apps. Build and install a debug APK:

```bash
cd mobile
./gradlew :composeApp:assembleDebug
adb install composeApp/build/outputs/apk/debug/composeApp-debug.apk
```

### Publishing the Android app

The release build targets SDK 36 (`versionCode 2`, `versionName 1.1.0`) and is
signed with a key you keep locally. The keystore and `keystore.properties` are
gitignored — never commit them, and keep a backup: losing the key means you
cannot update the Play listing with the same key again.

Create the upload key once, from a password manager's generated password:

```bash
cd mobile
mkdir -p keystore
keytool -genkeypair -v \
  -keystore keystore/sapthagiri-release.jks -alias sapthagiri \
  -keyalg RSA -keysize 4096 -validity 10000 \
  -dname "CN=Sapthagiri Hospital, O=Sapthagiri Hospital, L=Bengaluru, ST=Karnataka, C=IN"
```

Put the same password (or separate store/key passwords) and the alias in
`mobile/keystore.properties`:

```
storeFile=keystore/sapthagiri-release.jks
storePassword=<store password>
keyAlias=sapthagiri
keyPassword=<key password>
```

Build the two release artifacts:

```bash
cd mobile
./gradlew :composeApp:bundleRelease    # Play upload: .aab
./gradlew :composeApp:assembleRelease  # sideload: .apk
```

- Upload `composeApp/build/outputs/bundle/release/composeApp-release.aab` to the
  Play Console (first to **Internal testing**, then promote to production).
  Enrol in Play App Signing with this keystore as the upload key.
- Sideload
  `composeApp/build/outputs/apk/release/composeApp-release.apk` on any Android
  7.0+ device (arm64/armv7/x86_64) with
  `adb install composeApp/build/outputs/apk/release/composeApp-release.apk`, or
  copy it to the phone.
- Every later upload needs a higher `versionCode` in
  `composeApp/build.gradle.kts`; the version name is free-form.
- The app is offline and ships only synthetic data, so the Play Data safety form
  needs no data collection or sharing. It needs no `INTERNET` permission.

## Known limits

- Data is synthetic and seeded; there is no real hospital feed yet.
- The map is a keyless OpenStreetMap embed on the web (needs internet) and a
  bundled tile image in the Android app (works offline); it is not live traffic
  or turn-by-turn navigation.
- Payments are recorded, not collected: "pay at the counter" only.
- No SMS, email or push notifications.
- **Passwords cannot come from a database file.** The template dump has no
  `users` table at all, so it holds no hashes: every login is created again
  (`npm run db:seed` for the demo accounts). The app stores a PBKDF2-SHA256
  hash (100,000 iterations) with a per-user salt, which cannot be reversed into
  a password; MySQL's own account password is not in the dump either, so
  `DB_PASSWORD` must be supplied in `.env`.
- **Encryption keys are never in a dump.** A dump can carry sealed
  `diagnosis`/`prescription` bytes but not the AES-256 record keys or the
  `record_key_envelopes` rows that wrap them, so records sealed elsewhere
  cannot be opened by this app. Only records the app sealed itself (and whose
  envelopes it wrote) can be read; the template's `VARBINARY` values cannot be
  decrypted at all.
