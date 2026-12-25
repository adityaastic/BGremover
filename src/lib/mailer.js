// Production Transactional Email Adapter (Resend API)
// Never claims an email was sent when credentials are not configured.

export function getEmailConfigStatus() {
  const provider = (process.env.EMAIL_PROVIDER || 'disabled').toLowerCase();
  const configured =
    provider === 'resend' &&
    Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
  return { provider, configured };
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
