
import nodemailer from 'nodemailer';

let transporter;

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

export async function sendEmail({ to, subject, text, html }) {
  if (process.env.EMAIL_ENABLED !== 'true') {
    return {
      sent: false,
      reason: 'Email notifications are disabled.'
    };
  }

  const requiredSettings = [
    'SMTP_USER',
    'SMTP_KEY',
    'EMAIL_FROM_ADDRESS'
  ];

  const missingSettings = requiredSettings.filter(
    key => !process.env[key]
  );

  if (missingSettings.length > 0) {
    return {
      sent: false,
      reason: `Missing email settings: ${missingSettings.join(', ')}`
    };
  }

  if (!to || !subject || (!text && !html)) {
    return {
      sent: false,
      reason: 'Recipient, subject, and email content are required.'
    };
  }

  try {
    const info = await getTransporter().sendMail({
      from: {
        name: process.env.EMAIL_FROM_NAME || 'TINTALA',
        address: process.env.EMAIL_FROM_ADDRESS
      },
      to,
      subject,
      text,
      html
    });

    console.log('TINTALA email sent:', info.messageId);

    return {
      sent: true,
      messageId: info.messageId
    };
  } catch (error) {
    console.error('TINTALA email error:', error.message);

    return {
      sent: false,
      reason: error.message
    };
  }
}
