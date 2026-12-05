
# TINTALA

**Print Shop Job Order and Pricing System**

*Every print job, in its right place.*

> Case Study 14 — Node.js Application Development
> Academic Year 2026–2027

## Project Overview

TINTALA is a web-based Print Shop Job Order and Pricing System designed to simplify print shop operations by organizing customer requests, automatically calculating printing and binding costs, tracking production progress, and managing payment records.

The system provides separate workspaces for shop owners, staff, and customers. Its interface follows a CMYK-inspired design system that reflects the printing industry while providing a consistent and organized user experience.

**Local application:** http://localhost:3000

**Deployment target:** Render

**Public deployment:** Pending final verification.

---

## Problem Statement

Small print and photocopy shops may experience difficulties in managing customer requests, calculating printing prices consistently, monitoring job orders, and maintaining transaction records during busy operating hours.

Manual processes may result in misplaced order information, inconsistent pricing, delayed updates, and difficulty monitoring daily sales.

TINTALA addresses these concerns through an organized digital workspace for print job management, automated pricing, order tracking, and payment processing.

## Project Objectives

The system aims to:

1. Provide an organized platform for managing print job orders.
2. Automatically calculate printing and binding costs.
3. Provide role-based access for owners, staff, and customers.
4. Allow customers to configure and monitor their printing requests.
5. Support digital payment processing and payment receipts.
6. Provide daily sales and production status summaries.
7. Improve the user experience through a consistent and responsive interface.
8. Verify system functionality through automated testing and source code review.

---

## Intended Users

| User Role | Responsibilities |
|---|---|
| Owner | Monitor shop operations, manage job orders, review sales, and access authorized management functions. |
| Staff | Process customer requests, manage production queues, and update job order statuses. |
| Customer | Register, submit print requests, configure printing preferences, review prices, make payments, and track orders. |

---

## System Features

### Public Home Page

- Dedicated public landing page.
- Print service information.
- Printing and binding rates.
- Step-by-step ordering guide.
- Frequently asked questions.
- Login and customer registration.
- System architecture and design comparison navigation.

### Authentication

- Role-based login.
- Customer account registration.
- Password hashing.
- Session-based authentication.
- Role-specific workspaces.
- Logout functionality.
- Demonstration accounts for academic testing.

### Job Order Management

- Print document upload.
- Supported file formats: PDF, JPG, JPEG, and PNG.
- Paper size selection.
- Black and white or colored printing.
- Page and copy configuration.
- Binding selection.
- Automatic pricing.
- Job code generation.
- Production status tracking.

### Customer Workspace

- Personal dashboard.
- New print job form.
- Live price estimation.
- Job order records.
- Paid orders.
- Payment history.
- Payment receipt access.

### Owner and Staff Workspace

- Production overview.
- Job order queue.
- Order status management.
- Daily sales summaries.
- Authorized customer and order management.
- Role-based system navigation.

### Payment Processing

- Xendit payment integration.
- Payment session creation.
- Payment status synchronization through webhooks.
- Payment history.
- Printable payment receipts.

Payment functionality was verified using test-mode transactions. Production payment readiness requires separate verification.

### QR Claim Code

The system supports backend-generated QR claim codes through the goQR external service.

### Technical Documentation

- System Architecture page.
- AI Slop vs. Engineered Design comparison page.
- Desktop and mobile screenshot evidence.
- Automated testing records.

---

## Technology Stack

| Layer | Technology |
|---|---|
| Programming Language | JavaScript |
| Runtime | Node.js 22+ |
| Backend Framework | Express.js 4 |
| Database | SQLite with better-sqlite3 |
| Frontend | HTML, CSS, JavaScript |
| UI Design | CMYK custom design system |
| Authentication | bcryptjs and express-session |
| Security Middleware | Helmet |
| File Upload | Multer |
| Email Transport | Nodemailer |
| Payment Provider | Xendit |
| QR Code Service | goQR |
| Testing | Node.js built-in test runner and assertions |
| Version Control | Git and GitHub |
| Deployment Target | Render |

---

## System Architecture

TINTALA follows a client-server architecture with separated routes, controllers, middleware, services, and database access.

### Application Flow

```text
User
  |
  v
Web Browser
  |
  v
HTML / CSS / JavaScript Interface
  |
  v
Express REST API
  |
  v
Authentication and Middleware
  |
  v
Controllers and Services
  |
  v
SQLite Database
```

External services support QR generation, payment processing, and email delivery.

For additional architecture documentation, see:

- [System Architecture](docs/architecture.html)
- Application route: `/architecture`

---

## Project Structure

```text
TINTALA/
|
|-- ai-slop/
|   |-- public/
|   |-- src/
|   |-- test/
|   |-- package.json
|   |-- README.md
|
|-- public/
|   |-- css/
|   |-- js/
|   |-- images/
|   |   |-- comparison/
|   |-- index.html
|   |-- login.html
|   |-- register.html
|   |-- dashboard.html
|   |-- receipt.html
|   |-- compare.html
|
|-- src/
|   |-- controllers/
|   |-- db/
|   |-- middleware/
|   |-- routes/
|   |-- services/
|   |-- utils/
|   |-- app.js
|   |-- server.js
|
|-- test/
|   |-- api.test.js
|   |-- pricing.test.js
|   |-- qr.test.js
|   |-- comparison.test.js
|   |-- before-comparison.test.js
|
|-- docs/
|   |-- architecture.html
|   |-- test-results/
|
|-- scripts/
|-- package.json
|-- .env.example
|-- .gitignore
|-- README.md
```

Generated databases, dependencies, private environment files, and customer-uploaded documents are excluded from the intended source repository.

---

## Pricing Calculation

The backend pricing service is located in:

`src/services/pricing.js`

### Printing Rates

| Paper Size | Black and White | Colored |
|---|---:|---:|
| A4 | PHP 2.00 | PHP 10.00 |
| A3 | PHP 4.00 | PHP 20.00 |
| Letter | PHP 2.00 | PHP 10.00 |
| Legal | PHP 3.00 | PHP 15.00 |

Printing rates are calculated per page.

### Binding Rates

| Binding Option | Cost per Copy |
|---|---:|
| None | PHP 0.00 |
| Soft Binding | PHP 35.00 |
| Hard Binding | PHP 80.00 |
| Spiral Binding | PHP 25.00 |

### Pricing Formula

```text
Printing Cost =
Paper Rate × Color Multiplier × Pages × Copies

Binding Cost =
Binding Rate × Copies

Total Price =
Printing Cost + Binding Cost
```

### Input Validation

- Paper size must be supported.
- Print type must be supported.
- Pages must be a whole number between 1 and 1,000.
- Copies must be a whole number between 1 and 500.
- Binding type must be supported.

The frontend displays an estimated price, while the backend determines the authoritative order total.

---

## Course Topics Map

| Course Topic | Implementation |
|---|---|
| Variables, constants, and data types | `src/services/pricing.js` |
| Operators and conditionals | `calculatePrice()` |
| Loops and arrays | `src/db/seed.js` |
| Objects and object methods | `PAPER_RATES` and `summarizeSales()` |
| Functions and return values | `calculatePrice()` |
| Arrow functions and callbacks | `public/js/dashboard.js` |
| Node.js callback API | `src/middleware/logger.js` |
| Async/await and Promises | Authentication controllers and QR service |
| Promise chaining | QR request handling in the dashboard |
| Error handling | `src/middleware/errors.js` |
| Input validation | Job order controller and pricing service |
| ES Modules | JavaScript source modules and `package.json` |
| npm scripts | `package.json` |
| File system and path modules | Database directory and file handling |
| REST APIs and HTTP methods | `src/routes/api.js` |
| Middleware | `src/app.js` and `src/middleware/` |
| External API integration | goQR and Xendit |
| Automated testing | `test/` |
| Git and GitHub | Repository collaboration and feature branches |

---

## RESTful API

The application uses REST endpoints for authentication, job orders, reports, QR generation, and payments.

JSON is used for most requests and responses. Document upload requests may use multipart form data, while QR endpoints return image data.

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/login` | Sign in |
| POST | `/api/auth/register` | Register a customer account |
| POST | `/api/auth/logout` | Sign out |
| GET | `/api/auth/me` | Retrieve current session |

### Job Orders

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/orders` | List authorized job orders |
| GET | `/api/orders/:id` | Retrieve a specific job order |
| POST | `/api/orders` | Submit a print job |
| PUT | `/api/orders/:id/status` | Update production status |
| DELETE | `/api/orders/:id` | Delete an authorized job order |
| GET | `/api/orders/:id/qr` | Retrieve QR claim code |

### Management and Reports

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/customers` | List customers |
| GET | `/api/reports/daily-sales` | Retrieve daily sales summary |

### Payments

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/payments` | Retrieve authorized payment records |
| POST | `/api/orders/:id/payment-session` | Create a payment session |
| POST | `/api/webhooks/xendit/payment-session` | Receive verified payment session events |

Management operations are subject to server-side authentication and role authorization.

For complete and authoritative endpoint definitions, refer to `src/routes/api.js`.

### HTTP Responses

| Status | Description |
|---|---|
| 200 | Successful request |
| 201 | Resource created |
| 204 | Successful deletion without response body |
| 400 | Invalid request |
| 401 | Authentication required |
| 403 | Access denied |
| 404 | Resource not found |
| 500 | Internal server error |

Standard error response:

```json
{
  "error": "A clear error message"
}
```

---

## External API Integration

### goQR

Website: https://goqr.me/api/

Used to generate QR claim codes for print job orders.

Backend service:

`src/services/qr.js`

### Xendit

Website: https://www.xendit.co/

Used for payment session creation and payment status synchronization.

The payment workflow requires appropriate development credentials, callback token verification, and a reachable webhook endpoint.

The payment integration was tested in development/test mode.

### Brevo and Nodemailer

Brevo SMTP and Nodemailer support configured email delivery.

Email delivery depends on valid SMTP configuration. Successful delivery must be verified separately.

---

## Installation and Setup

### Prerequisites

- Node.js 22 or newer
- npm
- Git
- A supported web browser

### Install Dependencies

```bash
npm install
```

### Configure Environment Variables

For Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

For Linux or macOS:

```bash
cp .env.example .env
```

Only create the environment file if one does not already exist.

Configure the required development settings using `.env.example` as a reference.

Do not commit private environment variables or service credentials.

### Initialize Demonstration Data

For a new local demonstration database:

```bash
npm run seed
```

Do not run the seed command against a database containing important records without reviewing the seed script and creating a backup.

### Start Development Server

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

### Presentation Mode

```bash
npm start
```

### Application Pages

| Page | Route |
|---|---|
| Home Page | `/` |
| Login | `/login.html` |
| Customer Registration | `/register.html` |
| Workspace | `/dashboard.html` |
| System Architecture | `/architecture` |
| Design Comparison | `/compare` |

---

## Environment Configuration

| Variable | Purpose |
|---|---|
| `PORT` | Application server port |
| `SESSION_SECRET` | Secret used for session signing |
| `APP_BASE_URL` | Application base URL |
| `XENDIT_SECRET_KEY` | Payment provider authentication |
| `XENDIT_WEBHOOK_TOKEN` | Payment webhook verification |

Additional SMTP settings must follow the current environment configuration and `.env.example`.

### Security Precautions

- Never commit `.env`.
- Never publish payment provider secret keys.
- Never publish SMTP credentials.
- Use strong, private session secrets.
- Use test-mode payment credentials during demonstrations.
- Rotate credentials if they have been exposed.
- Restrict access to customer-uploaded files.
- Do not commit databases containing personal information.

---

## Database and Demonstration Accounts

The application uses SQLite.

Default database location:

`data/tintala.sqlite`

The original seed dataset contains fictional demonstration records.

| Record Type | Original Seed Count |
|---|---:|
| Owner accounts | 20 |
| Staff accounts | 20 |
| Customer accounts | 20 |
| Job orders | 24 |

Actual database counts may change as new accounts and orders are created.

### Demo Accounts

| Role | Email |
|---|---|
| Owner | owner01@tintala.demo |
| Staff | staff01@tintala.demo |
| Customer | customer01@tintala.demo |

Demonstration password:

`TintalaDemo123!`

These accounts are intended only for controlled academic demonstrations. Do not enable publicly accessible privileged demo accounts in a production environment.

---

## UI/UX Design System

TINTALA uses a CMYK-inspired visual identity.

| Design Token | Color |
|---|---|
| Cyan | `#00A9D6` |
| Magenta | `#E83E8C` |
| Yellow | `#FFD43B` |
| Ink Black | `#18181B` |
| Paper Background | `#F5F3EE` |
| White | `#FFFFFF` |
| Muted Text | `#62626B` |

### Typography

- Space Grotesk for headings.
- Inter for interface text.

### Design Enhancements

- Dedicated public landing page.
- Improved login and registration interfaces.
- Role-based workspace navigation.
- Customer-focused sidebar.
- Organized job order form.
- Live printing price estimation.
- Loading skeletons.
- Meaningful empty states.
- Payment status indicators.
- Printable receipt interface.
- Responsive layouts.
- Improved architecture and comparison pages.

Technical documentation links are available through the public Home Page. The customer sidebar focuses on print ordering and payment-related tasks.

---

## AI Slop vs. Engineered Design

### Baseline Preservation

The original AI-generated TINTALA source was preserved before manual enhancements.

The baseline is stored in:

`ai-slop/`

This directory serves as a reference for source review, visual comparison, and reproducible testing.

The original baseline is not intended for public deployment.

### Comparison Methodology

The comparison uses:

1. The original AI-generated project.
2. The enhanced TINTALA implementation.
3. Desktop and mobile screenshot evidence.
4. Source code inspection.
5. Equivalent automated test cases.
6. Documented engineering decisions.

### Selected Feature

Print Job Order Configuration and Automatic Price Calculation.

### Desktop Comparison

| Before — Original AI | After — Engineered |
|---|---|
| ![Original desktop interface](public/images/comparison/before-desktop.png) | ![Engineered desktop interface](public/images/comparison/after-desktop.png) |

### Mobile Comparison

| Before — Original AI | After — Engineered |
|---|---|
| ![Original mobile interface](public/images/comparison/before-mobile.png) | ![Engineered mobile interface](public/images/comparison/after-mobile.png) |

Comparison viewport targets:

- Desktop: 1440 × 900
- Mobile: 390 × 844

### Engineering Quality Comparison

| Criterion | Original AI Baseline | Engineered TINTALA |
|---|---|---|
| Code Structure | Existing modular controllers, services, and middleware. | Retained modular backend with additional dedicated UI styles and scripts. |
| Readability | Functional source code with descriptive service names. | Organized interface components and documented design sections. |
| Validation | Existing pricing and numerical input validation. | Original validation retained with expanded verification and interface feedback. |
| Error Handling | Existing API validation and not-found responses. | Existing behavior retained with additional visual feedback. |
| Security | Existing authentication and role middleware. | Existing controls retained alongside additional application features; full security audit remains separate. |
| Accessibility | Original interface without recorded formal accessibility audit. | Focus indicators, ARIA attributes, accessible controls, and reduced-motion styles. |
| Responsiveness | Original desktop and mobile interface evidence. | Adaptive layouts and responsive navigation. |
| Performance | No controlled benchmark recorded. | Loading feedback improved; no measured speed improvement claimed. |
| Tests | Eight existing tests and ten equivalent comparison tests passed. | Eighteen test executions passed, including expanded pricing coverage. |
| Documentation | Original project documentation. | Enhanced architecture, screenshot evidence, comparison page, and test records. |

### Pricing Integrity Verification

A SHA-256 file hash comparison confirmed that the original and current pricing service files are identical.

```powershell
(Get-FileHash ai-slop/src/services/pricing.js).Hash -eq (Get-FileHash src/services/pricing.js).Hash
```

Actual result:

```text
True
```

This demonstrates that the original pricing algorithm was preserved.

The engineering improvements focus on the user interface, navigation, additional system features, documentation, and expanded testing rather than changing an already functional pricing algorithm.

---

## Automated Testing

TINTALA uses the Node.js built-in test runner and strict assertions.

### Original Automated Test Coverage

- API validation and not-found responses.
- Black and white printing calculation.
- Negative page count rejection.
- Maximum supported page count.
- Binding cost per copy.
- Sales and status summaries.
- Successful QR service responses.
- Unsuccessful QR service responses.

### Verified Testing Results

Testing was conducted on December 5, 2026.

| Test Suite | Before | After |
|---|---:|---:|
| Original automated tests | 8/8 | 8/8 |
| Equivalent comparative pricing tests | 10/10 | 10/10 |
| Total passed | 18/18 | 18/18 |
| Failed | 0 | 0 |
| Success rate | 100% | 100% |

The counts represent the original and additional test executions for each version.

### Comparative Pricing Test Results

| ID | Test Case | Expected Result | Before | After |
|---|---|---|---|---|
| TC-01 | A4 black and white, 10 pages, 2 copies | PHP 40.00 | PASS | PASS |
| TC-02 | A3 colored, 10 pages, 2 copies | PHP 400.00 | PASS | PASS |
| TC-03 | A4 black and white with soft binding | PHP 110.00 | PASS | PASS |
| TC-04 | Zero pages | Rejected | PASS | PASS |
| TC-05 | Negative copies | Rejected | PASS | PASS |
| TC-06 | Decimal page count | Rejected | PASS | PASS |
| TC-07 | Invalid paper size | Rejected | PASS | PASS |
| TC-08 | Invalid binding option | Rejected | PASS | PASS |
| TC-09 | Page count above 1,000 | Rejected | PASS | PASS |
| TC-10 | Copy count above 500 | Rejected | PASS | PASS |

### Run Engineered Tests

```bash
node --test test/api.test.js test/pricing.test.js test/qr.test.js test/comparison.test.js
```

### Run Original Baseline Tests

```bash
node --test ai-slop/test/api.test.js ai-slop/test/pricing.test.js ai-slop/test/qr.test.js
```

### Run Original Comparative Pricing Tests

```bash
node --test test/before-comparison.test.js
```

The baseline database is isolated under `ai-slop/data/`.

### Testing Evidence

Recorded test outputs:

- [Original system tests](docs/test-results/before-test-results.txt)
- [Original comparative tests](docs/test-results/before-comparison-results.txt)
- [Engineered system tests](docs/test-results/engineered-test-results.txt)
- [Engineered comparative tests](docs/test-results/engineered-comparison-results.txt)

### Testing Interpretation

Both implementations passed the equivalent automated pricing cases.

The results demonstrate functional preservation while the application interface and system features were enhanced.

These tests do not constitute a complete security audit, accessibility certification, payment certification, or controlled performance benchmark.

---

## Deployment

Target platform: Render.

Suggested configuration:

| Setting | Value |
|---|---|
| Runtime | Node.js |
| Build Command | `npm install` |
| Start Command | `npm start` |

Configure environment variables through the hosting provider's environment settings.

SQLite persistence and uploaded document storage must be considered when deploying to an ephemeral hosting environment.

For durable deployment, use appropriate persistent storage or a supported hosted database.

A temporary ngrok tunnel may be used for controlled development webhook testing. It should not be treated as a permanent production deployment.

---

## Security and Known Limitations

- Payment verification was conducted in test mode.
- Production payment processing requires further verification.
- External APIs require network connectivity.
- SMTP delivery depends on valid provider configuration.
- SQLite and uploaded files require persistent storage in production.
- Full accessibility and security audits remain separate activities.
- Automated tests cover selected functions and API behavior, not every possible application workflow.
- Public demo credentials must not be used in production.

---

## AI Usage Disclosure

ChatGPT was used as an AI-assisted development tool for interface design, code suggestions, troubleshooting, test preparation, and technical documentation.

The original AI-generated implementation was preserved for comparison.

Manual development activities included reviewing proposed changes, integrating interface components, testing system behavior, verifying pricing consistency, and documenting actual results.

AI-generated suggestions were not treated as automatically correct. Automated tests and manual verification were used to assess selected implementation behavior.

Additional AI tools used by other group members should be disclosed according to their actual usage.

---

## Contributors

Case Study 14 Development Team

| Member | GitHub Username | Actual Contribution |
|---|---|---|
| To be completed | To be completed | Project leadership |
| To be completed | To be completed | Backend development |
| To be completed | To be completed | Database and API integration |
| To be completed | To be completed | UI/UX design and development |
| To be completed | To be completed | Testing and documentation |

Replace these entries with the actual team members and verified contributions before submission.

---

## Engineering Reflection

TINTALA demonstrates how AI-assisted development can be supported by manual review, domain-specific design decisions, structured development, and reproducible testing.

The original implementation already provided functional pricing behavior. Rather than replacing correct functionality unnecessarily, the enhanced implementation preserved the pricing service while improving the user interface, navigation, application features, and documentation.

The project emphasizes responsible AI-assisted development through evidence-based comparison and verification.

---

**TINTALA — Order. Print. Collect.**

Case Study 14 | Academic Year 2026–2027
