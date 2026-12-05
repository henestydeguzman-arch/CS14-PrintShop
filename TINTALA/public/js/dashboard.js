
const root = document.querySelector('#app');

let currentUser;

const money = (n) =>
  new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP'
  }).format(n || 0);

const esc = (s = '') =>
  String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

// Format dates for display.
function formatDate(value) {
  if (!value) return '—';

  const date = new Date(
    String(value).replace(' ', 'T') + (
      String(value).includes('Z') ? '' : 'Z'
    )
  );

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(date);
}

// API helper: automatically handles JSON and FormData.
async function api(url, options = {}) {
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {})
  };

  const res = await fetch(url, {
    ...options,
    headers
  });

  if (res.status === 204) return null;

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }

  return data;
}

async function logout() {
  await api('/api/auth/logout', {
    method: 'POST'
  });

  location.href = '/';
}

// Normalize payment status before displaying it.
function getPaymentStatus(order) {
  const status = String(
    order.payment_status || 'UNPAID'
  ).toUpperCase();

  if (status === 'COMPLETED' || status === 'PAID') {
    return 'PAID';
  }

  if (status === 'PENDING') {
    return 'AWAITING_PAYMENT';
  }

  return status;
}

function getPaymentStatusLabel(status) {
  const labels = {
    UNPAID: 'Unpaid',
    AWAITING_PAYMENT: 'Awaiting payment',
    COMPLETED: 'Paid',
    PAID: 'Paid',
    EXPIRED: 'Expired',
    FAILED: 'Payment failed'
  };

  return labels[status] || status;
}

// Only allow checkout redirects to HTTPS Xendit domains.
function getValidPaymentUrl(value) {
  const url = new URL(value);

  const isXenditDomain =
    url.hostname === 'xendit.co' ||
    url.hostname.endsWith('.xendit.co');

  if (url.protocol !== 'https:' || !isXenditDomain) {
    throw new Error('The payment provider returned an invalid checkout URL.');
  }

  return url.toString();
}

// Display the message returned by Xendit.
function getPaymentReturnMessage() {
  const params = new URLSearchParams(location.search);
  const payment = params.get('payment');
  const jobId = params.get('job');

  if (payment === 'return') {
    return `
      <div class="notice">
        <b>Returned from checkout.</b>
        Your payment status is being checked. The order will only be
        marked as paid after TINTALA receives and verifies confirmation
        from Xendit.
        ${jobId ? `<br>Job order ID: ${esc(jobId)}` : ''}
      </div>
    `;
  }

  if (payment === 'cancelled') {
    return `
      <div class="notice">
        <b>Checkout cancelled.</b>
        No payment confirmation has been received.
        You can try paying for your job order again.
        ${jobId ? `<br>Job order ID: ${esc(jobId)}` : ''}
      </div>
    `;
  }

  return '';
}

// Load the current user's payment history.
async function loadPaymentHistory() {
  try {
    const result = await api('/api/payments');

    return {
      payments: Array.isArray(result.data) ? result.data : [],
      error: null
    };
  } catch (error) {
    console.error('Unable to load payment history:', error);

    return {
      payments: [],
      error: error.message
    };
  }
}

// Get one paid order per job order.
// Only verified completed transactions with a payment ID are included.
function getPaidOrders(payments) {
  const paidOrders = new Map();

  payments.forEach(payment => {
    const status = String(payment.status || '').toUpperCase();

    if (
      status !== 'COMPLETED' ||
      !payment.payment_id ||
      !payment.job_order_id
    ) {
      return;
    }

    const orderId = Number(payment.job_order_id);

    if (!paidOrders.has(orderId)) {
      paidOrders.set(orderId, {
        ...payment,
        payment_status: 'PAID'
      });
    }
  });

  return Array.from(paidOrders.values());
}

async function init() {
  try {
    const auth = await api('/api/auth/me');

    currentUser = auth.user;

    if (!currentUser) {
      location.href = '/';
      return;
    }

    const nav = document.querySelector('#navLinks');

    nav.innerHTML = `
      <span class="user-pill">
        ${esc(currentUser.name)} · ${esc(currentUser.role)}
      </span>
      <a href="/architecture">Architecture</a>
      <button class="logout-btn" id="logout">Log out</button>
    `;

    document.querySelector('#logout').onclick = logout;

    await render();
  } catch (e) {
    root.innerHTML = `
      <div class="notice error">${esc(e.message)}</div>
    `;
  }
}

async function render() {
  const { data: orders } = await api('/api/orders');

  const isCustomer = currentUser.role === 'customer';
  const isOwner = currentUser.role === 'owner';

  // Load payment transactions for the current user's role.
  const {
    payments,
    error: paymentHistoryError
  } = await loadPaymentHistory();

  // Paid orders are available to customers, staff, and owners.
  const paidOrders = getPaidOrders(payments);

  let report = null;

  if (!isCustomer) {
    report = (await api('/api/reports/daily-sales')).data;
  }

  const paymentReturnMessage = isCustomer
    ? getPaymentReturnMessage()
    : '';

  root.innerHTML = `
    ${paymentReturnMessage}

    <div class="page-heading">
      <div>
        <p class="eyebrow">YOUR WORKSPACE</p>
        <h1>
          ${isCustomer
            ? 'My print jobs'
            : isOwner
              ? 'Shop overview'
              : 'Job order desk'}
        </h1>
        <p>Keep every request organized from intake to release.</p>
      </div>

      ${isCustomer
        ? '<button class="btn" id="newOrder">＋ New job order</button>'
        : ''}
    </div>

    ${!isCustomer ? `
      <section class="stats">
        <div class="stat">
          <small>All visible jobs</small>
          <strong>${orders.length}</strong>
        </div>

        <div class="stat">
          <small>Today's orders</small>
          <strong>${report.orders}</strong>
        </div>

        <div class="stat">
          <small>Today's sales</small>
          <strong>${money(report.sales)}</strong>
        </div>

        <div class="stat">
          <small>Pending jobs</small>
          <strong>${orders.filter(o => o.status === 'Pending').length}</strong>
        </div>
      </section>
    ` : ''}

    ${isCustomer
      ? '<section class="panel" id="formPanel" hidden></section>'
      : ''}

    <!-- Unpaid and active job orders -->
    <section class="panel">
      <div class="page-heading">
        <div>
          <h2 style="font-size:18px;margin:0">
            ${isCustomer ? 'Unpaid Job Orders' : 'Job order queue'}
          </h2>
          <p>
            ${isCustomer
              ? 'Job orders that still need payment.'
              : 'Current records and their latest status.'}
          </p>
        </div>

        ${!isCustomer
          ? '<span class="status">Live records</span>'
          : ''}
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Job code</th>
              <th>Customer</th>
              <th>Job details</th>
              <th>Copies</th>
              <th>Total</th>
              <th>Status</th>
              ${isCustomer ? '<th>Payment</th>' : ''}
              ${!isCustomer ? '<th>Action</th>' : ''}
            </tr>
          </thead>

          <tbody>
            ${orders.map(o => {
              const paymentStatus = getPaymentStatus(o);

              const canPay =
                isCustomer &&
                o.status !== 'Cancelled' &&
                paymentStatus !== 'PAID';

              return `
                <tr>
                  <td><b>${esc(o.job_code)}</b></td>

                  <td>${esc(o.customer_name || currentUser.name)}</td>

                  <td>
                    ${esc(o.title)}
                    <br>
                    <small>
                      ${esc(o.paper_size)} ·
                      ${esc(o.color_type === 'colored' ? 'Color' : 'Black & white')} ·
                      ${o.pages} pages
                    </small>
                    <br>
                    <small>
                      ${o.file_path
                        ? `<a href="/api/orders/${o.id}/file">Download print file</a>`
                        : 'No uploaded file'}
                    </small>
                  </td>

                  <td>${o.copies}</td>

                  <td>${money(o.total_price)}</td>

                  <td>
                    <span class="status ${esc(o.status)}">
                      ${esc(o.status)}
                    </span>
                  </td>

                  ${isCustomer ? `
                    <td>
                      <span class="status payment-${esc(paymentStatus.toLowerCase())}">
                        ${esc(getPaymentStatusLabel(paymentStatus))}
                      </span>

                      ${canPay ? `
                        <div style="margin-top:8px">
                          <button
                            class="btn"
                            type="button"
                            data-payment="${o.id}"
                          >
                            Pay Now
                          </button>
                        </div>
                      ` : ''}
                    </td>
                  ` : ''}

                  ${!isCustomer ? `
                    <td>
                      ${isOwner ? `
                        <select
                          aria-label="Change status"
                          data-status="${o.id}"
                          style="padding:7px;border:1px solid #dce4de;border-radius:7px"
                        >
                          ${['Pending', 'Processing', 'Ready', 'Released', 'Cancelled']
                            .map(s => `
                              <option ${s === o.status ? 'selected' : ''}>
                                ${s}
                              </option>
                            `).join('')}
                        </select>

                        <button
                          class="btn secondary"
                          data-qr="${o.id}"
                          type="button"
                        >QR</button>

                        <button
                          class="btn danger"
                          data-delete="${o.id}"
                          type="button"
                        >Delete</button>
                      ` : `
                        <span class="muted">View only</span>
                      `}
                    </td>
                  ` : ''}
                </tr>
              `;
            }).join('') || `
              <tr>
                <td colspan="7">
                  ${isCustomer
                    ? 'No unpaid job orders. Your paid orders appear below.'
                    : 'No job orders yet.'}
                </td>
              </tr>
            `}
          </tbody>
        </table>
      </div>
    </section>

    <!-- Paid Orders: visible to all roles -->
    <section class="panel">
      <div class="page-heading">
        <div>
          <h2 style="font-size:18px;margin:0">
            Paid Orders
          </h2>
          <p>
            Successfully verified payments and their job order details.
          </p>
        </div>

        <span class="status">
          ${paidOrders.length} paid order${paidOrders.length === 1 ? '' : 's'}
        </span>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Job code</th>

              ${!isCustomer ? '<th>Customer</th>' : ''}

              <th>Amount Paid</th>
              <th>Printing Status</th>
              <th>Payment Status</th>
              <th>Date Paid</th>
              <th>Receipt</th>
            </tr>
          </thead>

          <tbody>
            ${paidOrders.map(order => `
              <tr>
                <td>
                  <b>${esc(order.job_code)}</b>
                </td>

                ${!isCustomer ? `
                  <td>
                    ${esc(order.customer_name || '—')}
                    <br>
                    <small>${esc(order.customer_email || '')}</small>
                  </td>
                ` : ''}

                <td>
                  ${money(order.amount)}
                  <br>
                  <small>${esc(order.currency || 'PHP')}</small>
                </td>

                <td>
                  <span class="status ${esc(order.job_status || 'Pending')}">
                    ${esc(order.job_status || 'Pending')}
                  </span>
                </td>

                <td>
                  <span class="status payment-paid">
                    PAID
                  </span>
                </td>

                <td>
                  ${esc(formatDate(order.paid_at || order.created_at))}
                </td>

                <td>
                  <a
                    class="btn secondary"
                    href="/receipt.html?id=${encodeURIComponent(order.id)}"
                  >
                    View Receipt
                  </a>
                </td>
              </tr>
            `).join('') || `
              <tr>
                <td colspan="${isCustomer ? 6 : 7}">
                  No paid job orders yet.
                </td>
              </tr>
            `}
          </tbody>
        </table>
      </div>
    </section>

    <!-- Payment History -->
    <section class="panel">
      <div class="page-heading">
        <div>
          <h2 style="font-size:18px;margin:0">Payment History</h2>
          <p>
            ${isCustomer
              ? 'Review your payment transactions and receipts.'
              : 'Review payment transactions for all job orders.'}
          </p>
        </div>

        <span class="status">
          ${payments.length} transaction${payments.length === 1 ? '' : 's'}
        </span>
      </div>

      ${paymentHistoryError ? `
        <div class="notice error">
          Unable to load payment history:
          ${esc(paymentHistoryError)}
        </div>
      ` : ''}

      ${!paymentHistoryError ? `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Job code</th>
                ${!isCustomer ? '<th>Customer</th>' : ''}
                <th>Amount</th>
                <th>Payment status</th>
                <th>Transaction date</th>
                <th>Payment reference</th>
                <th>Receipt</th>
              </tr>
            </thead>

            <tbody>
              ${payments.map(payment => {
                const status = String(
                  payment.status || ''
                ).toUpperCase();

                const isCompleted =
                  status === 'COMPLETED' &&
                  Boolean(payment.payment_id);

                return `
                  <tr>
                    <td>
                      <b>${esc(payment.job_code)}</b>
                    </td>

                    ${!isCustomer ? `
                      <td>
                        ${esc(payment.customer_name || '—')}
                        <br>
                        <small>${esc(payment.customer_email || '')}</small>
                      </td>
                    ` : ''}

                    <td>
                      ${money(payment.amount)}
                      <br>
                      <small>${esc(payment.currency || 'PHP')}</small>
                    </td>

                    <td>
                      <span class="status payment-${esc(status.toLowerCase())}">
                        ${esc(getPaymentStatusLabel(status))}
                      </span>
                    </td>

                    <td>
                      ${esc(formatDate(payment.paid_at || payment.created_at))}
                    </td>

                    <td>
                      <small>
                        Reference:
                        <br>
                        ${esc(payment.reference_id || '—')}
                      </small>

                      ${payment.payment_id ? `
                        <br>
                        <small>
                          Payment ID:
                          <br>
                          ${esc(payment.payment_id)}
                        </small>
                      ` : ''}
                    </td>

                    <td>
                      ${isCompleted ? `
                        <a
                          class="btn secondary"
                          href="/receipt.html?id=${encodeURIComponent(payment.id)}"
                        >
                          View Receipt
                        </a>
                      ` : `
                        <span class="muted">Not available</span>
                      `}
                    </td>
                  </tr>
                `;
              }).join('') || `
                <tr>
                  <td colspan="${isCustomer ? 6 : 7}">
                    No payment transactions found.
                  </td>
                </tr>
              `}
            </tbody>
          </table>
        </div>
      ` : ''}
    </section>

    ${isOwner
      ? '<p class="muted">Owner access includes status management, daily sales, payment history and job deletion through the API.</p>'
      : ''}
  `;

  document.querySelector('#newOrder')?.addEventListener(
    'click',
    showForm
  );

  // Start Xendit checkout.
  document.querySelectorAll('[data-payment]').forEach(button => {
    button.addEventListener('click', async () => {
      const orderId = button.dataset.payment;

      if (!confirm('Continue to Xendit checkout for this job order?')) {
        return;
      }

      button.disabled = true;
      button.textContent = 'Preparing checkout...';

      try {
        const result = await api(
          `/api/orders/${orderId}/payment-session`,
          {
            method: 'POST'
          }
        );

        const paymentUrl = getValidPaymentUrl(result.paymentUrl);

        window.location.assign(paymentUrl);

      } catch (error) {
        alert(error.message);

        button.disabled = false;
        button.textContent = 'Pay Now';
      }
    });
  });

  // Only the owner can change job order status from this dashboard.
  if (isOwner) {
    document.querySelectorAll('[data-status]').forEach(el => {
      el.addEventListener('change', async () => {
        try {
          await api(`/api/orders/${el.dataset.status}/status`, {
            method: 'PUT',
            body: JSON.stringify({
              status: el.value
            })
          });

          await render();
        } catch (e) {
          alert(e.message);
        }
      });
    });

    // Display QR code.
    document.querySelectorAll('[data-qr]').forEach(button => {
      button.addEventListener('click', () => {
        button.disabled = true;
        button.textContent = 'Loading…';

        fetch(`/api/orders/${button.dataset.qr}/qr`)
          .then(response => {
            if (!response.ok) {
              return response.json().then(data => {
                throw new Error(data.error || 'QR service unavailable');
              });
            }

            return response.blob();
          })
          .then(blob => {
            const imageUrl = URL.createObjectURL(blob);

            const image = document.createElement('img');

            image.src = imageUrl;
            image.alt = 'Job claim QR code';

            image.style.cssText =
              'width:150px;display:block;margin:10px 0;border:1px solid #ddd;padding:6px;border-radius:8px';

            button.parentElement.appendChild(image);
          })
          .catch(error => alert(error.message))
          .finally(() => {
            button.disabled = false;
            button.textContent = 'QR';
          });
      });
    });

    // Delete job order.
    document.querySelectorAll('[data-delete]').forEach(button => {
      button.addEventListener('click', async () => {
        if (!confirm('Delete this job order? This cannot be undone.')) {
          return;
        }

        try {
          await api(`/api/orders/${button.dataset.delete}`, {
            method: 'DELETE'
          });

          await render();
        } catch (error) {
          alert(error.message);
        }
      });
    });
  }
}


async function showForm() {

  const panel = document.querySelector('#formPanel');

  if (!panel) return;

  panel.hidden = false;

  panel.innerHTML = `

    <div class="order-heading">

      <div>
        <span class="order-kicker">
          NEW PRINT REQUEST
        </span>

        <h2>Create a print job.</h2>

        <p class="order-description">
          Upload your document, customize your printing
          preferences, and review the estimated price.
        </p>
      </div>

      <div class="order-ink-dots" aria-hidden="true">
        <span></span>
        <span></span>
        <span></span>
        <span></span>
      </div>

    </div>

    <form
      id="jobForm"
      class="form-grid"
      enctype="multipart/form-data"
    >

      <div class="order-fields">

        <!-- DOCUMENT INFORMATION -->

        <section class="order-section">

          <div class="order-section-title">

            <span class="order-step step-cyan">01</span>

            <h3>Document information</h3>

          </div>

          <div class="order-inputs">

            <label class="field full">

              Job title

              <input
                name="title"
                required
                maxlength="100"
                placeholder="e.g. Research paper printing"
              >

            </label>

            <label class="field full">

              File name / Document details

              <input
                name="fileName"
                required
                maxlength="160"
                placeholder="e.g. research-final.pdf"
              >

            </label>

            <label class="field full">

              Upload your print file

              <div class="order-upload">

                <div class="upload-icon" aria-hidden="true">

                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <path d="M14 2v6h6"/>
                    <path d="M12 18v-7"/>
                    <path d="m9 14 3-3 3 3"/>
                  </svg>

                </div>

                <p class="upload-title">
                  Select your print-ready document
                </p>

                <input
                  type="file"
                  name="printFile"
                  id="printFile"
                  accept=".pdf,.jpg,.jpeg,.png"
                  required
                  aria-describedby="fileRequirements fileFeedback"
                >

                <small id="fileRequirements">
                  Accepted formats: PDF, JPG, JPEG, PNG.
                  Maximum file size: 20 MB.
                </small>

                <div
                  id="fileFeedback"
                  class="file-feedback"
                  aria-live="polite"
                >
                  No file selected
                </div>

              </div>

            </label>

          </div>

        </section>

        <!-- PRINTING CONFIGURATION -->

        <section class="order-section">

          <div class="order-section-title">

            <span class="order-step step-magenta">
              02
            </span>

            <h3>Printing configuration</h3>

          </div>

          <div class="order-inputs">

            <label class="field">

              Paper size

              <select name="paperSize">
                <option>A4</option>
                <option>A3</option>
                <option>Letter</option>
                <option>Legal</option>
              </select>

            </label>

            <label class="field">

              Print type

              <select name="colorType">
                <option value="black_white">
                  Black &amp; white
                </option>

                <option value="colored">
                  Colored
                </option>
              </select>

            </label>

            <label class="field">

              Number of pages

              <input
                name="pages"
                type="number"
                min="1"
                max="1000"
                value="1"
                required
              >

              <small>
                Enter the number of pages per document.
              </small>

            </label>

            <label class="field">

              Number of copies

              <input
                name="copies"
                type="number"
                min="1"
                max="500"
                value="1"
                required
              >

              <small>
                Enter the number of sets needed.
              </small>

            </label>

            <label class="field full">

              Binding option

              <select name="binding">

                <option value="none">
                  No binding
                </option>

                <option value="softbind">
                  Soft bind
                </option>

                <option value="hardbind">
                  Hard bind
                </option>

                <option value="spiral">
                  Spiral binding
                </option>

              </select>

            </label>

            <label class="field full">

              Additional instructions (optional)

              <textarea
                name="notes"
                rows="3"
                placeholder="Enter any special printing instructions..."
              ></textarea>

            </label>

          </div>

        </section>

      </div>

      <!-- LIVE PRICE SUMMARY -->

      <aside class="order-sidebar">

        <section
          class="order-summary price-preview"
          id="pricePreview"
          aria-label="Estimated order price"
        >

          <div class="order-section-title">

            <span class="order-step step-yellow">
              03
            </span>

            <h3>Order summary</h3>

          </div>

          <p class="summary-caption">
            Your estimated printing cost updates
            automatically as you configure your order.
          </p>

          <div class="summary-details">

            <div class="summary-row">
              <span>Paper size</span>
              <strong id="previewPaper">A4</strong>
            </div>

            <div class="summary-row">
              <span>Print type</span>
              <strong id="previewColor">
                Black &amp; white
              </strong>
            </div>

            <div class="summary-row">
              <span>Rate per page</span>
              <strong id="previewRate">₱2.00</strong>
            </div>

            <div class="summary-row">
              <span>Total printed pages</span>
              <strong id="previewPages">1</strong>
            </div>

            <hr class="summary-divider">

            <div class="summary-row">
              <span>Printing subtotal</span>
              <strong id="previewPrinting">₱2.00</strong>
            </div>

            <div class="summary-row">
              <span>Binding fee</span>
              <strong id="previewBinding">₱0.00</strong>
            </div>

          </div>

          <hr class="summary-divider">

          <span class="summary-total-label">
            ESTIMATED TOTAL
          </span>

          <strong
            id="previewTotal"
            class="summary-total"
            aria-live="polite"
          >
            ₱2.00
          </strong>

          <p id="priceWarning" class="price-warning" hidden>
            Please enter valid pages and copies.
          </p>

          <p class="summary-caption">
            Final pricing is calculated and confirmed
            by the server upon submission.
          </p>

        </section>

        <div class="order-actions">

          <button
            class="btn order-submit"
            type="submit"
          >
            Submit job order
            <span aria-hidden="true">→</span>
          </button>

          <button
            class="btn secondary order-cancel"
            type="button"
            id="cancelForm"
          >
            Cancel
          </button>

        </div>

        <div id="formError" aria-live="polite"></div>

      </aside>

    </form>
  `;

  const form = document.querySelector('#jobForm');

  const fileInput = document.querySelector('#printFile');

  const fileNameInput = form.elements.fileName;

  const submitButton = form.querySelector('[type="submit"]');

  const fileFeedback = document.querySelector('#fileFeedback');

  const errorBox = document.querySelector('#formError');

  const cancelButton = document.querySelector('#cancelForm');

  // ==========================================
  // FRONTEND PRICE ESTIMATE
  //
  // These values mirror the current backend rates.
  // The server remains responsible for final pricing.
  // ==========================================

  const PAPER_RATES = {
    A4: 2,
    A3: 4,
    Letter: 2,
    Legal: 3
  };

  const COLOR_MULTIPLIER = {
    black_white: 1,
    colored: 5
  };

  const BINDING_RATES = {
    none: 0,
    softbind: 35,
    hardbind: 80,
    spiral: 25
  };

  let submitting = false;

  function updatePricePreview() {

    const paperSize = form.elements.paperSize.value;

    const colorType = form.elements.colorType.value;

    const pages = Number(form.elements.pages.value);

    const copies = Number(form.elements.copies.value);

    const binding = form.elements.binding.value;

    const priceWarning =
      document.querySelector('#priceWarning');

    const valid =
      Number.isInteger(pages) &&
      pages >= 1 &&
      pages <= 1000 &&
      Number.isInteger(copies) &&
      copies >= 1 &&
      copies <= 500 &&
      Object.hasOwn(PAPER_RATES, paperSize) &&
      Object.hasOwn(COLOR_MULTIPLIER, colorType) &&
      Object.hasOwn(BINDING_RATES, binding);

    priceWarning.hidden = valid;

    submitButton.disabled = submitting || !valid;

    if (!valid) {

      [
        'previewRate',
        'previewPages',
        'previewPrinting',
        'previewBinding',
        'previewTotal'
      ].forEach(id => {
        document.getElementById(id).textContent = '—';
      });

      return;
    }

    const unitPrice =
      PAPER_RATES[paperSize] *
      COLOR_MULTIPLIER[colorType];

    const totalPages = pages * copies;

    const printing = unitPrice * totalPages;

    const bindingCost = BINDING_RATES[binding] * copies;

    const total = printing + bindingCost;

    document.querySelector('#previewPaper').textContent =
      paperSize;

    document.querySelector('#previewColor').textContent =
      colorType === 'colored'
        ? 'Colored'
        : 'Black & white';

    document.querySelector('#previewRate').textContent =
      money(unitPrice);

    document.querySelector('#previewPages').textContent =
      totalPages.toLocaleString('en-PH');

    document.querySelector('#previewPrinting').textContent =
      money(printing);

    document.querySelector('#previewBinding').textContent =
      money(bindingCost);

    document.querySelector('#previewTotal').textContent =
      money(total);
  }

  // Update the estimate whenever a printing
  // configuration is changed.

  [
    'paperSize',
    'colorType',
    'pages',
    'copies',
    'binding'
  ].forEach(name => {

    form.elements[name].addEventListener(
      'input',
      updatePricePreview
    );

    form.elements[name].addEventListener(
      'change',
      updatePricePreview
    );

  });

  // ==========================================
  // FILE UPLOAD FEEDBACK
  // ==========================================

  function validateFile(file) {

    if (!file) {
      return 'Please select a file to upload.';
    }

    if (file.size > 20 * 1024 * 1024) {
      return 'The uploaded file must not exceed 20 MB.';
    }

    const allowedExtensions = [
      '.pdf',
      '.jpg',
      '.jpeg',
      '.png'
    ];

    const extension = file.name
      .slice(file.name.lastIndexOf('.'))
      .toLowerCase();

    if (!allowedExtensions.includes(extension)) {
      return 'Only PDF, JPG, JPEG, and PNG files are allowed.';
    }

    return '';
  }

  fileInput.addEventListener('change', () => {

    const file = fileInput.files[0];

    fileFeedback.className = 'file-feedback';

    fileInput.setCustomValidity('');

    if (!file) {

      fileFeedback.textContent = 'No file selected';

      return;
    }

    const fileError = validateFile(file);

    if (fileError) {

      fileFeedback.classList.add('invalid');

      fileFeedback.textContent = fileError;

      fileInput.setCustomValidity(fileError);

      return;
    }

    if (!fileNameInput.value.trim()) {
      fileNameInput.value = file.name;
    }

    const sizeMB = (file.size / (1024 * 1024)).toFixed(2);

    fileFeedback.classList.add('valid');

    fileFeedback.textContent =
      `File selected: ${file.name} (${sizeMB} MB)`;

  });

  // ==========================================
  // CANCEL FORM
  // ==========================================

  cancelButton.onclick = () => {

    if (submitting) return;

    panel.hidden = true;
  };

  // ==========================================
  // EXISTING JOB ORDER SUBMISSION
  // ==========================================

  form.addEventListener('submit', async event => {

    event.preventDefault();

    if (submitting) return;

    errorBox.innerHTML = '';

    const selectedFile = fileInput.files[0];

    const fileError = validateFile(selectedFile);

    if (fileError) {

      errorBox.innerHTML = `
        <div class="notice error">
          ${esc(fileError)}
        </div>
      `;

      return;
    }

    if (!form.checkValidity()) {

      form.reportValidity();

      return;
    }

    // Retain the original multipart upload.
    // No estimated total is sent to the backend.

    const body = new FormData(form);

    body.set('pages', Number(body.get('pages')));

    body.set('copies', Number(body.get('copies')));

    submitting = true;

    submitButton.disabled = true;

    cancelButton.disabled = true;

    submitButton.textContent = 'Uploading your print job...';

    try {

      const result = await api('/api/orders', {

        method: 'POST',

        body

      });

      errorBox.innerHTML = `
        <div class="notice">

          Job created successfully!

          <br>

          Job code:
          <b>${esc(result.data.job_code)}</b>

          <br>

          Total:
          <b>${money(result.pricing.total)}</b>

          <br>

          Your print file has been uploaded.

        </div>
      `;

      await render();

    } catch (err) {

      errorBox.innerHTML = `
        <div class="notice error">
          ${esc(err.message)}
        </div>
      `;

    } finally {

      submitting = false;

      cancelButton.disabled = false;

      submitButton.textContent = 'Submit job order';

      if (form.isConnected) {
        updatePricePreview();
      }

    }

  });

  // Initial price estimate.

  updatePricePreview();

  panel.scrollIntoView({
    behavior: window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches ? 'auto' : 'smooth',
    block: 'start'
  });

}


init();
