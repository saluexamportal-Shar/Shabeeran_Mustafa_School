# UI polish plan — School Management Portal

**Scope:** visual / UX polish only. No business logic, database, permissions, routes, or data-flow changes.  
**Status:** waiting for approval before Step 1.  
**How we work:** one numbered step at a time. After each step: run the app, fix errors, tick this file, wait for **next**.

---

## Current stack (audit facts)

| Area | Reality |
|---|---|
| Framework | Next.js 16 App Router, React 19, Tailwind CSS 4 |
| UI kit | **No shadcn/ui.** `components.json` is missing. No `components/ui`. `class-variance-authority` + `tailwind-merge` are installed but unused for primitives. |
| Shared UI today | 4 files: `Sidebar`, `Topbar`, `LayoutShell`, `DataTable`. Everything else is page-local Tailwind. |
| Fonts | **Not loaded.** `body` uses `system-ui, -apple-system, 'Inter'…` without `next/font`. No Plus Jakarta Sans, no Noto Nastaliq Urdu. |
| Tokens | Tiny `:root` in `app/globals.css` (background, foreground, card, border, muted, primary, sidebar). **Pages ignore them** and hard-code `slate-*`, `blue-*`, `indigo-*`, hex in toast. |
| Dark mode | CSS vars exist for light only. No `.dark` map. |
| Charts | `recharts` is a dependency; **no page uses it.** Attendance reports are tables. |
| AG Grid | CSS theme hooks exist; tables use TanStack Table or raw `<table>`. |
| Auth chrome | Login (dark gradient card), change-password (narrow centered card). |
| Portal pages | Dashboard, Users, Classes, Subjects, Assignments, Students, Students Import, Families, Family detail, QR/ID, Attendance register, Scanner, Reports, Settings. |
| Sidebar orphans | Links to `/timetable`, `/leave`, `/fees`, `/whatsapp`, `/results`, `/teacher-attendance/*` — pages do not exist. **Do not add routes.** Dim or hide those items visually only if we can do it without permission/route changes; otherwise leave hrefs and style them consistently. |

---

## Inconsistencies found

### 1. Fonts and type

- No `next/font` → possible FOUT / layout shift; Inter is named but not actually loaded.
- Headings are `font-bold` on system UI, not Plus Jakarta Sans semibold.
- Type sizes jump: `text-[9px]`, `text-[10px]`, `text-[11px]`, `text-xs` (12px) used for **body/labels** (ID cards, chips, family sibling badges, import table). Spec: never under 12px for body.
- Labels: mix of `text-xs font-semibold` (students/families) vs `text-sm font-medium` (login/settings/users).
- Numbers (fees, KPIs, roll, PKR) do **not** use `tabular-nums`.
- No Urdu font / `dir="rtl"` / extra line-height for Nastaliq. Mixed EN/UR not supported.
- Scale is ad hoc (`text-2xl` titles, `text-3xl` family fees, `text-lg` login) instead of 12 / 14 / 16 / 20 / 24 / 32.

### 2. Color and tokens

- Two primary families fight: **indigo** (`#4F46E5`) on login, dashboard, classes, settings, users, attendance — vs **blue-600** on students, families, import, QR print buttons.
- Semantic colors are Tailwind ad hoc: `green-600` vs `emerald-600`, `red-600` vs `rose-600`, `purple-100` on user roles.
- Role chips on Users: red/purple/blue/green/amber/sky — not the token set.
- Card radius: `rounded-lg` / `xl` / `2xl` / `3xl` (modals). Spec: **12px cards**, **10px inputs/buttons**, **full chips**.
- Shadows: `shadow-sm`, `shadow-xs`, `shadow-2xs`, `shadow-xl`, `shadow-2xl` mixed.
- Borders: `#e2e8f0` token unused; pages use `border-slate-200`, `border-slate-200/80`, `border-slate-300`.
- Page background: `bg-slate-50` in shell vs `--background: #f8fafc`. No slate-to-white gradient.
- Toast: hard-coded `#1e293b` / `#22c55e` / `#ef4444`.
- Scrollbar thumb `#cbd5e1` hard-coded.
- Contrast: `text-[9px] text-slate-300` on ID card header, `text-slate-400` on `slate-50` may fail AA at small sizes.

### 3. Forms and fields

- **No shared Input / Label / Select / Textarea / FieldError / Button.** Every page pastes a slightly different class string.
- Heights: `py-1.5`, `py-2`, `py-2.5` — not 44px tap targets.
- Focus: `ring-indigo-500` vs `ring-blue-500/20` + `border-blue-500`.
- Radius: `rounded-lg` vs `rounded-xl` on inputs.
- Student / family / assignment / class forms live in **modals** (`max-w-md` or `max-w-2xl`), not full-width page grids. Settings is `max-w-2xl` (narrow). Login/change-password are centered cards (acceptable for auth).
- Labels often `text-xs`; required marker is a raw `*` in the label string, not a consistent component.
- Helper text rare; errors are a banner at the top of the modal, not inline under fields.
- Native `<select>` for class/section/family (not searchable combobox). Family lists can be large.
- Native `type="date"` only; no shared date picker chrome.
- Phone fields are plain text; placeholder `+923…` but no `+92` prefix control or `inputMode="tel"`.
- Photo: file input + tiny preview; spinner is `"..."` overlay. No crop, no drag-and-drop, no progress bar.
- Import drop zone is a **click-to-browse** dashed box; drop is not implemented.
- Validation: mostly HTML `required` + submit. No blur validation, no scroll-to-error.
- Submit: `"Saving..."` / `"Signing in…"` text only — no spinner component.
- Success: mix of toast (classes, subjects, users, settings) vs silent close (students, families) vs inline banner (QR, attendance).
- Sticky unsaved action bar: only attendance register has an in-toolbar Save; settings Save is at the bottom and scrolls away.
- Destructive actions use `window.confirm` / `alert` / `prompt` (students, families, classes, subjects, assignments, users, attendance, QR).

### 4. Cards and KPI

- Dashboard: 3 white StatCards (icon in solid colored square, title + number). No tinted gradient, no trend chip, no sparkline, no skeleton, no count-up, not clickable.
- Dashboard copy still says “Phase 12”.
- Attendance register: 6 compact KPI tiles (better tint usage) but no icon badge, no sparkline/ring on rate, no flip, not links.
- Family detail: 4 fee/children cards — white, no tint, no tabular nums, `font-extrabold`.
- Import success: two mini count cards.
- **No shared `KpiCard`.** Suggested dashboard set (Present Today, Fees Collected, etc.) **cannot be invented** without new queries. Polish existing numbers only; KPI chrome is reusable for attendance/family/dashboard counts we already have.

### 5. Tables and grids

- `DataTable`: search, sort, pagination. Missing: sticky header, zebra, density toggle, column visibility, filter chips, `...` row menu, pinned totals, tabular numbers, mobile stacked cards / sticky first column.
- Double search on Students (toolbar fetch + table filter).
- Users table is a one-off `<table>`, not `DataTable`.
- Attendance register, reports, import preview are one-off tables (`text-xs`, `text-[11px]`).
- Empty table: `"No records found."` — no illustration/CTA.
- Loading: CSS spinners + “Loading … from Neon Postgres” (implementation leak). Settings is `"Loading…"`.
- Pagination buttons are ~24px, under 44px.
- Status chips duplicated per page; users table uses green/red not emerald/rose.
- No fee-balance heat cells (family fee table is a later visual pass on existing cells only).

### 6. Flip cards / ID cards

- QR page shows **front + QR on one face**. No 3D flip, no back (school info / emergency). `text-[9px]`/`[10px]`/`[11px]`.
- No `prefers-reduced-motion`, no keyboard flip, no `backface-visibility`.
- No student profile flip card.
- Print is PDF via `/api/qr/cards` (do not change the API). Screen preview can flip; print stylesheet can share layout classes.

### 7. Layout / global UX

- Sidebar: dark `slate-900`, active = solid indigo (leaf) vs tint (group). **No left accent bar.** Not grouped into labelled sections (Academic / People / Attendance / Admin). No user avatar at bottom (only a role chip). Collapse is transform-off-canvas, not icon-rail.
- Topbar: hamburger + user menu only. **No** global search / Cmd+K, notifications, academic-year badge.
- Page headers: every page invents its own (icon-in-blue-box vs icon-inline vs no icon). No breadcrumbs. Primary button color/radius inconsistent.
- No shared EmptyState, Skeleton, ConfirmDialog, PageHeader, CommandPalette.
- No `not-found` / `error` pages (Next defaults).
- Micro-interactions: `transition` / `transition-colors` mixed; no 150–200ms standard, no button press, no page transition.
- Attendance reports “Class Comparisons” is a card grid, not Recharts.
- No `@media print` stylesheet in `globals.css`.
- Focus: many buttons lack a visible ring; menus are click-only (no Escape on all).
- Mobile: sidebar overlay exists; tables overflow-x only; attendance KPI `grid-cols-2` OK; users header `flex justify-between` can crush on 360px; QR print button is a long string.
- `LayoutShell` default `sidebarOpen: true` covers content on phones until overlay click.
- Images: raw `<img>` for photos (no `next/image` except scanner). Out of scope to change storage URLs; we can use `next/image` only where it does not break remote hosts.

### 8. Accessibility

- Form labels often not `htmlFor`/`id` associated.
- Icon-only buttons rely on `title`, not always `aria-label`.
- Modals: no focus trap, no `role="dialog"`, no Escape-to-close on all.
- Color-only status in several chips (some have icons, some don’t).
- Password toggle has no accessible name.
- Reduced motion ignored.

---

## Guardrails (every step)

1. **No** API, Prisma, auth, permission, or route changes.  
2. **No** new dashboard metrics that need new queries. Reuse numbers already on the page. Trend chips: omit or show “—” if last-month data is not already loaded — do not fetch it.  
3. **No** converting modals into new pages. Restyle existing modals / settings form in place.  
4. **No** one-off colors in pages after tokens exist. Pages use shared components + CSS variables / token classes.  
5. Auth screens stay full-viewport centered (login / change-password); portal forms go full width of the content column.  
6. shadcn-style primitives: CVA + `cn()` under `components/ui`, not a full Radix dump unless a control truly needs it (dialog, combobox). Prefer CSS.  
7. Heavy animation libraries: **do not add** unless a later step cannot do flip/count-up in CSS. Default = CSS.  
8. After each step: compile, smoke-run, tick this file.

---

## Shared inventory we will add (by step)

| Step | New shared pieces |
|---|---|
| 1 | CSS variables (light + dark-ready), `@theme`, utility classes, print + reduced-motion |
| 2 | `next/font` (Inter, Plus Jakarta Sans, Noto Nastaliq Urdu), `.tabular-nums`, `.text-urdu` |
| 3 | `cn()`, Button, Card, Badge/Chip, PageHeader, EmptyState, Skeleton, ConfirmDialog, IconButton, Avatar, Separator, Toast token wiring |
| 4 | Field, Input, Textarea, NativeSelect, Combobox (class/section/family), DateField, PhoneField (`+92`), FileDrop, PhotoField (preview + simple crop), FormSection, StickyFormActions, inline FieldError |
| 5 | `KpiCard` (tint, badge, tabular value, optional trend, optional sparkline/ring, skeleton, count-up CSS, clickable) |
| 6 | DataTable upgrades + StatusChip + mobile stacked/horizontal modes |
| 7 | `FlipCard` (KPI / ID / profile), ID card faces, reduced-motion fade |
| 8 | Page-by-page swap to shared pieces; sidebar/topbar polish; command palette UI |
| 9 | QA at 360 / 768 / 1440, contrast, focus, print, console |

---

## Numbered polish plan

### Step 1 — Design tokens
- Expand `:root` in `app/globals.css`: background, gradient, foreground, secondary, muted, card, border, shadow, radius (card 12 / control 10 / chip full), spacing, primary + hover + tint, success/warning/danger/info/accent + tints, sidebar tokens, ring, focus glow.
- Add `.dark { … }` variable map (unused until a later toggle — dark-ready only).
- Map Tailwind v4 `@theme` so `bg-background`, `text-primary`, `border-border`, `rounded-card` work.
- Body background: subtle slate-to-white gradient using tokens.
- Remove one-off hex from scrollbar/AG Grid hooks; point them at vars.
- **Do not restyle pages yet** except globals that cascade harmlessly.
- **Done when:** tokens compile; existing pages still look roughly the same (old Tailwind palettes still present).

- [x] Step 1 complete

### Step 2 — Fonts (`next/font`, no layout shift)
- Load Inter (body/UI), Plus Jakarta Sans (headings, semibold), Noto Nastaliq Urdu (optional class).
- Apply on `<html>`/`<body>` via CSS variables (`--font-sans`, `--font-heading`, `--font-urdu`).
- Type scale utilities: 12 / 14 / 16 / 20 / 24 / 32; body 14–16, line-height 1.5; headings tighter + `font-heading`.
- `.tabular-nums` default on `.numeric`, table numeric cells, KPI values.
- `.text-urdu`: `dir="rtl"`, larger line-height; mixed EN/UR via `lang` / unicode-range so Latin stays Inter.
- `font-display: swap` via next/font; size-adjust if needed to avoid CLS.
- **Done when:** fonts load from next/font; no system-ui fallback as primary.

- [x] Step 2 complete

### Step 3 — Base components
- Add `lib/cn.ts` (clsx + tailwind-merge) — do not overload `app/lib/utils.ts` (legacy generators).
- Build: Button (primary/secondary/ghost/danger/sizes, 44px default, 10px radius, 150–200ms hover, press scale, focus ring, loading slot), Card, Badge/Chip, PageHeader (title, description, breadcrumbs slot, actions), EmptyState, Skeleton (shimmer), ConfirmDialog (replaces `confirm()` visually; same callbacks), IconButton, Avatar, Tabs chrome.
- Point `Toaster` at tokens.
- Sidebar: grouped labels, left accent bar on active, token colors, bottom avatar + role (from existing `user` prop — no new fetch). Collapsible behavior stays; default closed on small screens via CSS/`matchMedia` **without changing auth**.
- Topbar: slots for search button, academic-year badge (label only if year is already on the client; otherwise a static “Academic year” chip styled, **no new settings fetch in this step**), profile menu focus/Escape.
- **Pages still mostly old classes**; layout chrome uses new components.
- **Done when:** layout compiles; login untouched except token cascade.

- [x] Step 3 complete

### Step 4 — Forms
- Shared field primitives (44px, 10px radius, slate border token, indigo 3px focus glow, hover, disabled, leading icon).
- Labels 14px medium, required marker, helper, rose inline error + icon.
- Combobox for class / section / family: **same values and onChange as current selects** (filterable UI only).
- DateField wraps native date (consistent chrome). PhoneField: visible `+92`, `inputMode="tel"`, numeric keyboard; still submits the same string shape the APIs already expect (normalize visually, do not change server).
- PhotoField: preview, optional client crop before existing `/api/upload`. FileDrop: drag-and-drop + progress UI on existing import/upload.
- FormSection inside Card; StickyFormActions (Save/Cancel, unsaved hint) for settings + large modals.
- Widen student/family modals to full content width on desktop (2-col, 3-col when fields allow); one col on phones. Keep modal, not a new route.
- Settings: drop `max-w-2xl`; full-width two-column; sticky save.
- Login / change-password: shared inputs; keep centered auth layout; 44px fields; spinner on submit.
- Blur + submit error display **without changing validation rules**. Scroll-into-view on first error. Success toast where the page already toasts **or** already closes silently — add toast only as visual feedback of the same save, no new side effects.
- Replace `alert`/`confirm`/`prompt` with ConfirmDialog / token-styled modal **calling the same handlers**.
- **Done when:** no page-local input class strings on touched forms; APIs unchanged.

- [x] Step 4 complete

### Step 5 — KPI cards
- `KpiCard`: tinted gradient from accent token, rounded icon badge, 28–32px tabular number, label, optional trend chip (only if parent passes percent), optional sparkline/progress ring from **already computed** percents (e.g. attendance rate).
- Count-up ~600ms CSS; `prefers-reduced-motion` → instant. Skeleton shimmer. Optional `href` (existing routes only: students, families, attendance).
- Dashboard: restyle the 3 existing stats; Quick Access uses Card; remove “Phase 12” copy (visual copy only). Do **not** add Present/Fees KPIs unless numbers already exist on that page.
- Attendance register: restyle the 6 summary tiles with KpiCard (rate uses progress ring).
- Family detail: restyle 4 summary cards; PKR uses tabular-nums.
- **Done when:** one KpiCard component drives all of the above.

- [x] Step 5 complete

### Step 6 — Tables and grids
- Upgrade `DataTable`: sticky header, zebra, hover, density toggle, column visibility, search, filter-chip slot, pagination (44px), `...` actions slot, right-aligned numeric column helper, tabular-nums.
- Mobile: stacked card rows **or** horizontal scroll + sticky first column (token-driven).
- StatusChip: Present/Absent/Late/On Leave/Paid/Partial/Unpaid/Active/Locked using semantic tints + icon/label (never color alone).
- Pinned totals row variant; read-only table variant (no edit hover).
- Students, families, subjects, assignments → shared table. Users one-off table → DataTable look. Attendance + import tables: visual alignment (chips, density, headers) without changing mark/save logic.
- Empty/loading → EmptyState / Skeleton, no Neon copy, no spinner-as-primary.
- **Done when:** table look is consistent; sorting/paging/search behavior unchanged.

- [x] Step 6 complete

### Step 7 — Flip cards
- `FlipCard`: CSS 3D `rotateY` 500ms, `backface-visibility`, keyboard Enter/Space, `aria-pressed`/`aria-label`, flip hint icon. `prefers-reduced-motion` → fade.
- KPI flip: back shows a **mini breakdown from props already on the page** (e.g. attendance: present/late/absent/leave). If no breakdown, back is a short read-only summary — **no extra fetch**.
- Student ID preview: front photo/name/class/section; back QR + school + emergency (family WhatsApp already on the card payload). Same faces in print CSS (print may show both or front; no shadow, black on white, card page size).
- Optional profile mini-card on family sibling tiles: front summary, back attendance/fees **only if those fields are already on the object**; otherwise skip back content rather than fetch.
- **Done when:** QR grid and attendance KPIs use FlipCard; print CSS exists; motion-safe.

- [x] Step 7 complete

### Step 8 — Page-by-page cleanup
Apply shared pieces; delete leftover one-off colors. Order:

1. Login + change-password  
2. Layout (sidebar groups, topbar Cmd+K palette **client-filter of existing nav links only**, notifications bell as empty-state popover — **no new notification API**)  
3. Dashboard  
4. Students + import  
5. Families + family detail  
6. Classes / subjects / assignments  
7. Users  
8. Attendance register / scanner / reports (Recharts on class comparison **using existing summary arrays**; rounded bars, token colors, tooltip, legend, Card wrapper)  
9. QR / ID  
10. Settings  

Also: empty states with icon + sentence + CTA; error/not-found friendly pages; 150–200ms hovers; print stylesheet for ID/result/challan-like views that exist.

- [x] Step 8 complete

### Step 9 — Final QA
- Run app; no compile or console errors from our UI.  
- Check 360 / 768 / 1440.  
- Contrast AA on text/chips; visible focus; keyboard flip/dialogs.  
- Reduced motion.  
- Print preview of ID cards.  
- Grep for leftover `bg-blue-600`, `text-[9px]`, `text-[10px]`, `text-[11px]`, raw `confirm(`, page-local input strings.  
- Tick all steps.

- [x] Step 9 complete

---

## Explicit non-goals (this polish)

- Building missing modules (fees, timetable, leave, WhatsApp, results, teacher attendance).  
- Fake trend percentages or KPI values.  
- New REST endpoints, Prisma models, or permission checks.  
- Replacing TanStack Table with AG Grid.  
- Adding a dark-mode toggle (tokens only).  
- Full Radix/shadcn install of every primitive.

---

## Approval

Reply **approved** (or note changes) to start **Step 1 — Design tokens**. I will not edit UI code until then.
