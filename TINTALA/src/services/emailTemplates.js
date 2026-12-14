/* ==========================================
   TINTALA - CMYK EMAIL RECEIPT TEMPLATE
========================================== */

function escapeHtml(value) {
  return String(value ?? '-')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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
    timeStyle: 'short',
    timeZone: 'Asia/Manila'
  }).format(date);
}

function formatMoney(amount, currency = 'PHP') {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency
  }).format(Number(amount));
}

function detailRow(label, value) {
  return `
    <tr>
      <td style="padding:9px 0;color:#62626B;
                 font-size:12px;vertical-align:top;">
        ${escapeHtml(label)}
      </td>

      <td align="right"
          style="padding:9px 0;color:#18181B;
                 font-size:13px;font-weight:bold;
                 overflow-wrap:anywhere;
                 word-break:break-word;">
        ${escapeHtml(value)}
      </td>
    </tr>
  `;
}

function section(number, color, title, rows) {
  return `
    <table role="presentation" width="100%"
           cellspacing="0" cellpadding="0"
           style="margin-top:28px;">

      <tr>
        <td colspan="2"
            style="padding-bottom:12px;
                   border-bottom:1px solid #E4E4E7;">

          <span style="display:inline-block;
                       padding:7px 8px;
                       background-color:${color};
                       color:#18181B;
                       font-size:11px;
                       font-weight:bold;
                       border-radius:3px;">
            ${number}
          </span>

          <strong style="margin-left:8px;
                         font-size:15px;">
            ${escapeHtml(title)}
          </strong>

        </td>
      </tr>

      ${rows.map(([label, value]) =>
        detailRow(label, value)
      ).join('')}

    </table>
  `;
}

// Shared layout for all TINTALA transactional emails.
// All dynamic text is HTML-escaped; colors come from fixed internal values.
function renderCmykEmail({
  documentTitle, subtitle, heading, message,
  referenceLabel, reference, sections,
  amount, amountLabel, amountCaption,
  footerMessage, footerReference,
  testMode = false, indicator = '✓',
  indicatorBackground = '#DCFCE7', indicatorColor = '#166534'
}) {
  return `
<!DOCTYPE html>
<html lang="en">

<head>
  <meta charset="UTF-8">
  <meta name="viewport"
        content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(documentTitle)}</title>
</head>

<body style="margin:0;padding:20px 10px;
             background-color:#F5F3EE;
             color:#18181B;
             font-family:Arial,sans-serif;">

<table role="presentation" width="100%"
       cellspacing="0" cellpadding="0">

<tr>
<td align="center">

<table role="presentation" width="100%"
       cellspacing="0" cellpadding="0"
       style="max-width:660px;
              background-color:#FFFFFF;
              border:1px solid #E4E4E7;">

  <!-- CMYK STRIPE -->

  <tr>
    <td>
      <table role="presentation" width="100%"
             cellspacing="0" cellpadding="0">
        <tr>
          <td width="25%" height="7"
              bgcolor="#00A9D6"></td>
          <td width="25%" height="7"
              bgcolor="#E83E8C"></td>
          <td width="25%" height="7"
              bgcolor="#FFD43B"></td>
          <td width="25%" height="7"
              bgcolor="#18181B"></td>
        </tr>
      </table>
    </td>
  </tr>

  <tr>
    <td style="padding:28px 24px;">

      <!-- RECEIPT BRANDING -->

      <table role="presentation" width="100%"
             cellspacing="0" cellpadding="0">
        <tr>
          <td width="48" valign="middle">

            <div style="width:44px;
                        height:44px;
                        line-height:44px;
                        text-align:center;
                        background-color:#FFD43B;
                        color:#18181B;
                        font-size:30px;
                        font-weight:bold;
                        border-right:3px solid #E83E8C;
                        border-bottom:3px solid #00A9D6;">
              T
            </div>

          </td>

          <td style="padding-left:12px;">

            <strong style="font-size:23px;
                           letter-spacing:1px;">
              TINTALA.
            </strong>

            <div style="font-size:9px;
                        color:#62626B;
                        margin-top:5px;">
              ORDER. PRINT. COLLECT.
            </div>

          </td>

          <td align="right"
              style="font-size:12px;">

            <strong>${escapeHtml(documentTitle)}</strong>

            <div style="color:#62626B;
                        font-size:10px;
                        margin-top:5px;">
              ${escapeHtml(subtitle)}
            </div>

          </td>
        </tr>
      </table>

      <div style="border-top:1px solid #E4E4E7;
                  margin-top:22px;"></div>

      <!-- PAYMENT SUCCESS -->

      <div style="text-align:center;
                  padding:26px 0;">

        <div style="display:inline-block;
                    width:54px;height:54px;
                    line-height:54px;
                    background-color:${indicatorBackground};
                    color:${indicatorColor};
                    border-radius:50%;
                    font-size:28px;">
          ${escapeHtml(indicator)}
        </div>

        <h2 style="margin:15px 0 8px;
                   font-size:25px;">
          ${escapeHtml(heading)}
        </h2>

        <p style="font-size:12px;
                  line-height:1.7;
                  color:#62626B;">
          ${escapeHtml(message)}
        </p>

        ${testMode ? `
          <span style="display:inline-block;
                       background-color:#FFF2B5;
                       color:#795000;
                       padding:7px 10px;
                       font-size:10px;
                       font-weight:bold;">
            DEMO / TEST PAYMENT
          </span>
        ` : ''}

      </div>

      <!-- RECEIPT NUMBER -->

      <div style="padding:18px;
                  background-color:#F5F3EE;
                  border:1px solid #E4E4E7;
                  border-left:4px solid #00A9D6;">

        <div style="font-size:10px;
                    color:#62626B;
                    letter-spacing:1px;">
          ${escapeHtml(referenceLabel)}
        </div>

        <div style="margin-top:8px;
                    font-size:21px;
                    font-weight:bold;">
          ${escapeHtml(reference)}
        </div>

      </div>

      ${sections.map(([number, color, title, rows]) =>
        section(number, color, title, rows)
      ).join('')}

      <!-- TOTAL AMOUNT -->

      <table role="presentation" width="100%"
             cellspacing="0" cellpadding="0"
             bgcolor="#18181B"
             style="margin-top:30px;
                    border-left:5px solid #FFD43B;">

        <tr>

          <td style="padding:20px;color:#FFFFFF;">

            <strong style="font-size:11px;">
              ${escapeHtml(amountLabel)}
            </strong>

            <div style="font-size:10px;
                        color:#D4D4D8;
                        margin-top:6px;">
              ${escapeHtml(amountCaption)}
            </div>

          </td>

          <td align="right"
              style="padding:20px;
                     color:#FFD43B;
                     font-size:26px;
                     font-weight:bold;">

            ${escapeHtml(amount)}

          </td>

        </tr>

      </table>

      <!-- FOOTER -->

      <div style="margin-top:30px;
                  padding-top:22px;
                  border-top:2px dashed #E4E4E7;
                  text-align:center;">

        <h3 style="font-size:17px;">
          Thank you for printing with us.
        </h3>

        <p style="font-size:11px;
                  line-height:1.8;
                  color:#62626B;">

          ${escapeHtml(footerMessage)}

        </p>

        <p style="font-size:11px;
                  color:#62626B;">
          ${escapeHtml(footerReference)}
        </p>

        <div style="margin-top:20px;">
          <span style="color:#00A9D6;">&#9679;</span>
          <span style="color:#E83E8C;">&#9679;</span>
          <span style="color:#FFD43B;">&#9679;</span>
          <span style="color:#18181B;">&#9679;</span>
        </div>

      </div>

    </td>
  </tr>

</table>

<p style="font-size:11px;color:#62626B;">
  &copy; 2026 TINTALA Print Shop System.
</p>

</td>
</tr>

</table>

</body>
</html>
  `;

}

export function buildPaymentReceiptEmail(
  data,
  { testMode = true } = {}
) {

  if (
    data.payment_status !== 'COMPLETED' ||
    !data.payment_id ||
    !Number.isFinite(Number(data.amount)) ||
    Number(data.amount) <= 0
  ) {
    throw new Error(
      'Email receipts require a completed payment.'
    );
  }

  const receiptNumber =
    data.receipt_number ||
    `TINTALA-R-${data.payment_transaction_id}`;

  const amount = formatMoney(
    data.amount,
    data.currency || 'PHP'
  );

  const html = renderCmykEmail({
    documentTitle: 'Payment Receipt',
    subtitle: 'Digital transaction record',
    heading: 'Payment successful',
    message: 'Your completed payment has been recorded by TINTALA.',
    referenceLabel: 'RECEIPT NUMBER',
    reference: receiptNumber,
    testMode,
    sections: [
      ['01', '#00A9D6', 'Customer Information', [
        ['Customer Name', data.customer_name],
        ['Email Address', data.customer_email]
      ]],
      ['02', '#E83E8C', 'Job Order Information', [
        ['Job Order Code', data.job_code],
        ['Job Order Status', data.job_status],
        ['Job Order Date', formatDate(data.job_created_at)]
      ]],
      ['03', '#FFD43B', 'Payment Information', [
        ['Payment Date', formatDate(data.paid_at)],
        ['Payment Provider', 'Xendit'],
        ['Payment Reference', data.reference_id],
        ['Payment Session ID', data.session_id],
        ['Payment ID', data.payment_id],
        ['Payment Status', data.payment_status]
      ]]
    ],
    amount,
    amountLabel: 'TOTAL AMOUNT PAID',
    amountCaption: testMode ? 'Recorded test payment' : 'Recorded payment',
    footerMessage: testMode
      ? 'This document records a completed demonstration payment in TINTALA. No real money is collected in test mode.'
      : 'This document records your completed payment in TINTALA.',
    footerReference: 'Keep this receipt for your reference.'
  });

  return {
    to: data.customer_email,
    subject: `TINTALA Payment Receipt - ${receiptNumber}`,

    text: [
      'TINTALA Payment Receipt',
      `Receipt Number: ${receiptNumber}`,
      `Customer: ${data.customer_name}`,
      `Job Order: ${data.job_code}`,
      `Payment Status: ${data.payment_status}`,
      `Total Amount Paid: ${amount}`,
      testMode
        ? 'DEMO / TEST PAYMENT - No real money collected.'
        : '',
      'Thank you for printing with us.'
    ].filter(Boolean).join('\n'),

    html
  };
}

// One notification builder; order confirmation and status updates are NOT receipts.
export function buildJobOrderEmail(order, {
  type = 'customer-created', to = order.customer_email,
  newStatus = order.status, note = ''
} = {}) {
  const isOwner = type === 'owner-created';
  const isStatus = type === 'status';
  const isReady = isStatus && newStatus === 'Ready';
  const cancelled = isStatus && newStatus === 'Cancelled';
  const heading = isOwner ? 'New Job Order'
    : isReady ? 'Your Order Is Ready for Pickup!'
    : isStatus ? 'Job Order Status Updated'
    : 'Job Order Received!';
  const message = isOwner ? 'A new print job order has been submitted.'
    : isReady ? 'Good news! Your printed order is now ready for pickup. Please contact the print shop if you need assistance.'
    : isStatus ? `Your job order status has been changed to ${newStatus}.`
    : 'Your print job order has been successfully submitted.';
  const subject = isOwner ? `TINTALA: New Job Order ${order.job_code}`
    : isReady ? `TINTALA: Your Order ${order.job_code} Is Ready for Pickup!`
    : isStatus ? `TINTALA: Job Order ${order.job_code} Status Updated`
    : `TINTALA: Job Order ${order.job_code} Received`;
  const status = isStatus ? newStatus : order.status;
  const paymentLabels = {
    PAID: 'Paid', AWAITING_PAYMENT: 'Awaiting payment', UNPAID: 'Unpaid'
  };
  const paymentStatus = paymentLabels[order.payment_status] || 'Not specified';
  const amount = formatMoney(order.total_price);
  const customerRows = [
    ['Customer Name', order.customer_name],
    ['Email Address', order.customer_email || 'Not provided']
  ];
  const jobRows = [
    ['Job Order Code', order.job_code], ['Title', order.title],
    ['File', order.file_name], ['Paper Size', order.paper_size],
    ['Color Type', order.color_type], ['Pages', order.pages],
    ['Copies', order.copies], ['Binding', order.binding]
  ];
  const statusRows = [
    ['Order Status', status], ['Payment Status', paymentStatus],
    ...(isStatus && note ? [['Note', note]] : [])
  ];
  const html = renderCmykEmail({
    documentTitle: isStatus ? 'Order Status Update' : 'Job Order Notification',
    subtitle: 'Print job information',
    heading,
    message,
    referenceLabel: 'JOB ORDER REFERENCE',
    reference: order.job_code,
    sections: [
      ['01', '#00A9D6', 'Customer Information', customerRows],
      ['02', '#E83E8C', 'Job Order Information', jobRows],
      ['03', '#FFD43B', 'Order Status', statusRows]
    ],
    amount,
    amountLabel: 'TOTAL ORDER AMOUNT',
    amountCaption: paymentStatus,
    footerMessage: 'This is a job order notification, not a payment receipt.',
    footerReference: 'Keep this notification for your reference.',
    indicator: cancelled ? '!' : isStatus && !isReady && status !== 'Released' ? 'i' : '✓',
    indicatorBackground: cancelled ? '#FEE2E2' : isStatus && !isReady && status !== 'Released' ? '#E0F2FE' : '#DCFCE7',
    indicatorColor: cancelled ? '#991B1B' : isStatus && !isReady && status !== 'Released' ? '#075985' : '#166534'
  });
  const text = [
    heading,
    isOwner ? '' : `Hello ${order.customer_name},`,
    message,
    ...[...customerRows, ...jobRows, ...statusRows].map(([label, value]) => `${label}: ${value ?? '-'}`),
    `Total Order Amount: ${amount}`,
    'This is a job order notification, not a payment receipt.',
    'Thank you for choosing TINTALA!'
  ].filter(Boolean).join('\n');
  return { to, subject, text, html };
}
