
import { sendEmail } from '../src/services/emailService.js';

const recipient = process.env.EMAIL_TEST_TO;

if (!recipient) {
  console.error('EMAIL_TEST_TO is missing from your .env file.');
  process.exitCode = 1;
} else {
  const result = await sendEmail({
    to: recipient,
    subject: 'TINTALA Email Notification Test',
    text: `
Hello!

This is a test email from TINTALA.

Your Brevo email integration is working.

Thank you!
TINTALA Print Shop
    `.trim(),
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px;">
        <h2 style="color: #333;">TINTALA</h2>
        <p>Hello!</p>
        <p>This is a test email from TINTALA.</p>
        <p>Your Brevo email integration is working.</p>
        <p>Thank you!<br>TINTALA Print Shop</p>
      </div>
    `
  });

  if (result.sent) {
    console.log('Email test successful!');
    console.log('Message ID:', result.messageId);
  } else {
    console.error('Email test failed:', result.reason);
    process.exitCode = 1;
  }
}
