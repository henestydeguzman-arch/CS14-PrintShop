
/* ==========================================
   TINTALA — EMPTY TABLE ENHANCEMENT
========================================== */

(() => {

    'use strict';

    const app = document.getElementById('app');

    if (!app) return;

    function getEmptyStateContent(heading) {

        const title = heading.toLowerCase();

        if (title.includes('payment')) {

            return {
                title: 'No payment history yet.',
                description:
                    'Your completed payment transactions will appear here.',
                label: 'PAYMENT HISTORY'
            };

        }

        if (title.includes('unpaid')) {

            return {
                title: 'No unpaid orders.',
                description:
                    'Your orders awaiting payment will appear here.',
                label: 'UNPAID ORDERS'
            };

        }

        if (title.includes('paid')) {

            return {
                title: 'No paid orders yet.',
                description:
                    'Your paid print orders will appear here once payment is completed.',
                label: 'PAID ORDERS'
            };

        }

        if (title.includes('order')) {

            return {
                title: 'No print orders yet.',
                description:
                    'Print orders will appear here once they are submitted.',
                label: 'PRINT ORDERS'
            };

        }

        return null;
    }

    function enhanceEmptyStates() {

        app.querySelectorAll('.panel').forEach(panel => {

            const heading = panel.querySelector('h2');

            if (!heading) return;

            const content = getEmptyStateContent(
                heading.textContent.trim()
            );

            if (!content) return;

            panel.querySelectorAll('table tbody')
                .forEach(tbody => {

                    const rows = Array.from(tbody.rows);

                    /*
                     * Only enhance a single placeholder row.
                     * Never replace actual order records.
                     */

                    if (rows.length !== 1) return;

                    const row = rows[0];

                    if (row.cells.length !== 1) return;

                    const cell = row.cells[0];

                    if (cell.colSpan < 2) return;

                    if (
                        cell.querySelector(
                            '.tintala-empty-state'
                        )
                    ) return;

                    if (cell.children.length > 0) return;

                    const message = cell.textContent
                        .trim()
                        .replace(/\.$/, '');

                   const emptyMessage = /^(no unpaid job orders\. your paid orders appear below|no paid job orders yet|no payment transactions found|no job orders yet)$/i;
                    if (!emptyMessage.test(message)) return;

                    cell.innerHTML = `

                        <div class="tintala-empty-state">

                            <div class="empty-paper-stack"
                                 aria-hidden="true">

                                <span class="empty-paper-cyan"></span>

                                <span class="empty-paper-magenta"></span>

                                <span class="empty-paper-yellow"></span>

                                <span class="empty-paper-front">

                                    <svg viewBox="0 0 24 24"
                                         fill="none"
                                         stroke="currentColor"
                                         stroke-width="1.6"
                                         stroke-linecap="round">

                                        <rect x="4" y="3"
                                              width="16"
                                              height="18"
                                              rx="2"/>

                                        <path d="M8 8h8M8 12h8M8 16h5"/>

                                    </svg>

                                </span>

                            </div>

                            <h3>${content.title}</h3>

                            <p>${content.description}</p>

                            <div class="tintala-empty-label">

                                ${content.label}

                            </div>

                        </div>

                    `;

                });

        });

    }

    let scheduled = false;

    const observer = new MutationObserver(() => {

        if (scheduled) return;

        scheduled = true;

        requestAnimationFrame(() => {

            scheduled = false;

            enhanceEmptyStates();

        });

    });

    observer.observe(app, {

        childList: true,

        subtree: true

    });

    enhanceEmptyStates();

})();
