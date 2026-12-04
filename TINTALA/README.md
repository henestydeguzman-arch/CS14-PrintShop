# TINTALA
**Print Shop Job Order and Pricing System** — Every print job, in its right place.

**Live URL:** Pending deployment. Deploy this repository to Render and update this line.

## Problem statement, objectives and intended users
Small print and photocopy shops can lose job details and compute prices inconsistently during busy hours. TINTALA organizes job intake, calculates printing and binding prices, tracks production status and summarizes daily sales. Intended users are the shop owner, staff and customers.

## Features
- Role-based sign-in for owner, staff and customer.
- Combined landing and login page with one-click sample account sign-in.
- Job order intake with document name, paper size, print type, pages, copies and binding.
- Automatic price calculation and job code generation.
- Job queue and status tracking.
- Daily sales summary for owner and staff.
- Backend-generated QR claim code through goQR.
- System architecture page and UI comparison page.

Screenshots: add actual desktop and mobile screenshots under `docs/screenshots/` before submission.

## Tech stack
- JavaScript, Node.js 22+
- Express 4
- SQLite with better-sqlite3
- HTML, CSS, Tailwind CSS CDN
- bcryptjs, express-session, helmet
- Tests: Node.js built-in `node:test` and `node:assert`
- Deployment target: Render

## System architecture
See [System Architecture](docs/architecture.html) or open `/architecture` in the running app.

## Course topics map
| Topic | File and function |
|---|---|
| Variables, constants, data types, operators, conditionals | `src/services/pricing.js` — `calculatePrice()` |
| Loops and arrays | `src/db/seed.js` — loops creating sample accounts and orders |
| Objects and object methods | `src/services/pricing.js` — `PAPER_RATES`, `summarizeSales()` |
| Functions with parameters and return values | `src/services/pricing.js` — `calculatePrice()` |
| Arrow functions and callbacks | `public/js/dashboard.js` — event handlers and array callbacks |
| Node callback API | `src/middleware/logger.js` — `res.on('finish', callback)` |
| Async/await and Promises | `src/controllers/authController.js` — `login()`; `src/services/qr.js` — `getQrImage()` |
| `.then()`, `.catch()`, `.finally()` | `public/js/dashboard.js` — QR image request chain handles success, failure and cleanup. |
| Error handling and validation | `src/controllers/jobController.js`; `src/middleware/errors.js` |
| ES Modules | all `src/**/*.js` modules; `"type":"module"` in `package.json` |
| npm scripts | `package.json` |
| fs and path built-ins | `src/db/database.js` — creates data directory and resolves SQLite path |
| REST and HTTP methods | `src/routes/api.js` |
| Middleware | `src/app.js`, `src/middleware/` |
| Git/GitHub | group repository, branches and pull requests — complete with your own group workflow |

## RESTful API
All request and response bodies are JSON unless an endpoint returns a PNG QR image.

| Method | Path | Description | Request body | Response | Role |
|---|---|---|---|---|---|
| POST | `/api/auth/login` | Sign in | `{ "email":"...", "password":"..." }` | `{ "user": {...} }` | Public |
| POST | `/api/auth/logout` | Sign out | none | `{ "message":"..." }` | Signed in |
| GET | `/api/auth/me` | Current session | none | `{ "user": null or {...} }` | Public |
| GET | `/api/orders` | List visible jobs | none | `{ "data":[...] }` | All roles |
| GET | `/api/orders/:id` | Get one visible job | none | `{ "data":{...} }` | All roles |
| POST | `/api/orders` | Create job | title, fileName, paperSize, colorType, pages, copies, binding, notes | `201 { "data":{...}, "pricing":{...} }` | Signed in |
| PUT | `/api/orders/:id/status` | Change status | `{ "status":"Ready" }` | `{ "data":{...} }` | Owner, staff |
| DELETE | `/api/orders/:id` | Delete job | none | `204` | Owner |
| GET | `/api/customers` | Customer list | none | `{ "data":[...] }` | Owner, staff |
| GET | `/api/reports/daily-sales` | Daily sales totals | none | `{ "data":{...} }` | Owner, staff |
| GET | `/api/orders/:id/qr` | Get QR PNG | none | PNG image | Authorized owner/staff or owning customer |

Error format: `{ "error": "A clear message" }`. Main statuses include 200, 201, 204, 400, 401, 403, 404 and 500.

## External APIs
- [goQR](https://goqr.me/api/): generates QR claim codes for job orders; no key required. Backend service: `src/services/qr.js`. Requests use a five-second timeout. QR generation is available through `/api/orders/:id/qr`.
- No payment provider: TINTALA does not collect money.

## Installation and run
Requires Node.js 22 or newer.

```bash
npm install
cp .env.example .env
npm run seed
npm run dev
```
Open `http://localhost:3000`.

Presentation start command:

```bash
npm start
```

Tests:

```bash
npm test
```

To capture test output:

```bash
npm test > docs/test-results.txt
```

## Environment variables
| Variable | Purpose |
|---|---|
| `PORT` | Server port; defaults to 3000 |
| `SESSION_SECRET` | Secret used to sign session cookies |

## Database setup and sample data
SQLite database is created at `data/tintala.sqlite`. Run `npm run seed` to insert fictional sample records.

| Role | Sample accounts |
|---|---:|
| Owner | 20 |
| Staff | 20 |
| Customer | 20 |
| Job orders | 24 |

All demo accounts use the same password: `TintalaDemo123!`. Sample logins:
- Owner: `owner01@tintala.demo`
- Staff: `staff01@tintala.demo`
- Customer: `customer01@tintala.demo`

These are demonstration credentials only. Change the session secret and create private accounts before public deployment.

## Testing
Run `npm test`. Tests cover price computation, invalid and boundary inputs, sales summary, mocked QR API success/failure, login, validation and not-found API responses. Extend endpoint tests to cover each role and all CRUD operations before final presentation. Save output and screenshots in `docs/`.

## Deployment
Target platform: Render. Set build command `npm install`, start command `npm start`, and environment variables from `.env.example`. The SQLite file on an ephemeral free instance may not persist after restart/redeploy. For a durable public demo, use a persistent disk or migrate to a hosted database. Configure automatic seed-on-empty for a redeploy-safe demo before presentation.

## AI Slop vs. engineered comparison
Open `/compare`. The page currently contains illustrative before/after panels, not evidence screenshots. Replace them with your group's actual first draft and engineered screenshots at matching desktop and phone sizes. Complete the rubric comparison (code structure, readability, validation, error handling, security, accessibility, responsiveness, performance, tests and documentation), and run tests against both versions.

## AI usage disclosure
Disclose any AI tools actually used by your group and describe which code/design tasks were reviewed and tested. Do not claim tools you did not use.

## Contributors
Add each member's name, GitHub username and actual project role. Ensure each member commits from their own GitHub account, uses feature branches and opens reviewed pull requests.
