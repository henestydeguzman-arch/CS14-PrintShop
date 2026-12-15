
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

  const raw = String(value).trim().replace(' ', 'T');

  const normalized = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)
    ? raw
    : `${raw}Z`;

  const date = new Date(normalized);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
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

  const allowedHosts = [
    'checkout.xendit.co',
    'checkout-staging.xendit.co',
    'xen.to',
    'dev.xen.to'
  ];

  const isValid =
    url.protocol === 'https:' &&
    allowedHosts.includes(url.hostname) &&
    !url.username &&
    !url.password &&
    !url.port;

  if (!isValid) {
    throw new Error(
      'The payment provider returned an invalid checkout URL.'
    );
  }

  return url.toString();
}

// ==========================================
// PAYMENT RECONCILIATION
// ==========================================

const activePaymentChecks = new Set();

let checkoutReturnVerificationStarted = false;

async function verifyCustomerPayment(
  orderId,
  button = null,
  automatic = false
) {

  orderId = Number(orderId);

  if (!Number.isSafeInteger(orderId) || orderId <= 0) {
    return;
  }

  if (activePaymentChecks.has(orderId)) {
    return;
  }

  activePaymentChecks.add(orderId);

  const originalText = button?.textContent;

  const notice = document.getElementById(
    'paymentVerificationNotice'
  );

  function showMessage(message) {

    if (automatic && notice) {
      notice.textContent = message;
    } else {
      alert(message);
    }

  }

  if (button) {
    button.disabled = true;
    button.textContent = 'Verifying payment...';
  }

  try {

    const result = await api(
      `/api/orders/${orderId}/payment-reconciliation`,
      {
        method: 'POST'
      }
    );

    if (
      result.verified === true &&
      result.status === 'COMPLETED'
    ) {

      showMessage(
        'Payment successfully verified with Xendit.'
      );

      // Remove checkout return parameters to avoid
      // repeated automatic verification after refresh.
      const url = new URL(window.location.href);

      if (url.searchParams.get('job') === String(orderId)) {
        url.searchParams.delete('payment');
        url.searchParams.delete('job');

        window.history.replaceState(
          null,
          '',
          url.toString()
        );
      }

      window.location.reload();

      return;

    }

    showMessage(
      result.message ||
      'Payment is still awaiting confirmation.'
    );

  } catch (error) {

    showMessage(
      error.message ||
      'Unable to verify payment. Please try again.'
    );

  } finally {

    activePaymentChecks.delete(orderId);

    if (button) {
      button.disabled = false;
      button.textContent =
        originalText || 'Verify Payment';
    }

  }

}

function verifyReturnedPayment() {

  if (checkoutReturnVerificationStarted) {
    return;
  }

  const params = new URLSearchParams(
    window.location.search
  );

  if (params.get('payment') !== 'return') {
    return;
  }

  const orderId = Number(params.get('job'));

  if (!Number.isSafeInteger(orderId) || orderId <= 0) {
    return;
  }

  checkoutReturnVerificationStarted = true;

  void verifyCustomerPayment(
    orderId,
    null,
    true
  );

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

    <div id="paymentVerificationNotice"
         role="status"
         aria-live="polite">
      Verifying your payment securely with Xendit.
      Please do not submit another payment while
      verification is in progress.
    </div>

    ${jobId
      ? `<br>Job order ID: ${esc(jobId)}`
      : ''}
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

// Initialize owner-only printing job notifications.
if (currentUser.role === 'owner') {
  window.TintalaOwnerNotifications?.start({
    user: currentUser,
    loadOrders: () => api('/api/orders'),
    viewOrder: showJobOrderDetails
  });
}
  } catch (e) {
    root.innerHTML = `
      <div class="notice error">${esc(e.message)}</div>
    `;
  }
}

// ==========================================
// JOB ORDER OVERVIEW
// ==========================================

function overviewStatValues(report) {
  const overview = report.overview;

  return [
    ['allJobs', 'All visible jobs', overview.allJobs],
    ['activeJobs', 'Active jobs', overview.activeJobs],
    ['todayOrders', "Today's orders", report.orders],
    ['todaySales', "Today's sales", money(report.sales)],
    ['pending', 'Pending jobs', overview.pending],
    ['processing', 'Processing', overview.processing],
    ['ready', 'Ready jobs', overview.ready],
    ['releasedToday', 'Released today', overview.releasedToday]
  ];
}

function overviewStatsMarkup(report) {
  return `
    <section class="stats" id="jobOverviewStats">

      ${overviewStatValues(report).map(
        ([key, label, value]) => `
          <div class="stat">
            <small>${esc(label)}</small>
            <strong data-overview-stat="${key}">
              ${esc(String(value))}
            </strong>
          </div>
        `
      ).join('')}

      <div style="grid-column:1/-1">
        <small class="muted" data-overview-meta>
          Report date: ${esc(report.date)} (PHT)
          | Updated: ${esc(formatDate(new Date().toISOString()))}
          | Auto-refresh: 30 seconds
        </small>
      </div>

    </section>
  `;
}

let overviewRefreshBusy = false;

async function refreshOverviewStats() {
  const panel = document.getElementById('jobOverviewStats');

  if (
    !panel ||
    document.hidden ||
    panel.getClientRects().length === 0 ||
    overviewRefreshBusy
  ) {
    return;
  }

  overviewRefreshBusy = true;

  try {
    const response = await api('/api/reports/daily-sales');

    if (!panel.isConnected) return;

    const report = {
      ...response.data,
      date: response.date
    };

    for (const [key, label, value] of overviewStatValues(report)) {
      const element = panel.querySelector(
        `[data-overview-stat="${key}"]`
      );

      if (element) {
        element.textContent = String(value);
      }
    }

    const meta = panel.querySelector('[data-overview-meta]');

    if (meta) {
      meta.textContent =
        `Report date: ${report.date} (PHT) | ` +
        `Updated: ${formatDate(new Date().toISOString())} | ` +
        'Auto-refresh: 30 seconds';
    }

  } catch (error) {
    const meta = panel.querySelector('[data-overview-meta]');

    if (meta) {
      meta.textContent =
        'Unable to refresh. Displaying last loaded totals.';
    }

  } finally {
    overviewRefreshBusy = false;
  }
}

// Refresh only the overview statistics.
window.setInterval(refreshOverviewStats, 30000);

window.addEventListener('focus', refreshOverviewStats);

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    refreshOverviewStats();
  }
});


// ==========================================
// JOB ORDER MANAGEMENT
// ==========================================

const jobQueueState = {
  status: 'Active',
  search: '',
  payment: 'All',
  date: 'All',
  sort: 'newest',
  page: 1,
  pageSize: 10
};

const activeJobStatuses = [
  'Pending',
  'Processing',
  'Ready'
];

function queueTimestamp(value) {
  if (!value) return NaN;

  const raw = String(value).trim().replace(' ', 'T');

  return new Date(
    /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)
      ? raw
      : `${raw}Z`
  ).getTime();
}

function queueDateKey(timestamp) {
  if (!Number.isFinite(timestamp)) return '';

  const parts = new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date(timestamp));

  const part = type =>
    parts.find(item => item.type === type)?.value || '';

  return `${part('year')}-${part('month')}-${part('day')}`;
}


// ==========================================
// SHARED TABLE PAGINATION
// ==========================================

const tablePaginationState = new Map();

function setupSharedPagination() {

  document.querySelectorAll(
    'tbody[data-simple-pagination]'
  ).forEach(tbody => {

    const tableKey = tbody.dataset.simplePagination;
    const tableWrap = tbody.closest('.table-wrap');

    if (!tableWrap) return;

    // Prevent duplicate pagination controls.
    if (
      tableWrap.nextElementSibling?.classList.contains(
        'shared-table-pagination'
      )
    ) {
      return;
    }

    // Preserve existing empty-state rows.
    const rows = Array.from(tbody.rows).filter(
      row => row.cells.length > 1
    );

    if (!tablePaginationState.has(tableKey)) {

      tablePaginationState.set(tableKey, {
        page: 1,
        pageSize: 10
      });

    }

    const state = tablePaginationState.get(tableKey);

    const pagination = document.createElement('div');

    pagination.className =
      'job-queue-pagination shared-table-pagination';

    pagination.innerHTML = `
      <label>
        Rows per page

        <select data-page-size>
          <option value="10">10</option>
          <option value="25">25</option>
          <option value="50">50</option>
        </select>
      </label>

      <small class="shared-record-count"
             data-page-count
             aria-live="polite">
      </small>

      <div class="job-queue-page-controls">

        <button type="button"
                class="btn secondary"
                data-page-previous>
          Previous
        </button>

        <div class="shared-page-numbers"
             data-page-numbers>
        </div>

        <button type="button"
                class="btn secondary"
                data-page-next>
          Next
        </button>

      </div>
    `;

    tableWrap.after(pagination);

    const find = selector =>
      pagination.querySelector(selector);

    find('[data-page-size]').value =
      String(state.pageSize);

    function applyPagination() {

      const totalPages = Math.max(
        1,
        Math.ceil(rows.length / state.pageSize)
      );

      state.page = Math.min(
        Math.max(state.page, 1),
        totalPages
      );

      const start =
        (state.page - 1) * state.pageSize;

      const end = Math.min(
        start + state.pageSize,
        rows.length
      );

      rows.forEach((row, index) => {

        row.style.display =
          index >= start && index < end
            ? ''
            : 'none';

      });

      find('[data-page-count]').textContent =
        rows.length === 0
          ? 'Showing 0 records'
          : `Showing ${start + 1}-${end} of ${rows.length} records`;

      find('[data-page-previous]').disabled =
        state.page <= 1;

      find('[data-page-next]').disabled =
        state.page >= totalPages;

      const pageNumbers = new Set([
        1,
        state.page - 1,
        state.page,
        state.page + 1,
        totalPages
      ]);

      const visiblePages = [...pageNumbers]
        .filter(page => page >= 1 && page <= totalPages)
        .sort((a, b) => a - b);

      const buttons = [];

      visiblePages.forEach((page, index) => {

        if (
          index > 0 &&
          page - visiblePages[index - 1] > 1
        ) {
          buttons.push(`
            <span class="shared-page-ellipsis">
              ...
            </span>
          `);
        }

        buttons.push(`
          <button
            type="button"
            class="shared-page-button ${
              page === state.page ? 'active' : ''
            }"
            data-page-number="${page}"
            aria-label="Page ${page}"
            ${page === state.page
              ? 'aria-current="page"'
              : ''}
          >
            ${page}
          </button>
        `);

      });

      find('[data-page-numbers]').innerHTML =
        buttons.join('');
    }

    find('[data-page-size]')
      .addEventListener('change', event => {

        state.pageSize = Number(event.target.value);
        state.page = 1;

        applyPagination();
      });

    find('[data-page-previous]')
      .addEventListener('click', () => {

        state.page--;
        applyPagination();
      });

    find('[data-page-next]')
      .addEventListener('click', () => {

        state.page++;
        applyPagination();
      });

    find('[data-page-numbers]')
      .addEventListener('click', event => {

        const button = event.target.closest(
          '[data-page-number]'
        );

        if (!button) return;

        state.page = Number(
          button.dataset.pageNumber
        );

        applyPagination();
      });

    applyPagination();

  });

}

function setupJobQueue(orders) {
  const panel = document.getElementById('jobQueuePanel');

  if (!panel) return;

  const tableWrap = panel.querySelector('.table-wrap');
  const tbody = tableWrap?.querySelector('tbody');

  if (!tableWrap || !tbody) return;

  const state = jobQueueState;

  const orderMap = new Map(
    orders.map(order => [String(order.id), order])
  );

  const rows = Array.from(
    tbody.querySelectorAll('tr[data-queue-id]')
  );

  const statuses = [
    'Active',
    'Pending',
    'Processing',
    'Ready',
    'Released',
    'Cancelled',
    'All'
  ];

  const matchesStatus = (order, status) => {
    if (status === 'All') return true;

    if (status === 'Active') {
      return activeJobStatuses.includes(order.status);
    }

    return order.status === status;
  };

  const toolbar = document.createElement('div');

  toolbar.className = 'job-queue-toolbar';

  toolbar.innerHTML = `
    <div class="job-queue-tabs">
      ${statuses.map(status => `
        <button
          type="button"
          class="btn secondary"
          data-queue-filter="${status}"
          aria-pressed="false"
        >
          ${status}
        </button>
      `).join('')}
    </div>

    <div class="job-queue-filters">

      <label>
        Search orders
        <input
          type="search"
          id="queueSearch"
          placeholder="Job code, customer, document..."
        >
      </label>

      <label>
        Order date
        <select id="queueDate">
          <option value="All">All dates</option>
          <option value="Today">Today</option>
          <option value="Yesterday">Yesterday</option>
          <option value="Last7">Last 7 days</option>
        </select>
      </label>

      <label>
        Payment
        <select id="queuePayment">
          <option value="All">All payments</option>
          <option value="PAID">Paid</option>
          <option value="UNPAID">Unpaid</option>
          <option value="AWAITING_PAYMENT">
            Awaiting payment
          </option>
        </select>
      </label>

      <label>
        Sort by
        <select id="queueSort">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </label>

      <button
        type="button"
        class="btn secondary"
        id="queueClear"
      >
        Clear filters
      </button>

    </div>

    <div class="job-queue-refresh-bar">
  <div>
    <p class="muted"
       id="queueResultCount"
       aria-live="polite"></p>

    <small id="queueRefreshMessage"
           aria-live="polite">
      Automatically checking for updates.
    </small>
  </div>

  <button
    type="button"
    class="btn secondary"
    id="queueRefresh"
  >
    Refresh orders
  </button>
</div>
  `;

  panel.insertBefore(toolbar, tableWrap);

  const pagination = document.createElement('div');

  pagination.className = 'job-queue-pagination';

  pagination.innerHTML = `
    <label>
      Rows per page
      <select id="queuePageSize">
        <option value="10">10</option>
        <option value="25">25</option>
        <option value="50">50</option>
      </select>
    </label>

    <div class="job-queue-page-controls">
      <button type="button" class="btn secondary"
              id="queuePrevious">
        Previous
      </button>

      <small id="queuePageInfo"></small>

      <button type="button" class="btn secondary"
              id="queueNext">
        Next
      </button>
    </div>
  `;

  tableWrap.after(pagination);

  const emptyRow = document.createElement('tr');

  emptyRow.innerHTML = `
    <td colspan="9">
      No orders match the selected filters.
    </td>
  `;

  // Replace only the original empty-state row, if present.
  Array.from(tbody.children).forEach(row => {
    if (!row.hasAttribute('data-queue-id')) {
      row.remove();
    }
  });

  tbody.appendChild(emptyRow);

  const find = selector => panel.querySelector(selector);

  function syncControls() {
    find('#queueSearch').value = state.search;
    find('#queueDate').value = state.date;
    find('#queuePayment').value = state.payment;
    find('#queueSort').value = state.sort;
    find('#queuePageSize').value = String(state.pageSize);
  }

  function applyFilters() {
    const now = Date.now();

    const today = queueDateKey(now);
    const yesterday = queueDateKey(now - 86400000);
    const weekStart = queueDateKey(now - 6 * 86400000);

    const query = state.search.trim().toLowerCase();

    const filtered = rows.filter(row => {
      const order = orderMap.get(row.dataset.queueId);

      if (!order) return false;

      const timestamp = queueTimestamp(order.created_at);
      const day = queueDateKey(timestamp);

      const searchText = [
        order.job_code,
        order.customer_name,
        order.title,
        order.file_name
      ].join(' ').toLowerCase();

      const dateMatches =
        state.date === 'All' ||
        (state.date === 'Today' && day === today) ||
        (state.date === 'Yesterday' && day === yesterday) ||
        (state.date === 'Last7' &&
          day && day >= weekStart && day <= today);

      const paymentMatches =
        state.payment === 'All' ||
        getPaymentStatus(order) === state.payment;

      return matchesStatus(order, state.status) &&
        searchText.includes(query) &&
        dateMatches &&
        paymentMatches;
    });

    filtered.sort((a, b) => {
      const first = orderMap.get(a.dataset.queueId);
      const second = orderMap.get(b.dataset.queueId);

      const timeA = queueTimestamp(first.created_at);
      const timeB = queueTimestamp(second.created_at);

      if (!Number.isFinite(timeA)) {
        return Number.isFinite(timeB) ? 1 :
          Number(second.id) - Number(first.id);
      }

      if (!Number.isFinite(timeB)) return -1;

      const difference = state.sort === 'oldest'
        ? timeA - timeB
        : timeB - timeA;

      return difference || (
        state.sort === 'oldest'
          ? Number(first.id) - Number(second.id)
          : Number(second.id) - Number(first.id)
      );
    });

    const totalPages = Math.max(
      1,
      Math.ceil(filtered.length / state.pageSize)
    );

    state.page = Math.min(
      Math.max(1, state.page),
      totalPages
    );

    const start = (state.page - 1) * state.pageSize;

    const visible = filtered.slice(
      start,
      start + state.pageSize
    );

    // Preserve existing rows and their event listeners.
    rows.forEach(row => {
      row.style.display = 'none';

      const order = orderMap.get(row.dataset.queueId);
      const indicator = row.querySelector('[data-queue-age]');

      if (!order || !indicator) return;

      const age = now - queueTimestamp(order.created_at);
      const isActive = activeJobStatuses.includes(order.status);

      indicator.className = 'muted';
      indicator.textContent = '';

      if (isActive && age >= 0 && age < 3600000) {
        indicator.className = 'queue-new';
        indicator.textContent = 'NEW';

      } else if (isActive && age >= 86400000) {
        const days = Math.floor(age / 86400000);

        indicator.className = 'queue-waiting';
        indicator.textContent =
          `Order age: ${days} day${days === 1 ? '' : 's'}`;
      }
    });

    visible.forEach(row => {
      tbody.appendChild(row);
      row.style.display = '';
    });

    emptyRow.style.display =
      filtered.length === 0 ? '' : 'none';

    tbody.appendChild(emptyRow);

    toolbar.querySelectorAll('[data-queue-filter]')
      .forEach(button => {
        const status = button.dataset.queueFilter;

        const count = orders.filter(order =>
          matchesStatus(order, status)
        ).length;

        button.textContent = `${status} (${count})`;

        button.classList.toggle(
          'secondary',
          status !== state.status
        );

        button.setAttribute(
          'aria-pressed',
          String(status === state.status)
        );
      });

    find('#queueResultCount').textContent =
      `${filtered.length} matching order(s)`;

    find('#queuePageInfo').textContent =
      `Page ${state.page} of ${totalPages}`;

    find('#queuePrevious').disabled = state.page <= 1;
    find('#queueNext').disabled = state.page >= totalPages;
  }

  function updateFilters() {
    state.page = 1;
    applyFilters();
  }

  toolbar.querySelectorAll('[data-queue-filter]')
    .forEach(button => {
      button.addEventListener('click', () => {
        state.status = button.dataset.queueFilter;
        updateFilters();
      });
    });

  find('#queueSearch').addEventListener('input', event => {
    state.search = event.target.value;
    updateFilters();
  });

  find('#queueDate').addEventListener('change', event => {
    state.date = event.target.value;
    updateFilters();
  });

  find('#queuePayment').addEventListener('change', event => {
    state.payment = event.target.value;
    updateFilters();
  });

  find('#queueSort').addEventListener('change', event => {
    state.sort = event.target.value;
    updateFilters();
  });

  find('#queuePageSize').addEventListener('change', event => {
    state.pageSize = Number(event.target.value);
    updateFilters();
  });

  find('#queuePrevious').addEventListener('click', () => {
    state.page--;
    applyFilters();
  });

  find('#queueNext').addEventListener('click', () => {
    state.page++;
    applyFilters();
  });

  find('#queueClear').addEventListener('click', () => {
    Object.assign(state, {
      status: 'Active',
      search: '',
      payment: 'All',
      date: 'All',
      sort: 'newest',
      page: 1,
      pageSize: 10
    });

    syncControls();
    applyFilters();
  });


  // Initialize the order queue.
  syncControls();
  applyFilters();

  const refreshButton = find('#queueRefresh');
  const refreshMessage = find('#queueRefreshMessage');

  const knownIds = new Set(
    orders.map(order => String(order.id))
  );

  function queueSignature(records) {
    return JSON.stringify(
      records.map(order => [
        order.id,
        order.status,
        order.payment_status,
        order.updated_at,
        order.total_price
      ]).sort((a, b) => Number(a[0]) - Number(b[0]))
    );
  }

  const originalSignature = queueSignature(orders);

  let checkingOrders = false;
  let refreshingOrders = false;

  async function checkOrderUpdates() {
    if (
      !panel.isConnected ||
      document.hidden ||
      panel.getClientRects().length === 0 ||
      checkingOrders ||
      refreshingOrders
    ) {
      return;
    }

    checkingOrders = true;

    try {
      const response = await api('/api/orders');

      if (!panel.isConnected) return;

      const latestOrders = response.data;

      const newOrders = latestOrders.filter(
        order => !knownIds.has(String(order.id))
      );

      const hasChanges =
        queueSignature(latestOrders) !== originalSignature;

      refreshMessage.classList.toggle(
        'queue-update-available',
        hasChanges
      );

      if (newOrders.length > 0) {
        refreshMessage.textContent =
          `${newOrders.length} new order(s) available. ` +
          'Refresh to view the latest records.';

      } else if (hasChanges) {
        refreshMessage.textContent =
          'Order updates available. Refresh the queue.';

      } else {
        refreshMessage.textContent =
          'Queue is up to date. Last checked: ' +
          formatDate(new Date().toISOString());
      }

    } catch (error) {
      refreshMessage.classList.remove(
        'queue-update-available'
      );

      refreshMessage.textContent =
        'Unable to check updates. Try Refresh orders.';

    } finally {
      checkingOrders = false;
    }
  }

  refreshButton.addEventListener('click', async () => {
    if (refreshingOrders) return;

    refreshingOrders = true;
    refreshButton.disabled = true;
    refreshButton.textContent = 'Refreshing...';

    try {
      await render();

    } catch (error) {
      refreshMessage.textContent =
        'Unable to refresh orders. Please try again.';

    } finally {
      refreshingOrders = false;
      refreshButton.disabled = false;
      refreshButton.textContent = 'Refresh orders';
    }
  });

  const queueMonitor = window.setInterval(() => {
    if (!panel.isConnected) {
      window.clearInterval(queueMonitor);
      return;
    }

    checkOrderUpdates();
  }, 30000);
}



// ==========================================
// JOB ORDER DETAILS AND STATUS HISTORY
// ==========================================

async function showJobOrderDetails(orderId) {
  if (!['owner', 'staff'].includes(currentUser.role)) {
    return;
  }

  if (document.getElementById('jobDetailsDialog')) {
    return;
  }

  const dialog = document.createElement('dialog');

  dialog.id = 'jobDetailsDialog';
  dialog.className = 'job-details-dialog';

  dialog.setAttribute(
    'aria-labelledby',
    'jobDetailsTitle'
  );

  dialog.innerHTML = `
    <div class="job-details-accent"></div>

    <div class="job-details-header">
      <div>
        <p class="eyebrow">ORDER INFORMATION</p>
        <h2 id="jobDetailsTitle">Job order details</h2>
      </div>

      <button
        type="button"
        class="btn secondary"
        data-close-details
      >
        Close
      </button>
    </div>

    <div class="job-details-content"
         aria-live="polite">
      Loading order information...
    </div>
  `;

  document.body.appendChild(dialog);

  const content = dialog.querySelector(
    '.job-details-content'
  );

  dialog.querySelector('[data-close-details]')
    .addEventListener('click', () => {
      dialog.close();
    });

  dialog.addEventListener('close', () => {
    dialog.remove();
  });

  dialog.showModal();

  try {
    const response = await api(
      `/api/orders/${Number(orderId)}`
    );

    if (!dialog.isConnected) return;

    const order = response.data;

    const history = Array.isArray(response.history)
      ? response.history
      : [];

    const paymentStatus = getPaymentStatus(order);

    dialog.querySelector('#jobDetailsTitle')
      .textContent = order.title || 'Job order details';

    const fields = [
      ['Job code', order.job_code],
      ['Customer', order.customer_name],
      ['Date submitted (PHT)', formatDate(order.created_at)],
      ['Last updated (PHT)', formatDate(order.updated_at)],
      ['Document', order.file_name],
      ['Paper size', order.paper_size],
      [
        'Print type',
        order.color_type === 'colored'
          ? 'Colored'
          : 'Black & white'
      ],
      ['Pages', order.pages],
      ['Copies', order.copies],
      ['Binding', order.binding],
      ['Total amount', money(order.total_price)],
      ['Payment', getPaymentStatusLabel(paymentStatus)]
    ];

    content.innerHTML = `
      <div class="job-details-status">
        <span class="status ${esc(order.status)}">
          ${esc(order.status)}
        </span>

        <span class="status payment-${esc(
          paymentStatus.toLowerCase()
        )}">
          ${esc(getPaymentStatusLabel(paymentStatus))}
        </span>
      </div>

      <div class="job-details-grid">
        ${fields.map(([label, value]) => `
          <div class="job-detail-item">
            <small>${esc(label)}</small>
            <strong>
              ${esc(String(value ?? '—'))}
            </strong>
          </div>
        `).join('')}
      </div>

      ${order.file_path ? `
        <a
          class="btn secondary"
          href="/api/orders/${Number(order.id)}/file"
        >
          Download print file
        </a>
      ` : ''}

      ${['owner', 'staff'].includes(currentUser.role) ? `
  <section class="print-config-panel">

    <div class="print-config-heading">
      <span class="print-config-kicker">
        PRINTING REQUIREMENTS
      </span>
      <h3>Print Configuration</h3>
      <p>
        Follow the customer's requested printing settings
        before processing this order.
      </p>
    </div>

    <div class="print-config-grid">

      <div class="print-config-item">
        <span>Paper Size</span>
        <strong>${esc(order.paper_size || 'Not specified')}</strong>
      </div>

      <div class="print-config-item">
        <span>Paper Dimensions</span>
        <strong>${esc(({
          A4: '210 × 297 mm',
          A3: '297 × 420 mm',
          Letter: '8.5 × 11 inches',
          Legal: '8.5 × 14 inches'
        })[order.paper_size] || 'Verify paper size')}</strong>
      </div>

      <div class="print-config-item">
        <span>Print Color</span>
        <strong>
          ${order.color_type === 'colored'
            ? 'Full Color'
            : 'Black and White'}
        </strong>
      </div>

      <div class="print-config-item">
        <span>Number of Pages</span>
        <strong>${esc(String(order.pages ?? '—'))}</strong>
      </div>

      <div class="print-config-item">
        <span>Number of Copies</span>
        <strong>${esc(String(order.copies ?? '—'))}</strong>
      </div>

      <div class="print-config-item">
        <span>Binding</span>
        <strong>${esc(String(order.binding ?? 'Not specified'))}</strong>
      </div>

    </div>

    <div class="automatic-print-actions">

  <h3>Automatic Printing</h3>

  <p class="muted">
    Printer: EPSON L3210 Series
  </p>

  <p class="muted">
    Printing settings are automatically retrieved
    from the customer's job order.
  </p>

  ${!order.file_path ? `
    <p class="print-config-note">
      No uploaded document available.
    </p>
  ` : getPaymentStatus(order) !== 'PAID' ? `
    <p class="print-config-note">
      Payment must be completed before printing.
    </p>
  ` : order.status !== 'Processing' ? `
    <p class="print-config-note">
      The order must be in Processing status
      before printing.
    </p>
  ` : !['A4', 'Letter', 'Legal'].includes(order.paper_size) ? `
    <p class="print-config-note">
      Selected paper size is not supported
      by Epson L3210.
    </p>
  ` : `
    <button
      type="button"
      class="btn primary"
      data-print-document="${Number(order.id)}"
    >
      Print Document
    </button>
  `}

</div>

${['owner', 'staff'].includes(currentUser?.role) ? `
  <div class="print-history-actions">
    <button
      type="button"
      class="btn secondary"
      data-print-history="${Number(order.id)}"
    >
      View Printing History
    </button>
  </div>
` : ''}


<details class="print-driver-guide">

  <summary>Printer Setup & Driver</summary>

  <div class="printer-setup-info">

    <strong>EPSON L3210 Series</strong>

    <p>
      Recommended printer for TINTALA automatic printing.
    </p>

    <div class="printer-setup-requirements">
      <span>Official Epson L3210 Driver</span>
      <span>QZ Tray Local Printing Service</span>
      <span>USB Printer Connection</span>
    </div>

    <a href="https://www.epson.com.ph/Support"
       target="_blank"
       rel="noopener noreferrer"
       class="btn secondary">
      Epson Driver Support
    </a>

  </div>

</details>


    <details class="print-driver-guide">

      <summary>Document Printing Checklist</summary>

      <ol class="print-checklist">
        <li>Download and open the customer's document.</li>
        <li>Verify the document's page size and orientation.</li>
        <li>Select the correct printer and installed driver.</li>
        <li>Match the requested paper size and print color.</li>
        <li>Set the correct number of copies.</li>
        <li>Use Actual Size (100%) when appropriate.</li>
        <li>Review the print preview for cropped content.</li>
        <li>Confirm all settings before printing.</li>
      </ol>

      <p class="print-config-note">
        PDF is recommended to preserve document layout.
        Convert editable documents to PDF only after
        verifying their original formatting.
      </p>

    </details>


    <p class="print-config-note">
  TINTALA automatically applies the customer's paper
  size, print color, and number of copies through
  QZ Tray and the Epson L3210 printer driver.
  Verify the physical output before marking the
  order as Ready for Pickup.
</p>

  </section>
` : ''}

      <div class="job-timeline-section">

        <h3>Order activity</h3>

        <p class="muted">
          Recorded printing status changes.
          All timestamps use Philippine time.
        </p>

        ${history.length ? `
          <ol class="job-status-timeline">
            ${history.map(log => `
              <li>

                <span class="status ${esc(log.new_status)}">
                  ${esc(log.new_status)}
                </span>

                <strong>
                  ${log.old_status
                    ? esc(log.old_status) +
                      ' → ' +
                      esc(log.new_status)
                    : 'Initial recorded status'}
                </strong>

                <small>
                  ${esc(formatDate(log.created_at))}
                </small>

                <small>
                  Updated by:
                  ${esc(log.changed_by_name || 'Unknown')}
                </small>

              </li>
            `).join('')}
          </ol>

        ` : `
          <p class="muted">
            No recorded status history available.
          </p>
        `}

      </div>
    `;

  } catch (error) {
    if (!dialog.isConnected) return;

    content.textContent =
      error.message || 'Unable to load order details.';
  }
}


async function render() {
  const { data: orders } = await api('/api/orders');

  const isCustomer = currentUser.role === 'customer';
  const isOwner = currentUser.role === 'owner';
  const isStaff = currentUser.role === 'staff';
  const canManageStatus = isOwner || isStaff;

  // Load payment transactions for the current user's role.
  const {
    payments,
    error: paymentHistoryError
  } = await loadPaymentHistory();

  // Paid orders are available to customers, staff, and owners.
  const paidOrders = getPaidOrders(payments);

  let report = null;

  if (!isCustomer) {
    const dailyReport = await api('/api/reports/daily-sales');

    report = {
      ...dailyReport.data,
      date: dailyReport.date
    };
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

    ${!isCustomer ? overviewStatsMarkup(report) : ''}

    ${isCustomer
      ? '<section class="panel" id="formPanel" hidden></section>'
      : ''}


${!isCustomer ? `
  <!-- QR CLAIM VERIFICATION -->

  <section class="panel claim-verification-panel"
           id="claimVerificationPanel">

    <div class="claim-verify-heading">

      <div>
        <span class="claim-modal-eyebrow">
          ORDER COLLECTION
        </span>

        <h2>Claim verification.</h2>

        <p>
          Verify the customer's claim code before
          releasing printed documents.
        </p>
      </div>

      <span class="claim-verify-tag">
        QR CLAIM SYSTEM
      </span>

    </div>


<!-- QR CAMERA SCANNER -->

<div class="claim-scanner-section">

  <div class="claim-scanner-heading">

    <div>
      <h3>Scan customer QR</h3>

      <p>
        Use your camera to scan the customer's
        QR claim code.
      </p>
    </div>

    <button
      type="button"
      class="btn claim-qr-btn"
      id="startClaimScanner"
    >
      Scan QR Code
    </button>

  </div>

  <div id="claimScannerPanel"
       class="claim-scanner-panel"
       hidden>

    <div id="claimQrReader"></div>

    <p id="claimScannerMessage"
       class="claim-scanner-message"
       role="status"
       aria-live="polite">

      Position the QR code inside the camera frame.

    </p>

    <button
      type="button"
      id="stopClaimScanner"
      class="btn secondary"
    >
      Stop Camera
    </button>

  </div>

</div>


<!-- QR IMAGE UPLOAD -->

<div class="claim-upload-section">

  <div class="claim-upload-heading">

    <div>
      <span class="claim-modal-eyebrow">
        ALTERNATIVE SCANNING
      </span>

      <h3>Upload QR image</h3>

      <p>
        Select a saved customer QR image
        to verify the claim code.
      </p>
    </div>

    <button
      type="button"
      class="btn claim-upload-btn"
      id="uploadClaimQrButton"
    >
      Upload QR Image
    </button>

  </div>

  <input
    type="file"
    id="claimQrFileInput"
    accept="image/png,image/jpeg,image/webp"
    hidden
  >

  <div
    id="claimQrFileReader"
    class="claim-file-reader"
    hidden
  ></div>

  <div
    id="claimQrUploadMessage"
    class="claim-upload-message"
    role="status"
    aria-live="polite"
    hidden
  ></div>

  <small class="claim-upload-hint">
    Supported formats: PNG, JPG, JPEG and WEBP.
    Maximum file size: 5 MB.
  </small>

</div>


<div class="claim-scanner-divider">
  <span>OR ENTER CLAIM CODE MANUALLY</span>
</div>


    <form id="claimVerifyForm"
          class="claim-verify-form">

      <label for="claimCodeInput">
        Customer claim code
      </label>

      <div class="claim-verify-input-group">

        <input
          type="text"
          id="claimCodeInput"
          placeholder="e.g. TN-DEMO-021"
          maxlength="80"
          autocomplete="off"
          required
        >

        <button
          class="btn claim-qr-btn"
          id="verifyClaimButton"
          type="submit"
        >
          Verify Claim Code
        </button>

      </div>

      <small>
        Enter the job code displayed below
        the customer's QR image.
      </small>

    </form>

    <div id="claimVerifyResult"
         aria-live="polite"
         hidden>
    </div>

  </section>
` : ''}


    <!-- Unpaid and active job orders -->
    <section class="panel" id="jobQueuePanel">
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
              ${!isCustomer ? '<th>Date & Time (PHT)</th>' : ''}
              <th>Customer</th>
              <th>Job details</th>
              <th>Copies</th>
              <th>Total</th>
              <th>Status</th>
              <th>Payment</th>
              ${!isCustomer ? '<th>Action</th>' : ''}
            </tr>
          </thead>

          <tbody ${isCustomer
  ? 'data-simple-pagination="customer-orders"'
  : ''}>
  ${orders.map(o => {
              const paymentStatus = getPaymentStatus(o);

              const canPay =
                isCustomer &&
                o.status !== 'Cancelled' &&
                paymentStatus !== 'PAID';

              return `
                <tr data-queue-id="${Number(o.id)}">
                    <td>
                      <b>${esc(o.job_code)}</b>
                    </td>

                    ${!isCustomer ? `
                      <td>
                        ${esc(formatDate(o.created_at))}
                        <div>
                          <small class="muted" data-queue-age></small>
                        </div>
                      </td>
                    ` : ''}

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

    ${paymentStatus === 'AWAITING_PAYMENT' ? `
      <div style="margin-top:8px">
        <button
          class="btn secondary"
          type="button"
          data-verify-payment="${Number(o.id)}"
        >
          Verify Payment
        </button>

        <small class="muted"
               style="display:block;margin-top:4px">
          Already paid? Verify your transaction.
        </small>
      </div>
    ` : ''}

  </td>
` : ''}

${!isCustomer ? `
  <td>
    <span class="status payment-${esc(paymentStatus.toLowerCase())}">
      ${esc(getPaymentStatusLabel(paymentStatus))}
    </span>
  </td>
` : ''}

${!isCustomer ? `
  <td>

    ${canManageStatus ? `

      ${!['Released', 'Cancelled'].includes(o.status) ? `

        <select
          aria-label="Change status"
          data-status="${o.id}"
          data-current-status="${esc(o.status)}"
          style="padding:7px;border:1px solid #dce4de;border-radius:7px"
        >
          ${(isOwner
            ? ['Pending', 'Processing', 'Ready', 'Cancelled']
            : ['Pending', 'Processing', 'Ready']
          ).map(s => `
            <option
              value="${s}"
              ${s === o.status ? 'selected' : ''}
            >
              ${s}
            </option>
          `).join('')}
        </select>

      ` : `
        <span class="muted">
          Status finalized
        </span>
      `}

      ${o.status === 'Ready' && paymentStatus === 'PAID' ? `

  <button
    class="btn secondary"
    data-qr="${Number(o.id)}"
    data-job-code="${esc(o.job_code)}"
    type="button"
  >
    View Claim QR
  </button>

` : o.status === 'Released' ? `

  <span class="claim-message claimed">
    Already claimed
  </span>

` : o.status === 'Cancelled' ? `

  <span class="muted">
    Order cancelled
  </span>

` : paymentStatus !== 'PAID' ? `

  <span class="muted">
    Awaiting payment
  </span>

` : `

  <span class="muted">
    Not ready for pickup
  </span>

`}

<button
  class="btn secondary"
  data-order-details="${Number(o.id)}"
  type="button"
>
  View Details
</button>

      ${(
        isOwner &&
        ['Pending', 'Cancelled'].includes(o.status) &&
        o.payment_status === 'UNPAID'
      ) ? `
        <button
          class="btn danger"
          data-delete="${o.id}"
          type="button"
        >
          Delete
        </button>
      ` : ''}

    ` : `
      <span class="muted">View only</span>
    `}

  </td>
` : ''}

                </tr>
              `;
            }).join('') || `
              <tr>
                <td colspan="${isCustomer ? 7 : 9}">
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
              <th>Actions</th>
            </tr>
          </thead>

          <tbody data-simple-pagination="paid-orders">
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
  <div class="claim-actions">

    <a
      class="btn secondary"
      href="/receipt.html?id=${encodeURIComponent(order.id)}"
    >
      View Receipt
    </a>

    ${isCustomer ? `
      ${order.job_status === 'Ready' ? `

        <button
          class="btn claim-qr-btn"
          data-qr="${Number(order.job_order_id)}"
          data-job-code="${esc(order.job_code)}"
          type="button"
        >
          View Claim QR
        </button>

      ` : order.job_status === 'Released' ? `

        <span class="claim-message claimed">
          Already claimed
        </span>

      ` : order.job_status === 'Cancelled' ? `

        <span class="claim-message">
          Claim unavailable
        </span>

      ` : `

        <span class="claim-message">
          QR available when ready
        </span>

      `}
    ` : ''}

  </div>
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

           <tbody data-simple-pagination="payment-history">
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

  // Manual and automatic payment verification.
if (isCustomer) {

  document.querySelectorAll(
    '[data-verify-payment]'
  ).forEach(button => {

    button.addEventListener('click', async () => {

      await verifyCustomerPayment(
        button.dataset.verifyPayment,
        button
      );

    });

  });

  verifyReturnedPayment();

}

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

  // ==========================================
  // SHARED QR CLAIM CODE HANDLER
  // Available to customers and authorized owners
  // ==========================================

  // Initialize pagination for shared dashboard tables.
setupSharedPagination();

    // Initialize job order filters for management roles.
  if (!isCustomer) {
  setupJobQueue(orders);

  document.querySelectorAll('[data-order-details]')
    .forEach(button => {
      button.addEventListener('click', () => {
        showJobOrderDetails(
          Number(button.dataset.orderDetails)
        );
      });
    });
}
  document.querySelectorAll('[data-qr]').forEach(button => {

    button.addEventListener('click', () => {

      const modal = document.getElementById('claimQrModal');

      const image = document.getElementById('claimQrImage');

      const loading = document.getElementById('claimQrLoading');

      const errorBox = document.getElementById('claimQrError');

      const content = document.getElementById('claimQrContent');

      const jobCode = document.getElementById('claimQrJobCode');

      const download = document.getElementById('downloadClaimQr');

      const closeTop = document.getElementById('closeClaimQr');

      const closeBottom = document.getElementById('closeClaimQrBottom');

      if (
        !modal ||
        !image ||
        !loading ||
        !errorBox ||
        !content ||
        !jobCode ||
        !download ||
        !closeTop ||
        !closeBottom
      ) {

        alert('QR popup is missing. Please check dashboard.html.');

        return;
      }

      const orderId = Number(button.dataset.qr);

      const code = button.dataset.jobCode || '';

      if (!Number.isSafeInteger(orderId) || orderId < 1) {

        alert('Invalid job order.');

        return;
      }

      if (modal.open) return;

      const originalLabel = button.textContent.trim();

      const request = new AbortController();

      let imageUrl = null;

      button.disabled = true;

      button.textContent = 'Loading...';

      loading.hidden = false;

      errorBox.hidden = true;

      errorBox.textContent = '';

      content.hidden = true;

      download.hidden = true;

      image.removeAttribute('src');

      download.removeAttribute('href');

      jobCode.textContent = code;

      modal.showModal();

      // Close the QR popup.
      closeTop.onclick = () => modal.close();

      closeBottom.onclick = () => modal.close();

      // Clean up the image and pending request.
      modal.addEventListener('close', () => {

        request.abort();

        if (imageUrl) {

          URL.revokeObjectURL(imageUrl);

          imageUrl = null;
        }

        image.removeAttribute('src');

        download.removeAttribute('href');

        content.hidden = true;

        download.hidden = true;

        button.disabled = false;

        button.textContent = originalLabel;

        button.focus();

      }, { once: true });

      // Retrieve the QR image from the existing API.
      fetch(`/api/orders/${orderId}/qr`, {

        signal: request.signal,

        credentials: 'same-origin',

        cache: 'no-store'

      })

        .then(async response => {

          if (!response.ok) {

            const data = await response.json()
              .catch(() => ({}));

            throw new Error(
              data.error || 'QR service unavailable.'
            );
          }

          const contentType =
            response.headers.get('Content-Type') || '';

          if (!contentType.startsWith('image/')) {

            throw new Error(
              'The QR service returned an invalid image.'
            );
          }

          return response.blob();

        })

        .then(blob => {

          if (request.signal.aborted || !modal.open) {

            return;
          }

          imageUrl = URL.createObjectURL(blob);

          image.src = imageUrl;

          download.href = imageUrl;

          const safeCode = code.replace(
            /[^a-zA-Z0-9_-]/g,
            ''
          );

          download.download =
            `TINTALA-${safeCode || orderId}-claim.png`;

          loading.hidden = true;

          content.hidden = false;

          download.hidden = false;

        })

        .catch(error => {

          if (request.signal.aborted) return;

          errorBox.textContent =
            error.message || 'Unable to generate the QR code.';

          errorBox.hidden = false;

        })

        .finally(() => {

          if (!request.signal.aborted) {

            loading.hidden = true;

            button.disabled = false;

            button.textContent = originalLabel;
          }

        });

    });

  });


// ==========================================
// OWNER AND STAFF CLAIM VERIFICATION
// ==========================================

const claimForm =
  document.getElementById('claimVerifyForm');

if (claimForm) {

  const claimInput =
    document.getElementById('claimCodeInput');

  const claimResult =
    document.getElementById('claimVerifyResult');

  const verifyButton =
    document.getElementById('verifyClaimButton');

  claimForm.addEventListener('submit', async event => {

    event.preventDefault();

    const code = claimInput.value.trim().toUpperCase();

    claimResult.hidden = false;

    if (!/^[A-Z0-9-]{1,80}$/.test(code)) {

      claimResult.innerHTML = `
        <div class="notice error">
          Please enter a valid claim code.
        </div>
      `;

      return;
    }

    verifyButton.disabled = true;
    verifyButton.textContent = 'Verifying...';

    claimResult.innerHTML = `
      <div class="claim-verify-loading">
        Searching for job order...
      </div>
    `;

    try {

      const response = await api(
        `/api/claims/${encodeURIComponent(code)}`
      );

      const order = response.data;

      claimResult.innerHTML = `

        <div class="claim-result-card
          ${order.can_release
            ? 'claim-result-success'
            : 'claim-result-warning'}">

          <div class="claim-result-header">

            <div>

              <span class="claim-modal-eyebrow">
                VERIFICATION RESULT
              </span>

              <h3>${esc(order.job_code)}</h3>

            </div>

            <span class="claim-result-badge">

              ${order.can_release
                ? 'VERIFIED'
                : 'NOT ELIGIBLE'}

            </span>

          </div>

          <div class="claim-result-grid">

            <div>
              <small>Customer</small>
              <strong>
                ${esc(order.customer_name)}
              </strong>
            </div>

            <div>
              <small>Document</small>
              <strong>
                ${esc(order.title)}
              </strong>
            </div>

            <div>
              <small>Paper size</small>
              <strong>
                ${esc(order.paper_size)}
              </strong>
            </div>

            <div>
              <small>Print type</small>
              <strong>
                ${order.color_type === 'colored'
                  ? 'Colored'
                  : 'Black & white'}
              </strong>
            </div>

            <div>
              <small>Pages</small>
              <strong>${esc(order.pages)}</strong>
            </div>

            <div>
              <small>Copies</small>
              <strong>${esc(order.copies)}</strong>
            </div>

            <div>
              <small>Binding</small>
              <strong>${esc(order.binding)}</strong>
            </div>

            <div>
              <small>Total price</small>
              <strong>${money(order.total_price)}</strong>
            </div>

            <div>
              <small>Payment status</small>
              <strong>
                ${esc(order.payment_status)}
              </strong>
            </div>

            <div>
              <small>Printing status</small>
              <strong>${esc(order.status)}</strong>
            </div>

          </div>

          <div class="claim-result-message">

            ${esc(order.message)}

          </div>


<div class="claim-release-actions">

  ${order.can_release ? `

    <button
      class="btn claim-release-btn"
      type="button"
      id="confirmClaimRelease"
    >
      Confirm & Release Order
    </button>

  ` : ''}

  <button
    class="btn secondary"
    type="button"
    id="clearClaimResult"
  >
    Clear Result
  </button>

</div>

        </div>
      `;


const releaseButton =
  document.getElementById('confirmClaimRelease');

if (releaseButton) {

  releaseButton.addEventListener('click', async () => {

    const confirmed = confirm(
      `Release order ${order.job_code} to the customer?`
    );

    if (!confirmed) return;

    releaseButton.disabled = true;
    releaseButton.textContent = 'Releasing order...';

    try {

      await api(
        `/api/orders/${Number(order.id)}/status`,
        {
          method: 'PUT',
          body: JSON.stringify({
            status: 'Released',
            note: `Claim verified: ${order.job_code}`
          })
        }
      );

      alert(
        `Order ${order.job_code} successfully released.`
      );

      await render();

    } catch (error) {

      alert(error.message);

      releaseButton.disabled = false;
      releaseButton.textContent =
        'Confirm & Release Order';

    }

  });

}

      document.getElementById(
        'clearClaimResult'
      ).onclick = () => {

        claimResult.hidden = true;
        claimResult.innerHTML = '';
        claimInput.value = '';
        claimInput.focus();

      };

    } catch (error) {

      claimResult.innerHTML = `
        <div class="notice error">
          ${esc(error.message)}
        </div>
      `;

    } finally {

      verifyButton.disabled = false;

      verifyButton.textContent =
        'Verify Claim Code';

    }

  });

}



// ==========================================
// TINTALA CAMERA QR SCANNER
// ==========================================

const startScannerButton =
  document.getElementById('startClaimScanner');

const stopScannerButton =
  document.getElementById('stopClaimScanner');

const scannerPanel =
  document.getElementById('claimScannerPanel');

const scannerMessage =
  document.getElementById('claimScannerMessage');

if (
  startScannerButton &&
  stopScannerButton &&
  scannerPanel &&
  scannerMessage
) {

  let scanner = null;
  let scannerRunning = false;
  let scannerStarting = false;
  let scanLocked = false;
  let stopRequested = false;

  const scannerInput =
    document.getElementById('claimCodeInput');

  const scannerForm =
    document.getElementById('claimVerifyForm');

  async function stopCamera() {

    stopRequested = true;
    scanLocked = true;

    if (scannerStarting) return;

    if (scanner && scannerRunning) {

      try {

        await scanner.stop();

      } catch (error) {

        console.error(
          'Unable to stop QR scanner:',
          error
        );

        scannerMessage.textContent =
          'Unable to stop camera. Please retry.';

        return;
      }

      scannerRunning = false;

    }

    if (scanner) {

      try {
        scanner.clear();
      } catch (error) {
        console.warn(error);
      }

      scanner = null;
    }

    scannerPanel.hidden = true;

    startScannerButton.disabled = false;

    startScannerButton.textContent =
      'Scan QR Code';

  }

  startScannerButton.addEventListener(
    'click',
    async () => {

      if (scannerRunning || scannerStarting) {
        return;
      }

      if (typeof Html5Qrcode === 'undefined') {

        alert('QR scanner library is not loaded.');

        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {

        alert(
          'Camera access requires HTTPS or localhost.'
        );

        return;
      }

      scannerStarting = true;
      stopRequested = false;
      scanLocked = false;

      scannerPanel.hidden = false;

      startScannerButton.disabled = true;

      startScannerButton.textContent =
        'Starting camera...';

      scannerMessage.textContent =
        'Requesting camera access...';

      try {

        scanner = new Html5Qrcode(
          'claimQrReader',
          {
            formatsToSupport: [
              Html5QrcodeSupportedFormats.QR_CODE
            ]
          }
        );

        await scanner.start(

          { facingMode: 'environment' },

          {
  fps: 15,
  qrbox: (viewfinderWidth, viewfinderHeight) => {
    const size = Math.floor(
      Math.min(viewfinderWidth, viewfinderHeight) * 0.85
    );

    return {
      width: size,
      height: size
    };
  },
  disableFlip: false
},

          async decodedText => {

            if (
              scanLocked ||
              scannerStarting ||
              !scannerRunning
            ) return;

            const code = String(decodedText)
              .trim()
              .toUpperCase();

            if (!/^[A-Z0-9-]{1,80}$/.test(code)) {

              scannerMessage.textContent =
                'Invalid claim QR. Scan a TINTALA claim code.';

              return;

            }

            // Prevent repeated scanning.
            scanLocked = true;

            scannerMessage.textContent =
              'QR detected. Verifying claim...';

            await stopCamera();

            // Fill the existing verification form.
            scannerInput.value = code;

            // Reuse the existing claim verification API.
            scannerForm.requestSubmit();

          },

          () => {
            // Ignore individual frames without a QR code.
          }

        );

        scannerRunning = true;
        scannerStarting = false;

        if (stopRequested) {
          await stopCamera();
          return;
        }

        scannerMessage.textContent =
          'Position the customer QR code inside the frame.';

        startScannerButton.textContent =
          'Camera Active';

      } catch (error) {

        scannerStarting = false;

        console.error(
          'QR scanner error:',
          error
        );

        await stopCamera();

        alert(
          'Unable to access camera. ' +
          'Check browser permissions or enter the claim code manually.'
        );

      }

    }
  );

  stopScannerButton.addEventListener(
    'click',
    stopCamera
  );

  // Stop the camera before leaving the dashboard.
  window.addEventListener(
    'pagehide',
    () => {
      void stopCamera();
    },
    { once: true }
  );

  // Stop the camera if the dashboard is re-rendered.
  const scannerObserver = new MutationObserver(() => {

    if (!scannerPanel.isConnected) {

      scannerObserver.disconnect();

      void stopCamera();

    }

  });

  scannerObserver.observe(root, {
    childList: true,
    subtree: true
  });

}



// ==========================================
// TINTALA — QR IMAGE UPLOAD SCANNER
// ==========================================

const uploadQrButton =
  document.getElementById('uploadClaimQrButton');

const uploadQrInput =
  document.getElementById('claimQrFileInput');

const uploadQrReader =
  document.getElementById('claimQrFileReader');

const uploadQrMessage =
  document.getElementById('claimQrUploadMessage');

if (
  uploadQrButton &&
  uploadQrInput &&
  uploadQrReader &&
  uploadQrMessage
) {

  const fileClaimInput =
    document.getElementById('claimCodeInput');

  const fileClaimForm =
    document.getElementById('claimVerifyForm');

  const cameraPanel =
    document.getElementById('claimScannerPanel');

  const cameraButton =
    document.getElementById('startClaimScanner');

  const claimVerifyButton =
    document.getElementById('verifyClaimButton');

  let fileScanning = false;

  function showUploadMessage(message, type) {

    uploadQrMessage.hidden = false;

    uploadQrMessage.className =
      `claim-upload-message ${type}`;

    uploadQrMessage.textContent = message;

  }

  uploadQrButton.addEventListener('click', () => {

    if (fileScanning) return;

    if (cameraPanel && !cameraPanel.hidden) {

      showUploadMessage(
        'Stop the camera before uploading a QR image.',
        'error'
      );

      return;

    }

    uploadQrInput.click();

  });

  uploadQrInput.addEventListener('change', async () => {

    const file = uploadQrInput.files?.[0];

    if (!file || fileScanning) return;

    if (cameraPanel && !cameraPanel.hidden) {

      showUploadMessage(
        'Stop the camera before scanning an image.',
        'error'
      );

      uploadQrInput.value = '';

      return;

    }

    const allowedTypes = [
      'image/png',
      'image/jpeg',
      'image/webp'
    ];

    if (!allowedTypes.includes(file.type)) {

      showUploadMessage(
        'Please select a PNG, JPG or WEBP image.',
        'error'
      );

      uploadQrInput.value = '';

      return;

    }

    if (file.size > 5 * 1024 * 1024) {

      showUploadMessage(
        'Image size must not exceed 5 MB.',
        'error'
      );

      uploadQrInput.value = '';

      return;

    }

    if (typeof Html5Qrcode === 'undefined') {

      showUploadMessage(
        'QR scanner library is not available.',
        'error'
      );

      uploadQrInput.value = '';

      return;

    }

    if (claimVerifyButton?.disabled) {

      showUploadMessage(
        'Please wait for the current verification to finish.',
        'error'
      );

      uploadQrInput.value = '';

      return;

    }

    fileScanning = true;

    uploadQrButton.disabled = true;

    uploadQrButton.textContent =
      'Scanning Image...';

    if (cameraButton) {
      cameraButton.disabled = true;
    }

    uploadQrReader.hidden = false;

    showUploadMessage(
      'Reading QR code from the selected image...',
      'loading'
    );

    let fileScanner = null;

    try {

      fileScanner = new Html5Qrcode(
        'claimQrFileReader',
        {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.QR_CODE
          ]
        }
      );

      // Decode the image locally in the browser.
      const decodedText = await fileScanner.scanFile(
        file,
        false
      );

      const code = String(decodedText)
        .trim()
        .toUpperCase();

      if (!/^[A-Z0-9-]{1,80}$/.test(code)) {

        showUploadMessage(
          'This image does not contain a valid claim code.',
          'error'
        );

        return;

      }

      if (!fileClaimForm?.isConnected) {
        return;
      }

      showUploadMessage(
        `QR detected: ${code}. Checking order details...`,
        'success'
      );

      // Reuse the existing claim verification form.
      fileClaimInput.value = code;

      fileClaimForm.requestSubmit();

    } catch (error) {

      console.error(
        'QR image scanning failed:',
        error
      );

      showUploadMessage(
        'Unable to read the QR code. Please upload a clearer image.',
        'error'
      );

    } finally {

      if (fileScanner) {

        try {
          fileScanner.clear();
        } catch (error) {
          console.warn(error);
        }

      }

      uploadQrReader.hidden = true;

      uploadQrInput.value = '';

      uploadQrButton.disabled = false;

      uploadQrButton.textContent =
        'Upload QR Image';

      if (cameraButton) {
        cameraButton.disabled = false;
      }

      fileScanning = false;

    }

  });

}



// Owner and Staff can update printing status.
if (canManageStatus) {

  document.querySelectorAll('[data-status]').forEach(el => {

    el.addEventListener('change', async () => {

      const previousStatus = el.dataset.currentStatus;
      const newStatus = el.value;

      if (newStatus === 'Cancelled') {

        if (!confirm('Cancel this job order?')) {
          el.value = previousStatus;
          return;
        }

      }

      el.disabled = true;

      try {

        await api(`/api/orders/${el.dataset.status}/status`, {
          method: 'PUT',

          body: JSON.stringify({
            status: newStatus
          })
        });

        await render();

      } catch (error) {

        el.value = previousStatus;
        alert(error.message);

      } finally {

        el.disabled = false;

      }

    });

  });

}

// Only the Owner can delete eligible job orders.
if (isOwner) {

  document.querySelectorAll('[data-delete]').forEach(button => {

    button.addEventListener('click', async () => {

      if (!confirm('Delete this job order? This cannot be undone.')) {
        return;
      }

      button.disabled = true;

      try {

        await api(`/api/orders/${button.dataset.delete}`, {
          method: 'DELETE'
        });

        await render();

      } catch (error) {

        alert(error.message);

      } finally {

        button.disabled = false;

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
                  accept=".pdf,.docx,.jpg,.jpeg,.png"
                  required
                  aria-describedby="fileRequirements fileFeedback"
                >

                <small id="fileRequirements">
                  Accepted formats: PDF, DOCX, JPG, JPEG, PNG.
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
      '.docx',
      '.jpg',
      '.jpeg',
      '.png'
    ];

    const extension = file.name
      .slice(file.name.lastIndexOf('.'))
      .toLowerCase();

    if (!allowedExtensions.includes(extension)) {
      return 'Only PDF, DOCX, JPG, JPEG, and PNG files are allowed.';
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


// ==========================================
// TINTALA AUTOMATIC DOCUMENT PRINTING
// ==========================================

let printJobRunning = false;

document.addEventListener('click', async event => {

  const button = event.target.closest(
    '[data-print-document]'
  );

  if (!button || printJobRunning) return;

  if (!['owner', 'staff'].includes(currentUser?.role)) {
    return;
  }

  const orderId = Number(button.dataset.printDocument);

  const endpoint =
    `/api/orders/${orderId}/print-attempts`;

  let attempt = null;
  let submissionStarted = false;
  let submissionAccepted = false;
  let previouslySubmitted = false;

  printJobRunning = true;

  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = 'Checking printing history...';

  async function savePrintResult(status, errorMessage = '') {

    if (!attempt) return;

    return await api(`${endpoint}/${attempt.id}`, {
      method: 'PUT',

      body: JSON.stringify({
        status,
        error_message: errorMessage
      })
    });

  }

  try {

    // Retrieve the latest order information.
    const result = await api(`/api/orders/${orderId}`);

    const order = result.data;

    if (!order || getPaymentStatus(order) !== 'PAID') {
      throw new Error('Payment has not been verified.');
    }

    if (order.status !== 'Processing') {
      throw new Error(
        'Only processing orders can be printed.'
      );
    }

    // Retrieve persistent printing history.
    const historyResult = await api(endpoint);

    const history = historyResult.data;

    if (!Array.isArray(history)) {
      throw new Error(
        'Unable to verify printing history.'
      );
    }

    const unresolved = history.find(item =>
      ['RESERVED', 'UNKNOWN'].includes(item.status)
    );

    if (unresolved) {

      throw new Error(
        `Unresolved printing attempt #${unresolved.id}. ` +
        'Check the printer queue and contact the Owner.'
      );

    }

    previouslySubmitted = history.some(item =>
      ['SUBMITTED', 'CLEARED'].includes(item.status)
    );

    let reprintReason = '';

    // Require explicit confirmation before reprinting.
    if (previouslySubmitted) {

      const reason = window.prompt(
        'This order has a previous printing attempt.\n\n' +
        'Check the previous output and printer queue ' +
        'before proceeding.\n\n' +
        'Enter the reason for reprinting:'
      );

      if (reason === null) return;

      reprintReason = reason.trim();

      if (!reprintReason) {
        alert('A reprint reason is required.');
        return;
      }

      if (reprintReason.length > 500) {
        alert(
          'The reprint reason must not exceed 500 characters.'
        );
        return;
      }

    }

    button.textContent = 'Preparing document...';

    // Existing PDF validation and confirmation modal.
    const printed = await TintalaPrint.printOrder(
      order,

      async () => {

        button.textContent = 'Authorizing print job...';

        // Reserve the attempt after user confirmation.
        const reservation = await api(endpoint, {
          method: 'POST',

          body: JSON.stringify({
            reprint_reason: reprintReason
          })
        });

        attempt = reservation.data;

        if (!attempt?.id) {
          throw new Error(
            'Printing authorization was not received.'
          );
        }

        // Ensure the authorized settings match the
        // document configuration reviewed by the user.
        if (
          attempt.paper_size !== order.paper_size ||
          attempt.color_type !== order.color_type ||
          Number(attempt.pages) !== Number(order.pages) ||
          Number(attempt.copies) !== Number(order.copies) ||
          attempt.printer_name !== 'EPSON L3210 Series'
        ) {
          throw new Error(
            'Print configuration has changed. ' +
            'Please reopen the job order.'
          );
        }

        button.textContent = 'Sending to printer...';

        submissionStarted = true;

        return true;

      }
    );

    if (!printed) {

      // Cancelled before printer submission.
      return;

    }

    submissionAccepted = true;

    // Store the submission result persistently.
    await savePrintResult('SUBMITTED');

    previouslySubmitted = true;

    button.textContent = 'Reprint Document';

    alert(
      'Document submitted to the printer.\n\n' +
      'Printing history has been saved.\n\n' +
      'Verify the physical output before marking ' +
      'the order as Ready.'
    );

  } catch (error) {

    console.error('Printing error:', error);

    if (submissionAccepted) {

      // Printing may have succeeded even if the
      // server could not save the submission result.
      try {

        await savePrintResult('SUBMITTED');

        previouslySubmitted = true;

        alert(
          'Document submitted to the printer. ' +
          'Printing history has been saved.'
        );

      } catch (recordError) {

        console.error(
          'Unable to record print submission:',
          recordError
        );

        alert(
          'The document was submitted, but the ' +
          'printing history could not be confirmed.\n\n' +
          'Do not reprint. Contact the Owner.'
        );

      }

    } else {

      if (attempt?.id) {

        try {

          await savePrintResult(
            submissionStarted
              ? 'UNKNOWN'
              : 'CANCELLED',

            error.message
          );

        } catch (recordError) {

          console.error(
            'Unable to record printing result:',
            recordError
          );

        }

      }

      alert(
        error.message +
        '\n\nCheck the printer queue and printing ' +
        'history before retrying.'
      );

    }

  } finally {

    printJobRunning = false;

    button.disabled = false;

    button.textContent = previouslySubmitted
      ? 'Reprint Document'
      : originalText;

  }

});


// ==========================================
// TINTALA - PRINTING HISTORY
// ==========================================

async function openPrintHistory(orderId) {

  const endpoint =
    `/api/orders/${orderId}/print-attempts`;

  const dialog = document.createElement('dialog');

  dialog.className = 'print-confirm-dialog';

  dialog.innerHTML = `
    <div class="print-modal-stripe"></div>

    <div class="print-modal-content">

      <div class="print-modal-heading">
        <h2>Printing History</h2>
        <p>Review previous printing attempts.</p>
      </div>

      <div data-history-content>
        Loading printing history...
      </div>

      <div class="print-modal-actions">
        <button type="button"
                class="btn secondary"
                data-history-close>
          Close
        </button>
      </div>

    </div>
  `;

  const content = dialog.querySelector(
    '[data-history-content]'
  );

  dialog.querySelector('[data-history-close]')
    .addEventListener('click', () => dialog.close());

  dialog.addEventListener('close', () => {
    dialog.remove();
  }, { once: true });

  async function loadHistory() {

    const result = await api(endpoint);

    const attempts = result.data;

    if (!Array.isArray(attempts)) {
      throw new Error('Invalid printing history.');
    }

    if (!attempts.length) {

      content.innerHTML = `
        <div class="print-history-empty">
          <strong>No printing history yet.</strong>
          <p>New printing attempts will appear here.</p>
        </div>
      `;

      return;
    }

    content.innerHTML = attempts.map(item => `

      <article class="print-history-card">

        <div class="print-history-header">

          <strong>Attempt #${Number(item.id)}</strong>

          <span class="print-history-status"
                data-status="${esc(item.status)}">
            ${esc(item.status)}
          </span>

        </div>

        <div class="print-history-details">

          <div>
            <span>Printer</span>
            <strong>${esc(item.printer_name)}</strong>
          </div>

          <div>
            <span>Requested by</span>
            <strong>${esc(item.requested_by_name)}</strong>
          </div>

          <div>
            <span>Paper size</span>
            <strong>${esc(item.paper_size)}</strong>
          </div>

          <div>
            <span>Print color</span>
            <strong>
              ${item.color_type === 'colored'
                ? 'Full Color'
                : 'Black & White'}
            </strong>
          </div>

          <div>
            <span>Pages / Copies</span>
            <strong>
              ${Number(item.pages)} /
              ${Number(item.copies)}
            </strong>
          </div>

          <div>
            <span>Created</span>
            <strong>
              ${esc(formatDate(item.created_at))}
            </strong>
          </div>

          <div>
            <span>Submitted at</span>
            <strong>
              ${item.submitted_at
                ? esc(formatDate(item.submitted_at))
                : '-'}
            </strong>
          </div>

        </div>

        ${item.reprint_reason ? `
          <p class="print-history-note">
            <strong>Reprint reason:</strong>
            ${esc(item.reprint_reason)}
          </p>
        ` : ''}

        ${item.error_message ? `
          <p class="print-history-note">
            <strong>Remarks:</strong>
            ${esc(item.error_message)}
          </p>
        ` : ''}

        ${
          currentUser?.role === 'owner' &&
          ['RESERVED', 'UNKNOWN'].includes(item.status)

          ? `
            <button
              type="button"
              class="btn secondary"
              data-clear-print-attempt="${Number(item.id)}"
            >
              Clear Unresolved Attempt
            </button>
          ` : ''
        }

      </article>

    `).join('');

  }

  content.addEventListener('click', async event => {

    const button = event.target.closest(
      '[data-clear-print-attempt]'
    );

    if (!button || printJobRunning) return;

    if (currentUser?.role !== 'owner') return;

    const attemptId = Number(
      button.dataset.clearPrintAttempt
    );

    const checked = window.confirm(
      'Before clearing this attempt, confirm that:\n\n' +
      '- The original printing operation has stopped.\n' +
      '- You have inspected the printer queue.\n' +
      '- You have checked the physical output.\n\n' +
      'Have you completed these checks?'
    );

    if (!checked) return;

    const reason = window.prompt(
      'Enter the reason for clearing this attempt:'
    );

    if (reason === null) return;

    if (!reason.trim() || reason.trim().length > 500) {
      alert('Enter a valid reason (1-500 characters).');
      return;
    }

    button.disabled = true;

    try {

      await api(
        `${endpoint}/${attemptId}/clear`,
        {
          method: 'POST',

          body: JSON.stringify({
            reason: reason.trim(),
            queue_checked: true
          })
        }
      );

      await loadHistory();

    } catch (error) {

      alert(error.message);

    } finally {

      button.disabled = false;

    }

  });

  document.body.appendChild(dialog);

  dialog.showModal();

  try {

    await loadHistory();

  } catch (error) {

    content.textContent = error.message;

  }

}

document.addEventListener('click', event => {

  const button = event.target.closest(
    '[data-print-history]'
  );

  if (!button) return;

  if (!['owner', 'staff'].includes(currentUser?.role)) {
    return;
  }

  const orderId = Number(button.dataset.printHistory);

  if (!Number.isSafeInteger(orderId) || orderId < 1) {
    return;
  }

  openPrintHistory(orderId).catch(error => {
    console.error('Printing history error:', error);
    alert(error.message);
  });

});