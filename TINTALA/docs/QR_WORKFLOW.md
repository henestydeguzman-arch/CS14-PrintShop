# TINTALA — QR Claim Workflow

## 1. Overview

The QR Claim Workflow improves the collection and release of completed print job orders. Customers can present their QR claim codes, while owners and staff can verify order information before releasing printed documents.

## 2. Technologies Used

| Technology | Purpose |
|---|---|
| Node.js | Backend runtime |
| Express.js | REST API and routing |
| SQLite | Order and payment record storage |
| goQR API | QR code generation |
| html5-qrcode | Camera-based QR scanning |
| JavaScript | Client-side verification |
| HTML and CSS | User interface |
| Node.js Test Runner | Automated testing |

## 3. User Roles

### Customer

- View eligible QR claim codes.
- Download QR claim images.
- Present claim codes during order collection.
- View order and payment status.

### Owner and Staff

- Scan customer QR codes using a camera.
- Enter claim codes manually.
- Verify customer and print job information.
- Check payment and printing status.
- Confirm and release eligible orders.

## 4. QR Claim Process

1. The customer submits a print job order.
2. The customer completes the payment.
3. The print shop processes the order.
4. The order status is updated to Ready.
5. The customer displays or downloads the QR claim code.
6. The owner or staff scans or manually enters the claim code.
7. The system verifies the order and payment information.
8. The authorized user confirms the release.
9. The system updates the order status to Released.
10. The release transaction is recorded in the status logs.

## 5. Release Validation

An order is eligible for release when its payment status is PAID and its printing status is Ready.

The backend rejects release requests for unpaid, processing, cancelled, and previously released orders.

Previously released orders cannot have their status reversed through the status update endpoint.

## 6. API Endpoints

| Method | Endpoint | Authorized Roles |
|---|---|---|
| GET | /api/orders/:id/qr | Authenticated users, subject to order ownership restrictions |
| GET | /api/claims/:code | Owner, Staff |
| PUT | /api/orders/:id/status | Owner, Staff |

## 7. Security Features

- Session-based authentication
- Role-based access control
- Customer order ownership validation
- Parameterized database queries
- Claim code input validation
- Server-side payment and readiness validation
- Duplicate release prevention
- Transaction-based status updates
- Release audit logging

## 8. Automated Testing Results

Testing Date: December 6, 2026

| Test Category | Passed | Failed |
|---|---:|---:|
| Existing automated tests | 18 | 0 |
| QR claim automated tests | 19 | 0 |
| Total | 37 | 0 |

Overall Passing Rate: 100%

The automated QR tests cover claim verification, role permissions, release validation, customer QR privacy, and audit logging.

## 9. Testing Commands

Run all automated tests:

`npm test`

Run dedicated QR claim tests:

`npm run test:claim`

Test evidence:

`docs/test-results/qr-flow-test-results.txt`

## 10. Limitations

- Camera scanning requires a compatible camera and browser permission.
- Camera access requires localhost or a secure HTTPS connection.
- Manual claim code verification is available when a camera is unavailable.
- QR image generation depends on the external goQR service.
- QR claim codes identify job orders and are not independent proof of customer identity.
- Authorized personnel may release eligible orders through the existing status management API without scanning a QR code.
- Automated payment fixtures do not verify live Xendit transactions or physical camera operation.

## 11. Conclusion

The QR Claim Workflow provides a practical process for verifying and releasing completed print job orders. The implementation supports camera-based scanning, manual verification, role-based access, and backend release validation. All 37 automated tests passed during the recorded test runs.