import test from 'node:test';
import assert from 'node:assert/strict';
import { buildJobOrderEmail, buildPaymentReceiptEmail } from '../src/services/emailTemplates.js';

const order = {
  job_code: 'TN-CMYK-TEST', customer_name: 'Sample Customer',
  customer_email: 'customer@example.invalid', title: 'Test Document',
  file_name: 'test.pdf', paper_size: 'A4', color_type: 'colored',
  pages: 1, copies: 1, binding: 'none', total_price: 10,
  status: 'Pending', payment_status: 'UNPAID'
};

function assertBranding(email) {
  for (const color of ['#00A9D6', '#E83E8C', '#FFD43B', '#18181B']) {
    assert.ok(email.html.includes(color));
  }
  assert.match(email.html, /TINTALA\./);
  assert.ok(email.text.length > 0);
}

test('EN-01: Customer confirmation uses CMYK and does not claim payment', () => {
  const email = buildJobOrderEmail(order);
  assertBranding(email);
  assert.equal(email.to, order.customer_email);
  assert.equal(email.subject, 'TINTALA: Job Order TN-CMYK-TEST Received');
  assert.match(email.html, /Job Order Received!/);
  assert.match(email.html, /TOTAL ORDER AMOUNT/);
  assert.match(email.html, /Unpaid/);
  assert.doesNotMatch(email.html, /TOTAL AMOUNT PAID|Payment successful/);
});

test('EN-02: Owner receives branded new-order notification', () => {
  const email = buildJobOrderEmail(order, { type: 'owner-created', to: 'owner@example.invalid' });
  assertBranding(email);
  assert.equal(email.to, 'owner@example.invalid');
  assert.equal(email.subject, 'TINTALA: New Job Order TN-CMYK-TEST');
  assert.match(email.html, /customer@example.invalid/);
});

test('EN-03: All job statuses retain CMYK design and correct wording', () => {
  for (const newStatus of ['Pending', 'Processing', 'Ready', 'Released', 'Cancelled']) {
    const email = buildJobOrderEmail(order, { type: 'status', newStatus, note: 'Sample note' });
    assertBranding(email);
    assert.ok(email.html.includes(newStatus));
    assert.match(email.html, /Sample note/);
    assert.doesNotMatch(email.html, /TOTAL AMOUNT PAID|Payment successful/);
    if (newStatus === 'Ready') assert.match(email.subject, /Ready for Pickup!/);
    else assert.match(email.subject, /Status Updated/);
  }
});

test('EN-04: Dynamic notification fields are HTML-escaped', () => {
  const unsafe = '<script>alert(1)</script>';
  const email = buildJobOrderEmail({ ...order, title: unsafe }, { type: 'status', note: unsafe });
  assert.ok(!email.html.includes(unsafe));
  assert.match(email.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
});

test('EN-05: Payment receipt uses shared CMYK layout and remains payment-only', () => {
  const data = { ...order, payment_transaction_id: 1, amount: 10, currency: 'PHP',
    payment_status: 'COMPLETED', payment_id: 'PAY-TEST', job_status: 'Pending',
    reference_id: 'REF-TEST', session_id: 'SESSION-TEST', paid_at: '2026-12-14 02:00:00' };
  const email = buildPaymentReceiptEmail(data);
  assertBranding(email);
  assert.equal(email.subject, 'TINTALA Payment Receipt - TINTALA-R-1');
  assert.match(email.html, /Payment successful/);
  assert.match(email.html, /TOTAL AMOUNT PAID/);
  assert.match(email.html, /DEMO \/ TEST PAYMENT/);
  assert.throws(() => buildPaymentReceiptEmail({ ...data, payment_status: 'PENDING' }), /completed payment/);
});
