
/* ==========================================
   TINTALA — WORKSPACE MODULE NAVIGATION
   Separate SPA-style module views
========================================== */

(() => {

    'use strict';

    const app = document.querySelector('#app');
    const originalNav = document.querySelector('#navLinks');
    const sidebar = document.querySelector('#workspaceSidebar');
    const workspaceNav = document.querySelector('#workspaceNav');

    const toggle = document.querySelector('#sidebarToggle');
    const backdrop = document.querySelector('#sidebarBackdrop');

    const logoutButton = document.querySelector('#sidebarLogout');
    const currentSection = document.querySelector('#currentSection');

    const mobileScreen = window.matchMedia(
        '(max-width: 900px)'
    );

    if (
        !app ||
        !originalNav ||
        !sidebar ||
        !workspaceNav ||
        !toggle ||
        !backdrop ||
        !logoutButton ||
        !currentSection
    ) {
        return;
    }

    let activeView = 'overview';
    let initialized = false;
    let userRole = '';
    let userName = '';

    /* =====================================
       NAVIGATION ICONS
    ===================================== */

    const icons = {

        claim: `
    <path d="M8 3H3v5M16 3h5v5M21 16v5h-5M8 21H3v-5"/>
    <path d="M7 12h10"/>
`,

        overview: `
            <rect x="3" y="3" width="7" height="7" rx="1"/>
            <rect x="14" y="3" width="7" height="7" rx="1"/>
            <rect x="3" y="14" width="7" height="7" rx="1"/>
            <rect x="14" y="14" width="7" height="7" rx="1"/>
        `,

        create: `
            <rect x="3" y="3" width="18" height="18" rx="2"/>
            <path d="M12 7v10M7 12h10"/>
        `,

        orders: `
            <rect x="5" y="4" width="14" height="17" rx="2"/>
            <path d="M9 4V2h6v2M9 9h6M9 13h6M9 17h4"/>
        `,

        paid: `
            <rect x="3" y="4" width="18" height="16" rx="2"/>
            <path d="m8 12 3 3 5-6"/>
        `,

      payments: `
    <rect x="3" y="5" width="18" height="14" rx="2"/>
    <path d="M3 10h18M7 15h3"/>
`,

sales: `
    <path d="M3 3v18h18"/>
    <rect x="7" y="12" width="3" height="6" rx=".5"/>
    <rect x="12" y="8" width="3" height="10" rx=".5"/>
    <rect x="17" y="4" width="3" height="14" rx=".5"/>
`
    };

    function icon(name) {

        return `
            <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                ${icons[name] || icons.overview}
            </svg>
        `;
    }

    /* =====================================
       MOBILE SIDEBAR
    ===================================== */

    function openSidebar() {

        if (!mobileScreen.matches) return;

        sidebar.classList.add('is-open');

        backdrop.hidden = false;

        toggle.setAttribute(
            'aria-expanded',
            'true'
        );

        document.body.classList.add(
            'sidebar-open'
        );

        sidebar.querySelector('a, button')?.focus();
    }

    function closeSidebar(restoreFocus = false) {

        sidebar.classList.remove('is-open');

        backdrop.hidden = true;

        toggle.setAttribute(
            'aria-expanded',
            'false'
        );

        document.body.classList.remove(
            'sidebar-open'
        );

        if (restoreFocus && mobileScreen.matches) {
            toggle.focus();
        }
    }

    toggle.addEventListener('click', () => {

        if (sidebar.classList.contains('is-open')) {
            closeSidebar(true);
        } else {
            openSidebar();
        }
    });

    backdrop.addEventListener('click', () => {
        closeSidebar(true);
    });

    document.addEventListener('keydown', event => {

        if (
            event.key === 'Escape' &&
            sidebar.classList.contains('is-open')
        ) {
            closeSidebar(true);
        }
    });

    mobileScreen.addEventListener('change', () => {
        closeSidebar();
    });

    /* =====================================
       IDENTIFY EXISTING DASHBOARD MODULES
    ===================================== */

    function findPanel(titles) {

        const panels = app.querySelectorAll(
            ':scope > .panel'
        );

        return Array.from(panels).find(panel => {

            const heading = panel.querySelector('h2');

            if (!heading) return false;

            const title = heading.textContent
                .trim()
                .toLowerCase()
                .replace(/\s+/g, ' ');

            return titles.includes(title);
        });
    }

    function getModules() {

        return {

            heading: app.querySelector(
                ':scope > .page-heading'
            ),

            stats: app.querySelector(
                ':scope > .stats'
            ),

            form: app.querySelector('#formPanel'),

            orders: findPanel([
                'job order queue',
                'unpaid job orders'
            ]),

            paid: findPanel([
                'paid orders'
            ]),

            payments: findPanel([
                'payment history'
            ]),

           customerOverview: app.querySelector(
    '#customerOverview'
),

sales: app.querySelector(
    '#salesReportsPanel'
),

claim: app.querySelector(
    '#claimVerificationPanel'
)
        };
    }

    /* =====================================
       CUSTOMER OVERVIEW
    ===================================== */

    function createCustomerOverview() {

        if (userRole !== 'customer') return;

        if (app.querySelector('#customerOverview')) {
            return;
        }

        const modules = getModules();

        if (!modules.heading) return;

        const unpaidCount = modules.orders
            ? modules.orders.querySelectorAll(
                'tbody tr td:first-child b'
            ).length
            : 0;

        const paidCount = modules.paid
            ? modules.paid.querySelectorAll(
                'tbody tr td:first-child b'
            ).length
            : 0;

        const overview = document.createElement('div');

        overview.id = 'customerOverview';

        overview.className = 'customer-overview';

        overview.innerHTML = `

            <section class="stats customer-stats">

                <div class="stat">
                    <small>Orders awaiting payment</small>
                    <strong>${unpaidCount}</strong>
                </div>

                <div class="stat">
                    <small>Paid orders</small>
                    <strong>${paidCount}</strong>
                </div>

            </section>

            <section class="panel customer-welcome">

                <div class="welcome-content">

                    <span class="welcome-kicker">
                        YOUR DIGITAL PRINT WORKSPACE
                    </span>

                    <h2>Ready to print something?</h2>

                    <p>
                        Upload your document, customize your
                        printing preferences, and get an
                        instant price estimate.
                    </p>

                    <button
                        type="button"
                        class="btn"
                        data-workspace-view="create"
                    >
                        Create a print job →
                    </button>

                </div>

                <div
                    class="welcome-paper-art"
                    aria-hidden="true"
                >
                    <span></span>
                    <span></span>
                    <span></span>

                    <div class="welcome-paper">
                        <b>Aa.</b>
                        <i></i>
                        <i></i>
                        <i></i>
                    </div>
                </div>

            </section>

        `;

        modules.heading.insertAdjacentElement(
            'afterend',
            overview
        );
    }

    /* =====================================
       VIEW SWITCHING
    ===================================== */

    const viewLabels = {

    overview: 'Overview',
    create: 'New Print Job',
    orders: 'Job Orders',
    paid: 'Paid Orders',
    payments: 'Payment History',
    sales: 'Sales Reports',
    claim: 'Claim Verification'
};

    function updateActiveMenu() {

        workspaceNav.querySelectorAll(
            '[data-view]'
        ).forEach(button => {

            const selected =
                button.dataset.view === activeView;

            button.classList.toggle(
                'active',
                selected
            );

            if (selected) {

                button.setAttribute(
                    'aria-current',
                    'page'
                );

            } else {

                button.removeAttribute(
                    'aria-current'
                );
            }
        });

        currentSection.textContent =
            activeView === 'overview' &&
            userRole === 'customer'
                ? 'My Dashboard'
                : viewLabels[activeView];
    }

    function applyView() {

        const modules = getModules();

        if (!modules.heading) return;

        /*
         * Hide or show the existing elements.
         * No API calls and no replacement
         * of existing event handlers.
         */

        if (modules.heading) {
            modules.heading.hidden =
                activeView !== 'overview';
        }

        if (modules.stats) {
            modules.stats.hidden =
                activeView !== 'overview';
        }

        if (modules.customerOverview) {
            modules.customerOverview.hidden =
                activeView !== 'overview';
        }

        if (modules.orders) {
            modules.orders.hidden =
                activeView !== 'orders';
        }

        if (modules.paid) {
            modules.paid.hidden =
                activeView !== 'paid';
        }

        if (modules.payments) {
            modules.payments.hidden =
                activeView !== 'payments';
        }

        if (modules.sales) {
    modules.sales.hidden =
        activeView !== 'sales' ||
        userRole !== 'owner';
}

if (modules.claim) {
    modules.claim.hidden =
        activeView !== 'claim' ||
        !['owner', 'staff'].includes(userRole);
}

        if (modules.form) {
            modules.form.hidden =
                activeView !== 'create';
        }

        /*
         * The existing owner-access note
         * belongs to the Overview module.
         */

        app.querySelectorAll(
            ':scope > p.muted'
        ).forEach(note => {

            note.hidden =
                activeView !== 'overview';
        });

        /*
         * Payment return messages are retained.
         * They remain visible so that the user
         * does not miss payment feedback.
         */

        updateActiveMenu();
    }

    function switchView(view) {

        const modules = getModules();

        const available = {

            overview: Boolean(modules.heading),

            create: (
                userRole === 'customer' &&
                Boolean(modules.form) &&
                Boolean(app.querySelector('#newOrder'))
            ),

            orders: Boolean(modules.orders),

            paid: Boolean(modules.paid),

            payments: Boolean(modules.payments),

sales: (
    userRole === 'owner' &&
    Boolean(modules.sales)
),

claim: (
    ['owner', 'staff'].includes(userRole) &&
    Boolean(modules.claim)
)
        };

        if (!available[view]) return;

        activeView = view;

        if (view === 'create') {

            /*
             * Reuse the original new-order button.
             * Only initialize the form if it has
             * not already been created.
             */

            if (!modules.form.querySelector('#jobForm')) {

                app.querySelector('#newOrder').click();
            }
        }

        applyView();

if (view === 'sales') {
    window.TintalaSales?.refresh(modules.sales);
}

closeSidebar();

window.scrollTo({
    top: 0,
    behavior: 'auto'
});
    }

    /* =====================================
       SIDEBAR MENU
    ===================================== */

    function createMenuItem(item) {

        const button = document.createElement(
            'button'
        );

        button.type = 'button';

        button.className = 'sidebar-link';

        button.dataset.view = item.view;

        if (item.view === 'create') {

            button.classList.add(
                'new-print-job'
            );
        }

        button.innerHTML = `
            ${icon(item.view)}
            <span></span>
        `;

        button.querySelector('span').textContent =
            item.label;

        button.addEventListener('click', () => {

            switchView(item.view);
        });

        return button;
    }

    function renderNavigation() {

        const modules = getModules();

        const isCustomer =
            userRole === 'customer';

        const items = [

            {
                view: 'overview',

                label: isCustomer
                    ? 'My Dashboard'
                    : 'Overview'
            }
        ];

        if (isCustomer && modules.form) {

            items.push({

                view: 'create',

                label: 'New Print Job'
            });
        }

        if (modules.orders) {

            items.push({

                view: 'orders',

                label: isCustomer
                    ? 'My Job Orders'
                    : 'Job Orders'
            });
        }

        if (modules.paid) {

            items.push({

                view: 'paid',

                label: 'Paid Orders'
            });
        }

        if (
    ['owner', 'staff'].includes(userRole) &&
    modules.claim
) {
    items.push({
        view: 'claim',
        label: 'Claim Verification'
    });
}


        if (modules.payments) {

            items.push({

                view: 'payments',

                label: 'Payment History'
            });
        }

        if (userRole === 'owner' && modules.sales) {

    items.push({

        view: 'sales',

        label: 'Sales Reports'
    });
}

        workspaceNav.replaceChildren();

        items.forEach(item => {

            workspaceNav.appendChild(
                createMenuItem(item)
            );
        });

        updateActiveMenu();
    }

    /* =====================================
       EXISTING DASHBOARD BUTTONS
    ===================================== */

    app.addEventListener('click', event => {

        const shortcut = event.target.closest(
            '[data-workspace-view]'
        );

        if (shortcut) {

            switchView(
                shortcut.dataset.workspaceView
            );

            return;
        }

        /*
         * Handle the existing New Job Order button.
         */

        if (event.target.closest('#newOrder')) {

            activeView = 'create';

            applyView();

            closeSidebar();

            return;
        }

        /*
         * Return to My Job Orders when the
         * customer cancels the print request.
         */

        if (event.target.closest('#cancelForm')) {

            const formPanel =
                app.querySelector('#formPanel');

            if (formPanel?.hidden) {

                formPanel.replaceChildren();

                switchView('orders');
            }
        }
    });

    /* =====================================
       ACCOUNT DISPLAY
    ===================================== */

    function setupAccount() {

        const userPill = originalNav.querySelector(
            '.user-pill'
        );

        const originalLogout = originalNav.querySelector(
            '#logout'
        );

        if (!userPill || !originalLogout) {

            return false;
        }

        const parts = userPill.textContent
            .trim()
            .split('·');

        userRole = (parts.pop() || '')
            .trim()
            .toLowerCase();

// Hide technical documentation for customers

const systemNavigation = sidebar.querySelector(
    'nav[aria-label="System navigation"]'
);

const systemSection = systemNavigation?.closest(
    '.sidebar-section'
);

if (systemSection) {
    systemSection.hidden = !(
        userRole === 'owner' ||
        userRole === 'staff'
    );
}

        userName = parts.join('·').trim()
            || 'TINTALA User';

        const accountName =
            document.querySelector('#accountName');

        const accountRole =
            document.querySelector('#accountRole');

        const avatar =
            document.querySelector('#accountAvatar');

        if (accountName) {

            accountName.textContent = userName;
        }

        if (accountRole) {

            accountRole.textContent =
                userRole || 'Workspace';
        }

        const initials = userName

            .split(/\s+/)

            .filter(Boolean)

            .slice(0, 2)

            .map(word => word[0].toUpperCase())

            .join('');

        const roleColors = {

            owner: '#00A9D6',

            staff: '#E83E8C',

            customer: '#FFD43B'
        };

        if (avatar) {

            avatar.textContent = initials || 'T';

            avatar.style.background =
                roleColors[userRole] || '#FFD43B';
        }

        logoutButton.disabled = false;

        return true;
    }

    /* Reuse the original logout handler. */

    logoutButton.addEventListener('click', () => {

        originalNav.querySelector('#logout')?.click();
    });

    /* =====================================
       INITIALIZATION AND RE-RENDERING
    ===================================== */

    function synchronizeNavigation() {

        const heading = app.querySelector(
            ':scope > .page-heading'
        );

        if (!heading) return;

       if (!setupAccount()) return;

createCustomerOverview();

// Initialize Sales Reports for Owner accounts only.
if (userRole === 'owner') {

    const existingSalesPanel = app.querySelector(
        '#salesReportsPanel'
    );

    const salesPanel = window.TintalaSales?.mount(app);

    if (
        !existingSalesPanel &&
        salesPanel &&
        activeView === 'sales'
    ) {
        window.TintalaSales?.refresh(salesPanel);
    }

} else {

    app.querySelector('#salesReportsPanel')?.remove();

    if (activeView === 'sales') {
        activeView = 'overview';
    }

}

const modules = getModules();

        /*
         * After successful order submission,
         * dashboard.js replaces the dashboard.
         *
         * The old form is gone, so return to
         * the customer's order records.
         */

        if (
            initialized &&
            activeView === 'create' &&
            modules.form &&
            !modules.form.querySelector('#jobForm')
        ) {

            activeView = 'orders';
        }

        if (!initialized) {

            const paymentReturn = new URLSearchParams(
                window.location.search
            ).get('payment');

            if (
                paymentReturn &&
                userRole === 'customer' &&
                modules.orders
            ) {

                activeView = 'orders';
            }
        }

        renderNavigation();

        applyView();

        initialized = true;

        document.body.classList.add(
            'navigation-ready'
        );

        document.body.classList.add(
            'module-navigation-ready'
        );
    }

    /*
     * Observe direct dashboard replacements.
     * Existing API requests and form events
     * remain managed by dashboard.js.
     */

    const observer = new MutationObserver(() => {

        synchronizeNavigation();
    });

    observer.observe(app, {
        childList: true
    });

    observer.observe(originalNav, {
        childList: true
    });

    synchronizeNavigation();

})();
