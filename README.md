# Soter Incident Manager

A full-stack multi-tenant incident management, SLA escalation, and microservice health-monitoring platform organized into three evaluation modules:

---

## Live Deployments

- **Frontend (React — Vercel):** https://soter-incident-manager.vercel.app
- **Backend API (Express + MongoDB — Render):** https://soter-backend.onrender.com
- **Backend Health Check:** https://soter-backend.onrender.com/health

## Demo Credentials (Platform Superadmin)

| Role | Email | Password | Notes |
| :--- | :--- | :--- | :--- |
| **Platform Superadmin** | `admin@soter.io` | `admin123` | Approve companies & open any workspace dashboard from the Platform Console |

---

## Repository Structure

```text
├── CE1/    # First Continuous Evaluation — Vanilla HTML, CSS, JS + json-server & probe proxy
├── CE2/    # Backend Project (MVC) — Node.js, Express, Mongoose, Controllers, Models, Routes & Security Tests
├── FE/     # React Frontend — Vite, React, React Router, Tailwind CSS & Vitest Regression Suite
├── docs/   # Project git logs & viva preparation guides
└── render.yaml
```

### 1. `CE1/` — Phase 1 (HTML, CSS, JS + `json-server`)
- Multi-page vanilla HTML/CSS/JS frontend (`index.html`, `dashboard.html`, `services.html`, `teams.html`, `audit.html`, `admin.html`, `platform-admin.html`, etc.)
- `db.json` data store served via `json-server` (`port 3001`) + `proxy-server.js` health probe relay
- Run locally:
  ```bash
  cd CE1
  npm install
  npm run dev
  ```

### 2. `CE2/` — Backend Project (MVC Architecture)
- **Models (`CE2/models/`)**: 9 Mongoose schemas (`Company`, `User`, `Team`, `Service`, `DependencyEdge`, `Incident`, `EscalationLog`, `AuditLog`, `InviteCode`)
- **Controllers (`CE2/controllers/`)**: `authController.js`, `userController.js`, `proxyController.js`, `crudController.js`
- **Routes (`CE2/routes/`)**: Thin Express routers (`auth.js`, `users.js`, `proxy.js`, `crudFactory.js`)
- **Middleware (`CE2/middleware/`)**: JWT authentication (`authenticate`), RBAC (`requireRole`), and centralized `errorHandler`
- **Tests (`CE2/tests/`)**: 75-test Jest security, tenant isolation, privilege escalation, and SSRF suite
- Run locally:
  ```bash
  cd CE2
  npm install
  npm run dev      # starts on PORT from .env (default 5001)
  npm test         # runs 75 security tests against TEST_MONGODB_URI
  ```

### 3. `FE/` — React Frontend Project
- React 18 + Vite + React Router v7 + Tailwind CSS v4 SPA converted from `CE1`
- Configurable backend URL via `VITE_API_BASE` (defaults to `https://soter-backend.onrender.com`; set `VITE_API_BASE=http://localhost:5001` in `FE/.env.local` for local `CE2` testing)
- Run locally:
  ```bash
  cd FE
  npm install
  npm run dev      # starts on http://localhost:3000
  npm test         # runs Vitest regression suite
  npm run build    # builds production bundle into FE/dist
  ```
