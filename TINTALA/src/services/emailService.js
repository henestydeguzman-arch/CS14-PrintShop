
import nodemailer from 'nodemailer';

let transporter;

// ==========================================
// SMTP TRANSPORT - LOCAL DEVELOPMENT
// ==========================================

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp-relay.brevo.com',
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_KEY
      },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000
    });
  }

  return transporter;
}

// ==========================================
// BREVO HTTPS API - CLOUD DEPLOYMENT
// ==========================================

async function sendViaBrevoApi({ to, subject, text, html }) {
  const payload = {
    sender: {
      name: process.env.EMAIL_FROM_NAME || 'TINTALA',
      email: process.env.EMAIL_FROM_ADDRESS
    },
    to: [
      {
        email: to
      }
    ],
    subject
  };

  if (html) {
    payload.htmlContent = html;
  } else {
    payload.textContent = text;
  }

  const response = await fetch(
    'https://api.brevo.com/v3/smtp/email',
    {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'content-type': 'application/json',
        'api-key': process.env.BREVO_API_KEY
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000)
    }
  );

  const result = await response.json().catch(() => ({}));

 if (!response.ok) {
  throw new Error(
    `Brevo API request failed (HTTP ${response.status}): ${
      result.code || 'unknown_error'
    } - ${
      result.message || 'No additional details'
    }`
  );
}

  if (!result.messageId) {
    throw new Error(
      'Brevo API returned an incomplete response.'
    );
  }

  return {
    messageId: result.messageId
  };
}

// ==========================================
// MAIN EMAIL NOTIFICATION SERVICE
// ==========================================

export async function sendEmail({ to, subject, text, html }) {
  if (process.env.EMAIL_ENABLED !== 'true') {
    return {
      sent: false,
      reason: 'Email notifications are disabled.'
    };
  }

  const emailProvider = (
    process.env.EMAIL_PROVIDER || 'smtp'
  ).trim().toLowerCase();

  if (!['smtp', 'brevo-api'].includes(emailProvider)) {
    return {
      sent: false,
      reason: 'Invalid email provider configuration.'
    };
  }

  const requiredSettings = emailProvider === 'brevo-api'
    ? [
        'BREVO_API_KEY',
        'EMAIL_FROM_ADDRESS'
      ]
    : [
        'SMTP_USER',
        'SMTP_KEY',
        'EMAIL_FROM_ADDRESS'
      ];

  const missingSettings = requiredSettings.filter(
    key => !process.env[key]?.trim()
  );

  if (missingSettings.length > 0) {
    return {
      sent: false,
      reason: `Missing email settings: ${missingSettings.join(', ')}`
    };
  }

  if (
    typeof to !== 'string' ||
    !to.trim() ||
    !subject ||
    (!text && !html)
  ) {
    return {
      sent: false,
      reason: 'Recipient, subject, and email content are required.'
    };
  }

  try {
    let info;

    if (emailProvider === 'brevo-api') {
      info = await sendViaBrevoApi({
        to: to.trim(),
        subject,
        text,
        html
      });

      console.log(
        'TINTALA email sent via Brevo API:',
        info.messageId
      );
    } else {
      info = await getTransporter().sendMail({
        from: {
          name: process.env.EMAIL_FROM_NAME || 'TINTALA',
          address: process.env.EMAIL_FROM_ADDRESS
        },
        to: to.trim(),
        subject,
        text,
        html
      });

      console.log(
        'TINTALA email sent via SMTP:',
        info.messageId
      );
    }

    return {
      sent: true,
      messageId: info.messageId
    };
  } catch (error) {
    console.error(
      `TINTALA email error (${emailProvider}):`,
      error.message
    );

    return {
      sent: false,
      reason: error.message
    };
  }
}
