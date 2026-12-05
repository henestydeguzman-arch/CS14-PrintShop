
/* ==========================================
   TINTALA — HOME PAGE NAVIGATION
   Desktop and Mobile System Dropdown
========================================== */

(() => {

    'use strict';

    const toggle = document.querySelector(
        '#menuToggle'
    );

    const nav = document.querySelector(
        '#mainNav'
    );

    const systemDropdown = document.querySelector(
        '#systemDropdown'
    );

    const systemToggle = document.querySelector(
        '#systemToggle'
    );

    const systemMenu = document.querySelector(
        '#systemMenu'
    );

    if (!toggle || !nav) return;

    const mobile = window.matchMedia(
        '(max-width: 950px)'
    );

    /* =====================================
       SYSTEM DROPDOWN
    ===================================== */

    function isSystemOpen() {

        return Boolean(
            systemMenu && !systemMenu.hidden
        );

    }

    function openSystemMenu() {

        if (!systemMenu || !systemToggle) return;

        systemMenu.hidden = false;

        systemToggle.setAttribute(
            'aria-expanded',
            'true'
        );

    }

    function closeSystemMenu(restoreFocus = false) {

        if (!systemMenu || !systemToggle) return;

        systemMenu.hidden = true;

        systemToggle.setAttribute(
            'aria-expanded',
            'false'
        );

        if (restoreFocus) {

            systemToggle.focus();

        }

    }

    if (systemToggle && systemMenu) {

        systemToggle.addEventListener('click', () => {

            if (isSystemOpen()) {

                closeSystemMenu();

            } else {

                openSystemMenu();

            }

        });

    }

    /* =====================================
       MOBILE HAMBURGER MENU
    ===================================== */

    function closeMenu(restoreFocus = false) {

        nav.classList.remove('is-open');

        toggle.setAttribute(
            'aria-expanded',
            'false'
        );

        closeSystemMenu();

        if (restoreFocus && mobile.matches) {

            toggle.focus();

        }

    }

    toggle.addEventListener('click', () => {

        const isOpen = nav.classList.toggle(
            'is-open'
        );

        toggle.setAttribute(
            'aria-expanded',
            String(isOpen)
        );

        if (!isOpen) {

            closeSystemMenu();

        }

    });

    /* =====================================
       CLOSE MENUS WHEN A LINK IS SELECTED
    ===================================== */

    nav.querySelectorAll('a').forEach(link => {

        link.addEventListener('click', () => {

            closeMenu();

        });

    });

    /* =====================================
       KEYBOARD ACCESSIBILITY
    ===================================== */

    document.addEventListener('keydown', event => {

        if (event.key !== 'Escape') return;

        if (isSystemOpen()) {

            closeSystemMenu(true);

            return;

        }

        if (nav.classList.contains('is-open')) {

            closeMenu(true);

        }

    });

    /* =====================================
       CLOSE WHEN CLICKING OUTSIDE
    ===================================== */

    document.addEventListener('click', event => {

        const target = event.target;

        if (
            systemDropdown &&
            isSystemOpen() &&
            !systemDropdown.contains(target)
        ) {

            closeSystemMenu();

        }

        if (
            nav.classList.contains('is-open') &&
            !nav.contains(target) &&
            !toggle.contains(target)
        ) {

            closeMenu();

        }

    });

    /* =====================================
       RESPONSIVE SCREEN CHANGES
    ===================================== */

    mobile.addEventListener('change', () => {

        closeMenu();

    });

    /* INITIAL STATE */

    closeMenu();

})();
