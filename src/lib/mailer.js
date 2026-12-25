// Production Transactional Email Adapter (Gmail / SMTP via Nodemailer, or Resend API)
// Never claims an email was sent when credentials are not configured.

function getSmtpConfig() {
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');
  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE
    ? process.env.SMTP_SECURE === 'true'
    : port === 465;
  const from = (process.env.EMAIL_FROM || (user ? `AutoCut Studio <${user}>` : '')).trim();
  return { host, port, secure, user, pass, from };
}

export function getEmailConfigStatus() {
  const provider = (process.env.EMAIL_PROVIDER || 'disabled').toLowerCase();
  if (provider === 'resend') {
    const configured = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
    return { provider, configured };
  }
  if (provider === 'smtp' || provider === 'gmail') {
    const { host, user, pass } = getSmtpConfig();
    const configured = Boolean(host && user && pass);
    return { provider, configured };
  }
  return { provider: 'disabled', configured: false };
}

export async function sendTransactionalEmail({ to, subject, html, replyTo }) {
  const { provider, configured } = getEmailConfigStatus();
  if (!configured) {
    return {
      sent: false,
      provider,
      reason: 'Transactional email provider credentials not configured.',
    };
  }

  if (provider === 'smtp' || provider === 'gmail') {
    try {
      const nodemailer = (await import('nodemailer')).default;
      const { host, port, secure, user, pass, from } = getSmtpConfig();
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
      });

      const info = await transporter.sendMail({
        from,
        to: Array.isArray(to) ? to.join(', ') : to,
        subject,
        html,
        ...(replyTo ? { replyTo } : {}),
      });

      return { sent: true, provider, messageId: info.messageId || null };
    } catch (err) {
      return { sent: false, provider, reason: err.message };
    }
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: Array.isArray(to) ? to : [to],
        subject,
        html,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        sent: false,
        provider: 'resend',
        reason: data.message || `Provider returned HTTP ${res.status}`,
      };
    }

    return { sent: true, provider: 'resend', messageId: data.id || null };
  } catch (err) {
    return { sent: false, provider: 'resend', reason: err.message };
  }
}
