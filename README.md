# Shabeeran Mustafa School Bhudal Abad — Management Portal

Private school management portal for ~12,000 students and 67 staff members. Built with Next.js (App Router), TypeScript, Tailwind CSS, Prisma ORM, and Auth.js v5.

---

## 🔒 Privacy & Security

- **Strict Access Control:** Every route except `/login` is private and protected by edge middleware (`middleware.ts`) and server-side layout guards.
- **Search Engine Blocking:** `robots.txt` disallows all crawlers, and `<meta name="robots" content="noindex, nofollow" />` is enforced on all pages.
- **No Public Sign-Up:** Administrators create all accounts.
- **First-Login Password Reset:** Users must change their temporary password on first login.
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

### 1. Prerequisites
- **Node.js** v18+ (tested on Node v20/24)
- **PostgreSQL** database (Local instance or free cloud database on [Neon.tech](https://neon.tech) / [Supabase.com](https://supabase.com))

### 2. Environment Variables
Create or update `.env` in the root directory:

```env
# Database Connection (Neon, Supabase, or Local PostgreSQL)
DATABASE_URL="postgresql://username:password@ep-your-db.neon.tech/school_management?sslmode=require"

# Auth.js v5 Secret & URL
AUTH_SECRET="your-32-character-random-secret"
AUTH_URL="http://localhost:3001"
NEXTAUTH_URL="http://localhost:3001"

# Default Admin Credentials
ADMIN_USERNAME="admin"
ADMIN_EMAIL="gbhstharimirwah@gmail.com"
```

### 3. Database Migration & Seed
Run Prisma migrations and seed the initial users and school settings:

```bash
# Push schema or run migrations
npx prisma db push
# or: npx prisma migrate dev

# Seed database with roles, classes, sections, and default settings
npx prisma db seed
```

#### Default Seed Accounts (change upon first login):
| Role | Username | Temporary Password |
|---|---|---|
| **Admin** | `admin` | `Admin@1234` |
| **Headmaster** | `headmaster` | `Head@1234` |
| **Accountant** | `accountant` | `Acct@1234` |
| **Teacher** | `teacher.demo` | `Teacher@1234` |
| **Parent** | `parent.demo` | `Parent@1234` |
| **Student** | `student.demo` | `Student@1234` |
| **Attendance Marker** | `marker.demo` | `Marker@1234` |

### 4. Run Development Server
```bash
npm run dev
```
Open [http://localhost:3001](http://localhost:3001) in your browser.

### 5. Verification Commands
- **Lint:** `npm run lint`
- **TypeScript Check:** `npx tsc --noEmit`
- **Build:** `npm run build`
