// Sends one email. Never hangs: every path has a timeout.
//
// Provider (first one configured wins):
//   1. Brevo  HTTP API  -> BREVO_API_KEY  (+ MAIL_FROM = a sender verified in Brevo)
//   2. Resend HTTP API  -> RESEND_API_KEY (+ MAIL_FROM)
//   3. Gmail SMTP       -> EMAIL_USER + EMAIL_PASS (Google "App Password")
//
// Render's free plan blocks outgoing SMTP ports (25/465/587), so Gmail SMTP
// cannot work there; use Brevo or Resend (they use normal HTTPS) instead.
const nodemailer = require("nodemailer");

const withTimeout = (promise, ms, label) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms)
    ),
  ]);

async function postJson(url, headers, body, label) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`${label} error ${res.status}: ${text.slice(0, 200)}`);
  }
}

async function sendMail({ to, subject, text, html }) {
  const fromEmail = process.env.MAIL_FROM || process.env.EMAIL_USER;
  const fromName = "MovieFlex";

  if (process.env.BREVO_API_KEY) {
    return postJson(
      "https://api.brevo.com/v3/smtp/email",
      { "api-key": process.env.BREVO_API_KEY },
      {
        sender: { name: fromName, email: fromEmail },
        to: [{ email: to }],
        subject,
        htmlContent: html,
        textContent: text,
      },
      "Brevo"
    );
  }

  if (process.env.RESEND_API_KEY) {
    return postJson(
      "https://api.resend.com/emails",
      { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
      { from: `${fromName} <${fromEmail}>`, to: [to], subject, html, text },
      "Resend"
    );
  }

  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    throw new Error("Email is not configured (set EMAIL_USER and EMAIL_PASS)");
  }

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  return withTimeout(
    transporter.sendMail({
      from: `"${fromName}" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      text,
      html,
    }),
    20000,
    "Gmail SMTP"
  );
}

module.exports = { sendMail };
