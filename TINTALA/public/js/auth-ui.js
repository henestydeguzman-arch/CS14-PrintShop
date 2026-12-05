
/* ==========================================
   TINTALA — AUTHENTICATION UI
========================================== */

(() => {

    'use strict';

    /* PASSWORD VISIBILITY */

    const eyeIcon = `
        <svg viewBox="0 0 24 24"
             fill="none"
             stroke="currentColor"
             stroke-width="1.7"
             aria-hidden="true">

            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/>

            <circle cx="12" cy="12" r="3"/>

        </svg>
    `;

    const eyeOffIcon = `
        <svg viewBox="0 0 24 24"
             fill="none"
             stroke="currentColor"
             stroke-width="1.7"
             aria-hidden="true">

            <path d="M3 3l18 18"/>

            <path d="M10.6 10.7a2 2 0 0 0 2.7 2.7"/>

            <path d="M9 5.4A11 11 0 0 1 12 5c6.4 0 10 7 10 7a13 13 0 0 1-3 3.9"/>

            <path d="M6 6.9C3.4 8.9 2 12 2 12s3.6 7 10 7a10 10 0 0 0 4.1-.9"/>

        </svg>
    `;

    document.querySelectorAll(
        '[data-password-toggle]'
    ).forEach(button => {

        const input = document.getElementById(
            button.dataset.passwordToggle
        );

        if (!input) return;

        button.addEventListener('click', () => {

            const showPassword =
                input.type === 'password';

            input.type = showPassword
                ? 'text'
                : 'password';

            button.innerHTML = showPassword
                ? eyeOffIcon
                : eyeIcon;

            button.setAttribute(
                'aria-label',
                showPassword
                    ? 'Hide password'
                    : 'Show password'
            );

            button.setAttribute(
                'aria-pressed',
                String(showPassword)
            );

        });

    });

    /* REGISTRATION NOT YET CONNECTED */

    const registerLink =
        document.querySelector('#registerLink');

    registerLink?.addEventListener('click', event => {

        if (
            registerLink.getAttribute('aria-disabled')
            === 'true'
        ) {
            event.preventDefault();
        }

    });

    /* LOGIN LOADING FEEDBACK */

    const form =
        document.querySelector('#loginForm');

    const submitButton =
        form?.querySelector('[type="submit"]');

    const demoButtons =
        document.querySelectorAll('[data-role]');

    const loginError =
        document.querySelector('#loginError');

    function synchronizeLoading() {

        const loading = document.body.classList
            .contains('login-loading');

        if (submitButton) {

            submitButton.disabled = loading;

            submitButton.innerHTML = loading
                ? '<span>Signing in...</span>'
                : '<span>Sign in</span><span aria-hidden="true">→</span>';
        }

        demoButtons.forEach(button => {

            button.disabled = loading;

        });

        form?.setAttribute(
            'aria-busy',
            String(loading)
        );

    }

    const observer = new MutationObserver(
        synchronizeLoading
    );

    observer.observe(document.body, {

        attributes: true,

        attributeFilter: ['class']

    });

    /* Prevent repeated submissions while loading. */

    form?.addEventListener('submit', event => {

        if (
            document.body.classList
                .contains('login-loading')
        ) {

            event.preventDefault();

            event.stopImmediatePropagation();

        }

    }, true);

    demoButtons.forEach(button => {

        button.addEventListener('click', event => {

            if (
                document.body.classList
                    .contains('login-loading')
            ) {

                event.preventDefault();

                event.stopImmediatePropagation();

            }

        }, true);

    });

    /* Clear previous errors when editing credentials. */

    form?.querySelectorAll('input').forEach(input => {

        input.addEventListener('input', () => {

            if (loginError) {

                loginError.textContent = '';

            }

        });

    });

    synchronizeLoading();

})();
