# School Management Portal — PLAN.md

> **School:** Shabeeran Mustafa School Bhudal Abad  
> **Scale:** ~12,000 students · 67 staff  
> **Last updated:** Phase 0 (Audit + Plan) — awaiting approval

---

## 1. Architecture

```
Browser ──HTTPS──▶ Vercel Edge (middleware auth guard)
                        │
                        ▼
               Next.js App Router (TypeScript strict)
               ├── app/(auth)/login          ← only public route
               ├── app/(portal)/…            ← all protected routes
               │       ├── layout.tsx        ← server-side session check
               │       ├── dashboard/
               │       ├── students/
               │       ├── fees/
               │       └── … (one folder per module)
               ├── app/api/…                 ← Route Handlers (server)
               └── middleware.ts             ← redirect unauthenticated to /login
                        │
                        ▼
                  Prisma ORM  ──▶  PostgreSQL (Neon free tier)
                        │
                        ▼
               External services
               ├── Vercel Blob / Cloudinary  ← student & teacher photos
               ├── WhatsApp Business API     ← fee reminders (dry-run first)
               └── Vercel Cron              ← scheduled jobs
```

### Key design decisions

| Decision | Choice | Reason |
|---|---|---|
| Auth library | **Auth.js v5** (Next-Auth v5, beta but stable) | Replaces NextAuth v4; native App Router support, server-side sessions via `auth()` helper, no JWT leakage |
| Session storage | **httpOnly cookie** (Auth.js default) | No token in JS scope |
| Password hashing | **bcrypt** (already present) | Good enough; argon2 needs native binaries that can fail on Vercel |
| ORM | **Prisma** (already present) | Keep; add missing models |
| Fees grid | **AG Grid Community** | Excel-like UX per spec |
| Tables | **TanStack Table** | All other lists |
| Forms | **react-hook-form + zod** | Shared schemas client ↔ server |
| PDF | **@react-pdf/renderer** (server component, already installed) | Works on Vercel free tier; no Puppeteer |
| Excel | **ExcelJS** | SheetJS XLSX is AGPL-restricted for commercial use |
| Charts | **Recharts** | Already installed |
| UI components | **shadcn/ui** (to be added) | Spec requires it |
| WhatsApp | **Dry-run provider first** | Will swap in real provider after your choice |
| Hosting | **Vercel free tier** | Vercel limits noted below |

### Vercel free-tier limits to watch
- **Function duration:** 10 s (hobby). PDF batch print and import may need chunking or background jobs.
- **Blob storage:** 1 GB included. Photos compressed to ≤ 200 KB each.
- **Cron jobs:** 1 job on hobby tier (we use it for WhatsApp reminders; everything else uses on-demand triggers).

---

## 2. Folder Structure (target state)

```
school-management/
├── app/
│   ├── (auth)/
│   │   └── login/page.tsx
│   ├── (portal)/                         ← server layout checks session
│   │   ├── layout.tsx
│   │   ├── dashboard/page.tsx
│   │   ├── users/…
│   │   ├── classes/…
│   │   ├── students/…
│   │   ├── families/…
│   │   ├── qr/…
│   │   ├── attendance/
│   │   │   ├── scanner/page.tsx          ← mobile QR scanner
│   │   │   └── reports/page.tsx
│   │   ├── teacher-attendance/…
│   │   ├── timetable/…
│   │   ├── leave/…
│   │   ├── fees/…
│   │   ├── whatsapp/…
│   │   ├── results/…
│   │   ├── syllabus/…
│   │   └── settings/…
│   ├── api/
│   │   ├── auth/[...nextauth]/route.ts
│   │   ├── users/…
│   │   ├── classes/…
│   │   ├── students/…
│   │   ├── families/…
│   │   ├── qr/…
│   │   ├── attendance/…
│   │   ├── teacher-attendance/…
│   │   ├── timetable/…
│   │   ├── leave/…
│   │   ├── fees/…
│   │   ├── whatsapp/…
│   │   ├── results/…
│   │   ├── syllabus/…
│   │   └── settings/…
│   ├── globals.css
│   └── layout.tsx                        ← root (providers, fonts)
├── components/
│   ├── ui/                               ← shadcn generated
│   ├── layout/
│   │   ├── Sidebar.tsx
│   │   ├── Topbar.tsx
│   │   └── LayoutShell.tsx
│   ├── shared/
│   │   ├── DataTable.tsx                 ← TanStack Table wrapper
│   │   ├── StatusChip.tsx
│   │   ├── LoadingSkeleton.tsx
│   │   ├── EmptyState.tsx
│   │   ├── ConfirmDialog.tsx
│   │   └── AuditLog.tsx
│   └── modules/                          ← module-specific components
├── lib/
│   ├── auth.ts                           ← Auth.js config
│   ├── db.ts                             ← Prisma client singleton
│   ├── permissions.ts                    ← role-check helpers
│   ├── audit.ts                          ← write audit log entries
│   ├── validations/                      ← zod schemas (shared)
│   ├── pdf/                              ← server-side PDF generators
│   ├── excel/                            ← ExcelJS helpers
│   └── whatsapp/                         ← provider interface + queue
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts                           ← TypeScript seed
├── middleware.ts                          ← edge auth guard
├── public/
│   ├── robots.txt
│   └── …
├── .env.example
├── README.md
└── PLAN.md
```

---

## 3. Comprehensive UI/UX Design System & Modernization Plan

### 3.1 Design Philosophy & Aesthetics
- **Theme:** Clean Academic Enterprise / Modern Slate & Royal Indigo.
- **Color Tokens:**
  - **Primary:** Royal Indigo (`#4f46e5`, `#4338ce`, hover `#3730a3`, soft tint `#eef2ff`)
  - **Backgrounds:** Slate Canvas (`#f8fafc`), Surface Card (`#ffffff`), Subtle Grid (`#f1f5f9`)
  - **Accents:** Emerald (`#10b981`) for Present/Paid, Amber (`#f59e0b`) for Late/Pending, Rose (`#f43f5e`) for Absent/Overdue, Sky (`#0ea5e9`) for Leave/Info
  - **Sidebar:** Midnight Navy (`#090d16` & `#0f172a`) with subtle gradient highlights and active glow borders
- **Typography:** Inter / Geist font hierarchy, sharp tracking, clear data weight distinctions.
- **Card Design:** `rounded-2xl` and `rounded-3xl` corners, delicate borders (`border-slate-200/80`), gentle micro-shadows (`shadow-xs` / `shadow-sm`), zero clutter.

### 3.2 Navigation & Layout Shell
- **Dynamic Topbar:**
  - School Crest & Session Badge (`2026-27`)
  - Real-time Pakistani Calendar Date display
  - Quick Action pills (Take Attendance, Scan QR, Print ID Cards)
  - Notifications Bell icon with unread indicator
  - User Profile menu with role chip, password change, and instant sign-out
- **Adaptive Sidebar:**
  - Categorized menu groups: *Core Academics*, *Attendance & ID*, *Finance & Fees*, *Administration*
  - Glowing active route indicator with rounded pill marker
  - Collapsible sub-navigation with badge chips (e.g. `Live QR`, `New`)
  - Mobile slide-out drawer with backdrop blur overlay

### 3.3 Role-Specific Dashboard Architecture
- **Admin / Headmaster:** Executive overview with KPI cards, 30-day sparkline trends, real-time attendance rate gauge, quick module launchers, and live audit log stream.
- **Teacher:** Section roster summary, today's attendance status, timetable schedule for today, quick camera scanner launcher.
- **Accountant:** Daily collection counter, outstanding fee balances, fee defaulters quick table, voucher receipt generator.
- **Parent:** My Children cards, attendance progress bars, click-to-view marks, downloadable fee vouchers.
- **Student:** My Attendance rate %, today's class schedule, examination results card, downloadable ID card.

### 3.4 Interactive UI Standards
- **Data Tables:** TanStack Table v8 with live search filtering, multi-column sorting, pagination controls, and row action menus.
- **Mobile First QR Scanner:** Camera targeting reticle with pulsating laser animation, audio feedback (Web Audio synthesizer), colored full-card status feedback, and USB barcode wedge keyboard input.
- **Fee Matrix:** AG Grid Community for high-density, Excel-like spreadsheet editing with instant balance calculations.
- **Modals & Dialogs:** Smooth scale-in animations (`zoom-in-95`), backdrop blur (`backdrop-blur-xs`), keyboard Escape close, and accessible focus states.

---

## 4. Database Schema (complete target)

> Existing tables kept; new/modified ones marked ★

### Users & Auth ★
```sql
User          id, username (unique), email?, passwordHash, role (enum),
              mustChangePassword, isLocked, failedLoginCount, lockedUntil,
              staffId?, studentId?, familyId?,
              createdBy, createdAt, updatedAt, deletedAt (soft)

LoginLog      id, userId, ip, userAgent, success, failReason, createdAt

AuditLog ★    id, userId, action (enum), entityType, entityId,
              oldValue (jsonb), newValue (jsonb), ip, createdAt
```

### School Settings ★
```sql
SchoolSettings   id, name, logo, address, phone, email,
                 academicYear, workingDays (string[]), attendanceCutoffTime,
                 monthlyLeaveQuota, yearlyLeaveQuota, vacationMonths (string[]),
                 siblingDiscount2nd (decimal), siblingDiscount3rd (decimal),
                 updatedAt
```

### Academic Structure ★
```sql
Class     id, name (e.g. "6th"), displayOrder, createdAt
Section   id, classId, name (e.g. "A"), classTeacherId?, createdAt

Subject   id, name, code?, createdAt

TeacherAssignment  id, teacherId, classId, sectionId, subjectId,
                   academicYear, createdAt
-- A teacher can be class-teacher of a section (classTeacherId on Section)
-- and also teach multiple subjects across sections (TeacherAssignment)
```

### Staff ★
```sql
Staff (replaces Teacher)
      id, staffCode (unique), name, cnic?, phone, whatsAppNumber?,
      email?, address, qualification, designation,
      joiningDate, status (active|inactive|archived),
      photoUrl, qrToken (unique, random uuid), qrTokenIssuedAt,
      userId?, createdAt, updatedAt, deletedAt

-- TeacherAttendanceRecord links to staffId not teacherId
```

### Families & Students ★
```sql
Family    id, familyCode (unique), parentName, whatsAppNumber,
          cnic?, address, email?,
          createdAt, updatedAt, deletedAt

Student   id, studentCode (unique), name, fatherName,
          bFormOrCnic?, dateOfBirth, classId, sectionId,
          rollNumber, familyId, photoUrl,
          qrToken (unique, random uuid), qrTokenIssuedAt,
          admissionDate, status (active|inactive|archived),
          createdAt, updatedAt, deletedAt
```

### Attendance ★
```sql
StudentAttendance
      id, studentId, date, status (Present|Absent|Late|Leave|Holiday),
      markedBy (staffId), method (qr|manual), isLate, lateMinutes?,
      editedBy?, editApprovedBy?, editApprovedAt?, editReason?,
      createdAt, updatedAt

TeacherAttendance
      id, staffId, date, status (Present|Absent|Late|Leave|Holiday),
      markedBy (staffId), method (qr|manual), scannedById,
      createdAt, updatedAt

AttendanceMarkerAssignment
      id, staffId (the marker), startDate, endDate, assignedBy,
      markerType (student|teacher), createdAt
```

### Timetable
```sql
TimetableSlot
      id, classId, sectionId, subjectId, teacherId (staffId),
      dayOfWeek (1-6), period (1-8), startTime, endTime,
      academicYear, createdAt

-- Conflict check: unique(teacherId, dayOfWeek, period, academicYear)
-- and unique(sectionId, dayOfWeek, period, academicYear)
```

### Leave Management
```sql
LeaveRequest
      id, staffId, type (Casual|Medical|Emergency|Other),
      startDate, endDate, days, reason, status (Pending|Approved|Rejected),
      approvedBy?, approvedAt?, rejectionReason?,
      createdAt, updatedAt

SubstituteAssignment
      id, leaveRequestId, timetableSlotId, substituteStaffId,
      date, notificationSent, createdAt
```

### Fees ★
```sql
FeeStructure
      id, classId, academicYear, monthlyFee, createdAt, updatedAt

StudentFeeRecord  (one row per student per month — the editable grid)
      id, studentId, familyId, classId, academicYear, month (1-12),
      monthlyFee, fine, discount, previousDues,
      paid,                              ← updated via Payment
      -- COMPUTED SERVER-SIDE (not stored):
      -- totalDue = monthlyFee + fine + previousDues - discount
      -- balance  = totalDue - paid
      status (Paid|Partial|Unpaid|Overdue),
      createdAt, updatedAt

Payment
      id, familyId, amount, paymentDate, paymentMode (Cash|Online|Cheque),
      receiptNumber (unique), notes?,
      recordedBy (userId), reversedBy?, reversedAt?, reversalReason?,
      createdAt

PaymentAllocation   (splits a payment across children's StudentFeeRecords)
      id, paymentId, studentFeeRecordId, amount
```

### WhatsApp Queue
```sql
WhatsAppMessage
      id, familyId, templateKey, payload (jsonb), status (Pending|Sent|Failed|Dry),
      provider, sentAt?, errorMessage?, retryCount,
      scheduledAt, createdAt

WhatsAppLog
      id, messageId, event, detail, createdAt
```

### Results
```sql
Exam
      id, name, term (Mid|Final|Annual), academicYear, classId,
      isLocked, lockedBy?, lockedAt?, createdAt

ExamMark
      id, examId, studentId, subjectId, staffId,
      maxMarks, obtainedMarks,
      -- grade and percentage computed server-side
      createdAt, updatedAt
```

### Syllabus
```sql
SyllabusTopic
      id, classId, sectionId, subjectId, staffId,
      academicYear, topicName, status (NotStarted|InProgress|Completed),
      completedAt?, createdAt, updatedAt
```

---

## 4. Role & Permission Matrix

| Action | Admin | Headmaster | Accountant | Teacher | Parent | Student | AttendanceMarker |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Users** – create/edit/reset | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Settings** – edit school | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Classes/Sections/Subjects** – CRUD | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Students** – CRUD | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Students** – read own | — | — | — | own class | own child | own record | ❌ |
| **Excel import** | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Families** – CRUD | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Families** – read own | — | — | — | ❌ | own | ❌ | ❌ |
| **QR / ID cards** – generate/reissue | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Student attendance** – scan (own section) | ❌ | ❌ | ❌ | own section | ❌ | ❌ | if assigned |
| **Student attendance** – edit after submit | ❌ | ✅ (approve) | ❌ | request only | ❌ | ❌ | ❌ |
| **Student attendance** – reports | ✅ | ✅ | ❌ | own classes | own child | own | ❌ |
| **Teacher attendance** – scan | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | if assigned |
| **Teacher attendance** – reports | ✅ | ✅ | ❌ | own record | ❌ | ❌ | ❌ |
| **Timetable** – CRUD | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Timetable** – read | ✅ | ✅ | ❌ | own | ❌ | own class | ❌ |
| **Leave** – apply | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| **Leave** – approve/reject | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Fees** – edit grid, record payment | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Fees** – read all | ✅ | ✅ | ✅ | ❌* | ❌ | ❌ | ❌ |
| **Fees** – read own family | — | — | — | ❌ | own | own | ❌ |
| **WhatsApp** – send/schedule | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Results** – enter marks | ❌ | ❌ | ❌ | own class | ❌ | ❌ | ❌ |
| **Results** – lock | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Results** – read all | ✅ | ✅ | ❌ | own classes | own child | own | ❌ |
| **Syllabus** – update topics | ❌ | ❌ | ❌ | own subjects | ❌ | ❌ | ❌ |
| **Syllabus** – read | ✅ | ✅ | ❌ | own | ❌ | ❌ | ❌ |
| **Audit log** – read | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |

> *Teacher fee visibility: **default NO** (per spec). This assumption is recorded here and can be changed in settings.

---

## 5. Existing Code — Audit Findings

> The project already has a working skeleton. The table below lists every gap that must be fixed **before** building new features.

### 🔴 Critical Security Gaps

| # | File(s) | Issue |
|---|---|---|
| S1 | `app/api/fees/route.ts`, `app/api/students/route.ts`, `app/api/attendance/route.ts`, `app/api/marks/route.ts`, `app/api/teachers/**` | **No session check.** Any unauthenticated HTTP request can read or write all data. |
| S2 | `app/search/page.tsx` + `app/api/search/route.ts` | **Public student data leak.** Roll number + DOB reveals marks, fees, sibling names, family code. Spec says "no public pages". Must be removed or locked behind login. |
| S3 | `app/api/fees/route.ts` (POST) | No auth + accepts browser-computed totals. Must compute all monetary values server-side. |
| S4 | `app/api/students/route.ts` (DELETE) | No auth check — any caller can soft-delete a student. |
| S5 | `app/admin/layout.tsx` | **Client-side auth only** (`useSession` redirect). Bots or `curl` bypass it entirely. Must add `middleware.ts` edge guard + server-side check in layout. |
| S6 | `app/lib/auth.ts` | No rate-limiting, no failed-login tracking, no account lock, no login log. |
| S7 | `app/page.tsx` | Login page has a **"Public Student Search →"** link — violates privacy requirement. |

### 🟠 Functional Bugs

| # | File(s) | Issue |
|---|---|---|
| B1 | `prisma/schema.prisma` | `Role` enum has only `admin`, `parent`, `student`. Missing `headmaster`, `accountant`, `teacher`, `attendanceMarker`. |
| B2 | `prisma/schema.prisma` | No `mustChangePassword`, `isLocked`, `failedLoginCount`, `lockedUntil` fields on `User`. |
| B3 | `prisma/schema.prisma` | `Teacher` model is disconnected from `User` — teachers cannot log in. No `staffId` on User. |
| B4 | `app/api/attendance/route.ts` | Class/section filter done **in JS after full table scan** — will collapse at 12,000 students. Must be a DB `WHERE` clause. |
| B5 | `app/api/fees/route.ts` (POST) | `generateReceiptNumber` fetches **all** existing receipt numbers from DB to pick the next one — O(n) scan, catastrophic at scale. |
| B6 | `app/api/students/import/route.ts` | Import skips duplicate detection and has no preview/confirmation step. |
| B7 | `app/api/auth/forgot-password/route.ts` | Password reset via email requires a public `SMTP_*` mailer — not reliable, and school has no email domain. This flow must be replaced with admin-only password reset. |
| B8 | `app/api/fees/invoice/route.ts` | Invoice PDF is generated client-side with jsPDF (confirmed by `jspdf` in `package.json`) — can be tampered. Must be server-side only. |
| B9 | All route handlers | `any` types used throughout — TypeScript strict violations. |

### 🟡 Missing Pieces (vs. spec)

| # | Missing |
|---|---|
| M1 | `middleware.ts` — no edge auth guard exists at all |
| M2 | `robots.txt` with `Disallow: /` |
| M3 | `noindex` meta tag in root layout |
| M4 | Audit log table and write helper |
| M5 | shadcn/ui not installed |
| M6 | react-hook-form not installed |
| M7 | ExcelJS not installed (jsPDF used instead, wrong choice) |
| M8 | TanStack Table not installed |
| M9 | AG Grid Community not installed |
| M10 | Seed script is `.js` with plain-text passwords — must hash and cover all roles |
| M11 | `next.config.js` and `next.config.ts` both exist — conflict |

---

## 6. Numbered Phase List

### Phase 0 — Audit + Plan ← **YOU ARE HERE**
**Done when:** PLAN.md written, waiting for approval.

---

### Phase 1 — Fix critical issues + Foundation rebuild
**Goal:** A working, secure skeleton on which every later phase can build.

**Tasks:**
1. Remove `next.config.ts` duplicate; keep and clean `next.config.js`
2. Install missing packages: `shadcn/ui`, `react-hook-form`, `@tanstack/react-table`, `ag-grid-community`, `ag-grid-react`, `exceljs`, `@auth/nextjs` (Auth.js v5), `zod` (already present)
3. Write `middleware.ts` (edge): redirect `/` (except `/login`) to `/login` if no session
4. Add `robots.txt` (`Disallow: /`) and `noindex` meta to root layout
5. Remove the public `app/search/` page and `app/api/search/` route  
6. Remove the `forgotPassword` / `resetPassword` flow (email-based — replace with admin reset)
7. Update Prisma schema:
   - Expand `Role` enum to 7 values
   - Add `mustChangePassword`, `isLocked`, `failedLoginCount`, `lockedUntil` to `User`
   - Add `staffId` to `User`; link to new `Staff` model (rename `Teacher` → `Staff`)
   - Add `AuditLog`, `LoginLog` tables
   - Add `SchoolSettings` table
8. Run migration; update Prisma client
9. Replace `app/api/auth/[...nextauth]` with Auth.js v5 config (`lib/auth.ts`) — server-side session, httpOnly cookie
10. Implement login rate-limiting + account lock + `LoginLog` writes
11. Force password change on first login (middleware intercepts if `mustChangePassword=true`)
12. Add server-side auth guard to every existing route handler and layout (use `auth()` helper)
13. Rewrite `app/lib/permissions.ts` with role-check functions used by all route handlers
14. Write `lib/audit.ts` helper
15. Build new layout shell: collapsible left sidebar + top bar, Inter/Geist font, Tailwind design tokens (soft white, slate gradients)
16. Role-aware dashboard stubs (one component per role, data TBD in later phases)
17. **School Settings** page (name, logo, academic year, working days, attendance cutoff time, leave quotas, sibling discounts)
18. **User management** (admin only): create user, assign role, reset password, lock/unlock, list with filters
19. Update `prisma/seed.ts`: hash passwords, create one user per role, create sample school settings
20. Write `README.md` with full local setup steps

**Files created/modified:** `middleware.ts`, `app/(auth)/login/page.tsx`, `app/(portal)/layout.tsx`, `app/(portal)/dashboard/`, `app/(portal)/users/`, `app/(portal)/settings/`, `lib/auth.ts`, `lib/permissions.ts`, `lib/audit.ts`, `prisma/schema.prisma`, `prisma/seed.ts`, `public/robots.txt`, `next.config.js`, all existing API routes (add auth guard)

**Done when:**
- [x] `npx tsc --noEmit` exits 0
- [x] `npm run lint` exits 0
- [x] App runs on `npm run dev` / `npm start`
- [x] `/login` is the only reachable page without a session; all other routes redirect to `/login`
- [x] Curl test: `GET /api/students` without cookie returns 401 / redirect
- [x] Admin can log in, sees dashboard stub
- [x] Admin can create a teacher user; teacher can log in; is forced to change password
- [x] Wrong password 5× locks the account; login log rows created
- [x] `robots.txt` returns `Disallow: /`; page source contains `noindex`
- [x] Seed script runs cleanly

---

### Phase 2 — Academic Structure (Classes, Sections, Subjects, Teacher Assignments)
**Goal:** Admin/Headmaster can define the full class/section/subject tree and assign teachers.

**Tasks:**
1. Classes CRUD (6th–10th or configurable)
2. Sections CRUD per class; assign class teacher per section
3. Subjects CRUD
4. Teacher assignment: assign a staff member to teach a subject in a class/section
5. Sidebar nav updated; all lists use TanStack Table with sort/filter/pagination

**Done when:**
- [x] Admin can add Class "6th", Section "A", assign class teacher
- [x] Admin can add Subject "Mathematics" and assign it to 6th-A with a specific teacher
- [x] Duplicate assignment blocked server-side
- [x] All permission checks: teacher cannot edit class structure
- [x] TanStack Table with sort, filter, pagination integrated for lists
- [x] `npx tsc --noEmit` exits 0
- [x] `npm run lint` exits 0
- [x] App compiles and runs cleanly on port 3001

---

### Phase 3 — Students, Families, Excel Import/Export
**Goal:** Full student and family registry with Excel import wizard.

**Tasks:**
1. Families CRUD — parent name, WhatsApp, CNIC, address
2. Students CRUD — all fields per spec (name, fatherName, B-form, DOB, class, section, roll, photo, address, parent contacts)
3. Photo upload (Vercel Blob or local `/public/uploads` for dev)
4. Family page showing all children + combined fee summary (read-only at this phase)
5. Excel import wizard: upload → column mapping → preview with row-level errors → confirm → summary; downloadable template
6. Export: Excel, CSV, PDF for student list and family list
7. Soft-delete (archive) for students and families
8. Sibling grouping on student list

**Done when:**
- [x] Student created, photo uploaded, appears in list
- [x] Family page shows siblings
- [x] Excel import of 50 rows: duplicates highlighted, bad rows skipped, summary shown
- [x] Export to Excel works
- [x] Teacher can only see students in own class/section (server enforced)
- [x] Parent can only see own children (server enforced)

---

### Phase 4 — QR Tokens and ID Card Printing
**Goal:** Every student and staff member gets a unique QR token; batch ID cards print as PDF.

**Tasks:**
1. Generate `qrToken` (UUIDv4) for every student and staff on creation
2. "Reissue card" endpoint: invalidate old token, generate new UUID, audit-log
3. ID card layout component (photo, name, class/section or designation, QR code image)
4. Batch PDF export per class/section or all teachers (server-side, react-pdf)
5. QR code generation library: `qrcode` (server-side, no browser API)

**Done when:**
- [x] Every student and staff has a non-null `qrToken`
- [x] QR PNG included in ID card PDF
- [x] Reissue invalidates old token (attendance scan with old token returns 404)
- [x] Batch PDF for "6th-A" downloads and shows all students

---

### Phase 5 — Student QR Attendance + Reports
**Goal:** Class teacher scans student cards on a phone; reports generated.

**Tasks:**
1. Scanner page (mobile-optimised): uses `@zxing/browser` or `html5-qrcode` for camera QR read
2. On scan: validate token → check teacher is assigned to section → mark present → show green flash with student photo + name
3. Duplicate scan: ignore silently
4. Late flag: compare scan time to `attendanceCutoffTime` in settings
5. Manual mark list (fallback): teacher sees all students in section, checks/unchecks; marked as `method=manual`
6. "Finish" button: remaining unscanned students become Absent; teacher confirms list first
7. Edit after submit: teacher submits edit request → headmaster approves → audit-logged
8. Reports: monthly % per student, early-warning list (<75%), habitual absentee list, class-wise summary
9. Index: `(studentId, date)` unique, `(classId, sectionId, date)` composite

> **Offline/queue question:** Per the spec I must ask before building offline sync. I will note this as a question in the phase notes and proceed with online-only for now.

**Done when:**
- [x] Phone camera scans a QR → student marked present within 2 seconds
- [x] Wrong section card shows warning, not marked
- [x] Late flag set correctly after cutoff
- [x] Duplicate scan has no effect
- [x] Finish button marks remaining absent
- [x] Monthly report shows correct %
- [x] Teacher cannot see another section's attendance

---

### Phase 6 — Teacher Attendance + Attendance Marker
**Goal:** Teachers scan in; headmaster manages markers.

**Tasks:**
1. Attendance Marker assignment: headmaster assigns any staff member for a date range + type (student|teacher)
2. Marker's scanner: only accepts the correct card type; records `scannedById`
3. Headmaster manual list for teachers
4. Reports: late and absent, leave integration (approved leave → auto "On Leave")
5. TeacherAttendance links to Staff not the old Teacher model

**Done when:**
- [x] Headmaster assigns marker; marker's scanner page only accepts teacher cards
- [x] Staff member on approved leave shows "On Leave" automatically
- [x] Headmaster can see daily teacher attendance list

---

### Phase 7 — Timetable
**Goal:** Weekly timetable per class/section; conflict detection; personal teacher view; printable PDF.

**Tasks:**
1. Period/time configuration per school day (in Settings)
2. Timetable grid editor (drag or form-based, per period × day)
3. Conflict check server-side: teacher already assigned to another class at that period → 409
4. Teacher personal timetable view
5. Printable PDF per class/section

**Done when:**
- [x] Adding a teacher to two sections at the same period returns an error
- [x] Teacher sees only their own timetable
- [x] PDF prints correctly

---

### Phase 8 — Leave Management + Substitutes
**Goal:** Teachers apply; headmaster approves; quota enforced; substitute assigned automatically.

**Tasks:**
1. Leave types: Casual, Medical, Emergency, Other
2. Apply form: type, dates, reason; calculates working days (excluding Sundays and vacation months)
3. Quota check: 2/month, 20/year (configurable); flag exceeded
4. Headmaster approval/rejection with reason
5. On approval: find substitute for each impacted timetable slot; queue WhatsApp alert to substitute
6. Leave balance card on teacher dashboard
7. Monthly/yearly leave reports; leave calendar

**Done when:**
- [x] Teacher applies for 3 days leave; quota decremented
- [x] Exceeding quota shows warning (but headmaster can still approve)
- [x] Approved leave auto-populates teacher attendance with "On Leave"
- [x] Substitute suggested from timetable; WhatsApp queue entry created (dry-run)

---

### Phase 9 — Fees Grid, Payments, Permissions
**Goal:** Full Excel-like fees module with correct permissions.

**Tasks:**
1. `FeeStructure` per class/year
2. `StudentFeeRecord` generation: bulk create rows at month start via cron or admin action
3. AG Grid with: keyboard nav, copy-paste, family grouping, pinned totals, colorful status chips, shaded balance cells
4. All computations server-side: `totalDue`, `balance`, `status`
5. "Receive Payment" side panel: amount, mode, notes → splits across children → prints receipt
6. Corrections as reversal entries (never overwrite)
7. Sibling discount applied automatically
8. Summary cards: Collected, Pending, Defaulters; monthly Recharts bar chart
9. Challan PDF per family
10. Permission wall: Teacher/Student/Parent get read-only; server rejects writes; Parent/Student see only their own data
11. Audit log for every fee edit

**Done when:**
- [x] Accountant edits fee cell; balance updates immediately in grid
- [x] Server rejects POST /api/fees from a Teacher session (403)
- [x] Parent sees only own family fees (server-side filter)
- [x] Receipt PDF downloads correctly
- [x] Reversal entry created instead of overwrite

---

### Phase 10 — WhatsApp Queue and Reminders
**Goal:** Fee reminders sent to families (one message per family, not per child); dry-run default.

**Tasks:**
1. Provider interface (`WhatsAppProvider`) with `DryRunProvider` and stubs for `OfficialCloudApiProvider`
2. `WhatsAppMessage` queue table + `WhatsAppLog`
3. Message templates (Urdu + English options)
4. Send log UI: status, retries, errors
5. "Send individually" button per family; "Send batch" for all with balance > 0
6. Dry-run mode toggle (default ON)
7. Vercel Cron (`api/cron/whatsapp`) for scheduled sends
8. Rate limiting: max N messages/minute (configurable)

> **Decision needed from you:** Official WhatsApp Business Cloud API (requires Meta business verification, free 1,000 conversations/month) vs. an unofficial library (simpler setup, risk of ban, ToS violation). I will present both options with risks when we reach this phase.

**Done when:**
- [x] Dry run: message logged, not actually sent
- [x] Family with 2 children gets one combined message
- [x] Cron endpoint reachable; scheduled send queues messages
- [x] Rate limiter blocks burst above threshold

---

### Phase 11 — Results and PDF Printing
**Goal:** Exam marks entry, server-computed results, printable result cards and class gazette.

**Tasks:**
1. Exam setup (name, term, class, subjects, max marks)
2. Teacher marks entry (per class/section/subject); only own assignments visible
3. Headmaster locks exam; no edits after lock
4. Server computes: total, %, grade, position in class
5. Result card PDF per student (react-pdf, server-side)
6. Class gazette PDF (all students, ranked)
7. Batch print per class

**Done when:**
- [x] Teacher enters marks; cannot edit after headmaster locks
- [x] Position calculated correctly server-side
- [x] PDF generated freshly from DB on every download (no cached stale data)
- [x] Teacher cannot see marks for classes not assigned to them

---

### Phase 12 — Syllabus Coverage + Dashboards
**Goal:** Per-teacher coverage tracking; role-specific dashboards fully populated.

**Tasks:**
1. Topics list per teacher/subject/class (admin sets up, teacher marks progress)
2. Coverage % bar visible to headmaster
3. Headmaster dashboard: attendance today, teachers on leave, fee collection %, absentees, syllabus progress
4. Teacher dashboard: my classes, my timetable today, my leave balance
5. Accountant dashboard: fee summary cards + monthly chart
6. Parent/Student dashboard: attendance %, latest result, fees due (read-only)
7. Empty states and loading skeletons throughout

**Done when:**
- [ ] Teacher marks chapter "In Progress"; headmaster sees 30% coverage
- [ ] All dashboard cards show real data (no placeholder numbers)
- [ ] Each role sees only their dashboard content

---

### Phase 13 — Security Review, Performance, Backups, Final README
**Goal:** Production-ready; handles 12,000 students without slowdown.

**Tasks:**
1. Add all missing DB indexes (list below)
2. Pagination on every list (cursor-based for large sets)
3. Query audit: verify no N+1 patterns; add `select` projection everywhere
4. Rate-limiting middleware for all API routes (Upstash Redis or in-memory with `lru-cache`)
5. Review every route handler: auth check ✓, zod validation ✓, parameterized query ✓
6. Test each role trying to access forbidden data
7. Scheduled export backup: Vercel Cron → export attendance + fees → store in Vercel Blob
8. `noindex` and `robots.txt` verified
9. Full `README.md` with: prerequisites, `.env.example`, setup steps, seed instructions, deployment guide
10. Final TypeScript strict pass: zero `any`, zero `@ts-ignore`

**Indexes to add:**
```sql
StudentAttendance(date, classId, sectionId)
StudentAttendance(studentId, date)
StudentFeeRecord(familyId, academicYear, month)
StudentFeeRecord(status, academicYear)
Staff(status)
ExamMark(examId, studentId)
AuditLog(entityType, entityId, createdAt)
LoginLog(userId, createdAt)
```

**Done when:**
- [ ] List of 1,000 students renders with < 200 ms DB query time
- [ ] All TypeScript errors = 0
- [ ] Every role access test passes / fails correctly
- [ ] `README.md` allows a new developer to set up in under 20 minutes

---

## 7. Assumptions (recorded here, no questions asked)

| # | Assumption |
|---|---|
| A1 | Teachers do **not** see fee data by default (spec says "ask me" — defaulting to NO). |
| A2 | Offline QR scan queue is **not** built in Phase 5 (spec says "ask me before building"). Will ask when Phase 5 starts. |
| A3 | WhatsApp provider choice deferred to Phase 10. Dry-run provider built first. |
| A4 | Roll numbers are unique within a class+section, not globally. |
| A5 | "Working days" means Monday–Saturday; Sunday is always off. Configurable. |
| A6 | Academic year runs April–March (common in Pakistan). Configurable in Settings. |
| A7 | The existing Neon/Supabase connection string in `.env` is the target database. Schema will be migrated, not replaced. |
| A8 | Photos stored in Vercel Blob (free 1 GB). If limit hit, we will add a Cloudinary option. |
| A9 | Auth.js v5 replaces NextAuth v4 (already in package.json as `^4.24.13`). Breaking change handled in Phase 1. |
| A10 | Forgot-password email flow removed entirely; only Admin can reset passwords. |

---

## 8. Checklist — Phase Completion Status

| Phase | Status |
|---|---|
| 0 — Audit + Plan | ✅ Done |
| 1 — Fix + Foundation | ✅ Done |
| 2 — Academic Structure | ✅ Done |
| 3 — Students + Families + Import | ✅ Done |
| 4 — QR + ID Cards | ✅ Done |
| 5 — Student Attendance | ✅ Done |
| 6 — Teacher Attendance | ✅ Done |
| 7 — Timetable | ✅ Done |
| 8 — Leave Management | ✅ Done |
| 9 — Fees Grid | ✅ Done |
| 10 — WhatsApp Reminders | ✅ Done |
| 11 — Results + Printing | ✅ Done |
| 12 — Syllabus + Dashboards | ⬜ In Progress |
| 13 — Security + Performance + Final | ⬜ Not started |

