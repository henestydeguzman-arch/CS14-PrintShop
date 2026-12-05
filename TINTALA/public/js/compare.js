
/* ==========================================
   TINTALA — COMPARISON VIEWPORT SWITCHING
========================================== */

(() => {

    'use strict';

    const buttons =
        document.querySelectorAll('[data-device]');

    const viewportLabel =
        document.getElementById('viewportLabel');

    let activeDevice = 'desktop';

    function loadScreenshot(side, device) {

        const image = document.getElementById(
            side + 'Image'
        );

        const placeholder = document.getElementById(
            side + 'Placeholder'
        );

        const fileName =
            `${side}-${device}.png`;

        const imagePath =
            `/images/comparison/${fileName}`;

        image.hidden = true;

        placeholder.hidden = false;

        placeholder.querySelector('code')
            .textContent = fileName;

        image.parentElement.classList.toggle(
            'mobile',
            device === 'mobile'
        );

        const preview = new Image();

        preview.onload = () => {

            if (activeDevice !== device) return;

            image.src = imagePath;

            image.hidden = false;

            placeholder.hidden = true;
        };

        preview.onerror = () => {

            if (activeDevice !== device) return;

            image.hidden = true;

            placeholder.hidden = false;
        };

        preview.src = imagePath;

    }

    function setDevice(device) {

        activeDevice = device;

        buttons.forEach(button => {

            const selected =
                button.dataset.device === device;

            button.classList.toggle(
                'active',
                selected
            );

            button.setAttribute(
                'aria-pressed',
                String(selected)
            );

        });

        viewportLabel.textContent =
            device === 'desktop'
                ? '1440 × 900 pixels'
                : '390 × 844 pixels';

        loadScreenshot('before', device);

        loadScreenshot('after', device);

    }

    buttons.forEach(button => {

        button.addEventListener('click', () => {

            setDevice(button.dataset.device);

        });

    });

    setDevice('desktop');

})();
