# TINTALA

**Print Shop Job Order and Pricing System**

*Every print job, in its right place.*

> Case Study 14 — Node.js Application Development
> Academic Year 2026–2027

---

### Table of Contents

- [1. Project Overview](#1-project-overview)
- [2. Problem Statement, Objectives and Intended Users](#2-problem-statement-objectives-and-intended-users)
- [3. System Features](#3-system-features)
- [4. Technology Stack](#4-technology-stack)
- [5. System Architecture](#5-system-architecture)
- [6. Course Topics Map](#6-course-topics-map)
- [7. RESTful API Documentation](#7-restful-api-documentation)
- [8. External API Integration](#8-external-api-integration)
- [9. Installation and Run](#9-installation-and-run)
- [10. Environment Variables](#10-environment-variables)
- [11. Database Setup and Sample Data](#11-database-setup-and-sample-data)
- [12. Automated Testing](#12-automated-testing)
- [13. Deployment](#13-deployment)
- [14. AI Slop vs. Engineered Comparison](#14-ai-slop-vs-engineered-comparison)
- [15. AI Usage Disclosure](#15-ai-usage-disclosure)
- [16. Contributors](#16-contributors)

---

## 1. Project Overview

TINTALA is a web-based Print Shop Job Order and Pricing System designed to streamline print shop operations through automated pricing, digital job order management, payment processing, production tracking, QR claim verification, and sales analytics.

The system provides separate workspaces for owners, staff, and customers. Its interface follows a CMYK-inspired design system that reflects the printing industry while maintaining a consistent and responsive user experience.

- **Local Application:** http://localhost:3000
- **Repository:** https://github.com/henestydeguzman-arch/CS14-PrintShop
- **Deployment Platform:** Render
- **Public Deployment URL:** [https://cs14-printshop.onrender.com](https://cs14-printshop.onrender.com)
- **Deployment Status:** Existing Render Free deployment; professor-requested revisions are local to `feature/professor-revisions` and have not been deployed.

This project is intended for academic demonstration. Payment transactions use test-mode services and simulated demonstration records.

---

## 2. Problem Statement, Objectives and Intended Users

### Problem Statement

Small print and photocopy shops may experience difficulties in organizing customer requests, calculating printing costs, monitoring production progress, verifying payments, and maintaining sales records.

Manual processes may lead to misplaced order information, inconsistent pricing, delayed updates, and difficulty tracking business revenue.

TINTALA addresses these concerns by providing an organized digital workspace that integrates print job management, automatic pricing, payment verification, QR-based order collection, and descriptive sales analytics.

### Project Objectives

The system aims to:

1. Provide an organized platform for managing print job orders.
2. Automatically calculate printing and binding costs.
3. Implement role-based access for owners, staff, and customers.
4. Allow customers to submit documents and monitor printing requests.
5. Support digital payment processing and payment receipts.
6. Implement QR-based verification for secure order collection.
7. Provide daily, weekly, monthly, annual, and all-time sales reports.
8. Deliver email notifications for relevant order status updates.
9. Improve user experience through a consistent and responsive interface.
10. Verify system functionality through automated testing and manual evaluation.

### Intended Users and Role Permissions

#### Owner

- Monitor overall shop operations.
- Manage customer job orders.
- Update production statuses.
- Cancel eligible job orders.
- Delete eligible unpaid orders.
- Review payment history and receipts.
- Verify QR claim codes.
- Release paid and ready orders.
- Access advanced sales analytics.
- Review customer records.

#### Staff

- View and process job orders.
- Download authorized printing documents.
- Update production progress.
- Verify customer claim codes.
- Release eligible orders.
- Review daily sales summaries.
- Access authorized payment records.

#### Customer

- Register and log in.
- Submit print job requests.
- Upload printing documents.
- Configure printing and binding preferences.
- View automatic price estimates.
- Complete test-mode digital payments and verify existing checkout sessions through the automatic return flow or Verify Payment button.
- Track personal job orders.
- Access payment history and receipts.
- Generate claim QR codes for paid and ready orders.

#### Permission Matrix

| Functionality | Owner | Staff | Customer |
|---|:---:|:---:|:---:|
| Login and logout | Yes | Yes | Yes |
| Public account registration | No | No | Yes |
| Create authorized job orders | Yes | Yes | Yes |
| View all job orders | Yes | Yes | No |
| View personal orders | Yes | Yes | Yes |
| Update production status | Yes | Yes | No |
| Cancel orders | Yes | No | No |
| Delete eligible orders | Yes | No | No |
| Create payment checkout | No | No | Yes |
| Verify existing test-mode payment | No | No | Own order only |
| View all payment records | Yes | Yes | No |
| View personal payment records | Yes | Yes | Yes |
| Verify claim codes | Yes | Yes | No |
| Release eligible orders | Yes | Yes | No |
| Access daily sales | Yes | Yes | No |
| Access advanced sales reports | Yes | No | No |
| List customer records | Yes | Yes | No |
| Automatic printing of eligible orders | Yes | Yes | No |
| View printing history | Yes | Yes | No |
| Request reprint with a reason | Yes | Yes | No |
| Clear unresolved printing attempts | Yes | No | No |

Permissions are enforced through server-side authentication and authorization. Interface visibility is not the sole security mechanism.

---

## 3. System Features

### 3.1 Authentication

- Customer account registration.
- Password hashing using bcryptjs.
- Session-based authentication.
- Session regeneration after successful login.
- Role-based access control.
- Login and registration rate limiting.
- Secure logout and session destruction.
- Configurable one-click demonstration login for isolated academic environments, with server-side credential verification.

### 3.2 Job Order Management

- Unique job code generation.
- Document upload and authorized download.
- Supported formats: PDF, DOCX, JPG, JPEG, and PNG.
- Original uploaded filenames and file extensions are preserved during downloads.
- Existing records with missing or incorrect filename extensions are handled using the stored file extension.
- Maximum upload size: 20 MB.
- Automatic pricing calculation.
- Paper size and print type selection.
- Page and copy configuration.
- Binding options.
- Production status tracking.
- Status change logs.
- Protected order deletion.
- Expanded Owner and Staff overview with eight operational statistics.
- Daily order, sales, and release counts based on Philippine time (UTC+8).
- Automatic overview statistics refresh every 30 seconds.
- Active order queue separated from released and cancelled order records.
- Status filters with order counters.
- Order creation date and time displayed in Philippine time.
- Search by job code, customer name, document title, or filename.
- Date and payment status filters.
- Newest-first and oldest-first sorting.
- Pagination with 10, 25, or 50 records per page.
- NEW indicators for active orders created within the last hour.
- Order age indicators for active orders at least 24 hours old.
- Conditional claim QR visibility based on printing and payment status.
- Detailed order information and recorded status history for owners and staff.
- Automatic order update detection every 30 seconds with manual queue refresh.

Job order statuses:

```text
Pending → Processing → Ready → Released

Cancelled — terminal status
```

Released and cancelled orders cannot be reopened through the status update endpoint.

An order must have a verified completed payment and be ready for pickup before it can be released.

#### Automatic Document Printing

- Integrated Epson L3210 printing through QZ Tray.
- Automatically applies the requested paper size, copies, and print color.
- Supports A4, Letter, and Legal paper sizes.
- Validates PDF files and document page counts using PDF-lib.
- Supports Actual Size and Fit to Paper printing modes.
- Requires operator confirmation before printing.
- Restricts automatic printing to authorized owners and staff handling paid Processing orders.
- Stores printing attempts, submission results, and reprint reasons in SQLite.
- Requires owner review before clearing unresolved printing attempts.

Printer submission does not independently confirm successful physical output.

#### Owner Order Notifications

- Dedicated notification bell for the Owner Dashboard.
- Automatic detection of newly submitted printing jobs every 30 seconds while the dashboard is visible.
- Unread notification counter and pop-up alerts.
- Direct access to job order details through View Order.
- Mark all as read functionality.
- Optional notification sound.
- Duplicate notification prevention.
- Browser-based persistence of notification read status.
- Consistent CMYK notification design.

The notification feature uses the existing order API without
requiring additional database tables or backend endpoints.

### 3.3 Digital Payment Processing

TINTALA integrates Xendit Payment Sessions for hosted checkout.

Features include:

- Server-calculated payment amounts.
- Customer ownership validation.
- Hosted payment checkout.
- Verification of existing payment sessions.
- Payment session reuse where applicable.
- Webhook callback token verification.
- Payment amount and currency validation.
- Duplicate completed webhook protection.
- Payment history.
- Printable payment receipts.
- Test-mode payment reconciliation after checkout return or through the Verify Payment button.

Payment transaction statuses:

- PENDING
- COMPLETED
- EXPIRED
- FAILED

The payment status is stored separately from the production status.

Payment integration is intended for academic test-mode transactions only.

#### Secure Payment Reconciliation

The authenticated Xendit webhook remains the primary payment notification mechanism. The local revision adds an independent server-side verification path when a completed checkout has not yet been reflected in TINTALA.

- The customer dashboard automatically requests verification on checkout return and provides a manual Verify Payment button for an awaiting-payment order.
- `POST /api/orders/:id/payment-reconciliation` requires an authenticated customer who owns the order and is limited to five requests per minute per user in the current server process.
- The server retrieves the saved Xendit session and its associated payment using private test-mode credentials. It validates session, payment and payment-request identifiers, reference, currency, amount, successful payment status, captured amount and capture timestamps.
- An active or unverified checkout is not marked paid. A provider error leaves the payment unchanged.
- A conditional SQLite update records verified completion and the capture time; overlapping webhook and reconciliation requests do not repeat the completion update or receipt trigger.
- The dashboard refreshes its payment records after successful verification. Production status remains independent of payment status.

This fallback is limited to test-mode payments and does not implement refund management or a general settlement reconciliation system.

### 3.4 QR Claim Verification

The system generates QR claim codes using the goQR external API.

Customers can retrieve their claim QR code only when:

1. They own the associated job order.
2. Payment has been completed and verified.
3. The job order is marked Ready.

Owners and staff have a dedicated Claim Verification workspace supporting:

- Camera-based QR scanning.
- QR image upload.
- Manual claim code entry.
- Order eligibility verification.
- Authorized order release.

Previously released orders cannot be released again.

### 3.5 Email Notifications

TINTALA supports email notifications for relevant order events through two configurable email transports:

- Nodemailer with Brevo SMTP for local development.
- Brevo Transactional Email API over HTTPS for cloud deployment.

The EMAIL_PROVIDER configuration determines which transport is used. Email functionality depends on valid credentials, sender authorization, provider availability, and the EMAIL_ENABLED configuration.

The Brevo HTTPS API integration was successfully tested locally and on the live Render deployment on December 8, 2026.
Successful external email delivery must be verified separately from automated tests.

#### Unified CMYK Email Notifications

`src/services/emailTemplates.js` provides a shared HTML layout for the application-generated email notifications and payment receipts. The CMYK stripe, branding, information sections and footer are consistent across the email types; headings and content reflect the actual event.

- Customer job order confirmation and optional owner new-order notification.
- Customer production status updates, including Processing, Ready for Pickup, Released and Cancelled (and Pending when a status update is permitted).
- Payment receipts for newly verified completed test-mode payments.
- Dynamic values are HTML-escaped. Plain-text content is retained for email clients that need it.
- Order confirmations and status updates do not claim that an unpaid order has been paid. Existing event triggers, authorized recipients and business rules are retained.

#### Automated Payment Receipt Email

The revised local implementation generates a CMYK-themed HTML payment receipt using the same shared layout, consistent with the existing receipt interface.

- Includes customer, job order, payment reference, date, and amount details.
- Uses verified completed test-mode payment transactions.
- Attempts email delivery when a payment is newly recorded as completed through an authenticated Xendit webhook or successful server-side reconciliation.
- Prevents repeated receipt triggering from duplicate completion notifications or overlapping reconciliation requests.
- Uses the existing configurable email service and Brevo integration.
- Requires EMAIL_ENABLED=true and EMAIL_RECEIPTS_ENABLED=true.

Email submission and actual inbox delivery are verified separately. Failed receipt emails do not currently have a persistent retry queue.

### 3.6 Sales Analytics

TINTALA implements Descriptive Analytics using SQL aggregation and time-based data grouping.

The Owner Sales Reports module provides:

- Daily sales.
- Weekly sales.
- Monthly sales.
- Annual sales.
- All-time sales.
- Historical date filtering.
- Completed payment count.
- Number of paid orders.
- Average payment amount.
- Dynamic sales performance charts.
- Completed transaction history.

Reporting periods:

| Period | Coverage |
|---|---|
| Daily | Selected calendar date |
| Weekly | Monday through Sunday |
| Monthly | Selected calendar month |
| Yearly | January through December of the selected year |
| All-Time | All recorded eligible payments through the current date |

Sales reports use Philippine time (Asia/Manila, UTC+8).

Revenue is calculated from completed PHP payment records with valid stored payment identifiers and payment dates.

Pending, failed, expired, and unpaid transactions are excluded from revenue calculations.

SQL functions used include:

- SUM() — total revenue.
- COUNT() — number of completed payments.
- COUNT(DISTINCT ...) — number of paid orders.
- GROUP BY — time-based sales aggregation.
- WHERE — payment and date filtering.
- strftime() — calendar and time grouping.

Charts are custom-built using Vanilla JavaScript, HTML, and CSS without an external charting library.

The interface retrieves current database information when opened, refreshed, or filtered. It does not implement continuous real-time streaming or predictive analytics.

The transaction history displays up to the latest 100 matching records. Revenue totals include all eligible matching payments.

Reported revenue includes completed demonstration and test-mode payments. It does not represent actual cash revenue or net profit.

### 3.7 User Interface

- CMYK-inspired visual identity.
- Dedicated public landing page.
- Role-specific workspace navigation.
- Organized printing configuration forms.
- Dynamic price estimation.
- Loading skeletons.
- Empty and error states.
- Payment status indicators.
- Printable receipts.
- Dedicated Claim Verification module.
- Owner-only Sales Reports module.
- Responsive desktop and mobile layouts.


#### Transaction Table Pagination

Client-side pagination is implemented in the following interfaces:

- Customer Job Orders.
- Owner and Staff Job Queue.
- Paid Orders.
- Payment History.
- Sales Reports - Completed Transactions.

Pagination supports 10, 25, or 50 records per page and navigation controls. Sales totals remain independent of the currently displayed page.

Sales transaction pagination operates on records returned by the existing reporting API and does not remove its 100-transaction limit.

### 3.8 System Interface Evidence

The following existing engineering comparison screenshots show the implemented print job configuration and pricing interface. They are historical UI evidence, not new captures of the latest live deployment.

| Desktop interface | Mobile interface |
|---|---|
| ![Engineered desktop interface](public/images/comparison/after-desktop.png) | ![Engineered mobile interface](public/images/comparison/after-mobile.png) |

### 3.9 Live System Screenshots

The following screenshots were captured from the live academic demonstration on December 8, 2026. They show the deployed interface using sample accounts and test-mode transactions. Dashboard totals may differ across captures as demonstration activity changes. Checkout session identifiers and usable sample claim codes must be concealed in published evidence; verify redactions before committing.

#### Public homepage

The CMYK landing page introduces the print services and links to registration and login.

![Public homepage](docs/screenshots/homepage-live.png)

#### Login and sample accounts

The login page provides standard authentication and three sample account options for academic evaluation.

![Login and sample accounts](docs/screenshots/login-demo-accounts.png)

#### Customer dashboard

The customer workspace displays personal order summaries and navigation to new print requests, paid orders, and payment history.

![Customer dashboard](docs/screenshots/customer-dashboard.png)

#### New print job and automatic pricing

The uploaded sample image and print configuration produce a PHP 50.00 estimate in the order summary. The server determines the final amount.

![New print job and automatic pricing](docs/screenshots/customer-new-print-job.png)

#### Xendit test payment

The external eWallet mock payment page demonstrates the test-mode checkout; no real payment is processed.

![Xendit test payment](docs/screenshots/xendit-test-payment.png)

#### Payment receipt

A completed test payment produces a digital receipt. Payment completion and production status are tracked separately.

![Payment receipt](docs/screenshots/payment-receipt.png)

#### Staff overview

Staff can access job orders, claim verification, payment history, and daily operational summaries.

![Staff overview](docs/screenshots/staff-overview.png)

#### Owner overview

The owner workspace displays operational summaries and access to advanced sales reports.

![Owner overview](docs/screenshots/owner-overview.png)

#### Owner sales reports

The captured report shows PHP 3,272.00 in demonstration revenue and 25 completed payments, with period and date filters. These figures are a snapshot, not real revenue.

![Owner sales reports](docs/screenshots/owner-sales-reports.png)

#### QR claim verification

The camera-based claim scanner is active and displays a sample QR code. The screenshot documents the scanning interface; it does not by itself establish successful decoding or release.

![QR claim verification](docs/screenshots/owner-claim-verification.png)

For the original desktop and mobile before-and-after comparison, see [Section 14](#14-ai-slop-vs-engineered-comparison). The screenshots supplement, but do not replace, automated test evidence or separate REST-client testing.

### Pricing Calculation

The authoritative pricing service is located in:

`src/services/pricing.js`

#### Printing Rates

| Paper Size | Black and White | Colored |
|---|---:|---:|
| A4 | PHP 2.00 | PHP 10.00 |
| A3 | PHP 4.00 | PHP 20.00 |
| Letter | PHP 2.00 | PHP 10.00 |
| Legal | PHP 3.00 | PHP 15.00 |

Rates are calculated per printed page.

#### Binding Rates

| Binding Option | Cost per Copy |
|---|---:|
| None | PHP 0.00 |
| Soft Binding | PHP 35.00 |
| Hard Binding | PHP 80.00 |
| Spiral Binding | PHP 25.00 |

#### Pricing Formula

```text
Printing Cost =
Paper Rate × Color Multiplier × Pages × Copies

Binding Cost =
Binding Rate × Copies

Total Price =
Printing Cost + Binding Cost
```

#### Example Calculation

A4 black and white printing:

- Pages: 10
- Copies: 2
- Binding: Soft binding

```text
Printing Cost = 2 × 1 × 10 × 2
              = PHP 40.00

Binding Cost  = 35 × 2
              = PHP 70.00

Total Price   = PHP 110.00
```

#### Input Validation

- Paper size must be supported.
- Print type must be supported.
- Binding option must be supported.
- Page count must be an integer from 1 to 1,000.
- Copy count must be an integer from 1 to 500.
- Inherited object properties are rejected as pricing options.

The frontend displays an estimate, while the backend calculates the authoritative total.

### 3.10 Live Payment Workflow Evidence

The following evidence documents the December 8, 2026 test-mode payment for sample job `TN-DEMO-001` (Class Handout), amount PHP 4.00. No real money is involved.

#### Step 1 — Unpaid job order

The Customer workspace displays the unpaid order, its PHP 4.00 total, Pending production status, and Pay Now button.

![Unpaid job order and Pay Now button](docs/screenshots/pay-button.png)

#### Step 2 — Payment confirmation

The application asks the customer to confirm before opening the Xendit checkout.

![Payment confirmation dialog](docs/screenshots/payment-confirmation.png)

#### Step 3 — Xendit hosted checkout

The staging checkout displays the same job code and PHP 4.00 amount, with GCash selected as the e-wallet payment method.

![Xendit hosted test checkout](docs/screenshots/xendit-checkout.png)

#### Step 4 — Payment history

The payment history is the application's transaction record view. The screenshot file was reported present by the team; its contents have not been independently inspected here. The authenticated API response in [Section 7](#7-restful-api-documentation) separately confirms the completed PHP 4.00 transaction and a stored reference and payment identifier.

![Customer payment history](docs/screenshots/payment-history.png)

The earlier receipt and eWallet test screen in Section 3.9 are supplementary captures; they are not asserted to depict the same transaction. Payment completion does not automatically change the production status to Ready. Before publication, conceal checkout session identifiers, usable claim codes and any private customer information.

---

## 4. Technology Stack

| Layer | Technology |
|---|---|
| Programming Language | JavaScript |
| Runtime | Node.js 22+ |
| Backend Framework | Express.js 4 |
| Database | SQLite |
| Database Driver | better-sqlite3 |
| Frontend | HTML, CSS, Vanilla JavaScript |
| UI Design | CMYK custom design system |
| Authentication | bcryptjs |
| Session Management | express-session |
| Security Headers | Helmet |
| Rate Limiting | express-rate-limit |
| File Upload | Multer |
| Payment Provider | Xendit |
| QR Generation | goQR |
| QR Reading | html5-qrcode |
| Email Transport | Nodemailer |
| Email Service Provider | Brevo |
| Local Email Transport | Nodemailer (SMTP) |
| Cloud Email Transport | Brevo Transactional Email API (HTTPS) |
| Sales Analytics | SQL aggregation and descriptive analytics |
| Local Printing Integration | QZ Tray 2.3.0 |
| PDF Validation | PDF-lib 1.17.1 |
| Printer Driver | EPSON L3210 Series |
| Testing | node:test and node:assert/strict |
| Version Control | Git and GitHub |
| Deployment Platform | Render |


### Verified Local Dependency Versions

The following versions were reported by `node -v` and `npm list --depth=0` on December 8, 2026. They describe the local installation, not a separate inspection of the cloud dependency tree.

| Package | Installed Version |
|---|---|
| Node.js | 22.17.0 |
| express | 4.22.3 |
| better-sqlite3 | 11.10.0 |
| bcryptjs | 2.4.3 |
| express-session | 1.19.0 |
| express-rate-limit | 8.7.5 |
| helmet | 8.3.0 |
| multer | 2.5.0 |
| html5-qrcode | 2.3.8 |
| nodemailer | 10.6.3 |

### UI/UX Design System

TINTALA uses a CMYK-inspired visual identity.

#### Design Tokens

| Token | Color |
|---|---|
| Cyan | #00A9D6 |
| Magenta | #E83E8C |
| Yellow | #FFD43B |
| Ink Black | #18181B |
| Paper Background | #F5F3EE |
| White | #FFFFFF |
| Muted Text | #62626B |

#### Typography

- Space Grotesk for headings.
- Inter for interface text.

#### Design Enhancements

- Dedicated public landing page.
- Redesigned login and registration interfaces.
- Role-specific workspace navigation.
- Improved print job configuration.
- Live price estimation.
- Loading skeletons.
- Meaningful empty states.
- Payment status indicators.
- Printable receipts.
- Dedicated QR verification workspace.
- Custom sales charts and reporting filters.
- Responsive layouts.
- Improved architecture and comparison pages.

The Claim Verification module is separated from job orders, payment history, and sales reports to reduce redundant interface elements.

---

## 5. System Architecture

TINTALA follows a modular client-server architecture.

The application separates interface components, REST API routes, authentication middleware, controllers, services, and database operations.

```mermaid
flowchart TD
    U[Owner / Staff / Customer]
    UI[CMYK Web Interface]
    API[Express REST API]
    MW[Authentication and Middleware]
    CT[Application Controllers]
    SV[Application Services]
    DB[(SQLite Database)]
    FS[Uploaded Document Storage]
    XP[Xendit Payment API]
    QR[goQR API]
    EM["Brevo Email Service (SMTP / HTTPS API)"]
    QZ[QZ Tray on operator workstation]
    PR[Epson L3210 printer]

    U --> UI
    UI --> API
    API --> MW
    MW --> CT
    CT --> DB
    CT --> SV
    CT --> FS
    SV --> XP
    SV --> QR
    SV --> EM
    XP -->|Verified webhook| API
    UI -->|Confirmed PDF print| QZ
    QZ --> PR
```

### Architecture Components

| Component | Responsibility |
|---|---|
| Frontend | Interface, navigation, forms, charts, and user interaction |
| Routes | HTTP endpoint definitions and access restrictions |
| Middleware | Authentication, authorization, request logging, rate limiting, and error handling |
| Controllers | Job orders, users, payment transactions, and reports |
| Services | Pricing calculations, external QR generation, payment sessions and verification, shared CMYK templates, and email transport |
| Local Printing | PDF-lib validation, QZ Tray submission, workstation printer driver, and server-side print attempt history |
| Database | Persistent application records and relationships |
| File Storage | Uploaded printing documents |

### End-to-End Print Job Workflow

```mermaid
flowchart TD
    A[Customer signs in] --> B[Submit document and print configuration]
    B --> C[Server validates and calculates price]
    C --> D[Save job order and status log]
    D --> E[Customer requests Xendit test checkout]
    E --> F{Verified completed payment?}
    F -->|Yes| G[Payment record and receipt]
    F -->|No| H[Unpaid or incomplete payment]
    H --> E
    D --> I[Staff or Owner updates production status]
    I --> J[Ready for pickup]
    J --> K[Attempt email notification when enabled]
    J --> L{Paid and Ready?}
    G --> L
    L -->|Yes| M[Customer retrieves claim QR]
    L -->|No| N[Release remains blocked]
    M --> O[Owner or Staff verifies claim]
    O --> P[Authorized release and status log]
    G --> Q[Owner sales reports]
```

Payment status and production status are independent. Release requires both completed payment and Ready status; the diagram does not imply that payment must precede every production update. Email notification failure does not prevent authorized order operations.

### Automatic Printing and Receipt Workflow

1. Owner or staff opens an eligible paid Processing order.
2. The browser validates the PDF and prepares the requested printing configuration.
3. The operator reviews and confirms the printing settings.
4. Express validates the order and reserves a printing attempt in SQLite.
5. QZ Tray communicates with the installed workstation printer driver.
6. The browser reports the submission result to the server.
7. Staff verifies the physical output before marking the order Ready.

The receipt email follows a separate server-side flow:

Verified Xendit webhook or server-side reconciliation -> Newly completed payment -> Shared CMYK receipt template -> Email service -> Brevo HTTPS API or SMTP.

Order creation and permitted production status updates use the same CMYK email layout with notification-specific content. Email submission failures do not reverse completed payments or authorized job operations.

The printer runs on the operator workstation, not on the Render server.

### Sales Analytics Flow

```mermaid
flowchart TD
    A[Owner selects reporting period]
    B[GET /api/reports/sales]
    C[Owner authorization]
    D[Validate reporting period and date]
    E[Filter completed payment records]
    F[SQL aggregation]
    G[JSON response]
    H[Render summary cards and charts]

    A --> B --> C --> D --> E --> F --> G --> H
```

### One-Click Demonstration Login Flow

```mermaid
flowchart TD
    A[Select sample account]
    B[POST /api/auth/demo-login]
    C{Demo access and seeding enabled?}
    D[Validate allowed role and fixed demo account]
    E[Verify configured password using existing login logic]
    F[Regenerate and save authenticated session]
    G[Open role-based workspace]
    H[Reject request]
    A --> B --> C
    C -->|Yes| D --> E --> F --> G
    C -->|No| H
    D -->|Invalid or unavailable account| H
    E -->|Invalid credentials| H
```

The browser sends the selected role only. Existing authentication and rate-limiting controls remain in use. The configuration is not a data-isolation mechanism: enabling public Owner or Staff access grants visitors the permissions of those demonstration roles.

Additional architecture documentation:

- [System Architecture](docs/architecture.html)
- Application route: `/architecture`

### Project Structure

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
|   |   |-- cmyk-theme.css
|   |   |-- cmyk-dashboard.css
|   |   |-- cmyk-navigation.css
|   |   |-- cmyk-order.css
|   |   |-- cmyk-payment.css
|   |   |-- cmyk-qr.css
|   |   |-- cmyk-sales.css
|   |   |-- other interface styles
|   |-- js/
|   |   |-- app.js
|   |   |-- dashboard.js
|   |   |-- navigation.js
|   |   |-- sales.js
|   |   |-- print-service.js
|   |   |-- empty-state.js
|   |   |-- vendor/
|   |   |   |-- qz-tray.js
|   |   |   |-- pdf-lib.min.js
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
|   |   |-- authController.js
|   |   |-- jobController.js
|   |   |-- paymentController.js
|   |   |-- printController.js
|   |-- db/
|   |   |-- database.js
|   |   |-- seed.js
|   |-- middleware/
|   |   |-- auth.js
|   |   |-- errors.js
|   |   |-- logger.js
|   |   |-- rateLimiter.js
|   |-- routes/
|   |   |-- api.js
|   |-- services/
|   |   |-- emailService.js
|   |   |-- emailTemplates.js
|   |   |-- pricing.js
|   |   |-- qr.js
|   |   |-- xenditService.js
|   |-- utils/
|   |   |-- async.js
|   |-- app.js
|   |-- server.js
|
|-- test/
|   |-- api.test.js
|   |-- pricing.test.js
|   |-- qr.test.js
|   |-- claim.test.js
|   |-- payment.test.js
|   |-- demo-login.test.js
|   |-- document.test.js
|   |-- job-management.test.js
|   |-- printing.test.js
|   |-- receipt-email.test.js
|   |-- payment-reconciliation.test.js
|   |-- email-notifications.test.js
|   |-- comparison.test.js
|   |-- before-comparison.test.js
|
|-- docs/
|   |-- architecture.html
|   |-- QR_WORKFLOW.md
|   |-- test-results.txt
|   |-- screenshots/
|   |-- test-results/
|
|-- scripts/
|-- package.json
|-- package-lock.json
|-- .env.example
|-- .gitignore
|-- README.md
```

Generated databases, uploaded documents, dependencies, and private environment files should not be committed to the source repository.

---

## 6. Course Topics Map

| Course Topic | Implementation |
|---|---|
| Variables and constants | `src/services/pricing.js` — printing and binding rates |
| Operators and conditionals | `src/services/pricing.js` — price calculation and validation |
| Loops and arrays | `src/db/seed.js`, `public/js/dashboard.js` — sample data and interface rendering |
| Objects and object methods | `src/services/pricing.js` — pricing rate objects and report summaries |
| Functions and return values | `calculatePrice()` and `summarizeSales()` in `src/services/pricing.js` |
| Arrow functions | `public/js/dashboard.js`, `public/js/navigation.js` |
| Callbacks | `src/routes/api.js`, `src/controllers/authController.js` — file uploads and sessions |
| Promises and async/await | `src/services/xenditService.js`, `src/services/qr.js`, `src/services/emailService.js` |
| Error handling | `src/controllers/jobController.js`, `src/middleware/errors.js` |
| Input validation | `src/controllers/authController.js`, `src/controllers/jobController.js`, `src/services/pricing.js` |
| ES Modules | `src/app.js`, `src/server.js` — import/export modules |
| npm scripts | package.json |
| File system and path modules | `src/db/database.js`, `src/controllers/jobController.js` — database and document paths |
| REST API development | src/routes/api.js |
| HTTP methods and status codes | `src/routes/api.js`, `src/controllers/jobController.js` |
| Middleware | `src/middleware/auth.js`, `src/middleware/rateLimiter.js`, `src/middleware/logger.js` |
| External API integration | `src/services/xenditService.js`, `src/services/qr.js`, `src/services/emailService.js` — Xendit, goQR and Brevo |
| Database integration | `src/db/database.js` — SQLite and better-sqlite3 |
| Data aggregation | `src/controllers/jobController.js`, `public/js/sales.js` — sales analytics and chart display |
| Automated testing | `test/*.test.js` — node:test and strict assertions |
| Version control | Git and GitHub |

---

## 7. RESTful API Documentation

API base path:

`/api`

Most endpoints return JSON. File downloads and QR generation return binary data.

Authenticated requests use a session cookie.

### Authentication Endpoints

| Method | Endpoint | Description | Request Body | Example Result | Access |
|---|---|---|---|---|---|
| POST | /api/auth/register | Register a customer | name, email, password | Customer account created | Public |
| POST | /api/auth/login | Authenticate user | email, password | User session | Public |
| POST | /api/auth/demo-login | Authenticate a configured demonstration account | role | User session | Public, when explicitly enabled |
| POST | /api/auth/logout | End session | None | Logout confirmation | Public |
| GET | /api/auth/me | Retrieve current session | None | {"user":null} | Public |

### Job Order Endpoints

| Method | Endpoint | Description | Request Body | Example Result | Access |
|---|---|---|---|---|---|
| GET | /api/orders | List authorized orders | None | Order collection | Authenticated |
| GET | /api/orders/:id | Retrieve order | None | Order record | Authorized user |
| POST | /api/orders | Create print job | Order fields and optional multipart upload | Created order | Authenticated |
| PUT | /api/orders/:id/status | Update status | status, note | Updated order | Owner, Staff |
| DELETE | /api/orders/:id | Delete eligible order | None | 204 No Content | Owner |
| GET | /api/orders/:id/file | Download document | None | File response | Authorized user |
| GET | /api/orders/:id/qr | Generate claim QR | None | PNG image | Authorized user |
| GET | /api/claims/:code | Verify claim code | None | Claim eligibility information | Owner, Staff |

Customer access is restricted to authorized personal records.

Staff cannot cancel or delete orders. Release and deletion operations are subject to additional business rules.

### Printing Security Endpoints

| Method | Endpoint | Authorized Role |
|---|---|---|
| GET | /api/orders/:id/print-attempts | Owner, Staff |
| POST | /api/orders/:id/print-attempts | Owner, Staff |
| PUT | /api/orders/:id/print-attempts/:attemptId | Owner, Staff (requesting user) |
| POST | /api/orders/:id/print-attempts/:attemptId/clear | Owner |

### Payment Endpoints

| Method | Endpoint | Description | Request Body | Example Result | Access |
|---|---|---|---|---|---|
| POST | /api/orders/:id/payment-session | Create or reuse checkout | None required for amount | Payment URL and session ID | Owning customer |
| POST | /api/orders/:id/payment-reconciliation | Verify an existing test-mode payment | None | Verification result and payment status | Owning customer; 5 requests/minute per user |
| GET | /api/payments | Retrieve payment history | None | Payment collection | Authorized user |
| GET | /api/payments/:id/receipt | Retrieve completed payment receipt | None | Receipt record | Authorized user |
| POST | /api/webhooks/xendit/payment-session | Process payment event | Xendit event payload | Processing acknowledgement | Verified callback token |

### Management Endpoints

| Method | Endpoint | Description | Request Body | Example Result | Access |
|---|---|---|---|---|---|
| GET | /api/customers | List customers | None | Customer collection | Owner, Staff |
| GET | /api/reports/daily-sales | Daily revenue and order summary | None | Daily report | Owner, Staff |
| GET | /api/reports/sales | Advanced sales analytics | None; period and date query parameters | Sales report | Owner |

### Sales Analytics Query Examples

```text
GET /api/reports/sales?period=daily

GET /api/reports/sales?period=weekly

GET /api/reports/sales?period=monthly

GET /api/reports/sales?period=yearly

GET /api/reports/sales?period=all

GET /api/reports/sales?period=monthly&date=2026-11-01
```

### Example Login Request

```json
{
  "email": "customer01@tintala.demo",
  "password": "YOUR_DEMO_PASSWORD"
}
```

### Example Demo Login Request

Endpoint: `POST /api/auth/demo-login`

```json
{
  "role": "customer"
}
```

Allowed roles are `owner`, `staff`, and `customer`. The server selects the matching demonstration account; the request does not contain its email or password.

A successful response returns HTTP 200 and the authenticated user session. Invalid or missing roles return 400, disabled demo configuration returns 403, unavailable demo accounts return 404, incorrect configured credentials return 401, and missing production demo credentials return 503. Existing login rate limits apply (429).

### Example Authenticated Session Response

Illustrative HTTP 200 response after a successful login; the ID and name depend on the database.

```json
{
  "user": {
    "id": 41,
    "name": "Sample Customer",
    "email": "customer01@tintala.demo",
    "role": "customer"
  }
}
```

The session cookie must accompany subsequent authenticated requests. Password hashes and private credentials must not be included in the response examples.

### Create Job Order Request

Endpoint: `POST /api/orders`. Send `multipart/form-data` when attaching a document. A JSON request without an upload may provide a document name or description. The following fields correspond to the recorded job controller implementation.

| Field | Type | Description |
|---|---|---|
| title | Text | Required job title |
| fileName | Text | Document name; an uploaded filename may be used instead |
| printFile | File | Optional single supported document, up to 20 MB |
| paperSize | Text | A4, A3, Letter, or Legal |
| colorType | Text | black_white or colored |
| pages | Integer | 1–1,000 |
| copies | Integer | 1–500 |
| binding | Text | none, softbind, hardbind, or spiral; defaults to none |
| notes | Text | Optional printing instructions |
| customerId | Integer | Valid customer ID for authorized Owner/Staff creation; Customer requests use their own session ID |

Illustrative JSON request without a file upload:

```json
{
  "title": "Sample assignment",
  "fileName": "assignment.pdf",
  "paperSize": "A4",
  "colorType": "black_white",
  "pages": 10,
  "copies": 2,
  "binding": "softbind",
  "notes": "Sample academic print request"
}
```

The server calculates PHP 110.00 using the configured rates. A successful request returns HTTP 201 with `data` (the created order) and `pricing` (the calculated price details). Invalid inputs return HTTP 400 with an `error` message.

### Actual Live Payment API Response

Endpoint: `GET /api/payments` on the deployed TINTALA application, accessed in the browser with an authenticated Sample Customer session on December 8, 2026.

The observed response contains a `data` array. The following excerpt preserves selected actual fields from the completed test transaction; other fields, including session and payment identifiers, are omitted for publication.

```json
{
  "data": [
    {
      "id": 25,
      "job_order_id": 1,
      "amount": 4,
      "currency": "PHP",
      "status": "COMPLETED",
      "job_code": "TN-DEMO-001",
      "job_status": "Pending",
      "paid_at": "2026-12-08 11:22:54"
    }
  ]
}
```

The actual response also contains a non-empty `reference_id`, `session_id`, and `payment_id` for this transaction. It includes another seeded demonstration payment, which is omitted from the excerpt. The screenshot demonstrates the recorded payment state, not a separate REST-client test or independent inspection of the webhook request. The Pending production status is expected because payment and printing progress are separate.

![Actual live payment API response](docs/screenshots/payment-api-response.png)

### Manual REST API Verification Guide

Use Postman, Thunder Client, or another REST client against a controlled local test instance. Preserve the session cookie from login, then exercise `GET /api/auth/me`, `GET /api/orders`, and validation and not-found cases. Test role restrictions with separate sessions. Do not submit real documents or payment credentials. The automated tests verify selected API cases, but separate REST-client screenshots and recorded manual results have not been supplied.

### Example Status Update Request

```json
{
  "status": "Processing",
  "note": "Printing is in progress."
}
```

### Example Payment Session Response

Illustrative response:

```json
{
  "paymentUrl": "https://checkout.xendit.co/example",
  "sessionId": "example-session",
  "reused": false
}
```

### Example Sales Analytics Response

Illustrative response for a month without completed payments:

```json
{
  "data": {
    "period": "monthly",
    "selectedDate": "2025-01-01",
    "startDate": "2025-01-01",
    "endDate": "2025-01-31",
    "timezone": "Asia/Manila",
    "totalSales": 0,
    "paidTransactions": 0,
    "paidOrders": 0,
    "averagePayment": 0,
    "chart": [],
    "transactions": [],
    "transactionLimit": 100
  }
}
```

### HTTP Status Codes

| Status | Description |
|---|---|
| 200 | Successful request |
| 201 | Resource created |
| 204 | Successful deletion |
| 400 | Invalid request |
| 401 | Authentication required or invalid authorization token |
| 403 | Access denied |
| 404 | Resource not found |
| 409 | Resource state conflict |
| 429 | Too many requests |
| 500 | Internal server error |
| 502 | External payment service error |
| 503 | Payment session verification unavailable |

Standard error response:

```json
{
  "error": "A clear error message"
}
```

The authoritative endpoint definitions are maintained in:

`src/routes/api.js`

---

## 8. External API Integration

| External Service | Purpose | Credentials Required |
|---|---|---|
| [Xendit](https://www.xendit.co/) | Hosted test-mode checkout and payment verification | Test API key and webhook verification token |
| [goQR](https://goqr.me/api/) | Generate claim QR images | No API key for the integration used |
| [Brevo](https://www.brevo.com/) | Transactional email via HTTPS | Brevo API key and verified sender |
| Brevo SMTP | Local alternative email transport | SMTP username and credential; verified sender |

### Xendit Payment Sessions

Website: https://www.xendit.co/

Backend service:

`src/services/xenditService.js`

Controller:

`src/controllers/paymentController.js`

The application creates hosted checkout sessions using server-calculated amounts and retrieves existing payment session information when applicable.

Verified webhook events update stored payment records. The local reconciliation endpoint (`POST /api/orders/:id/payment-reconciliation`) also retrieves the saved session and associated payment through authenticated Xendit API requests before recording completion. It does not rely on the browser return URL as proof of payment.

Webhook endpoint:

`/api/webhooks/xendit/payment-session`

Only test-mode credentials should be used for academic demonstration.

### goQR

Website: https://goqr.me/api/

Backend service:

`src/services/qr.js`

Used to generate QR images from unique print job codes.

Authorization and claim eligibility checks are performed by TINTALA.

### Brevo Email API and Nodemailer

Official provider website: https://www.brevo.com/

Developer documentation: https://developers.brevo.com/

Backend service:

`src/services/emailService.js`

Used to support transactional email notifications through configurable SMTP and HTTPS API transports. Shared CMYK HTML templates are implemented in `src/services/emailTemplates.js`.

- Local development uses Nodemailer with Brevo SMTP.
- Cloud deployment uses the Brevo Transactional Email API over HTTPS.
- The HTTPS transport avoids the SMTP connection timeout encountered on Render Free.
- API credentials are stored securely through environment variables.
- Email failures are handled separately from core job order operations.
- Successful API responses return a message ID for logging and verification.

Successful delivery depends on the external service and hosting environment.

---

## 9. Installation and Run

### Prerequisites

- Node.js 22 or newer.
- npm.
- Git.
- Supported web browser.
- Development credentials for optional external services.

### Clone Repository

```bash
git clone https://github.com/henestydeguzman-arch/CS14-PrintShop.git
cd CS14-PrintShop/TINTALA
```

### Install Dependencies

```bash
npm install
```

### Create Environment File

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Linux or macOS:

```bash
cp .env.example .env
```

Only create the environment file if one does not already exist.

Configure private credentials locally.

### Initialize Demonstration Database

For a new, empty academic demonstration database:

```bash
npm run seed
```

The seed script is designed to avoid replacing an existing populated database.

Create a backup before performing database maintenance.

### Start Development Server

```bash
npm run dev
```

Open:

http://localhost:3000

### Start Application

```bash
npm start
```

The start command uses environment variables provided by the runtime.

For local development using the .env file, use `npm run dev`.

### npm Scripts

| Command | Purpose |
|---|---|
| npm install | Install application dependencies |
| npm start | Start application |
| npm run dev | Start development server with file watching |
| npm run seed | Initialize demonstration records |
| npm test | Run current automated test suite |
| npm run test:claim | Run claim and related integration tests |
| npm run test:demo | Run isolated demonstration login tests |
| npm run test:before | Run original baseline tests |
| npm run test:compare | Run comparative pricing tests |
| npm run test:email | Run five unified CMYK notification template tests (no actual email delivery) |
| npm run test:printing | Run printing security tests |
| npm run test:receipt | Run payment receipt email tests |
| npm run test:reconciliation | Run payment reconciliation and HTTP rate limiting tests |

### Application Pages

| Page | Route |
|---|---|
| Public Home Page | / |
| Login | /login.html |
| Customer Registration | /register.html |
| Workspace | /dashboard.html |
| Architecture | /architecture |
| Design Comparison | /compare |
| Receipt Page | /receipt.html |

Sales Reports and Claim Verification are role-specific modules within the workspace.

---

## 10. Environment Variables

The `.env.example` file documents the supported configuration variables.

| Variable | Purpose |
|---|---|
| PORT | Application listening port |
| NODE_ENV | Runtime environment |
| SESSION_SECRET | Private session signing secret |
| TRUST_PROXY | Enable configured reverse proxy trust |
| APP_BASE_URL | Public application base URL |
| DATA_DIR | Database storage directory |
| DB_FILE | SQLite database filename |
| UPLOAD_DIR | Uploaded document directory |
| ALLOW_DEMO_SEED | Enable automatic demo initialization when appropriate |
| ALLOW_PUBLIC_DEMO_LOGIN | Enable one-click demonstration login in an isolated academic environment; disabled by default |
| DEMO_PASSWORD | Configurable demonstration account password |
| XENDIT_SECRET_KEY | Private test-mode Xendit API key |
| XENDIT_WEBHOOK_TOKEN | Private webhook verification token |
| EMAIL_ENABLED | Enable email notifications |
| SMTP_HOST | SMTP server hostname |
| SMTP_PORT | SMTP server port |
| SMTP_USER | SMTP authentication username |
| SMTP_KEY | Private SMTP authentication credential |
| EMAIL_FROM_NAME | Email sender display name |
| EMAIL_FROM_ADDRESS | Email sender address |
| OWNER_NOTIFICATION_EMAIL | Owner notification recipient |
| EMAIL_TEST_TO | Recipient used for email testing |
| EMAIL_PROVIDER | Email transport selector: smtp or brevo-api |
| BREVO_API_KEY | Private Brevo API credential for HTTPS email requests |
| EMAIL_RECEIPTS_ENABLED | Enables automatic test-mode payment receipt emails when email notifications are also enabled |

### Security Precautions

- Never commit the actual .env file.
- Never publish private API credentials.
- Use a strong, private session secret.
- Rotate credentials that have been exposed.
- Use test-mode payment credentials.
- Do not commit databases containing personal information.
- Do not publish customer-uploaded files.
- Configure reverse proxy trust according to the hosting environment.
- Keep `ALLOW_PUBLIC_DEMO_LOGIN=false` by default. Enable public privileged demo access only on an isolated demonstration instance containing fictional records and non-confidential files.
- Do not accept real customer information or confidential uploads on a public privileged demo instance.

All 24 variable names in this table match the `.env.example` output supplied on December 8, 2026. Actual private environment values must not be published.

---

## 11. Database Setup and Sample Data

TINTALA uses SQLite with Write-Ahead Logging and foreign key enforcement.

Default database location:

`data/tintala.sqlite`

Default uploaded document directory:

`data/uploads/job-orders/`

### Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ JOB_ORDERS : owns
    USERS ||--o{ JOB_ORDERS : creates
    USERS ||--o{ STATUS_LOGS : changes
    JOB_ORDERS ||--o{ STATUS_LOGS : records
    JOB_ORDERS ||--o{ PAYMENT_TRANSACTIONS : receives
    JOB_ORDERS ||--o{ PRINT_ATTEMPTS : records
    USERS ||--o{ PRINT_ATTEMPTS : requests

    USERS {
        INTEGER id PK
        TEXT name
        TEXT email UK
        TEXT password_hash
        TEXT role
        TEXT created_at
    }

    JOB_ORDERS {
        INTEGER id PK
        TEXT job_code UK
        INTEGER customer_id FK
        INTEGER created_by FK
        TEXT title
        TEXT file_name
        TEXT file_path
        TEXT paper_size
        TEXT color_type
        INTEGER pages
        INTEGER copies
        TEXT binding
        REAL unit_price
        REAL total_price
        TEXT status
        TEXT notes
        TEXT created_at
        TEXT updated_at
    }

    STATUS_LOGS {
        INTEGER id PK
        INTEGER job_order_id FK
        INTEGER changed_by FK
        TEXT old_status
        TEXT new_status
        TEXT note
        TEXT created_at
    }

    PRINT_ATTEMPTS {
        INTEGER id PK
        INTEGER job_order_id FK
        INTEGER requested_by FK
        TEXT printer_name
        TEXT paper_size
        TEXT color_type
        INTEGER pages
        INTEGER copies
        TEXT status
        TEXT reprint_reason
        TEXT error_message
        TEXT created_at
        TEXT updated_at
        TEXT submitted_at
    }

    PAYMENT_TRANSACTIONS {
        INTEGER id PK
        INTEGER job_order_id FK
        TEXT reference_id UK
        TEXT session_id UK
        TEXT payment_id
        TEXT payment_link_url
        REAL amount
        TEXT currency
        TEXT status
        TEXT created_at
        TEXT updated_at
        TEXT paid_at
    }
```

### Database Tables

| Table | Purpose |
|---|---|
| users | User accounts, hashed passwords, and roles |
| job_orders | Printing requests, pricing, documents, and production status |
| status_logs | Records of production status changes |
| payment_transactions | Checkout sessions, payment identifiers, amounts, and payment status |
| print_attempts | Printing authorization, submission history, reprint reasons, and recovery records |

A job order may have multiple payment attempts, status logs, and printing attempts.

Sales analytics is derived from existing payment records without requiring a separate reporting table.

#### Printing History Table

The revised implementation adds a fifth application table named `print_attempts`.

| Field | Purpose |
|---|---|
| id | Primary key |
| job_order_id | Foreign key referencing job_orders.id |
| requested_by | Foreign key referencing users.id |
| printer_name | Selected printer |
| paper_size, color_type | Printing configuration |
| pages, copies | Requested printing quantity |
| status | RESERVED, SUBMITTED, UNKNOWN, CANCELLED, or CLEARED |
| reprint_reason | Reason for repeating a printing attempt |
| error_message | Failure details or recovery remarks |
| created_at, updated_at, submitted_at | Printing activity timestamps |

A partial unique index prevents multiple RESERVED or UNKNOWN attempts for the same job order.

### Database Integrity Verification

Local verification conducted on December 8, 2026.

| Verification | Result |
|---|---|
| SQLite integrity_check | OK |
| Foreign key violations | 0 |
| Record counts after restart | Retained |

### Database Persistence Results

| Table | Before Restart | After Restart |
|---|---:|---:|
| users | 65 | 65 |
| job_orders | 34 | 34 |
| payment_transactions | 8 | 8 |
| status_logs | 19 | 19 |
| Total | 126 | 126 |

These results demonstrate local record count retention across a server restart. They do not establish persistence across redeployments on an ephemeral hosting platform.

### Demonstration Dataset

The updated seed script generates fictional demonstration data for an empty database.

#### Seed Records

| Record Type | Count |
|---|---:|
| Owner accounts | 20 |
| Staff accounts | 20 |
| Customer accounts | 20 |
| Total users | 60 |
| Job orders | 32 |
| Simulated completed payments | 24 |
| Status logs | 80 |
| Sample PDF documents | 32 |

#### Job Order Distribution

| Production Status | Seed Count |
|---|---:|
| Pending | 8 |
| Processing | 8 |
| Ready | 8 |
| Released | 8 |

Demonstration payment records are simulated and do not represent actual financial transactions.

#### Verified Local Database Counts

| Role | Existing Accounts |
|---|---:|
| Owner | 20 |
| Staff | 20 |
| Customer | 25 |
| Total | 65 |

All three roles meet the minimum requirement of 20 sample accounts per role.

#### Demonstration Accounts

| Role | Email |
|---|---|
| Owner | owner01@tintala.demo |
| Staff | staff01@tintala.demo |
| Customer | customer01@tintala.demo |

Default local demonstration password:

`TintalaDemo123!`

The demonstration account password is configured through the server-side DEMO_PASSWORD environment variable.

#### One-Click Demonstration Login

The login page provides three sample account buttons:

- Sample Owner
- Sample Staff
- Sample Customer

Selecting a sample account automatically authenticates the corresponding demonstration user and opens the appropriate role-based workspace.

The frontend sends only the selected role to POST /api/auth/demo-login. The backend validates the configured demonstration account, verifies its password, regenerates the authenticated session, and applies existing login rate limits.

One-click demonstration access requires both ALLOW_DEMO_SEED and ALLOW_PUBLIC_DEMO_LOGIN to be enabled.

This feature is intended exclusively for isolated academic demonstration environments containing fictional records and non-confidential files. Public Owner and Staff demonstration access must remain disabled in environments containing real customer data.

No private demonstration passwords are embedded in the updated frontend JavaScript. One-click Owner, Staff, and Customer login, role-specific dashboards, normal login, and logout were manually verified on the live deployment on December 8, 2026, as reported by the development team. This is functional verification, not proof of customer data isolation.

Public demonstration deployments should contain fictional data only and use controlled access to privileged accounts.

#### Panel Demonstration Instructions

Open the [TINTALA login page](https://cs14-printshop.onrender.com/login.html). In an approved isolated demonstration environment, select the relevant sample account to open its workspace. Log out before switching roles. Use fictional records, non-confidential sample files, and Xendit test-mode transactions only. If one-click access is disabled, the instructor can use separately provided controlled test credentials. Do not publish the configured live password.

For isolated local testing, set `ALLOW_DEMO_SEED=true` and `ALLOW_PUBLIC_DEMO_LOGIN=true` in `.env`, and ensure `DEMO_PASSWORD` matches the password used when the sample accounts were seeded. Changing the environment variable does not update existing password hashes. Restart the development server after configuration changes.

Keep public privileged demo access disabled on the shared live deployment unless data isolation and the absence of private records are verified. Manual login remains available independently of the one-click feature.

### Seed Command and Record Count Verification

For a new, empty demonstration database, run:

```bash
npm run seed
```

The seed design provides at least 20 records in each application table. The historical local snapshot above recorded only 8 payment transactions and 19 status logs; it is not evidence that the current live database meets the minimum. Verify actual live counts before presentation without resetting or deleting existing records.

---

## 12. Automated Testing

TINTALA uses the Node.js built-in test runner and strict assertions.

Tests cover business logic, REST API behavior, external API mocking, payment verification, QR claim restrictions, descriptive sales analytics, and demonstration account authentication.

### Final Recorded Test Results

Latest automated testing conducted on December 14, 2026.

| Test Group | Passed | Failed |
|---|---:|---:|
| Previous automated test suite | 37 | 0 |
| Additional pricing and sales regression tests | 8 | 0 |
| Xendit mocked service tests | 11 | 0 |
| Business logic integration tests | 12 | 0 |
| Payment webhook tests | 8 | 0 |
| Sales analytics tests | 14 | 0 |
| Demo Login and Authentication | 10 | 0 |
| Document Upload and Download | 12 | 0 |
| Job Management and Order History | 10 | 0 |
| Printing Security (including parent test) | 16 | 0 |
| Receipt Email | 8 | 0 |
| Payment Reconciliation (including HTTP rate limiting) | 17 | 0 |
| Unified CMYK Email Notifications | 5 | 0 |
| **Total** | **168** | **0** |

**Recorded passing rate: 100%.**

Latest full local run: 168 passed, 0 failed, 0 cancelled, 0 skipped, 0 todo; four suites; duration 3,045.7372 ms (December 14, 2026).

#### Professor Revision Test Results

| Metric | Recorded Result |
|---|---:|
| Existing automated tests | 122 |
| Printing security tests including parent test | 16 |
| Receipt email tests | 8 |
| Payment reconciliation tests | 17 |
| Unified CMYK email notification tests | 5 |
| Total tests | 168 |
| Passed | 168 |
| Failed | 0 |
| Passing rate | 100% |

The printing security suite contains 15 individual test cases covering role permissions, payment validation, duplicate attempts, reprint requirements, persistent history, and owner recovery.

The automated tests simulate API requests and database operations; they do not independently verify physical printer output.

#### Receipt Email Verification

All eight receipt email tests passed, covering CMYK receipt generation, invalid payment rejection, HTML escaping, webhook authentication, payment amount validation, automatic receipt triggering, duplicate prevention, and disabled receipt configuration.

The tests use mocked Brevo requests and isolated SQLite records. They do not establish actual inbox delivery.

#### Payment Reconciliation Verification

All 17 reconciliation tests passed, covering authenticated ownership, session and payment matching, amount and currency validation, captured amount and timestamp validation, incomplete and failed payments, unavailable provider responses, repeat verification, overlapping webhook completion, test-mode restriction, and the HTTP rate limit (sixth request rejected with HTTP 429).

#### Unified CMYK Email Notification Verification

All five template tests passed, covering customer confirmation, optional owner notification, all job statuses, HTML escaping, and payment-only receipt compatibility.

Run `npm run test:printing`, `npm run test:receipt`, `npm run test:reconciliation`, or `npm run test:email` to execute the individual test suites. Run `npm test` for the combined suite. These tests use isolated records and mocked external services where applicable; they do not send real payment requests or prove actual email inbox delivery.

### Coverage Categories

- Positive business logic tests.
- Negative validation tests.
- Boundary value tests.
- Successful and rejected asynchronous operations.
- REST API response status codes.
- Mocked external QR requests.
- Mocked external payment requests.
- Payment webhook verification.
- Test-mode payment reconciliation, duplicate completion prevention and HTTP rate limiting.
- Unified CMYK email generation and HTML escaping.
- Printing eligibility, attempt history and recovery rules.
- Role-based access restrictions.
- Order deletion protection.
- Production status restrictions.
- QR claim eligibility.
- Historical sales calculations.
- Philippine timezone conversion.
- Invalid reporting period and date validation.
- Demonstration login role validation, configuration restrictions, credential verification, and authenticated session creation.

### Sales Analytics Verification

| Test Case | Recorded Result |
|---|---|
| All reporting periods | PASS |
| Historical daily sales | PASS |
| Monday-to-Sunday weekly sales | PASS |
| Monthly sales filtering | PASS |
| Annual sales filtering | PASS |
| All-time sales computation | PASS |
| Philippine timezone boundary | PASS |
| Empty reporting periods | PASS |
| Invalid reporting period | PASS |
| Invalid calendar date | PASS |
| Future reporting date | PASS |
| Staff access restriction | PASS |
| Customer access restriction | PASS |
| Unauthenticated access restriction | PASS |

### Demo Login Verification

| Test ID | Test Case | Expected HTTP Status | Recorded Result |
|---|---|---:|---|
| DL-01 | Sample Owner login | 200 | PASS |
| DL-02 | Sample Staff login | 200 | PASS |
| DL-03 | Sample Customer login | 200 | PASS |
| DL-04 | Invalid role | 400 | PASS |
| DL-05 | Missing role | 400 | PASS |
| DL-06 | Disabled public demo access | 403 | PASS |
| DL-07 | Disabled demo seeding configuration | 403 | PASS |
| DL-08 | Unavailable demo account | 404 | PASS |
| DL-09 | Incorrect configured password | 401 | PASS |
| DL-10 | Authenticated session verification | 200 | PASS |

The dedicated test file uses a temporary SQLite database and removes its test data after execution. These tests verify selected authentication behavior, not isolation of a public deployment from actual customer data.

```bash
npm run test:demo
```

### Run Current Tests

```bash
npm test
```

### Save Test Evidence

```powershell
npm test 2>&1 | Tee-Object -FilePath docs/test-results.txt
```

### Final Testing Evidence

- [Current test results](docs/test-results.txt)
- [Test result screenshot](docs/screenshots/test-results.png)

![Automated testing evidence](docs/screenshots/test-results.png)

### Historical Baseline Comparison

The original recorded comparison was conducted on December 5, 2026.

| Test Suite | Original | Engineered at Comparison |
|---|---:|---:|
| Original automated tests | 8/8 | 8/8 |
| Equivalent comparative pricing tests | 10/10 | 10/10 |
| Total | 18/18 | 18/18 |

These historical comparison results are preserved separately from the expanded current test suite.

### Comparative Pricing Tests

| ID | Test Case | Expected Result | Before | After |
|---|---|---|---|---|
| TC-01 | Standard A4 black and white | PHP 40.00 | PASS | PASS |
| TC-02 | A3 colored printing | PHP 400.00 | PASS | PASS |
| TC-03 | Soft binding per copy | PHP 110.00 | PASS | PASS |
| TC-04 | Zero pages | Rejected | PASS | PASS |
| TC-05 | Negative copies | Rejected | PASS | PASS |
| TC-06 | Decimal page count | Rejected | PASS | PASS |
| TC-07 | Invalid paper size | Rejected | PASS | PASS |
| TC-08 | Invalid binding | Rejected | PASS | PASS |
| TC-09 | Pages above 1,000 | Rejected | PASS | PASS |
| TC-10 | Copies above 500 | Rejected | PASS | PASS |

### Run Historical Comparison

```bash
npm run test:before
npm run test:compare
```

Historical evidence:

- [Original system tests](docs/test-results/before-test-results.txt)
- [Original comparative tests](docs/test-results/before-comparison-results.txt)
- [Engineered system tests](docs/test-results/engineered-test-results.txt)
- [Engineered comparative tests](docs/test-results/engineered-comparison-results.txt)

### Testing Limitations

Automated tests verify selected functions and API behavior.

Mocked tests do not independently certify external provider availability, live payment delivery, actual email delivery, browser rendering, or production deployment readiness.

---

## 13. Deployment

TINTALA is successfully deployed as a publicly accessible web application using Render's Free hosting plan.

### Public Deployment


**Recorded application deployment:** December 8, 2026, 2:28 PM (Philippine time), commit `71f1a56` (merged PR #7). Later documentation-only commits may have different identifiers.
- **Application Name:** TINTALA — Print Shop Job Order and Pricing System
- **Live URL:** https://cs14-printshop.onrender.com
- **Hosting Platform:** Render
- **Deployment Status:** Live
- **Hosting Plan:** Free
- **Deployment Region:** Singapore
- **Deployment Branch:** main
- **Deployment Method:** GitHub Auto-Deploy

### Deployment Configuration

| Configuration | Value |
|---|---|
| Service Type | Web Service |
| Runtime | Node.js |
| Node.js Version | 22.17.0 |
| Root Directory | TINTALA |
| Build Command | npm install |
| Start Command | npm start |
| Database | SQLite |
| Payment Provider | Xendit Test Mode |
| QR Code Generation | goQR API |
| QR Code Scanner | html5-qrcode |
| Cloud Email Provider | Brevo Transactional Email API |
| Email Transport | HTTPS |

### Deployment Requirements

- Node.js runtime and required npm dependencies.
- Secure session configuration.
- Environment variables configured through the Render Dashboard.
- Valid Xendit test-mode credentials and webhook configuration.
- Valid Brevo API key with transactional email permissions.
- Verified email sender configuration.
- SQLite database initialization and automatic demonstration data seeding.

Sensitive credentials are excluded from the repository and configured through environment variables.

### Render Deployment Procedure

1. Connect the GitHub repository to a Render Web Service using the `main` branch and `TINTALA` root directory.
2. Configure the Node.js runtime and the build/start commands shown above.
3. Set environment variables through Render's Environment settings, including a private session secret, database and upload paths, and public HTTPS base URL. Keep `.env` out of Git.
4. Configure Xendit test credentials and the verified webhook endpoint on the deployed HTTPS URL.
5. Configure the Brevo HTTPS API transport and verified sender. Do not expose provider credentials.
6. Enable fictional seed data only for the intended academic environment. Keep unrestricted privileged demo access disabled unless a genuinely isolated and controlled demonstration environment is available.
7. Deploy, inspect the application logs, and verify the main workflow, external API requests, and test payments. Record actual outcomes separately from local automated tests.

A redeployment or instance replacement can reset records and uploads on ephemeral storage. Automatic seeding is not a backup or recovery mechanism.

### Cloud Email Configuration

The deployed application uses the following email configuration:

| Variable | Value |
|---|---|
| EMAIL_ENABLED | true |
| EMAIL_PROVIDER | brevo-api |
| BREVO_API_KEY | Secure environment variable |
| EMAIL_FROM_NAME | TINTALA |
| EMAIL_FROM_ADDRESS | Verified sender email address |

Nodemailer SMTP remains available for local development by setting EMAIL_PROVIDER to smtp.

The HTTPS email integration was introduced to resolve SMTP connection timeouts encountered during deployment on Render Free.

### Deployment Verification

| Verification | Result |
|---|---|
| Public application deployment | Successful |
| Automatic database seeding | Successful |
| Customer workspace | Manually tested |
| Staff workspace | Manually tested |
| Owner workspace | Manually tested |
| Job order submission | Manually tested |
| Xendit hosted payment checkout | Test-mode PHP 4.00 checkout for TN-DEMO-001 captured |
| Live payment REST API | Completed PHP 4.00 transaction observed in GET /api/payments |
| Payment webhook integration | Tested in test mode |
| QR generation and claim verification | Manually tested |
| Sales analytics | Manually tested |
| Local Brevo HTTPS API | Successful |
| Live Brevo HTTPS API submission | Successful |
| Sample Owner, Staff, and Customer one-click login | Manually verified on the live deployment (team-reported) |
| Role-based dashboards, normal login and logout | Manually verified on the live deployment (team-reported) |
| Disabled demo access rejection | Manually verified before enabling demonstration access |
| Actual email inbox delivery (existing deployment) | Not independently confirmed |
| Public demo data isolation | Not independently verified |
| Automated regression tests | 168 passed, 0 failed (local revision branch) |

The live Brevo API integration was verified through successful message ID responses recorded in the Render application logs on December 8, 2026.

### Hosting Limitations

The application is hosted using Render's Free plan for academic demonstration purposes.

- The application may spin down during periods of inactivity.
- Initial requests after inactivity may experience startup delays.
- SQLite database files and uploaded documents are stored on an ephemeral filesystem.
- Locally stored records and uploaded documents may be lost after instance replacement or redeployment.
- Automatic database seeding restores fictional demonstration records when the database is empty, but does not recover previously submitted records.
- Payment processing uses Xendit Test Mode and does not involve real financial transactions.
- External integrations remain dependent on third-party service availability.

Persistent storage and additional production infrastructure would be required for long-term commercial operation.

### Public Deployment Status

Successfully deployed and accessible at:

https://cs14-printshop.onrender.com

### Security and Known Limitations

#### Implemented Security Controls

- bcryptjs password hashing.
- Server-side role authorization.
- Session regeneration after login.
- Session destruction during logout.
- HTTP-only session cookies.
- SameSite cookie configuration.
- Secure session cookies in production.
- Helmet security headers.
- Authentication rate limiting.
- Server-side demonstration account selection and password verification, with explicit configuration checks.
- Parameterized SQL queries.
- File type and size restrictions.
- Authorized document downloads.
- Server-side pricing validation.
- Payment webhook token verification.
- Payment amount and currency validation.
- Customer order ownership checks.
- Protected job deletion.
- QR claim eligibility checks.

#### Known Limitations

- Payment processing is intended for test-mode demonstration.
- Completed demo payments are included in displayed demo revenue.
- Sales analytics measures revenue, not net profit.
- Sales forecasting and predictive analytics are not implemented.
- Detailed sales history is limited to the latest 100 matching transactions.
- External APIs and email services require network connectivity and valid provider credentials.
- The deployed application uses Brevo HTTPS API instead of SMTP to avoid cloud hosting SMTP connection timeouts.
- Render Free uses ephemeral storage and may experience startup delays after inactivity.
- Email delivery depends on provider and hosting configuration.
- Local SQLite and uploaded documents require durable storage in production.
- The default session store is memory-based.
- Dedicated CSRF protection is not implemented.
- Content Security Policy is not enabled in the current Helmet configuration.
- The local reconciliation fallback verifies existing test-mode checkout payments only. Refund management, full settlement reconciliation and production financial processing remain outside the current scope.
- Automated testing does not cover every possible concurrent payment or recovery scenario.
- A full security audit and formal accessibility evaluation have not been conducted.
- Public one-click Owner and Staff access grants privileged permissions to visitors when enabled; configuration flags and rate limits do not isolate customer data. Keep this feature disabled on deployments containing real customer records or confidential files.
- One-click login was manually verified on the live deployment; public privileged access is not suitable for real customer data and should be disabled outside a controlled academic evaluation. Disable or restrict access to demo credentials as well when the demonstration ends.
- Each job order supports one document and one printing configuration. Customers with multiple documents must create separate orders. Multiple-document ordering is a future enhancement, not an implemented feature.

The current application is intended as an academic case study, not a certified production financial platform.

---

### Professor Revisions - Local Implementation Status

The automatic printing integration, printing security and history, extended pagination, secure test-mode payment reconciliation, automatic receipt emails and unified CMYK notification layout are implemented in the `feature/professor-revisions` development branch.

These revisions have not yet been verified on the public deployment. Local checkout-return payment verification and updated email testing were reported successful by the team. The final combined automated run recorded 168 passed and zero failed. Actual delivery of every notification type and physical output after the latest printing security changes are not independently established by the automated tests. The existing Render deployment and shared webhook configuration were not changed as part of this local revision.

Automatic printing requires an installed and running QZ Tray application, the Epson printer driver, and access to the supported local printer. Automatic printing currently requires a valid unlocked PDF.

Unsigned QZ Tray requests may require operator approval. A submitted print attempt does not guarantee successful physical output.

Printing history persists only while the underlying database is retained. The system does not prevent manual printing outside TINTALA.

## 14. AI Slop vs. Engineered Comparison

### Baseline Preservation

The original AI-generated implementation is preserved in:

`ai-slop/`

It serves as a baseline for source comparison, visual evaluation, and reproducible testing.

The baseline is not intended for public deployment.

### Selected Feature

Print Job Order Configuration and Automatic Price Calculation.

### Comparison Methodology

1. Preserve the original AI-generated implementation.
2. Review the baseline source code.
3. Identify interface and implementation limitations.
4. Apply engineered improvements.
5. Capture equivalent desktop and mobile screenshots.
6. Execute comparable automated tests.
7. Document actual results and engineering decisions.

### Desktop Comparison

| Before — Original AI | After — Engineered |
|---|---|
| ![Original desktop](public/images/comparison/before-desktop.png) | ![Engineered desktop](public/images/comparison/after-desktop.png) |

### Mobile Comparison

| Before — Original AI | After — Engineered |
|---|---|
| ![Original mobile](public/images/comparison/before-mobile.png) | ![Engineered mobile](public/images/comparison/after-mobile.png) |

Comparison viewport targets:

- Desktop: 1440 × 900.
- Mobile: 390 × 844.

### Engineering Quality Comparison

| Criterion | Original AI Baseline | Engineered TINTALA |
|---|---|---|
| Code Structure | Existing modular implementation | Expanded modular services and interface components |
| Pricing | Functional pricing calculation | Preserved formula with strengthened validation |
| Input Validation | Existing supported option and numeric checks | Explicit supported-property and boundary validation |
| Navigation | Original workspace interface | Role-specific module navigation |
| Security | Existing login and role middleware | Additional session and rate-limiting controls |
| Readability | Original modular implementation | Expanded separation of interface modules and service responsibilities; no formal readability score measured |
| Accessibility | Original interface; no formal audit recorded | Responsive interface and feedback improvements; keyboard, contrast and screen-reader compliance not formally certified |
| Performance | No controlled benchmark recorded | No controlled benchmark recorded; no quantitative speed improvement claimed |
| Payments | Baseline implementation | Expanded checkout and webhook verification; secure test-mode reconciliation and automatic receipt triggering |
| QR Collection | Original QR generation | Dedicated claim verification and release protection |
| Sales Reporting | Daily sales summary | Historical and descriptive sales analytics |
| Error Handling | Existing error responses | Expanded validation and interface feedback |
| Responsiveness | Original layouts | Improved responsive components |
| Testing | Original and comparative tests | Expanded current suite of 168 tests, including printing security, payment reconciliation, CMYK receipt and notification templates, demo authentication, document upload/download, Philippine midnight boundaries, dashboard statistics, order history, and role-based authorization |
| Documentation | Original project documentation | Architecture, ERD, APIs, and verification records |

### Pricing Integrity

The original pricing formula and supported printing rates were retained.

The current pricing service includes additional validation changes. Therefore, the original and current source files are not claimed to be identical.

An earlier hash comparison was recorded before the validation changes. It should not be interpreted as proof that the final source files remain identical.

Functional consistency is demonstrated through equivalent pricing test cases and regression testing.

No unmeasured performance improvement, complete security certification, or formal accessibility certification is claimed.

### Engineering Reflection

TINTALA demonstrates how AI-assisted development can be improved through manual source review, domain-specific design decisions, modular development, and reproducible testing.

The original pricing formula was retained while validation, interface organization, security controls, payment verification, QR claim processing, sales analytics, and documentation were enhanced.

The project emphasizes responsible AI-assisted development through evidence-based comparison and functional verification.

---

## 15. AI Usage Disclosure

ChatGPT was used as an AI-assisted development tool for:

- Initial implementation suggestions.
- Interface design.
- Feature development.
- Troubleshooting.
- Automated test preparation.
- Technical documentation.

The original AI-generated implementation was preserved for comparison.

Manual development activities included reviewing suggested code, integrating application modules, evaluating interface behavior, verifying database integrity, executing automated tests, and documenting actual results.

AI-generated suggestions were evaluated through source inspection and testing rather than being accepted as automatically correct.

Additional AI tools used by other group members should be disclosed according to their actual usage.

| Disclosed AI Tool | Use | Human Verification |
|---|---|---|
| ChatGPT | Development suggestions, UI/UX design, debugging, test preparation, and documentation | Source review, integration, manual verification, and automated testing |

No additional AI tools or named design skills are claimed without confirmation from the team.

---

## 16. Contributors

### Case Study 14 — Development Team

| Member Name | GitHub Username | Development Role | Actual Contributions |
|---|---|---|---|
| Matt Zacarias | [Mattzacarias](https://github.com/Mattzacarias) | Backend and Payment Integration | Xendit payment integration, job order management improvements, pull request merging, and repository integration. |
| Cyven John J. Pastrana | [cyvenpastrana-sys](https://github.com/cyvenpastrana-sys) | QR Integration, Job Management, and System Enhancement | QR claim verification, camera-based QR scanning, claim eligibility validation, secure order release, DOCX upload support, document download integrity, dashboard statistics, Philippine time handling, order queue organization, search and filtering, pagination, order activity timeline, automatic update detection, and 22 additional automated regression tests. |
| Henesty De Guzman | [henestydeguzman-arch](https://github.com/henestydeguzman-arch) | UI/UX, System Enhancement, Testing, and Deployment | Initial system implementation, CMYK interface design, customer registration, responsive layouts, comparative testing, security improvements, sales analytics, QR image scanning improvements, Xendit checkout validation, Brevo email integration, Render deployment, demo account authentication, automated testing, and technical documentation. |

### Contribution Summary

The development team collaborated on the implementation, enhancement, testing, documentation, and deployment of TINTALA.

Individual contributions are documented based on the repository's recorded development commits and merged pull requests. Git author names may differ from GitHub account usernames (for example, `cyvenjohn` and `cyvenpastrana-sys`); commit counts alone do not measure workload or prove individual ownership of every change. Team members should confirm their displayed names and assigned responsibilities before submission.

### Development Evidence

- [Commit History](https://github.com/henestydeguzman-arch/CS14-PrintShop/commits/main/)
- [Pull Requests](https://github.com/henestydeguzman-arch/CS14-PrintShop/pulls?q=is%3Apr+is%3Aclosed)
- [Project Repository](https://github.com/henestydeguzman-arch/CS14-PrintShop)

---

**TINTALA — Order. Print. Collect.**

Case Study 14 | Academic Year 2026–2027
