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

// Reads an environment variable tolerantly: ignores case and stray spaces in
// the NAME, trims the value, and accepts common misspellings (BRAVO for BREVO).
function env(...names) {
  const wanted = names.map((n) => n.toUpperCase());
  for (const [key, value] of Object.entries(process.env)) {
    if (wanted.includes(key.trim().toUpperCase()) && String(value || "").trim()) {
      return String(value).trim().replace(/^["']|["']$/g, "");
    }
  }
  return "";
}

const brevoKey = () => env("BREVO_API_KEY", "BRAVO_API_KEY", "SENDINBLUE_API_KEY");
const resendKey = () => env("RESEND_API_KEY");
const fromAddress = () => env("MAIL_FROM", "BREVO_SENDER", "SENDER_EMAIL") || env("EMAIL_USER");

// One line at startup so the Render logs show what was found (never the values).
console.log(
  "Mail provider:",
  brevoKey() ? "Brevo (API)" : resendKey() ? "Resend (API)" : "Gmail SMTP (blocked on Render free plan)",
  "| from:", fromAddress() || "NOT SET"
);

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
  const fromEmail = fromAddress();
  const fromName = "MovieFlex";

  if (brevoKey()) {
    return postJson(
      "https://api.brevo.com/v3/smtp/email",
      { "api-key": brevoKey() },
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

  if (resendKey()) {
    return postJson(
      "https://api.resend.com/emails",
      { Authorization: `Bearer ${resendKey()}` },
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
