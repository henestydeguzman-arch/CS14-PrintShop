
/* ==========================================
   TINTALA — OWNER SALES REPORTS MODULE
========================================== */

(() => {

    'use strict';

    const currency = new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP'
    });

    const periods = [
        { value: 'daily', label: 'Daily' },
        { value: 'weekly', label: 'Weekly' },
        { value: 'monthly', label: 'Monthly' },
        { value: 'yearly', label: 'Yearly' },
        { value: 'all', label: 'All-Time' }
    ];

    function money(value) {
        return currency.format(Number(value) || 0);
    }

    function escapeHtml(value) {

        return String(value ?? '').replace(
            /[&<>"']/g,
            character => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            })[character]
        );

    }

    function todayPH() {

        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: 'Asia/Manila',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).formatToParts(new Date());

        const get = type =>
            parts.find(part => part.type === type).value;

        return `${get('year')}-${get('month')}-${get('day')}`;

    }

    function formatDate(value) {

        if (!value) return '—';

        const date = new Date(`${value}T00:00:00Z`);

        if (!Number.isFinite(date.getTime())) {
            return value;
        }

        return new Intl.DateTimeFormat('en-PH', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'UTC'
        }).format(date);

    }

    function formatPaymentDate(value) {

        if (!value) return '—';

        const raw = String(value).replace(' ', 'T');

        const normalized = /(?:Z|[+-]\d{2}:\d{2})$/i.test(raw)
            ? raw
            : `${raw}Z`;

        const date = new Date(normalized);

        if (!Number.isFinite(date.getTime())) {
            return value;
        }

        return new Intl.DateTimeFormat('en-PH', {
            timeZone: 'Asia/Manila',
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
        }).format(date);

    }

    async function fetchReport(period, date = todayPH()) {

        const query = new URLSearchParams({
            period,
            date
        });

        const response = await fetch(
            `/api/reports/sales?${query}`,
            {
                credentials: 'same-origin',
                cache: 'no-store',
                headers: {
                    Accept: 'application/json'
                }
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || 'Unable to load sales reports.'
            );
        }

        return result.data;

    }

    function summaryCard(label, value, color) {

        return `
            <article class="sales-summary-card sales-${color}">

                <span class="sales-card-label">
                    ${escapeHtml(label)}
                </span>

                <strong class="sales-card-value">
                    ${money(value)}
                </strong>

                <small>Completed payments</small>

            </article>
        `;

    }

    function chartLabel(label, period) {

        if (period === 'daily') {
            return label;
        }

        if (period === 'yearly' || period === 'all') {

            const date = new Date(`${label}-01T00:00:00Z`);

            if (!Number.isFinite(date.getTime())) {
                return label;
            }

            return new Intl.DateTimeFormat('en-PH', {
                month: 'short',
                ...(period === 'all' ? { year: '2-digit' } : {}),
                timeZone: 'UTC'
            }).format(date);

        }

        return formatDate(label);

    }

    function prepareChartData(report) {

        const actual = new Map(
            report.chart.map(item => [
                item.label,
                Number(item.sales) || 0
            ])
        );

        const rows = [];

        if (report.period === 'daily') {

            for (let hour = 0; hour < 24; hour++) {

                const label =
                    `${String(hour).padStart(2, '0')}:00`;

                rows.push({
                    label,
                    sales: actual.get(label) || 0
                });

            }

            return rows;

        }

        if (report.period === 'yearly') {

            const year = report.startDate.slice(0, 4);

            for (let month = 1; month <= 12; month++) {

                const label =
                    `${year}-${String(month).padStart(2, '0')}`;

                rows.push({
                    label,
                    sales: actual.get(label) || 0
                });

            }

            return rows;

        }

        if (report.period === 'weekly' ||
            report.period === 'monthly') {

            const current = new Date(
                `${report.startDate}T00:00:00Z`
            );

            const end = new Date(
                `${report.endDate}T00:00:00Z`
            );

            while (current <= end) {

                const label =
                    current.toISOString().slice(0, 10);

                rows.push({
                    label,
                    sales: actual.get(label) || 0
                });

                current.setUTCDate(
                    current.getUTCDate() + 1
                );

            }

            return rows;

        }

        return report.chart;

    }

    function renderChart(container, report) {

        const rows = prepareChartData(report);

        if (!rows.length || !rows.some(row => row.sales > 0)) {

            container.innerHTML = `
                <div class="sales-empty-state">
                    <strong>No sales recorded</strong>
                    <p>No completed payments for this period.</p>
                </div>
            `;

            return;

        }

        const max = Math.max(
            1,
            ...rows.map(row => Number(row.sales) || 0)
        );

        container.innerHTML = `
            <div class="sales-chart-scroll">

                <div class="sales-chart-bars"
                     style="min-width:${Math.max(540, rows.length * 42)}px">

                    ${rows.map(row => {

                        const amount = Number(row.sales) || 0;

                        const height = Math.max(
                            0,
                            amount / max * 100
                        );

                        return `
                            <div class="sales-chart-column">

                                <div class="sales-bar-track">

                                    <div class="sales-bar"
                                         style="height:${height}%"
                                         title="${escapeHtml(
                                             chartLabel(
                                                 row.label,
                                                 report.period
                                             ) + ': ' + money(amount)
                                         )}">
                                    </div>

                                </div>

                                <span class="sales-chart-label">
                                    ${escapeHtml(
                                        chartLabel(
                                            row.label,
                                            report.period
                                        )
                                    )}
                                </span>

                            </div>
                        `;

                    }).join('')}

                </div>

            </div>

            <div class="sales-chart-legend">
                <span></span>
                Completed payment revenue
            </div>
        `;

    }

    // ==========================================
// SALES TRANSACTION PAGINATION
// ==========================================

let salesTransactionPageSize = 10;

function renderTransactions(container, report) {

    const transactions = report.transactions;

    // Preserve the existing empty state.
    if (!transactions.length) {
        renderTransactionRows(container, report);
        return;
    }

    let currentPage = 1;

    container.innerHTML = `
        <div data-sales-transaction-rows></div>

        <nav class="job-queue-pagination
                    shared-table-pagination
                    sales-transaction-pagination"
             aria-label="Sales transaction pagination">

            <label>
                Rows per page

                <select data-sales-page-size>
                    <option value="10">10</option>
                    <option value="25">25</option>
                    <option value="50">50</option>
                </select>
            </label>

            <small class="shared-record-count"
                   data-sales-record-count
                   aria-live="polite">
            </small>

            <div class="job-queue-page-controls">

                <button type="button"
                        class="btn secondary"
                        data-sales-previous>
                    Previous
                </button>

                <div class="shared-page-numbers"
                     data-sales-page-numbers>
                </div>

                <button type="button"
                        class="btn secondary"
                        data-sales-next>
                    Next
                </button>

            </div>

        </nav>
    `;

    const find = selector =>
        container.querySelector(selector);

    const tableContainer = find(
        '[data-sales-transaction-rows]'
    );

    const pageSizeInput = find(
        '[data-sales-page-size]'
    );

    pageSizeInput.value =
        String(salesTransactionPageSize);

    function updatePagination() {

        const totalPages = Math.max(
            1,
            Math.ceil(
                transactions.length /
                salesTransactionPageSize
            )
        );

        currentPage = Math.min(
            Math.max(currentPage, 1),
            totalPages
        );

        const start =
            (currentPage - 1) *
            salesTransactionPageSize;

        const end = Math.min(
            start + salesTransactionPageSize,
            transactions.length
        );

        const visibleTransactions =
            transactions.slice(start, end);

        // Paginate only the transaction table.
        // The original report and totals remain unchanged.
        renderTransactionRows(tableContainer, {
            ...report,
            transactions: visibleTransactions
        });

        find('[data-sales-record-count]')
            .textContent =
            `Showing ${start + 1}-${end} of ` +
            `${transactions.length} records`;

        find('[data-sales-previous]').disabled =
            currentPage <= 1;

        find('[data-sales-next]').disabled =
            currentPage >= totalPages;

        const pageNumbers = new Set([
            1,
            currentPage - 1,
            currentPage,
            currentPage + 1,
            totalPages
        ]);

        const visiblePages = [...pageNumbers]
            .filter(page =>
                page >= 1 && page <= totalPages
            )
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
                        page === currentPage
                            ? 'active'
                            : ''
                    }"
                    data-sales-page-number="${page}"
                    aria-label="Page ${page}"
                    ${page === currentPage
                        ? 'aria-current="page"'
                        : ''}
                >
                    ${page}
                </button>
            `);

        });

        find('[data-sales-page-numbers]')
            .innerHTML = buttons.join('');

    }

    pageSizeInput.addEventListener(
        'change',
        event => {

            salesTransactionPageSize =
                Number(event.target.value);

            currentPage = 1;

            updatePagination();

        }
    );

    find('[data-sales-previous]')
        .addEventListener('click', () => {

            currentPage--;
            updatePagination();

        });

    find('[data-sales-next]')
        .addEventListener('click', () => {

            currentPage++;
            updatePagination();

        });

    find('[data-sales-page-numbers]')
        .addEventListener('click', event => {

            const button = event.target.closest(
                '[data-sales-page-number]'
            );

            if (!button) return;

            currentPage = Number(
                button.dataset.salesPageNumber
            );

            updatePagination();

            find(
                `[data-sales-page-number="${currentPage}"]`
            )?.focus();

        });

    updatePagination();

}

   function renderTransactionRows(container, report) {

        if (!report.transactions.length) {

            container.innerHTML = `
                <div class="sales-empty-state">
                    <strong>No completed transactions</strong>
                    <p>Payment records will appear here.</p>
                </div>
            `;

            return;

        }

        container.innerHTML = `

            <div class="sales-table-scroll">

                <table class="sales-transaction-table">

                    <thead>
                        <tr>
                            <th>Job Code</th>
                            <th>Customer</th>
                            <th>Payment Date</th>
                            <th>Amount</th>
                            <th>Status</th>
                        </tr>
                    </thead>

                    <tbody>

                        ${report.transactions.map(item => `

                            <tr>

                                <td>
                                    <strong>
                                        ${escapeHtml(item.job_code)}
                                    </strong>

                                    <small>
                                        ${escapeHtml(item.title)}
                                    </small>
                                </td>

                                <td>
                                    ${escapeHtml(item.customer_name)}
                                </td>

                                <td>
                                    ${escapeHtml(
                                        formatPaymentDate(item.paid_at)
                                    )}
                                </td>

                                <td class="sales-amount">
                                    ${money(item.amount)}
                                </td>

                                <td>
                                    <span class="sales-paid-badge">
                                        Completed
                                    </span>
                                </td>

                            </tr>

                        `).join('')}

                    </tbody>

                </table>

            </div>

            <p class="sales-table-note">
                Showing ${report.transactions.length}
                of ${report.paidTransactions} completed
                transactions. Latest 100 records only.
            </p>
        `;

    }

    function createModule() {

        const section = document.createElement('section');

        section.id = 'salesReportsPanel';
        section.className = 'sales-reports-module';
        section.hidden = true;

        section.innerHTML = `

            <header class="sales-page-heading">

                <div>

                    <span class="sales-eyebrow">
                        OWNER WORKSPACE / FINANCIAL REPORTS
                    </span>

                    <h1>Sales Reports.</h1>

                    <p>
                        Monitor completed payments and
                        print shop revenue.
                    </p>

                </div>

                <span class="sales-demo-label">
                    DEMO / TEST PAYMENTS
                </span>

            </header>

            <div class="sales-summary-grid"
                 id="salesSummaryCards">

                <p>Loading sales summary...</p>

            </div>

            <section class="panel sales-report-panel">

                <div class="sales-panel-heading">

                    <div>
                        <h2>Sales performance.</h2>
                        <p>
                            Choose a reporting period
                            to review your revenue.
                        </p>
                    </div>

                    <button type="button"
                            class="btn secondary"
                            id="refreshSalesReport">
                        Refresh
                    </button>

                </div>

                <div class="sales-filters">

                    <label>

                        Reporting period

                        <select id="salesPeriod">

                            ${periods.map(period => `
                                <option
                                    value="${period.value}"
                                    ${period.value === 'monthly'
                                        ? 'selected'
                                        : ''}>
                                    ${period.label}
                                </option>
                            `).join('')}

                        </select>

                    </label>

                    <label>

                        Reference date

                        <input type="date"
                               id="salesReferenceDate"
                               value="${todayPH()}"
                               max="${todayPH()}">

                    </label>

                </div>

                <div id="salesReportStatus"
                     role="status"
                     aria-live="polite">
                </div>

                <div id="salesReportContent">

                    <p id="salesDateRange"
                       class="sales-date-range">
                    </p>

                    <div class="sales-metrics">

                        <div>
                            <small>Total revenue</small>
                            <strong id="salesTotal">—</strong>
                        </div>

                        <div>
                            <small>Paid orders</small>
                            <strong id="salesPaidOrders">—</strong>
                        </div>

                        <div>
                            <small>Completed payments</small>
                            <strong id="salesPaymentCount">—</strong>
                        </div>

                        <div>
                            <small>Average payment</small>
                            <strong id="salesAverage">—</strong>
                        </div>

                    </div>

                    <div id="salesPerformanceChart"
                         class="sales-performance-chart">
                    </div>

                </div>

            </section>

            <section class="panel sales-report-panel">

                <div class="sales-panel-heading">

                    <div>
                        <h2>Completed transactions.</h2>
                        <p>
                            Payment records for the
                            selected reporting period.
                        </p>
                    </div>

                </div>

                <div id="salesTransactionHistory"></div>

            </section>

            <p class="sales-disclaimer">
                All reports use Philippine time (UTC+8).
                Revenue includes completed demo and test payments.
                Revenue is not net profit.
            </p>

        `;

        const find = selector => section.querySelector(selector);

        const periodInput = find('#salesPeriod');
        const dateInput = find('#salesReferenceDate');

        const status = find('#salesReportStatus');
        const content = find('#salesReportContent');
        const transactionHistory = find('#salesTransactionHistory');

        let requestVersion = 0;
        let summaryVersion = 0;

        async function loadSummary() {

            const version = ++summaryVersion;

            const cards = find('#salesSummaryCards');

            try {

                const reports = await Promise.all(
                    periods.map(period =>
                        fetchReport(period.value)
                    )
                );

                if (version !== summaryVersion) return;

                const labels = [
                    "Today's Sales",
                    'Weekly Sales',
                    'Monthly Sales',
                    'Annual Sales',
                    'All-Time Sales'
                ];

                const colors = [
                    'cyan',
                    'magenta',
                    'yellow',
                    'black',
                    'cyan'
                ];

                cards.innerHTML = reports.map(
                    (report, index) =>
                        summaryCard(
                            labels[index],
                            report.totalSales,
                            colors[index]
                        )
                ).join('');

            } catch (error) {

                if (version !== summaryVersion) return;

                cards.innerHTML = `
                    <p class="sales-error">
                        ${escapeHtml(error.message)}
                    </p>
                `;

            }

        }

        async function loadReport() {

            const version = ++requestVersion;

            const period = periodInput.value;

            dateInput.disabled = period === 'all';

            status.textContent = 'Loading sales report...';
            status.className = 'sales-loading';

            content.hidden = true;

            transactionHistory.replaceChildren();

            try {

                const report = await fetchReport(
                    period,
                    period === 'all'
                        ? todayPH()
                        : dateInput.value || todayPH()
                );

                if (version !== requestVersion) return;

                find('#salesTotal').textContent =
                    money(report.totalSales);

                find('#salesPaidOrders').textContent =
                    report.paidOrders;

                find('#salesPaymentCount').textContent =
                    report.paidTransactions;

                find('#salesAverage').textContent =
                    money(report.averagePayment);

                find('#salesDateRange').textContent =
                    report.period === 'all'
                        ? `All recorded sales through ${formatDate(
                            report.endDate
                        )}`
                        : `${formatDate(report.startDate)} – ${formatDate(
                            report.endDate
                        )}`;

                renderChart(
                    find('#salesPerformanceChart'),
                    report
                );

                renderTransactions(
                    transactionHistory,
                    report
                );

                content.hidden = false;

                status.textContent = '';

            } catch (error) {

                if (version !== requestVersion) return;

                status.className = 'sales-error';
                status.textContent = error.message;

            }

        }

        periodInput.addEventListener('change', loadReport);

        dateInput.addEventListener('change', loadReport);

        section.refreshSales = () => {

            dateInput.max = todayPH();

            loadSummary();
            loadReport();

        };

        find('#refreshSalesReport').addEventListener(
            'click',
            section.refreshSales
        );

        return section;

    }

    // Public integration with navigation.js.
    window.TintalaSales = {

        mount(app) {

            let panel = app.querySelector(
                '#salesReportsPanel'
            );

            if (!panel) {

                panel = createModule();

                app.appendChild(panel);

            }

            return panel;

        },

        refresh(panel) {

            panel?.refreshSales?.();

        }

    };

})();
