/* ==========================================
   TINTALA - AUTOMATIC PRINTING SERVICE
========================================== */

window.TintalaPrint = (() => {
    'use strict';

    const PRINTER_NAME = 'EPSON L3210 Series';

    const PAPER_SIZES = {
        A4: { width: 210, height: 297 },
        Letter: { width: 215.9, height: 279.4 },
        Legal: { width: 215.9, height: 355.6 }
    };

    let connectionPromise = null;

    async function connect() {
        if (typeof qz === 'undefined') {
            throw new Error('QZ Tray library is not loaded.');
        }

        if (qz.websocket.isActive()) {
            return true;
        }

        if (!connectionPromise) {
            connectionPromise = qz.websocket.connect({
                host: 'localhost',
                usingSecure: true,
                retries: 2,
                delay: 1
            }).finally(() => {
                connectionPromise = null;
            });
        }

        await connectionPromise;
        return true;
    }

    async function getPrinters() {
        await connect();
        return await qz.printers.find();
    }

    async function findPrinter() {
        const printers = await getPrinters();

        if (!printers.includes(PRINTER_NAME)) {
            throw new Error(
                'Epson L3210 printer was not detected.'
            );
        }

        return PRINTER_NAME;
    }

    function getPrintSettings(order) {
        const paperSize = PAPER_SIZES[order.paper_size];

        if (!paperSize) {
            throw new Error(
                'Selected paper size is not supported by Epson L3210.'
            );
        }

        const copies = Number(order.copies);

        if (!Number.isInteger(copies) ||
            copies < 1 || copies > 999) {
            throw new Error('Invalid number of copies.');
        }

        if (!['colored', 'black_white'].includes(order.color_type)) {
            throw new Error('Invalid print color.');
        }

        return {
            units: 'mm',
            size: { ...paperSize },
            copies: copies,
            colorType: order.color_type === 'colored'
                ? 'color'
                : 'grayscale',
            duplex: false,
            scaleContent: false
        };
    }

    async function checkPrinter() {
        const printer = await findPrinter();

        return {
            connected: true,
            printer: printer,
            status: 'Detected'
        };
    }

    function confirmPrintJob(
    order,
    printer,
    settings,
    actualPages,
    mismatchedPages = []
) {

    return new Promise((resolve) => {

        const dialog = document.createElement('dialog');

        dialog.className = 'print-confirm-dialog';

        dialog.innerHTML = `
            <div class="print-modal-stripe"></div>

            <div class="print-modal-content">

                <div class="print-modal-heading">
                    <h2>Confirm Print Job</h2>
                    <p>Review the printing configuration.</p>
                </div>

                <div class="print-modal-printer">
                    <small>SELECTED PRINTER</small>
                    <strong data-printer-name></strong>
                </div>

                <div class="print-config-grid">

                    <div class="print-config-item">
                        <span>Paper Size</span>
                        <strong data-paper-size></strong>
                    </div>

                    <div class="print-config-item">
                        <span>Print Color</span>
                        <strong data-print-color></strong>
                    </div>

                    <div class="print-config-item">
                        <span>Document Pages</span>
                        <strong>${actualPages}</strong>
                    </div>

                    <div class="print-config-item">
                        <span>Number of Copies</span>
                        <strong>${settings.copies}</strong>
                    </div>

                </div>


                <div class="print-scaling-info">

    <span>PRINTING MODE</span>

    <strong>
        ${settings.scaleContent
            ? 'Fit to Paper'
            : 'Actual Size (100%)'}
    </strong>

</div>

${mismatchedPages.length > 0 ? `

    <div class="print-size-warning">

        <strong>Paper size mismatch detected</strong>

        <p>
            ${mismatchedPages.length} of ${actualPages}
            document page(s) differ from the requested
            paper size.
        </p>

        <p>
            Fit to Paper will be applied automatically.
            The document will be scaled proportionally
            to fit the selected paper.
        </p>

        <small>
            Review the document before confirming.
            Printed text and images may appear smaller
            or larger than the original.
        </small>

    </div>

` : ''}

                <div class="print-modal-total">
                    <span>Total Printed Sheets</span>
                    <strong>
                        ${actualPages * settings.copies}
                    </strong>
                </div>

                <label class="print-modal-checkbox">
                    <input type="checkbox" data-print-confirm>
                    <span>
                        I have reviewed the document and loaded
                        the correct paper.
                    </span>
                </label>

                <div class="print-modal-actions">

                    <button type="button"
                            class="btn secondary"
                            data-print-cancel>
                        Cancel
                    </button>

                    <button type="button"
                            class="btn primary"
                            data-print-submit
                            disabled>
                        Confirm & Print
                    </button>

                </div>

            </div>
        `;

        dialog.querySelector('[data-printer-name]')
            .textContent = printer;

        dialog.querySelector('[data-paper-size]')
            .textContent = order.paper_size;

        dialog.querySelector('[data-print-color]')
            .textContent = order.color_type === 'colored'
                ? 'Full Color'
                : 'Black & White';

        const checkbox = dialog.querySelector(
            '[data-print-confirm]'
        );

        const submitButton = dialog.querySelector(
            '[data-print-submit]'
        );

        checkbox.addEventListener('change', () => {
            submitButton.disabled = !checkbox.checked;
        });

        dialog.querySelector('[data-print-cancel]')
            .addEventListener('click', () => {
                dialog.close('cancel');
            });

        submitButton.addEventListener('click', () => {
            if (checkbox.checked) {
                dialog.close('confirmed');
            }
        });

        dialog.addEventListener('close', () => {
            const confirmed =
                dialog.returnValue === 'confirmed';

            dialog.remove();
            resolve(confirmed);
        }, { once: true });

        document.body.appendChild(dialog);

        dialog.showModal();

    });
}


    async function printOrder(order, beforeSubmit) {

    if (typeof beforeSubmit !== 'function') {
        throw new Error(
            'Server printing authorization is required.'
        );
    }

    if (!order.file_path) {
        throw new Error('No uploaded document found.');
    }

    if (!Number.isSafeInteger(Number(order.id)) ||
        Number(order.id) < 1) {
        throw new Error('Invalid order ID.');
    }

    const settings = getPrintSettings(order);

    const response = await fetch(
        `/api/orders/${Number(order.id)}/file`,
        {
            credentials: 'same-origin',
            cache: 'no-store'
        }
    );

    if (!response.ok) {
        throw new Error('Unable to download the document.');
    }

    const bytes = await response.arrayBuffer();

    let pdf;

    try {
        pdf = await PDFLib.PDFDocument.load(bytes);
    } catch {
        throw new Error(
            'Automatic printing requires a valid, unlocked PDF file.'
        );
    }

    const actualPages = pdf.getPageCount();

    if (actualPages < 1 ||
        actualPages !== Number(order.pages)) {
        throw new Error(
            `Page count mismatch. Order: ${order.pages}, PDF: ${actualPages}.`
        );
    }

    // Detect paper size mismatches and select printing mode.
const tolerance = 1.5;
const mismatchedPages = [];

const expected = [
    settings.size.width,
    settings.size.height
].sort((a, b) => a - b);

for (const [index, page] of pdf.getPages().entries()) {

    const hasMismatch = [
        page.getMediaBox(),
        page.getCropBox()
    ].some(box => {

        const actual = [
            box.width * 25.4 / 72,
            box.height * 25.4 / 72
        ].sort((a, b) => a - b);

        return (
            Math.abs(actual[0] - expected[0]) > tolerance ||
            Math.abs(actual[1] - expected[1]) > tolerance
        );
    });

    if (hasMismatch) {
        mismatchedPages.push(index + 1);
    }
}

// Use proportional scaling when paper dimensions differ.
settings.scaleContent = mismatchedPages.length > 0;

    const printer = await findPrinter();

   const confirmed = await confirmPrintJob(
    order,
    printer,
    settings,
    actualPages,
    mismatchedPages
);

    if (!confirmed) {
        return false;
    }

    // Encode the original PDF without modifying its layout.
    const base64 = await new Promise((resolve, reject) => {

        const reader = new FileReader();

        reader.onload = () => {
            resolve(String(reader.result).split(',')[1]);
        };

        reader.onerror = reject;

        reader.readAsDataURL(
            new Blob([bytes], {
                type: 'application/pdf'
            })
        );
    });

    const config = qz.configs.create(printer, {
    ...settings,
    scaleContent: settings.scaleContent,
    margins: settings.scaleContent ? 5 : 0,
    orientation: null,
    jobName: `TINTALA Order ${Number(order.id)}`
});

    const data = [{
        type: 'pixel',
        format: 'pdf',
        flavor: 'base64',
        data: base64
    }];

  // Authorize the attempt immediately before submission.
const authorized = await beforeSubmit();

if (!authorized) {
    return false;
}

// Submit the document only after server authorization.
await qz.print(config, data);

return true;
}

    return Object.freeze({
    connect,
    getPrinters,
    findPrinter,
    getPrintSettings,
    checkPrinter,
    printOrder
});

})();