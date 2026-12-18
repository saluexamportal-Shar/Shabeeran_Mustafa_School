# Govt. Boys High School Thari Mirwah — Staff Portal

Private staff portal for school records, examinations and attendance. Built with Next.js (App Router), TypeScript, Tailwind CSS, Prisma ORM, and Auth.js v5.

---

## 🔒 Privacy & Security

- **Staff access** is limited to administrators, headmasters, teachers, accountants and attendance markers. Existing parent and student accounts cannot sign in. Staff sessions are rechecked against the current account and any linked staff record.
- **Search Engine Blocking:** `robots.txt` disallows all crawlers, and `<meta name="robots" content="noindex, nofollow" />` is enforced on all pages.
- **No Public Sign-Up:** Administrators create all accounts.
- **First-Login Password Reset:** Accounts flagged with `mustChangePassword` must change their password before opening the portal.
- **Audit & Login Logs:** Login attempts (with IP, User Agent, lockout after 5 consecutive failures) and administrative actions are logged.
- **Strict Role Enforcement:** Authorization checks run on the server in every Route Handler and Server Component.

---

## 🛠️ Tech Stack

- **Framework:** Next.js 16 (App Router) + TypeScript Strict
- **Styling:** Tailwind CSS v4, Lucide React icons
- **ORM:** Prisma ORM
- **Database:** PostgreSQL (Cloud Neon / Supabase or Local PostgreSQL)
- **Authentication:** Auth.js v5 with secure httpOnly cookie sessions and bcrypt password hashing
- **Forms & Validation:** React Hook Form + Zod

---

## 🚀 Getting Started

### 1. Install dependencies

Use Node.js 24 with npm and a PostgreSQL database. The commands below use the Prisma CLI pinned in this repository.

```bash
npm ci
```

### 2. Environment Variables

For a new checkout, copy [`.env.example`](.env.example) to `.env` in the project root. If you already have a local configuration, merge the missing keys. Keep any overrides in `.env.local` consistent with `.env` so Next.js and Prisma use the same database.

- Set `DATABASE_URL` to the application connection string. Use the pooled endpoint on Neon.
- Set `DIRECT_URL` to the direct connection string for the same database, branch and schema. For local PostgreSQL both URLs can be identical.
- Set `AUTH_URL` to the portal origin, normally `http://localhost:3001`. Generate a separate `AUTH_SECRET` for each environment with the command below and paste the output into `.env`.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Photo uploads use the optional S3 settings in the template. Keep the bucket private so access goes through the staff photo endpoint. Local photos use `.private-uploads` and require persistent storage. WhatsApp defaults to simulated delivery. The Meta provider uses `WHATSAPP_PROVIDER=meta`, `WHATSAPP_PHONE_NUMBER_ID` and `WHATSAPP_ACCESS_TOKEN`.

### 3. Prepare a fresh development database

Use an empty database and a migration user with permission to create schemas. The migration chain retains the original empty tables under `portal_legacy`. Set `SEED_ADMIN_PASSWORD` in the environment before seeding a new administrator. Use a unique temporary password of at least eight characters and at most 72 UTF-8 bytes.

```bash
npx prisma validate
npx prisma generate
npx prisma migrate deploy
npx prisma migrate status
npx prisma db seed
```

The [seed](prisma/seed.ts) creates school settings, classes, sections, subjects and the administrator. Additional staff accounts are optional and require their corresponding seed passwords. Remove the temporary credentials from the environment after seeding. Sign in as `admin` and change the password. Rerunning the seed preserves existing passwords.

#### Existing databases

Check migration history with `npx prisma migrate status`. Compare the direct database connection with the current models using this read-only command.

```bash
npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code
```

- **Tracked portal database** — Review pending migrations on a copy, then run `npx prisma migrate deploy` and repeat the comparison. Exit code 0 means the schemas match. Code 2 means differences exist and code 1 indicates an error.
- **Portal installed using `db push` or the SQL snapshot** — Test on an isolated copy first. If the comparison is clean, record the missing migrations in order with the commands below. For an older snapshot, verify the entire diff matches the pending migrations. Record only the migrations already reflected in the snapshot, then run `npx prisma migrate deploy`. A 26-model snapshot predates the General Register and exam attendance tables.
- **Original eight-table database with records** — The migration stops before changing the legacy tables. This installation needs a separate data conversion for attendance, marks, fees and user relationships. Keep its migration history intact.

Run each `resolve` command only for a migration whose changes are already present and whose history entry is missing.

```bash
npx prisma migrate resolve --applied 20260202073907_init_postgresql
npx prisma migrate resolve --applied 20261215000000_portal_schema
npx prisma migrate resolve --applied 20261215000100_fee_fields
npx prisma migrate resolve --applied 20261215000200_general_register
npx prisma migrate resolve --applied 20261218000000_exam_attendance
npx prisma migrate resolve --applied 20261218000100_school_identity
```

### 4. Run Development Server
```bash
npm run dev
```
Open [http://localhost:3001](http://localhost:3001) in your browser.

### 5. Verification Commands
- **Lint:** `npm run lint -- --max-warnings=0`
- **TypeScript Check:** `npx tsc --noEmit`
- **Build:** `npm run build`

## General Register and exam attendance

1. An administrator or headmaster opens **General Register** and chooses **Import Excel**. Preview the workbook, review row issues, then confirm the import. Each GR number identifies one historical record. Repeated imports skip existing entries. Student and family details stay in the register without creating login accounts.
2. Open **Exam attendance** and choose **New timetable**. Choose a class and section from the General Register or Students Registry. Only Classes VI, VII and VIII are eligible. Enter the exam name and assign a teacher or attendance marker as invigilator. Each paper can be reassigned separately after creation.
3. Enter the paper, date, start time and venue. Use **Add paper** for each additional subject, up to 15 papers. Choose **Create timetable** to save the roster and seat numbers. Before the first attendance mark for a paper, an administrator or headmaster can choose **Edit paper** to correct its subject, date, time or venue. Reprint the updated slips after a correction. Seat numbers and QR codes stay the same.
4. Print one A4 admission slip per student. The slip shows the entire timetable in date order. The student brings the same slip to every paper. Its QR code identifies the student within this exam and stays the same on reprints.
5. On the paper date in Pakistan, the assigned invigilator, administrator or headmaster signs in and selects that paper. Check the class and time, then verify the student's identity and seat. Use **Start camera** over HTTPS or localhost, or scan into **Exam slip code** with a USB reader that sends Enter. The scanner needs a connection to the portal. Wait for the saved confirmation showing the student, paper and scan time.
6. If **Attendance unconfirmed** appears, keep the page open, reconnect and choose **Retry scan**. If the original scan reached the server, **Already present** confirms it and preserves its timestamp. **Discard scan** clears only the pending retry. Check the register before proceeding. The page enables paper switching and sheet printing again when the scan is resolved.
7. Choose **Attendance sheet** for that paper to print the latest roster, totals, scan times and signature spaces. Unscanned candidates appear as unmarked. Each paper has separate attendance, independent of the daily classroom roll.
