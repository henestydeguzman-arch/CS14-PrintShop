
const loadingMessage = document.querySelector('#loadingMessage');
const errorMessage = document.querySelector('#errorMessage');
const receipt = document.querySelector('#receipt');
const printButton = document.querySelector('#printButton');

const params = new URLSearchParams(window.location.search);
const paymentId = params.get('id');

function formatDate(value) {
  if (!value) return '-';

  const normalized = String(value).includes('T')
    ? value
    : `${String(value).replace(' ', 'T')}Z`;

  const date = new Date(normalized);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(date);
}

function setText(id, value) {
  const element = document.getElementById(id);
  element.textContent = value == null || value === ''
    ? '-'
    : String(value);
}

function showError(message) {
  loadingMessage.classList.add('hidden');
  receipt.classList.add('hidden');
  errorMessage.textContent = message;
  errorMessage.classList.remove('hidden');
}

async function loadReceipt() {
  if (!paymentId || !/^\d+$/.test(paymentId)) {
    showError('Invalid payment receipt ID.');
    return;
  }

  try {
    const response = await fetch(
      `/api/payments/${encodeURIComponent(paymentId)}/receipt`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json'
        },
        credentials: 'same-origin'
      }
    );

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result.error ||
        result.message ||
        'Unable to retrieve this payment receipt.'
      );
    }

    if (!result.data) {
      throw new Error('No receipt information was returned.');
    }

    const data = result.data;

    setText('receiptNumber', data.receipt_number);
    setText('customerName', data.customer_name);
    setText('customerEmail', data.customer_email);
    setText('jobCode', data.job_code);
    setText('jobStatus', data.job_status);
    setText('jobDate', formatDate(data.job_created_at));
    setText('paymentDate', formatDate(data.paid_at));
    setText('referenceId', data.reference_id);
    setText('sessionId', data.session_id);
    setText('paymentId', data.payment_id);
    setText('paymentStatus', data.payment_status);

    const amount = Number(data.amount);

    setText(
      'amountPaid',
      new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: data.currency || 'PHP'
      }).format(Number.isFinite(amount) ? amount : 0)
    );

    loadingMessage.classList.add('hidden');
    errorMessage.classList.add('hidden');
    receipt.classList.remove('hidden');

    document.title = `${data.receipt_number} | TINTALA`;
  } catch (error) {
    console.error('TINTALA receipt error:', error);
    showError(error.message || 'Unable to load the receipt.');
  }
}

printButton.addEventListener('click', () => {
  if (!receipt.classList.contains('hidden')) {
    window.print();
  }
});

loadReceipt();
