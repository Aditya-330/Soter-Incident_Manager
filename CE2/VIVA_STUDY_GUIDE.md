# SOTER INCIDENT MANAGER — BACKEND VIVA & CODE DEFENSE MASTER REFERENCE MANUAL

This document is an exhaustive, line-by-line, keyword-by-keyword, and architectural breakdown of the Soter backend. It is curated specifically for technical vivas, project defenses, code reviews, and architectural interviews.


---

## TABLE OF CONTENTS
1. [Core Technologies, Frameworks & Libraries](#1-core-technologies-frameworks--libraries)
2. [MongoDB Local Engine vs. MongoDB Atlas](#2-mongodb-local-engine-vs-mongodb-atlas)
3. [JavaScript & Node.js Engine Keywords Encyclopedia](#3-javascript--nodejs-engine-keywords-encyclopedia)
4. [Architecture & Request Lifecycle (Step-by-Step)](#4-architecture--request-lifecycle-step-by-step)
5. [Every Middleware Explained](#5-every-middleware-explained)
6. [Security & Isolation Deep Dive (Multi-Tenancy, RBAC, SSRF)](#6-security--isolation-deep-dive)
7. [Comprehensive API Endpoints & Payloads Reference](#7-comprehensive-api-endpoints--payloads-reference)
8. [File-by-File & Component Breakdown](#8-file-by-file--component-breakdown)
9. [Database Models & Mongoose Schemas](#9-database-models--mongoose-schemas)
10. [Top 25 Viva Questions & Winning Answers](#10-top-25-viva-questions--winning-answers)

---

## 1. CORE TECHNOLOGIES, FRAMEWORKS & LIBRARIES

### 1. Node.js (Runtime Environment)
* **What is it?** Node.js is an open-source, cross-platform JavaScript runtime built on Google Chrome's **V8 JavaScript Engine**.
* **Key Architecture:**
  * **Single-Threaded Event Loop:** Node.js executes JavaScript code on a single main thread using an event-driven architecture, avoiding the heavy memory overhead of creating a thread per connection (like Apache or traditional Java servlets).
  * **Libuv:** A C library that provides the event loop and thread pool (default 4 threads) for asynchronous I/O tasks like file system access, DNS queries, and network sockets.
  * **Non-Blocking / Asynchronous I/O:** When a database query or network call occurs, Node delegates it to the kernel or thread pool and continues executing other requests. When the operation finishes, its callback/promise is placed in the event loop queue.
* **Why used here?** High concurrency, lightweight footprint, and sharing JavaScript syntax across both frontend and backend.

### 2. Express.js (`express` v4.19.2)
* **What is it?** A minimal, unopinionated web framework for Node.js.
* **Key Concepts:**
  * **Middleware Pipeline:** A series of functions that intercept HTTP requests (`req`), mutate them, run validation/authorization, and either pass control to the next function (`next()`) or send an HTTP response (`res`).
  * **Routing:** Directing incoming requests by HTTP method (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) and URL path to specific handler functions.
  * **Error Propagation:** Express recognizes functions with 4 arguments `(err, req, res, next)` as dedicated error handlers.

### 3. Mongoose (`mongoose` v8.5.1)
* **What is it?** An **ODM (Object Data Modeling)** library for MongoDB and Node.js.
* **Why not native MongoDB driver?**
  * MongoDB is natively schemaless (any document in a collection can have any fields).
  * Mongoose introduces **strict schemas**, data types, default values, validations, virtuals, and lifecycle hooks (`pre('save')`), preventing corrupted or incomplete data from reaching the database.
  * Provides casting (e.g., converting hex strings into MongoDB `ObjectId`).

### 4. JSON Web Tokens (`jsonwebtoken` v9.0.2)
* **What is it?** An open industry standard (RFC 7519) for securely transmitting information between parties as a compact, self-contained JSON object.
* **Structure (`Header.Payload.Signature`):**
  1. **Header:** Algorithm used (`HS256` - HMAC SHA-256) and token type (`JWT`).
  2. **Payload (Claims):** User identity metadata stored inside the token:
     ```json
     { "id": "66f1...", "role": "company_admin", "companyId": "66f1...", "iat": 1729700000, "exp": 1730304800 }
     ```
  3. **Signature:** Cryptographic hash of `Base64(Header) + "." + Base64(Payload)` signed using a private server secret (`JWT_SECRET`).
* **Why used?** **Stateless Authentication**. The server does not need to maintain a database session table for every logged-in user. Any server node with `JWT_SECRET` can instantly verify authenticity in $O(1)$ time.

### 5. bcryptjs (`bcryptjs` v2.4.3)
* **What is it?** An adaptive, one-way cryptographic hashing function designed for passwords.
* **Key Concepts:**
  * **Salt:** A cryptographically random string (12 rounds used in Soter: `bcrypt.genSalt(12)`) prepended to the password before hashing. Defeats **Rainbow Table** (precomputed hash) attacks.
  * **Adaptive Work Factor (Cost):** The number of iterations ($2^{12} = 4096$ rounds). As hardware gets faster, the cost can be increased so brute-force attempts remain computationally prohibitive.
  * **One-Way:** Impossible to reverse-engineer the original plaintext password from the hash. Comparison is done via `bcrypt.compare(plaintext, hash)`.

### 6. CORS (`cors` v2.8.5)
* **What is it?** Cross-Origin Resource Sharing middleware.
* **Purpose:** Browsers enforce the **Same-Origin Policy** (SOP), preventing a web app on `http://localhost:3000` from fetching data from `http://localhost:5000` unless the backend explicitly emits `Access-Control-Allow-Origin` HTTP headers.
* **In Soter:** Wildcards (`*`) are disallowed because authentication uses credentials (`credentials: true`). Soter reads an explicit whitelist from `process.env.CORS_ORIGIN`.

### 7. express-rate-limit (`express-rate-limit` v7.3.1)
* **What is it?** Basic rate-limiting middleware for Express.
* **Purpose:** Protects the API against Denial of Service (DoS) and brute-force credential stuffing.
* **In Soter:**
  * Global Limiter: 1000 requests per 15 minutes.
  * Auth Limiter: 30 requests per 15 minutes per IP on `/api/auth/*`.

### 8. dotenv (`dotenv` v16.4.5)
* **What is it?** A zero-dependency module that loads environment variables from a `.env` file into `process.env`.
* **Purpose:** Adheres to the **12-Factor App methodology** by separating code from configuration (database credentials, API keys, secrets).

---

## 2. MONGODB LOCAL ENGINE VS. MONGODB ATLAS

| Feature | Local MongoDB (`mongodb://localhost:27017`) | MongoDB Atlas (`mongodb+srv://...`) |
| :--- | :--- | :--- |
| **Hosting & Infrastructure** | Self-hosted on your machine or on-premise server. Must install and manage `mongod` service daemon manually. | Fully managed Database-as-a-Service (DBaaS) running on AWS, GCP, or Azure cloud. |
| **High Availability & Replication** | Single node by default. If your machine shuts down, the database is dead. Replicas must be manually clustered. | Built-in Replica Sets (3-node minimum across multiple availability zones). Automated failover in seconds. |
| **Connection String** | Standard TCP protocol: `mongodb://127.0.0.1:27017/dbname` | DNS Seedlist format: `mongodb+srv://<user>:<password>@cluster0.xxx.mongodb.net/dbname?retryWrites=true&w=majority` |
| **Security & Networking** | Requires manual firewall and TLS certificate configuration. | Automated end-to-end TLS/SSL encryption, automated IP Access Lists, VPC peering, and IAM database user roles. |
| **Backups & Scaling** | Manual `mongodump` / `mongorestore` cron scripts. Vertical scaling only unless sharded manually. | Point-In-Time recovery, automated continuous cloud snapshots, one-click storage/RAM sharding and vertical scaling. |

### What does `mongodb+srv://` mean?
The `+srv` prefix informs the DNS client to query the DNS server for **SRV (Service) records** and **TXT records**. This allows MongoDB Atlas to return multiple replica set server addresses dynamically without hardcoding every single host IP inside your application's connection string.

---

## 3. JAVASCRIPT & NODE.JS ENGINE KEYWORDS ENCYCLOPEDIA

### 1. `'use strict';`
* **What it does:** Enforces JavaScript Strict Mode in CommonJS files.
* **Why critical:**
  1. Catches accidental global variable leaks (throws `ReferenceError` if a variable is assigned without `const`, `let`, or `var`).
  2. Disallows duplicate parameter names (`function(a, a)`).
  3. Throws runtime exceptions on silent failure actions (like writing to read-only properties).
  4. Keeps `this` as `undefined` in standalone functions instead of defaulting to the `global` object.

### 2. `require()` vs `module.exports`
* **CommonJS (CJS) Module Specification:** Node's standard module system.
* `require(path)`: Synchronously reads, parses, and executes a JS file, caching its exported object in `require.cache`.
* `module.exports`: The special object that is returned when another file `require`s this module.
* `exports`: A convenience pointer to `module.exports`.

### 3. `async` / `await` and `Promise`
* **Promise:** An object representing the eventual completion or failure of an asynchronous operation (States: *pending*, *fulfilled*, *rejected*).
* `async function`: A function syntactic sugar that automatically wraps the return value in a resolved Promise.
* `await`: Pauses the execution of the async function until the awaited Promise resolves or rejects, yielding thread execution back to the Node event loop.

### 4. `try ... catch ... finally`
* Handles synchronous and asynchronous exceptions. When an error occurs inside `try`, execution immediately halts and jumps to `catch (err)`.
* In Express asynchronous routes, unhandled exceptions would crash the process or hang the HTTP connection indefinitely; wrapping in `try...catch` and passing to `next(err)` delegates to the centralized error middleware.

### 5. `const` vs `let` vs `var`
* `const`: Block-scoped, immutable variable binding (cannot be reassigned). Object properties can still be mutated unless frozen.
* `let`: Block-scoped, mutable variable (can be reassigned).
* `var`: Legacy function-scoped variable, hoisted to the top with `undefined`, subject to accidental leaks. Forbidden in modern secure code.

### 6. Arrow Functions `() => {}` vs Standard `function()`
* **Arrow functions:** Lexically bind `this` from the enclosing execution context.
* **Standard functions:** Dynamically bind `this` depending on how they are invoked.
* **Crucial Mongoose Note:** In Mongoose hooks (`userSchema.pre('save', function (next) { ... })`) and methods (`userSchema.methods.comparePassword = function () { ... }`), **standard functions MUST be used** so that `this` correctly refers to the document instance. Using an arrow function would bind `this` to the enclosing module, breaking `this.password` and `this.isModified()`.

### 7. Spread Operator (`...`) and Object Destructuring
* Destructuring: `const { email, password } = req.body;` extracts properties cleanly.
* Spread: `const cleaned = { ...body };` creates a shallow copy of an object, preventing accidental in-place mutation of the original reference.

---

## 4. ARCHITECTURE & REQUEST LIFECYCLE

```
[ Client Browser / Postman ]
            │  HTTP Request (Headers, Body, Path)
            ▼
┌──────────────────────────────────────────────────────────┐
│                   EXPRESS PIPELINE                       │
│                                                          │
│  1. CORS Middleware (Origin validation)                  │
│  2. express.json({ limit: '1mb' }) (Body Parsing)        │
│  3. express.urlencoded({ extended: true })               │
│  4. app.disable('x-powered-by') (Fingerprint Removal)    │
│  5. Global Rate Limiter (1000 req / 15 min)              │
│  6. Dev Logger (Method, URL, Timestamp)                  │
└────────────┬─────────────────────────────────┬───────────┘
             │                                 │
     Is /health or /proxy?               Is /api/auth/*?
             │                                 │
             ▼                                 ▼
   ┌────────────────────┐            ┌────────────────────┐
   │ Public Handlers:   │            │ Auth Rate Limiter  │
   │ - /health          │            │ (30 req / 15 min)  │
   │ - /proxy (SSRF-    │            │         ▼          │
   │   protected relay) │            │ /routes/auth.js    │
   └────────────────────┘            │ (Login, Register)  │
                                     └────────────────────┘
             │
   Is /api/:collection or /api/users?
             │
             ▼
┌──────────────────────────────────────────────────────────┐
│             AUTHENTICATION & ISOLATION LAYER             │
│                                                          │
│  7. authenticate middleware:                             │
│     - Inspects 'Authorization: Bearer <token>'           │
│     - jwt.verify(token, JWT_SECRET)                      │
│     - Fresh DB lookup: User.findById(decoded.id)         │
│     - Attaches user document to req.user                 │
│                                                          │
│  8. RBAC & Tenant Scoping (crudFactory / users.js):      │
│     - Extracts caller's companyId from req.user          │
│     - Strips client-supplied companyId from body/params  │
│     - Injects { companyId: req.user.companyId } into     │
│       every MongoDB query filter and create payload      │
└──────────────────────────┬───────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────┐
│                    BUSINESS CONTROLLER                   │
│                                                          │
│  9. Mongoose Queries (find, findById, create, save)      │
│ 10. Serializer: Maps legacyId -> id, strips _id & __v    │
│ 11. res.status(200/201).json(...)                        │
└──────────────────────────┬───────────────────────────────┘
                           │
               If any Error thrown / next(err)
                           │
                           ▼
┌──────────────────────────────────────────────────────────┐
│                 GLOBAL ERROR HANDLER                     │
│                                                          │
│  - Catches ValidationError -> 400 Bad Request            │
│  - Catches CastError -> 400 Invalid ID                   │
│  - Catches MongoError 11000 -> 409 Conflict              │
│  - Fallback -> 500 Internal Server Error                 │
└──────────────────────────────────────────────────────────┘
```

---

## 5. EVERY MIDDLEWARE EXPLAINED

### 1. `cors({...})`
* **Location:** [`backend/server.js:40-50`](file:///Users/aditya/Documents/EVAL_2/backend/server.js#L40-L50)
* **Code Mechanism:**
  ```javascript
  app.use(cors({
    origin: function (origin, callback) {
      if (!origin) return callback(null, true); // Allow curl/Postman/same-origin
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error(`CORS: origin ${origin} not allowed`));
    },
    credentials: true,
  }));
  ```
* **Why important:** Prevents unauthorized malicious web pages from initiating cross-site requests to this API using the user's stored session credentials.

### 2. `express.json({ limit: '1mb' })`
* **Location:** [`backend/server.js:53`](file:///Users/aditya/Documents/EVAL_2/backend/server.js#L53)
* **Code Mechanism:** Intercepts incoming requests with `Content-Type: application/json`, streams the raw TCP packets, parses the JSON string, and places the resulting JavaScript object onto `req.body`.
* **Security Guard:** `limit: '1mb'` strictly protects the server memory from heap exhaustion Denial-of-Service attacks (e.g. an attacker attempting to send a 500MB JSON payload).

### 3. `app.disable('x-powered-by')`
* **Location:** [`backend/server.js:58`](file:///Users/aditya/Documents/EVAL_2/backend/server.js#L58)
* **Code Mechanism:** Prevents Express from transmitting the `X-Powered-By: Express` header in HTTP responses.
* **Why important:** **Security through obscurity / Fingerprint Reduction**. Prevents vulnerability scanners and script kiddies from immediately identifying the underlying framework and targeting known Express-specific CVEs.

### 4. `rateLimit({...})` (Global and Auth Limiters)
* **Location:** [`backend/server.js:61-77`](file:///Users/aditya/Documents/EVAL_2/backend/server.js#L61-L77)
* **Parameters:**
  * `windowMs`: Time frame for tracking requests (15 minutes).
  * `max`: Max connections allowed per client IP within the window (1000 global, 30 for auth).
  * `standardHeaders: true`: Returns rate limit information in standard `RateLimit-*` headers (RFC draft).
  * `legacyHeaders: false`: Disables old `X-RateLimit-*` headers.
* **HTTP 429:** Emits `429 Too Many Requests` when breached.

### 5. `authenticate(req, res, next)`
* **Location:** [`backend/middleware/auth.js:10-33`](file:///Users/aditya/Documents/EVAL_2/backend/middleware/auth.js#L10-L33)
* **Code Mechanism:**
  1. Inspects `req.headers.authorization`.
  2. Ensures it starts with `Bearer <token>`.
  3. Executes `jwt.verify(token, process.env.JWT_SECRET)`.
  4. Runs `await User.findById(decoded.id).select('-password')`.
  5. Attaches the database user object to `req.user`.
  6. Calls `next()`.
* **Defensive Edge Case:** Even if a JWT is valid and unexpired, if an employee was deleted or deactivated from the database 5 seconds ago, the fresh database lookup fails and returns `403 User account not found`.

### 6. `requireRole(minRole)`
* **Location:** [`backend/middleware/auth.js:48-60`](file:///Users/aditya/Documents/EVAL_2/backend/middleware/auth.js#L48-L60)
* **Code Mechanism:** A **Middleware Factory / Higher-Order Function** that maps hierarchical role ranks:
  ```javascript
  const ROLE_LEVELS = {
    platform_superadmin: 5,
    company_admin:       4,
    superadmin:          4,
    teamadmin:           3,
    senior:              2,
    junior:              1,
  };
  ```
* Compares `ROLE_LEVELS[req.user.role]` against `ROLE_LEVELS[minRole]`. If the caller's level is lower, it halts the pipeline with `403 Insufficient permissions`.

### 7. `errorHandler(err, req, res, next)`
* **Location:** [`backend/middleware/errorHandler.js:7-31`](file:///Users/aditya/Documents/EVAL_2/backend/middleware/errorHandler.js#L7-L31)
* **Code Mechanism:**
  * Catches `err.name === 'ValidationError'` (Mongoose schema rule breach) $\to$ `400 Bad Request`.
  * Catches `err.code === 11000` (MongoDB unique index collision, e.g. duplicate email) $\to$ `409 Conflict`.
  * Catches `err.name === 'CastError'` (Malformed MongoDB `ObjectId`) $\to$ `400 Invalid ID format`.
  * Fallback $\to$ `err.status || 500` with clean sanitized JSON: `{ success: false, error: message }`.

---

## 6. SECURITY & ISOLATION DEEP DIVE

### 1. Multi-Tenant Architecture & Anti-IDOR Enforcement
* **What is IDOR?** Insecure Direct Object Reference occurs when an API allows a user to access or mutate a record belonging to another customer simply by changing the ID in the URL (e.g. `PATCH /api/incidents/companyB_id`).
* **How Soter Eliminates IDOR:**
  1. **Zero Client Trust:** The backend NEVER relies on `req.body.companyId` or `req.query.companyId`.
  2. In [`crudFactory.js:sanitizeBody()`](file:///Users/aditya/Documents/EVAL_2/backend/routes/crudFactory.js#L62-L72):
     ```javascript
     delete cleaned.companyId; // Client value is permanently stripped
     ```
  3. In [`crudFactory.js:POST`](file:///Users/aditya/Documents/EVAL_2/backend/routes/crudFactory.js#L215-L238):
     ```javascript
     if (req.user.role !== 'platform_superadmin') {
       data.companyId = req.user.companyId; // Injected from cryptographically signed JWT
     }
     ```
  4. In [`crudFactory.js:isTenantAllowed()`](file:///Users/aditya/Documents/EVAL_2/backend/routes/crudFactory.js#L157-L161):
     Before returning, updating, or deleting a document by ID, Soter verifies:
     ```javascript
     if (doc.companyId !== req.user.companyId) {
       return res.status(403).json({ success: false, error: 'Access denied.' });
     }
     ```
  5. **Orphan Record Guard:** If a record in the database has a null or missing `companyId`, regular tenant users are blocked (`403`); only `platform_superadmin` can view it.

### 2. Privilege Escalation Prevention
* **Attack Scenario:** A malicious company admin or junior developer attempts to upgrade themselves to `platform_superadmin` by sending `{ role: "platform_superadmin" }` in `POST /api/auth/signup` or `PATCH /api/users/:id`.
* **Defenses Implemented:**
  1. **Signup Guard** ([`auth.js:242-245`](file:///Users/aditya/Documents/EVAL_2/backend/routes/auth.js#L242-L245)): Blocked roles array prevents self-assigning any admin roles during signup.
  2. **User Update Guard** ([`users.js:70-86`](file:///Users/aditya/Documents/EVAL_2/backend/routes/users.js#L70-L86)):
     - Nobody can assign `platform_superadmin` through the user API.
     - Only `platform_superadmin` can assign `company_admin`.
     - Only `company_admin` and above can assign `teamadmin` or `superadmin`.

### 3. Server-Side Request Forgery (SSRF) Protection
* **Location:** [`backend/routes/proxy.js`](file:///Users/aditya/Documents/EVAL_2/backend/routes/proxy.js)
* **What is SSRF?** An attack where an attacker induces the server to make an HTTP request to an unintended destination (e.g., asking the backend to fetch `http://169.254.169.254/latest/meta-data/` to steal AWS IAM credentials, or querying internal microservices on `127.0.0.1` or `192.168.x.x`).
* **Soter's 5-Layer SSRF Defense:**
  1. **Protocol Whitelist:** Only `http:` and `https:` are permitted (`file://`, `gopher://`, `ftp://` are rejected).
  2. **Cloud Metadata & Dangerous Hostnames Blocklist:** Hostnames like `localhost`, `metadata.google.internal`, `169.254.169.254`, and `100.100.100.200` are blocked in $O(1)$ time via a `Set`.
  3. **RFC 1918 & Reserved IP Filter (`isPrivateOrReservedIP`):**
     * `10.0.0.0/8` (Private)
     * `172.16.0.0/12` (Private)
     * `192.168.0.0/16` (Private)
     * `127.0.0.0/8` (Loopback)
     * `169.254.0.0/16` (Link-local)
     * `100.64.0.0/10` (Carrier-grade NAT)
     * `224.0.0.0/4` (Multicast / Reserved)
  4. **IPv6 and IPv4-Mapped IPv6 Normalization:** Strips `::ffff:` prefixes to prevent bypassing IPv4 checks via IPv6 notation.
  5. **DNS Pre-Resolution Verification:** For domain names (e.g. `evil.com`), Soter uses `dns.lookup()` before issuing the request to ensure the resolved IP address does not point to an internal network address (preventing DNS Rebinding attacks).

---

## 7. COMPREHENSIVE API ENDPOINTS & PAYLOADS REFERENCE

### Authentication (`/api/auth`)

#### 1. User Login
* **Method & Path:** `POST /api/auth/login`
* **Access:** Public (Protected by `authLimiter`: 30 attempts / 15 min)
* **Request Payload:**
  ```json
  {
    "email": "admin@company.com",
    "password": "StrongPassword123!"
  }
  ```
* **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": "66f1a8...",
      "companyId": "66f1a7...",
      "name": "Jane Doe",
      "email": "admin@company.com",
      "role": "company_admin",
      "teamId": "66f1a9..."
    },
    "redirect": "dashboard.html"
  }
  ```
* **Error Responses:**
  * `400 Bad Request`: Missing email or password.
  * `401 Unauthorized`: Invalid credentials.
  * `403 Forbidden`: Company workspace is `pending`, `rejected`, or `inactive`.

#### 2. Register Company Workspace
* **Method & Path:** `POST /api/auth/register-company`
* **Access:** Public
* **Request Payload:**
  ```json
  {
    "companyName": "Acme Corp",
    "adminName": "John Doe",
    "adminEmail": "john@acme.com",
    "adminPassword": "SecurePassword123!",
    "website": "https://acme.com",
    "size": "50-200",
    "industry": "Fintech",
    "location": "New York, USA"
  }
  ```
* **Success Response (`201 Created`):**
  ```json
  {
    "success": true,
    "pending": true,
    "companyId": "66f2b4c10..."
  }
  ```

#### 3. Member Signup via Invite Code
* **Method & Path:** `POST /api/auth/signup`
* **Access:** Public
* **Request Payload:**
  ```json
  {
    "name": "Bob Smith",
    "email": "bob@acme.com",
    "password": "SecretPassword123!",
    "inviteCode": "ACME-2026-INVITE",
    "role": "junior"
  }
  ```
* **Success Response (`201 Created`):**
  ```json
  {
    "success": true,
    "token": "eyJhbGciOiJIUz...",
    "user": {
      "id": "66f3c...",
      "companyId": "66f2b4...",
      "name": "Bob Smith",
      "email": "bob@acme.com",
      "role": "junior"
    },
    "redirect": "dashboard.html"
  }
  ```

#### 4. Rotate Platform Superadmin Password
* **Method & Path:** `POST /api/auth/rotate-admin-password`
* **Access:** Protected (`platform_superadmin` only)
* **Headers:** `Authorization: Bearer <superadmin_token>`
* **Request Payload:**
  ```json
  {
    "currentPassword": "oldAdminPassword123",
    "newPassword": "newVeryStrongPassword2026!#"
  }
  ```
* **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Password rotated successfully. Please update your Render environment variable."
  }
  ```

---

### Core CRUD Collections (`/api/:collection`)
Supported collections: `incidents`, `services`, `teams`, `dependencyGraph`, `escalationLogs`, `auditLogs`, `inviteCodes`, `companies`.

All require Header: `Authorization: Bearer <token>`.

#### 1. List / Filter Collection
* **Method & Path:** `GET /api/:collection`
* **Query Params (Optional):** e.g., `?status=open&severity=critical`
* **Automatic Server Filter:** Injects `{ companyId: req.user.companyId }`
* **Success Response (`200 OK`):**
  ```json
  [
    {
      "id": "inc_001",
      "companyId": "66f2b4...",
      "title": "Payment Gateway 502 Errors",
      "serviceId": "srv_checkout",
      "severity": "critical",
      "status": "open",
      "escalationTier": "junior",
      "slaDeadline": "2026-10-28T04:00:00.000Z",
      "slaBreached": false,
      "createdAt": "2026-10-28T02:00:00.000Z"
    }
  ]
  ```

#### 2. Get Single Item
* **Method & Path:** `GET /api/:collection/:id`
* **ID Resolution:** Supports MongoDB `_id` (`66f...`) OR `legacyId` (`inc_001`).
* **Tenant Check:** Returns `403 Access Denied` if item belongs to another company.

#### 3. Create Resource
* **Method & Path:** `POST /api/incidents`
* **Request Payload:**
  ```json
  {
    "title": "Database Read Replicas Out of Sync",
    "serviceId": "srv_postgres",
    "severity": "high",
    "description": "Replication lag exceeded 60s",
    "slaDeadline": "2026-10-28T06:00:00.000Z"
  }
  ```
* **Success Response (`201 Created`):** Returns serialized document with assigned `id`.

#### 4. Update Resource (Partial)
* **Method & Path:** `PATCH /api/incidents/:id`
* **Request Payload:**
  ```json
  {
    "status": "acknowledged",
    "acknowledgedAt": "2026-10-28T02:15:00.000Z",
    "acknowledgedBy": "John Engineer"
  }
  ```
* **Success Response (`200 OK`):** Updated JSON document.

#### 5. Delete Resource
* **Method & Path:** `DELETE /api/incidents/:id`
* **Success Response (`200 OK`):** `{}`

---

### Outbound Health-Check Proxy (`/proxy`)
* **Method & Path:** `POST /proxy` or `GET /proxy?url=...`
* **Access:** Public (Intentionally public for browser-side health polling with SSRF protection)
* **Request Payload:**
  ```json
  {
    "url": "https://api.github.com/status",
    "method": "GET"
  }
  ```
* **Response Contract (Always HTTP 200 to prevent frontend crashes):**
  ```json
  {
    "status": 200,
    "statusText": "OK",
    "ok": true,
    "url": "https://api.github.com/status",
    "method": "GET",
    "error": null
  }
  ```
* **Response on SSRF Block / Timeout:**
  ```json
  {
    "status": 0,
    "statusText": "",
    "ok": false,
    "url": "http://169.254.169.254/latest/meta-data/",
    "method": "GET",
    "error": "SSRF block: Blocked hostname"
  }
  ```

---

## 8. FILE-BY-FILE & COMPONENT BREAKDOWN

### 1. `server.js`
* **Bootstrap Orchestrator:** Initializes Express, imports route modules, mounts global middlewares, establishes the MongoDB Atlas connection via `connectDB()`, executes `seedPlatformAdmin()`, and starts listening on `process.env.PORT || 5000`.
* **Legacy Path Compatibility:** Mounts both `/api/:collection` AND `/:collection` so the legacy static frontend continues functioning without code refactoring.

### 2. `config/db.js`
* **Mongoose Connection Manager:**
  * Contains `connectDB(opts)`.
  * **Production Guard Logic:** Detects if running under `NODE_ENV === 'test'`. If `test: true`, it verifies `TEST_MONGODB_URI` exists and is **NOT equal to** `MONGODB_URI`. This prevents tests from accidentally wiping production data.
  * Listens to connection events: `disconnected` and `error`.

### 3. `middleware/auth.js`
* Contains `authenticate`: validates bearer token, verifies JWT signature, queries MongoDB for fresh user record, attaches `req.user`.
* Contains `requireRole(minRole)`: numeric RBAC permission gate.

### 4. `middleware/errorHandler.js`
* Express centralized 4-parameter error sink. Formats error responses into uniform JSON shape `{ success: false, error: ... }`.

### 5. `routes/crudFactory.js`
* **Generic Router Factory:** Exports `createCRUDRouter(Model)` which automatically builds `GET`, `GET /:id`, `POST`, `PUT`, `PATCH`, and `DELETE` handlers for any Mongoose model while injecting multi-tenant company isolation.
* Contains `findByAnyId(Model, idStr)`: dual lookup supporting both legacy IDs and 24-char hex ObjectIds.
* Contains `serialize(doc)`: strips internal MongoDB markers `_id`, `__v`, and maps `legacyId` to `id`.

### 6. `routes/auth.js`
* Handles authentication lifecycle: `/login`, `/register-company`, `/signup`, `/rotate-admin-password`.
* Issues signed JWTs containing `{ id, role, companyId }`.

### 7. `routes/users.js`
* Specialized User management router. Extends basic CRUD with role validation, password hashing on updates, and mandatory exclusion of password hashes in JSON responses.

### 8. `routes/proxy.js`
* Outbound relay for service health checks. Implements domain resolution, IP blocklisting, and strict HTTP/HTTPS protocol validation to prevent SSRF.

### 9. `utils/seed.js`
* Automated idempotency script run at startup. Checks if a `platform_superadmin` exists; if missing, seeds the platform admin team and superadmin user with bcrypt hashing.

### 10. `scripts/migrate.js`
* Migration utility that reads legacy `db.json` data, validates references, hashes plaintext passwords, maps foreign keys, and bulk-inserts them into MongoDB Atlas collections.

---

## 9. DATABASE MODELS & MONGOOSE SCHEMAS

### 1. `User` Schema ([`models/User.js`](file:///Users/aditya/Documents/EVAL_2/backend/models/User.js))
* Fields:
  * `legacyId`: String, indexed (supports legacy mock data).
  * `companyId`: String, required, indexed (`'__platform__'` for superadmin).
  * `name`: String, required, trimmed.
  * `email`: String, required, trimmed, lowercase, unique index.
  * `password`: String, required (hashed).
  * `role`: Enum `['platform_superadmin', 'company_admin', 'superadmin', 'teamadmin', 'senior', 'junior']`.
  * `teamId`: String or null.
* Hooks & Methods:
  * `pre('save')`: Hashes password using bcrypt (12 rounds) if modified and not already hashed.
  * `comparePassword(candidate)`: Compares candidate plaintext password with stored hash.
  * `toJSON()`: Overridden to permanently delete `password` before serializing to HTTP response.

### 2. `Company` Schema ([`models/Company.js`](file:///Users/aditya/Documents/EVAL_2/backend/models/Company.js))
* Fields: `name`, `status` (`'pending'|'approved'|'rejected'|'inactive'`), `website`, `size`, `industry`, `location`, `adminName`, `adminEmail`, `createdAt`.

### 3. `Incident` Schema ([`models/Incident.js`](file:///Users/aditya/Documents/EVAL_2/backend/models/Incident.js))
* Fields: `companyId` (indexed), `title`, `description`, `serviceId`, `severity` (`'critical'|'high'|'medium'|'low'`), `status` (`'open'|'acknowledged'|'escalated'|'resolved'`), `escalationTier`, `assignedUserId`, `slaDeadline`, `slaBreached`, `isCrossTeam`.

### 4. `Service` Schema ([`models/Service.js`](file:///Users/aditya/Documents/EVAL_2/backend/models/Service.js))
* Fields: `companyId`, `teamId`, `name`, `healthEndpoint`, `checkMethod`, `checkIntervalSeconds`, `requestBody`, `status` (`'healthy'|'degraded'|'down'`), `lastError`.

### 5. `Team` Schema ([`models/Team.js`](file:///Users/aditya/Documents/EVAL_2/backend/models/Team.js))
* Fields: `companyId`, `name`, `description`, `memberIds` (Array of user IDs).

### 6. `DependencyEdge` Schema ([`models/DependencyEdge.js`](file:///Users/aditya/Documents/EVAL_2/backend/models/DependencyEdge.js))
* Directed dependency graph edge: `fromServiceId` depends on `toServiceId`.
* Unique compound index: `{ fromServiceId: 1, toServiceId: 1 }` prevents duplicate edges.

### 7. `InviteCode` Schema ([`models/InviteCode.js`](file:///Users/aditya/Documents/EVAL_2/backend/models/InviteCode.js))
* Fields: `companyId`, `code` (uppercase, unique), `createdBy`, `createdAt`.

### 8. `AuditLog` Schema ([`models/AuditLog.js`](file:///Users/aditya/Documents/EVAL_2/backend/models/AuditLog.js))
* Fields: `companyId`, `action`, `details`, `entityId`, `userName`, `actorRole`, `timestamp`.

### 9. `EscalationLog` Schema ([`models/EscalationLog.js`](file:///Users/aditya/Documents/EVAL_2/backend/models/EscalationLog.js))
* Fields: `companyId`, `incidentId`, `eventType` (`INCIDENT_CREATED`, `INCIDENT_ACKNOWLEDGED`, `INCIDENT_ESCALATED`, `INCIDENT_RESOLVED`, `CROSS_TEAM_NOTIFIED`, `SLA_BREACHED`), `userId`, `actorRole`, `timestamp`, `note`.

---

## 10. TOP 25 VIVA QUESTIONS & WINNING ANSWERS

#### Q1: What is the difference between Node.js and JavaScript?
> **Answer:** JavaScript is a programming language standardized by ECMAScript. Node.js is an asynchronous runtime environment that executes JavaScript outside the browser, powered by Chrome's V8 engine and the C++ Libuv library for system-level I/O.

#### Q2: How does Node.js handle concurrency if it is single-threaded?
> **Answer:** Node uses a single thread for executing JavaScript code via the Event Loop, but delegates heavy I/O operations (file system, network calls, DNS) to the OS kernel or Libuv's background thread pool. Once the operation finishes, a callback is pushed to the event queue and processed on the main thread without blocking other requests.

#### Q3: Why is MongoDB called a NoSQL / Document database?
> **Answer:** Unlike relational databases that store data in rigid rows and columns with foreign key constraints, MongoDB stores semi-structured data as flexible BSON (Binary JSON) documents. This supports nested arrays, embedded documents, and dynamic schema evolutions.

#### Q4: What is the role of Mongoose in this project?
> **Answer:** Mongoose acts as the Object Data Modeling (ODM) layer. It enforces schema validation, defines data types, indexes fields, manages lifecycle middleware hooks (`pre('save')`), and translates application objects to MongoDB collection queries.

#### Q5: What is the purpose of JWT and how is it structured?
> **Answer:** JWT provides stateless authentication. It consists of three Base64URL-encoded parts separated by dots: Header (algorithm), Payload (user ID, role, companyId), and Signature (`HMACSHA256(Header + Payload, Secret)`). The server verifies the signature to authenticate requests without performing database session lookups.

#### Q6: Why did you use `bcryptjs` with 12 salt rounds?
> **Answer:** `bcrypt` is an adaptive one-way hash function. The salt (random data) prevents rainbow table attacks. 12 rounds means $2^{12} = 4096$ iterations, balancing strong cryptographic resistance against GPU-accelerated brute-force attacks with fast server response times (~100-200ms per hash).

#### Q7: What is an Insecure Direct Object Reference (IDOR) and how is it prevented?
> **Answer:** IDOR happens when an attacker modifies a record identifier in a request to view or edit another user's data. We prevent IDOR by never trusting client-supplied `companyId`s; the backend extracts `companyId` directly from the validated JWT and verifies document ownership before every query, update, or deletion.

#### Q8: What is Server-Side Request Forgery (SSRF) and how does `/proxy` protect against it?
> **Answer:** SSRF occurs when an attacker tricks the server into sending HTTP requests to internal or private endpoints (e.g. AWS metadata `169.254.169.254` or `localhost`). Soter mitigates this by restricting protocols to HTTP/HTTPS, blocking known cloud metadata hostnames, resolving DNS records pre-flight, and rejecting all RFC 1918 private/loopback IP ranges.

#### Q9: What is the purpose of `express.json({ limit: '1mb' })`?
> **Answer:** It parses incoming JSON request bodies into `req.body`. The `1mb` limit prevents memory exhaustion Denial of Service (DoS) attacks from malicious oversized payloads.

#### Q10: Why did you use `app.disable('x-powered-by')`?
> **Answer:** To prevent exposing the `X-Powered-By: Express` response header, reducing information leakage and making it harder for automated scanners to fingerprint the backend technology stack.

#### Q11: How does Express middleware work?
> **Answer:** Middleware functions have access to `req`, `res`, and `next`. They form an onion-like pipeline. Each middleware can inspect or mutate the request, send a response early, or invoke `next()` to pass control to the subsequent middleware in the stack.

#### Q12: How do you handle errors in Express?
> **Answer:** Using a dedicated 4-parameter error middleware `(err, req, res, next)` at the end of the pipeline. In async routes, errors are caught with `try...catch` and forwarded to `next(err)`. The error handler maps Mongoose validation, cast, and duplicate key errors to clean HTTP status codes (400, 404, 409, 500).

#### Q13: Why did you use `'use strict';` in all backend files?
> **Answer:** It enables strict mode in CommonJS modules, preventing undeclared global variables, eliminating silent assignment failures, throwing errors on improper syntax, and securing the `this` reference.

#### Q14: What is the difference between `PUT` and `PATCH`?
> **Answer:** `PUT` replaces the entire resource document with the request payload. `PATCH` applies a partial update, modifying only the fields specified in the request body while preserving the rest.

#### Q15: What is CORS and why is wildcard `*` forbidden with credentials?
> **Answer:** Cross-Origin Resource Sharing is a browser security mechanism that restricts cross-origin HTTP requests. Under the W3C CORS specification, when `credentials: true` (cookies, Authorization headers) is set, browsers strictly disallow `Access-Control-Allow-Origin: *` to prevent malicious websites from harvesting credentialed private data.

#### Q16: How does Role-Based Access Control (RBAC) work in your code?
> **Answer:** In `backend/middleware/auth.js`, roles are mapped to numerical hierarchy levels: `platform_superadmin: 5`, `company_admin: 4`, `teamadmin: 3`, `senior: 2`, `junior: 1`. The `requireRole(minRole)` middleware compares the caller's level against the required threshold, granting or denying access with HTTP 403.

#### Q17: Why is `timestamps: false` set on the Mongoose schemas?
> **Answer:** Because the legacy database (`db.json`) used explicit fields like `createdAt`, `acknowledgedAt`, and `resolvedAt`. Leaving Mongoose default timestamps on would automatically inject `updatedAt` and override original timestamps during migration.

#### Q18: What is the difference between `User.findOne()` and `User.findById()`?
> **Answer:** `findById(id)` is a convenience helper for `findOne({ _id: id })`. It automatically converts the string into a Mongoose `ObjectId` and queries the primary index.

#### Q19: What does `.lean()` do in Mongoose queries?
> **Answer:** By default, Mongoose returns full Mongoose Documents equipped with internal tracking, getters, setters, and prototype methods. `.lean()` tells Mongoose to skip document hydration and return plain, lightweight JavaScript objects, reducing memory consumption and speeding up query performance by up to 5x.

#### Q20: How are unique indexes enforced in MongoDB?
> **Answer:** Via B-Tree indexes with `{ unique: true }` (e.g. `userSchema.index({ email: 1 }, { unique: true })`). When an insertion collides with an existing value, the database rejects the write and throws error code `11000`, which our error handler catches and returns as HTTP 409 Conflict.

#### Q21: What is the difference between authentication and authorization?
> **Answer:** Authentication verifies **who you are** (validating email/password and issuing a signed JWT in `authenticate`). Authorization verifies **what you are allowed to do** (checking roles and tenant scopes in `requireRole` and `crudFactory`).

#### Q22: How does the system prevent privilege escalation?
> **Answer:** In `backend/routes/users.js`, `validateRoleAssignment` checks that users cannot assign roles equal to or higher than their own rank. Furthermore, `platform_superadmin` cannot be assigned via the user API, and admin roles cannot be selected during open invite signups.

#### Q23: What does `process.env` do in Node.js?
> **Answer:** It is a global object injected by the Node runtime containing the user environment variables. The `dotenv` library parses the `.env` file and populates `process.env` on server startup.

#### Q24: Why is standard `function` syntax required for Mongoose hooks instead of arrow functions?
> **Answer:** Arrow functions inherit `this` lexically from the parent module scope. Mongoose `pre('save')` hooks and instance methods rely on dynamic binding where `this` refers to the specific Mongoose document instance being saved or checked.

#### Q25: How do you ensure the test database never affects production data?
> **Answer:** In `backend/config/db.js`, when running in test mode (`NODE_ENV === 'test'`), the connection logic verifies that `TEST_MONGODB_URI` is explicitly set and throws an exception if it is identical to `MONGODB_URI`. This prevents tests from ever executing against the live production database.
