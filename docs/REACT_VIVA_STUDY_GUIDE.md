# SOTER INCIDENT MANAGER — REACT & CODEBASE VIVA PREPARATION GUIDE

A complete technical reference covering **React fundamentals** and a **full walkthrough of the Soter Incident Manager codebase** (`frontend-react/` + `backend/`), designed for vivas, project defenses, and technical interviews.

---

## Table of Contents

1. [Project Overview & Tech Stack](#1-project-overview--tech-stack)
2. [React Basics & Core Concepts (Used in This Project)](#2-react-basics--core-concepts-used-in-this-project)
3. [React Router v7 & SPA Navigation](#3-react-router-v7--spa-navigation)
4. [Vite, Tailwind CSS v4 & Environment Variables](#4-vite-tailwind-css-v4--environment-variables)
5. [Full-Stack Architecture & Request Flow](#5-full-stack-architecture--request-flow)
6. [File-by-File Codebase Breakdown (`frontend-react/`)](#6-file-by-file-codebase-breakdown-frontend-react)
7. [Backend Integration Summary (`backend/`)](#7-backend-integration-summary-backend)
8. [Deep Dive: Health-Check Engine, SLA Escalation & Rate-Limit Fix](#8-deep-dive-health-check-engine-sla-escalation--rate-limit-fix)
9. [Testing Strategy (Vitest + Jest)](#9-testing-strategy-vitest--jest)
10. [Top 30 Viva Questions & Model Answers](#10-top-30-viva-questions--winning-answers)

---

## 1. Project Overview & Tech Stack

**Soter Incident Manager** is a multi-tenant B2B on-call incident management, SLA escalation, and microservice health-monitoring platform.

| Layer | Technology / Package | Purpose |
| :--- | :--- | :--- |
| **Frontend UI** | `react` (`^18.3.1`), `react-dom` (`^18.3.1`) | Component-based SPA UI |
| **Routing** | `react-router-dom` (`^7.1.1`) | Client-side routing, guards, redirects |
| **Build Tool** | `vite` (`^7.x`), `@vitejs/plugin-react` (`^4.3.4`) | Fast ESM dev server & production bundler |
| **Styling** | `tailwindcss` (`^4.0.0`), `@tailwindcss/vite` (`^4.0.0`) | Utility-first styling |
| **Icons** | `lucide-react` (`^0.469.0`) | Lightweight SVG icon components |
| **Frontend Tests** | `vitest`, `@testing-library/react`, `jsdom` | Component & timer regression testing |
| **Backend API** | Node.js, `express` (`^4.19.2`), `mongoose` (`^8.5.1`) | REST API, MongoDB Atlas ODM |
| **Auth & Security** | `jsonwebtoken`, `bcryptjs`, `cors`, `express-rate-limit` | JWT auth, password hashing, SSRF proxy |

### Why Migrate from Vanilla HTML/CSS/JS (`frontend/`) to React (`frontend-react/`)?
1. **Single-Page Application (SPA) vs Multi-Page Reloads:** In `frontend/`, navigating between `dashboard.html`, `services.html`, and `teams.html` reloaded the whole browser page, restarted JavaScript state, and duplicated sidebar HTML across every file. In `frontend-react/`, React Router swaps views instantaneously without full page reloads, and `AppShell` renders the sidebar once.
2. **Declarative UI vs Imperative DOM Manipulation:** Vanilla JS built HTML strings (`container.innerHTML = '<div>' + ... + '</div>'`) and manually queried DOM nodes (`document.getElementById(...)`). React binds UI directly to state (`incidents`, `services`, `teams`), re-rendering only what changed.
3. **Reusable Components & Hooks:** Modals (`Modal.jsx`), service cards (`ServiceCatalogSection.jsx`), team rosters (`TeamRosterCards.jsx`), auth state (`AuthContext`), and notifications (`ToastContext`) are shared cleanly without duplicated code.

---

## 2. React Basics & Core Concepts (Used in This Project)

### 2.1 JSX (JavaScript XML)
- JSX lets you write HTML-like syntax inside JavaScript (`<AppShell bannerLabel="Admin Panel">`).
- Vite/Babel compiles JSX into `React.createElement(...)` calls.
- Key JSX rules visible in our codebase:
  - Use `className` instead of HTML `class` and `htmlFor` instead of `for`.
  - Expressions go inside `{ ... }` (e.g., `{stats.openCount}`).
  - Return a single root element or Fragment (`<>...</>`).

### 2.2 Components & Props
- **Functional Components:** Every page and UI widget in `frontend-react/src/` is a JavaScript function returning JSX.
- **Props (Inputs):** Read-only data passed from parent to child:
  - Example: `<Modal open={Boolean(editingService)} onClose={() => setEditingService(null)} maxWidth="max-w-[580px]">` in `ServiceCatalogSection.jsx`.
  - `children` prop wraps nested JSX inside layout components (`PublicLayout`, `AppShell`, `Modal`).

### 2.3 Virtual DOM, Reconciliation & `key` Prop
- React maintains an in-memory **Virtual DOM** tree. When state changes, React diffs the new tree against the previous one (**Reconciliation**) and applies minimal real DOM updates.
- **`key` prop:** Required when rendering arrays with `.map()`, e.g., `visibleIncidents.map((inc) => <div key={inc.id}>...</div>)`. Keys tell React which item was added, reordered, or removed so it doesn't destroy/recreate unrelated DOM nodes.

### 2.4 `useState` vs `useRef` (Critical Distinction!)
| Feature | `useState` | `useRef` |
| :--- | :--- | :--- |
| **Triggers Re-render?** | **Yes** — calling `setState` schedules a component re-render. | **No** — mutating `.current` never triggers a re-render. |
| **Persists Across Renders?** | Yes. | Yes. |
| **Where Used in Soter** | UI data (`incidents`, `services`, `searchQuery`, `nowTick`, modals, form inputs). | Locks, timers, and latest-value caches (`slaStateRef`, `fetchInFlightRef`, `rateLimitUntilRef`, `healthCheckInFlightRef`, `servicesRef`, `searchInputRef`). |

> **Viva Tip:** Why do we keep `servicesRef.current` alongside `services` state in `DashboardPage.jsx`? Because the `1000ms` health-check `setInterval` closure is registered once per `companyId`/`performHealthCheck`. Reading `servicesRef.current` inside `runDueChecks` guarantees the interval always sees the latest fetched services without tearing down and recreating the `setInterval` every time `services` updates.

### 2.5 `useEffect` (Side Effects & Cleanup)
`useEffect(setup, [dependencies])` synchronizes a component with external systems (network requests, `setInterval`, `document` event listeners):
- **Empty dependency array `[]`:** Runs once on mount (e.g., the 1-second `setInterval(() => setNowTick(Date.now()), 1000)` in `DashboardPage.jsx`).
- **Specific dependencies `[companyId]` or `[fetchAllData]`:** Re-runs whenever those values change.
- **Cleanup function (`return () => ...`):** Runs before the effect re-runs and on component unmount — prevents memory leaks by calling `clearInterval(...)` and `window.removeEventListener(...)`.

### 2.6 `useMemo` & `useCallback` (Memoization)
- **`useMemo(() => compute(), [deps])`:** Caches a *computed value* between renders so expensive filtering/sorting only re-runs when dependencies change.
  - Used in `DashboardPage.jsx` for `stats`, `visibleIncidents`, `visibleServices`, `visibleTeams`, `badgeOpenCount`, and in `AuditPage.jsx` / `AdminPage.jsx` / `PlatformAdminPage.jsx` for filtered tables.
- **`useCallback((...) => { ... }, [deps])`:** Caches a *function reference* so child components or `useEffect` hooks depending on that function don't re-run unnecessarily on every render.
  - Used for `fetchAllData`, `handleCheckResult`, `performHealthCheck` in `DashboardPage.jsx`, and `login`, `signup`, `logout`, `hasPermission` in `AuthContext.jsx`.

### 2.7 Context API & Custom Hooks
- **Problem Solved:** Avoids **prop drilling** (passing `user`, `companyId`, `logout`, `showToast` manually through every intermediate component).
- **`AuthContext` (`src/context/AuthContext.jsx`):** Wraps the entire app in `App.jsx`, providing `{ user, companyId, impersonatedCompanyId, hasPermission, login, signup, logout, updateCurrentUser, impersonateCompany }` via the custom hook `useAuth()`.
- **`ToastContext` (`src/context/ToastContext.jsx`):** Provides `showToast(message, type)` anywhere in the app via `useToast()`, auto-dismissing notifications after `3500ms`.

### 2.8 Controlled Components (Forms)
- Every form input in Soter (`LoginPage`, `SignupPage`, `RegisterCompanyPage`, `TriggerIncidentPage`, `ServicesPage`, `TeamsPage`, `AdminPage`) is a **controlled component**: React state holds the value (`value={email}` + `onChange={(e) => setEmail(e.target.value)}`).
- Benefits: Instant step-by-step validation (`RegisterCompanyPage.jsx`), conditional UI (`requestBody` textarea shown only when `checkMethod !== 'GET' && checkMethod !== 'HEAD'`), and easy form resets.

---

## 3. React Router v7 & SPA Navigation

Configured in `frontend-react/src/App.jsx`:
- **`BrowserRouter`:** Uses the browser History API (`pushState`) for clean URLs (`/dashboard`, `/services`, `/admin`).
- **`Routes` & `Route`:** Matches URL paths to page components.
- **`Link` & `NavLink`:** Client-side navigation without page reloads (`NavLink` exposes `{ isActive }` to highlight the active sidebar item in `AppShell.jsx`).
- **`useNavigate()`:** Programmatic navigation after async actions (e.g., redirecting to `/dashboard` after login or incident creation, or `/platform-admin` after ending impersonation).
- **Route Guards (`src/components/RouteGuards.jsx`):**
  - `GuestOnly`: Redirects already-authenticated users away from `/login`, `/signup`, `/register`.
  - `RequireAuth`: Redirects unauthenticated users to `/login`; forces `platform_superadmin` (when not impersonating a company) to `/platform-admin`; enforces `minRole` (e.g., `minRole="teamadmin"` for `/audit` and `/admin`).
  - `RequireSuperadmin`: Restricts `/platform-admin` strictly to `user.role === 'platform_superadmin'`.
- **Legacy `.html` Redirects:** Paths like `/dashboard.html`, `/login.html`, `/admin.html` redirect via `<Navigate to="..." replace />` for backward compatibility.

---

## 4. Vite, Tailwind CSS v4 & Environment Variables

### Vite (`vite.config.js` & `package.json`)
- **ESM Native Dev Server (`npm run dev`):** Serves modules directly via native ES imports (`import ... from ...`) on `http://localhost:3000`, giving instant HMR (Hot Module Replacement).
- **Production Bundle (`npm run build`):** Uses Rollup under the hood to tree-shake, minify, and output static assets into `dist/` (`index.html`, CSS bundle, JS bundle).

### Tailwind CSS v4 (`src/index.css`)
- Loaded via `@tailwindcss/vite` plugin and `@import "tailwindcss";` in `src/index.css`.
- Uses utility classes directly in JSX (`flex`, `grid-cols-1`, `lg:grid-cols-3`, `rounded-2xl`, `border-black/10`) plus custom keyframe animations (`.pulse-green-dot`, `.pulse-critical-border`) and grid background in `@layer base`.

### Environment Variables (`src/lib/api.js`)
- Vite only exposes env vars prefixed with `VITE_` to client code via `import.meta.env`:
  - `VITE_API_BASE` (defaults to `https://soter-backend.onrender.com`, overridden in `.env.local` or `localStorage.getItem('soter_api_base')` for local `http://localhost:5001`).
  - `VITE_PROXY_URL` (defaults to `API_BASE`, overridden via `localStorage.getItem('soter_proxy_url')`).

---

## 5. Full-Stack Architecture & Request Flow

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                        React SPA (frontend-react)                       │
│                                                                         │
│  AuthContext (JWT in sessionStorage/localStorage)                       │
│       │                                                                 │
│       ├──► src/lib/api.js                                               │
│       │       ├── POST /api/auth/login | signup | register-company      │
│       │       ├── GET/POST/PATCH/PUT/DELETE /:resource  (Bearer JWT)    │
│       │       └── POST /proxy  (url, method, body)                      │
│       │                                                                 │
│       └──► DashboardPage.jsx                                            │
│               ├── 15s Poll (paused when document.hidden)                │
│               ├── 1s SLA Countdown + Auto-Escalation (with backoff)     │
│               └── 1s Health-Check Scheduler -> POST /proxy              │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │ HTTPS / JSON
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    Express + Mongoose Backend (backend)                 │
│                                                                         │
│  cors (allowlist) ─► express.json(1mb) ─► globalLimiter (1000/15m)      │
│       ├── GET  /health                                                  │
│       ├── POST /api/auth/* (authLimiter: 30/15m)                        │
│       ├── GET/POST /proxy (SSRF protection -> outbound http/https)      │
│       ├── /api/users & /users (authenticate + RBAC + bcrypt)            │
│       └── /api/<collection> & /<collection> (crudFactory + tenant check)│
│                                   │                                     │
│                                   ▼                                     │
│                          MongoDB Atlas (9 Models)                       │
└─────────────────────────────────────────────────────────────────────────┘
```

### Tenant Isolation & RBAC Summary
- **6 Role Levels (`ROLE_LEVELS`):**
  1. `junior` (1) — SDE I (Tier 1)
  2. `senior` (2) — SDE II (Tier 2)
  3. `teamadmin` (3) — Tech Lead (Tier 3)
  4. `company_admin` / `superadmin` (4) — Organization Administrator
  5. `platform_superadmin` (5) — Platform-wide Admin (`companyId: '__platform__'`)
- **Server-Side Enforcement:** Every CRUD request verifies the JWT in `backend/middleware/auth.js`, extracts `req.user.companyId`, and ignores client-spoofed `companyId` values in `crudFactory.js` and `routes/users.js`.

---

## 6. File-by-File Codebase Breakdown (`frontend-react/`)

### Core Entry & Config
- `index.html`: Root HTML shell with `<div id="root"></div>` and `<script type="module" src="/src/main.jsx"></script>`.
- `src/main.jsx`: Mounts React into `#root` wrapped in `<React.StrictMode>`.
- `src/App.jsx`: Wraps app in `AuthProvider` → `ToastProvider` → `BrowserRouter` and defines all public, auth, workspace, platform-admin, and legacy `.html` routes.

### Library Layer (`src/lib/`)
- `src/lib/constants.js`: `ROLE_LEVELS`, `SLA_MAP` (`critical: 5m`, `high: 15m`, `medium: 30m`, `low: 60m`), `HEALTH_CHECK_METHODS` (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`), `CHECK_INTERVAL_OPTIONS`, and badge color helpers.
- `src/lib/api.js`:
  - Token storage (`soter_jwt` in `sessionStorage` + `localStorage`).
  - `api.get/getById/post/put/patch/delete` attaching `Authorization: Bearer <token>` and throwing `Error` with `err.status`.
  - Auth endpoints (`loginRequest`, `signupRequest`, `registerCompanyRequest`) and `proxyHealthCheck` (throws with `err.status` on non-`2xx` HTTP status like `429`).
- `src/lib/format.js`: `generateId()`, `getRelativeTime()`, `formatDuration()`, `getTimerPercent()`, `exportCompanyDataToJSON()`.
- `src/lib/domain.js`:
  - `logAction()` / `logEscalation()` for audit & escalation trails.
  - `getReverseDependencies()` (recursive DFS traversal of `dependencyGraph` edges with `visited` Set to avoid cycles).
  - `createIncidentWithFanout()` (creates primary incident, assigns lowest-tier on-call responder in the owning team, marks service `down`, walks reverse dependencies to create `[CROSS-TEAM]` incidents in parallel).
  - `updateIncidentStatusFlow()` (handles `acknowledged` timestamps, `resolved` timestamps, and restores service status to `healthy` if no other open incidents remain).
  - `escalateIncidentOnTimeout()` (`junior` → `senior` → `teamadmin` → `company_admin`, assigns new responder, resets `slaDeadline`) and `markSlaBreached()`.
  - `createServiceWithDeps()`, `updateServiceWithDeps()`, `deleteServiceWithDeps()`, `createTeamAndAudit()`, `createAndAssignMember()`, `assignMemberToTeam()`, `removeMemberFromTeam()`.

### Contexts & Shared Components (`src/context/`, `src/components/`)
- `AuthContext.jsx`: Session state (`current_user`), `impersonated_company_id` for `platform_superadmin`, role permission helper `hasPermission(minRole)`.
- `ToastContext.jsx`: Stackable toast banner system (`success`, `error`, `warning`, `info`).
- `PublicLayout.jsx`: Sticky glass topbar + footer with session-aware CTA (`Log In` / `Get Started` vs `Go to Dashboard`).
- `AppShell.jsx`: Fixed 220px sidebar, RBAC-gated links (`Audit Log` & `Admin Panel` visible for `teamadmin`+), user badge, sign-out button, and Platform Superadmin impersonation banner.
- `Modal.jsx`: Backdrop-blur modal supporting click-outside and `Escape` key closing.
- `RouteGuards.jsx`: `GuestOnly`, `RequireAuth`, `RequireSuperadmin`.
- `ServiceCatalogSection.jsx`: Reusable service grid + Edit Service modal (supports all 6 HTTP methods and validates JSON request body).
- `TeamRosterCards.jsx`: Reusable team cards displaying member emails and tier badges.

### Pages (`src/pages/`)
- **Public:** `LandingPage.jsx`, `CustomersPage.jsx`, `PricingPage.jsx`.
- **Auth:** `LoginPage.jsx`, `SignupPage.jsx` (invite code onboarding), `RegisterCompanyPage.jsx` (4-step company onboarding wizard).
- **Workspace:**
  - `DashboardPage.jsx`: Stats bar, incident filters + `/` keyboard shortcut, incident stream with live SLA countdown bars, View Trail accordion, status transitions, Incident Alert modal, Live Service Health panel + background engine, Active Responders summary.
  - `TriggerIncidentPage.jsx`: Manual incident creation using `createIncidentWithFanout()`.
  - `ServicesPage.jsx`: Service registration (`teamadmin`+) + `ServiceCatalogSection`.
  - `TeamsPage.jsx`: Team creation (`company_admin`+), developer provisioning (`teamadmin`+), and `TeamRosterCards`.
  - `AuditPage.jsx`: Merged `auditLogs` + `escalationLogs` table (`teamadmin`+), role-hierarchy filtering, event filter, JSON export.
  - `AdminPage.jsx`: Full organization administration (Create Team, Provision Developer, Invite Codes, Register Service, Assign/Remove Members, searchable/filterable User Directory with Add/Edit/Delete modals and last-admin protection).
  - `PlatformAdminPage.jsx`: `platform_superadmin` portal for reviewing pending company registrations, viewing full 4-section application details, approving (auto-creating invite code + default `Admin` team + assigning admin), generating email credential drafts, rejecting/revoking, and impersonating workspaces.

---

## 7. Backend Integration Summary (`backend/`)

- **Entry & Middleware (`backend/server.js`, `middleware/auth.js`, `middleware/errorHandler.js`):**
  - CORS origin allowlist, `1mb` JSON limit, `x-powered-by` disabled, `globalLimiter` (`1000` req / 15m), `authLimiter` (`30` req / 15m).
  - `authenticate` verifies Bearer JWT and re-fetches user from MongoDB (blocking deleted accounts).
  - `requireRole(minRole)` checks `ROLE_LEVELS`.
- **Routes (`backend/routes/`):**
  - `auth.js`: `POST /api/auth/login`, `/register-company`, `/signup`, `/rotate-admin-password`.
  - `crudFactory.js`: Generates `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `PATCH /:id`, `DELETE /:id` for 8 collections (`companies`, `teams`, `services`, `dependencyGraph`, `incidents`, `escalationLogs`, `auditLogs`, `inviteCodes`) at both `/api/<name>` and `/<name>`.
  - `users.js`: Enforces role-escalation rules and `bcryptjs` hashing (cost `12`) on `PUT`/`PATCH`.
  - `proxy.js`: `GET/POST /proxy` validates URLs (`http:`/`https:`), blocks localhost/RFC 1918/CGNAT/link-local/cloud metadata IPs and DNS-resolved private IPs (SSRF protection), forwards the configured HTTP method (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`) with `6000ms` timeout, and returns HTTP `200` with `{ status, statusText, ok, url, method, error }`.

---

## 8. Deep Dive: Health-Check Engine, SLA Escalation & Rate-Limit Fix

### Why the Health-Check Uses `/proxy`
Browsers enforce CORS and cannot probe arbitrary external APIs directly (e.g., `https://api.stripe.com/health` would fail preflight or lack CORS headers). The frontend sends `{ url, method, body }` to `POST /proxy`, and the Node backend performs the server-to-server HTTP probe after running SSRF checks.

### The 1,000-Request Rate-Limit Bug & How We Fixed It
Previously, `DashboardPage.jsx` could burn through `globalLimiter` (`1,000` requests / 15m) and get stuck in `429 Too Many Requests`:
1. **1-Second SLA Retry Storm:**
   - **Old bug:** The SLA `useEffect` (running every 1s on `nowTick`) cleared `breachedHandledRef` *before* `fetchAllData()` finished, and `.catch()` immediately cleared it on any error (`403`, `429`, `500`), retrying every second indefinitely.
   - **Fix:** `slaStateRef` (`Map`) tracks `{ inFlight, handledDeadline, nextRetryAt, attempts }` per incident.
     - `handledDeadline === inc.slaDeadline` + `inFlight: true` across `await fetchAllData()` prevents re-firing until the backend returns a *new* `slaDeadline`.
     - Permanent errors (`401`, `403`, `404`) stop retrying (`Infinity`); transient errors (`429`, `5xx`, network) use exponential backoff (`15s → 30s → 60s → 120s → 300s`).
2. **Health-Check & Polling Amplification:**
   - **Old bug:** Every health check unconditionally called `GET /services/:id`, `PATCH /services/:id` (even when still healthy), and `fetchAllData()` (5 GETs), with no in-flight lock.
   - **Fix:**
     - `healthCheckInFlightRef` blocks overlapping checks on the same service.
     - `handleCheckResult` returns early with **0 API calls** if `status` and `lastError` haven't changed.
     - `fetchInFlightRef` deduplicates concurrent `fetchAllData()` calls.
     - Background polling and health checks pause when `document.hidden` is true and refresh on `visibilitychange`.
     - `proxyHealthCheck` throws `err.status = 429` on HTTP `429`, triggering a `60s` cooldown (`rateLimitUntilRef`) instead of creating false `down` incidents.

---

## 9. Testing Strategy (Vitest + Jest)

- **Frontend Regression Suite (`npm --prefix frontend-react test`):**
  - Uses **Vitest** + **React Testing Library** + **`jsdom`** + **`vi.useFakeTimers()`** (`11/11` tests passing across `src/lib/api.test.js` and `src/pages/DashboardPage.test.jsx`).
  - Verifies: SLA race-condition protection, exponential backoff on `500`/`429`, permanent stop on `403`, sequential tier escalation, zero redundant calls on steady-state health checks, `/proxy` in-flight lock, `429` false-incident prevention, `healthy → down → healthy` auto-recovery, and `document.hidden` pausing.
- **Backend Security Suite (`npm --prefix backend test`):**
  - Uses **Jest** (`75/75` tests passing in `backend/tests/security.test.js`).
  - Connects only to `TEST_MONGODB_URI` (refusing to start if unset or equal to production `MONGODB_URI`) and tests auth, JWT tampering/expiry, tenant isolation (IDOR), privilege escalation, invite codes, SSRF blocking, and orphan-record denial.

---

## 10. Top 30 Viva Questions & Winning Answers

### React Fundamentals
1. **What is React and how does the Virtual DOM work?**
   React is a declarative UI library. Instead of mutating the real DOM manually, components return Virtual DOM trees; React diffs changes between renders (Reconciliation) and batches minimal updates to the real DOM.
2. **Why is the `key` prop important when rendering lists?**
   `key` uniquely identifies elements across renders (e.g., `inc.id`, `svc.id`) so React can match existing DOM nodes instead of re-mounting or mixing up component state when lists are filtered or sorted.
3. **What is the difference between `useState` and `useRef`?**
   Updating `useState` triggers a re-render and schedules a UI update; mutating `ref.current` does not re-render and is synchronous. In `DashboardPage.jsx`, we use `useState` for displayed incidents/timers and `useRef` for locks (`slaStateRef`, `healthCheckInFlightRef`, `fetchInFlightRef`).
4. **How does `useEffect` work and why do we return a cleanup function?**
   `useEffect` runs side effects after commit whenever values in its dependency array change. Returning a cleanup function (`clearInterval`, `removeEventListener`) prevents duplicate timers and memory leaks on unmount or re-run.
5. **What is the difference between `useMemo` and `useCallback`?**
   `useMemo` caches a computed result (like filtered incidents or stats); `useCallback` caches a function reference (like `fetchAllData`) so effects or memoized children depending on it don't re-run every render.
6. **Why did we use Context API (`AuthContext`, `ToastContext`) instead of passing props everywhere?**
   Context avoids prop drilling across 10+ pages for global concerns (authenticated user, JWT, company impersonation, toast alerts).
7. **What are controlled components in React?**
   Form inputs whose value is driven by React state (`value` + `onChange`), allowing instant validation (e.g., `RegisterCompanyPage`'s 4-step wizard and JSON body validation in `ServicesPage`).
8. **How does React Router handle protected routes?**
   Wrapper components (`RequireAuth`, `RequireSuperadmin`, `GuestOnly`) inspect `useAuth()` and return `<Navigate to="/login" replace />` or `<Navigate to="/dashboard" replace />` if unauthorized.
9. **What is `React.StrictMode` in `main.jsx`?**
   A development-only wrapper that double-invokes renders and effects to help surface unsafe side effects and missing cleanups early.
10. **What is the difference between `Link` and `NavLink` in React Router?**
    Both perform client-side navigation without page reloads; `NavLink` additionally provides `isActive` so `AppShell.jsx` can highlight the current sidebar route.

### Soter Codebase & Architecture
11. **How does the frontend connect to the backend?**
    `src/lib/api.js` reads `VITE_API_BASE` (default `https://soter-backend.onrender.com`, overridable via `.env.local` or `localStorage`), attaches `Authorization: Bearer <token>`, and sends JSON requests to `/api/auth/*`, `/proxy`, and CRUD endpoints (`/incidents`, `/services`, `/teams`, etc.).
12. **Why does the backend mount CRUD routes at both `/services` and `/api/services`?**
    Legacy compatibility with the original frontend (`storage.js`) and REST clients while keeping clean `/api/*` paths.
13. **How are legacy IDs and MongoDB `_id`s handled together?**
    Models have an optional `legacyId` field. `findByAnyId` in `crudFactory.js` checks `{ legacyId: idStr }` first and falls back to `findById(idStr)` if it's a valid 24-hex ObjectId. `serialize()` returns `id: obj.legacyId || obj._id.toString()`.
14. **How does multi-tenant isolation work?**
    Every JWT embeds `{ id, role, companyId }`. In `crudFactory.js` and `users.js`, `getCompanyScope(req)` uses `req.user.companyId` for all non-superadmins (never trusting `req.body.companyId` or `req.query.companyId`) and enforces `doc.companyId === scope`, blocking cross-tenant reads/writes and orphan records with `403`.
15. **How does `platform_superadmin` view a tenant's workspace?**
    `PlatformAdminPage.jsx` calls `impersonateCompany(companyId)`, storing `impersonated_company_id` in `sessionStorage`, and `AppShell.jsx` displays a return banner. Backend allows `platform_superadmin` (`scope === null`) to filter by `?companyId=`.
16. **How does cross-team dependency escalation work?**
    When an incident occurs on service $S$, `createIncidentWithFanout()` queries `dependencyGraph` recursively via `getReverseDependencies(S)` (with a `visited` Set to avoid cycles) to find all downstream services that depend on $S$ and creates `[CROSS-TEAM]` incidents assigned to each dependent team's on-call responder.
17. **How is the on-call responder chosen automatically?**
    `getOnCallUser(teamId)` fetches team members and sorts by tier (`junior` → `senior` → `teamadmin` → `company_admin`), picking the lowest-tier available responder first so senior/admin responders are only paged on SLA escalation.
18. **How do SLA timers and auto-escalation work?**
    `SLA_MAP` assigns `5m` (critical), `15m` (high), `30m` (medium), `60m` (low). Every 1s `nowTick` updates countdown bars; when `nowTick > slaDeadline`, `escalateIncidentOnTimeout` promotes `escalationTier` (`junior → senior → teamadmin → company_admin`) and resets `slaDeadline`. At the highest tier, `markSlaBreached` flags `slaBreached: true`.
19. **How does the health-check engine work across HTTP methods (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`)?**
    Each service stores `checkMethod`, `healthEndpoint`, `checkIntervalSeconds`, and optional JSON `requestBody`. `DashboardPage` sends `{ url, method, body }` to `POST /proxy`; `backend/routes/proxy.js` forwards `method` (omitting body for `GET`/`HEAD` and sending JSON for others) and considers HTTP `200–399` healthy (`ok: true`).
20. **How does auto-recovery work?**
    When a service previously marked `down` passes a health check (`ok: true`), `handleCheckResult` resolves all open incidents for that service (`resolvedBy: 'Health Monitor (Auto-Recovery)'`), logs `INCIDENT_RESOLVED`, and sets the service back to `healthy`.

### Security, Bugs Fixed & Testing
21. **Why do we need the `/proxy` endpoint instead of calling `fetch(healthEndpoint)` from React?**
    Browser Same-Origin Policy / CORS blocks direct requests to arbitrary external microservice endpoints that don't send `Access-Control-Allow-Origin`. `/proxy` acts as a server-side relay.
22. **How does `/proxy` prevent SSRF (Server-Side Request Forgery)?**
    `isSafeTarget()` in `backend/routes/proxy.js` allows only `http:`/`https:`, blocks `localhost` and cloud metadata hosts (`169.254.169.254`, `metadata.google.internal`), blocks all non-IPv4 IPv6 and RFC 1918 / loopback / link-local / CGNAT IPv4 ranges, and resolves hostnames via `dns.lookup` before making the request.
23. **How are passwords stored and verified?**
    `User.js` uses `bcryptjs` (`genSalt(12)`) in a Mongoose `pre('save')` hook and strips `password` in `toJSON()` and `users.js` projections. `users.js` also hashes passwords on `PUT`/`PATCH` and blocks privilege escalation via `validateRoleAssignment`.
24. **Why did the frontend previously hit `429 Too Many Requests` (1,000 req / 15m)?**
    Because the 1s SLA `useEffect` unlocked `breachedHandledRef` before `fetchAllData()` finished and unlocked immediately inside `.catch()` on errors (creating a 1-second retry storm), and `handleCheckResult` made redundant `GET`/`PATCH`/`fetchAllData()` calls even when a service's status hadn't changed.
25. **How did you prevent the SLA retry storm?**
    Replaced the `Set` with `slaStateRef` (`Map`) keyed by `inc.id` comparing `handledDeadline === inc.slaDeadline`, keeping `inFlight: true` until `await fetchAllData()` finishes, stopping permanently on `401`/`403`/`404`, and backing off exponentially (`15s`–`300s`) on `429`/`5xx`.
26. **How did you test time-dependent `setInterval` and backoff logic in Vitest without waiting real minutes?**
    Using `vi.useFakeTimers()` and `vi.advanceTimersByTime(ms)` wrapped in `act(...)`, combined with mocked `api` and `domain` functions to assert exact call counts over simulated seconds and minutes.
27. **How does `backend/tests/security.test.js` guarantee it never touches production data?**
    `connectDB({ test: true })` throws immediately if `TEST_MONGODB_URI` is empty or matches `MONGODB_URI`, and `afterAll` deletes only records matching the random `RUN_ID`.
28. **Why does Vite use `VITE_` prefix for environment variables?**
    Security: it prevents accidentally bundling private server-side secrets (like `MONGODB_URI` or `JWT_SECRET`) into client-side JavaScript.
29. **What happens in production if someone refreshes `/dashboard` on a static host like Render?**
    Static hosts must rewrite `/*` to `/index.html` (configured in `render.yaml`) so `BrowserRouter` can load and render `/dashboard` client-side instead of returning a `404`.
30. **What is the difference between `PUT` and `PATCH` in `crudFactory.js` and `users.js`?**
    Both update documents after tenant isolation checks (`Object.assign(doc, data)` + `doc.save()`), locking `companyId` and `legacyId`. In `users.js`, `PUT /:id` requires `company_admin`+, whereas `PATCH /:id` also allows a regular user to update their own profile (with `role` and `teamId` stripped).
