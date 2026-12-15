# Shabeeran Mustafa School Bhudal Abad — Management Portal

Private school management portal for ~12,000 students and 67 staff members. Built with Next.js (App Router), TypeScript, Tailwind CSS, Prisma ORM, and Auth.js v5.

---

## 🔒 Privacy & Security

- **Strict Access Control:** Every route except `/login` is private and protected by edge middleware (`middleware.ts`) and server-side layout guards.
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

Photo uploads use the optional S3 settings in the template. WhatsApp defaults to simulated delivery. The Meta provider uses `WHATSAPP_PROVIDER=meta`, `WHATSAPP_PHONE_NUMBER_ID` and `WHATSAPP_ACCESS_TOKEN`.

### 3. Prepare a fresh development database

Use an empty database and a migration user with permission to create schemas. The migration chain retains the original empty tables under `portal_legacy` and creates the 26 current models in the application schema.

```bash
npx prisma validate
npx prisma generate
npx prisma migrate deploy
npx prisma migrate status
npx prisma db seed
```

The [development seed](prisma/seed.ts) creates school settings, classes, sections, subjects and demo accounts. It prints the initial credentials. Sign in as `admin` to explore the portal or `firstlogin.demo` to test the mandatory password change. Rerunning the seed preserves existing account passwords. Use the demo seed only on isolated development databases.

#### Existing databases

Check migration history with `npx prisma migrate status`. Compare the direct database connection with the current models using this read-only command.

```bash
npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code
```

- **Tracked portal database** — Review pending migrations on a copy, then run `npx prisma migrate deploy` and repeat the comparison. Exit code 0 means the schemas match. Code 2 means differences exist and code 1 indicates an error.
- **Portal installed using `db push` or the SQL snapshot** — If the comparison is clean, record the missing migrations in order with the commands below. For the earlier 26-model snapshot, proceed only if the entire diff matches [the fee migration](prisma/migrations/20261215000100_fee_fields/migration.sql). In that case, record just the first two migrations, then run `npx prisma migrate deploy` to apply the fee changes. Restore a backup to an isolated database to test the sequence first.
- **Original eight-table database with records** — The migration stops before changing the legacy tables. This installation needs a separate data conversion for attendance, marks, fees and user relationships. Keep its migration history intact.

Run each `resolve` command only for a migration whose changes are already present and whose history entry is missing.

```bash
npx prisma migrate resolve --applied 20260202073907_init_postgresql
npx prisma migrate resolve --applied 20261215000000_portal_schema
npx prisma migrate resolve --applied 20261215000100_fee_fields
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
