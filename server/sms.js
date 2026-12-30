// SMS alerts through Twilio (optional). Set these env vars on the server:
// TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM (a Twilio phone number).
// Without them, alerts stay in the app only.

function normalizePhone(raw) {
  const digits = String(raw || '').replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) return digits;
  if (/^\d{10}$/.test(digits)) return `+91${digits}`;
  if (/^\d{12}$/.test(digits) && digits.startsWith('91')) return `+${digits}`;
  return `+${digits}`;
}

export function smsConfigured() {
  return Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM);
}

export async function sendSms(phoneRaw, body) {
  if (!smsConfigured()) return { sent: false, reason: 'not_configured' };
  const to = normalizePhone(phoneRaw);
  if (!to) return { sent: false, reason: 'no_phone' };
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM;
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ To: to, From: from, Body: String(body).slice(0, 300) }).toString(),
    });
    if (!res.ok) {
      const text = await res.text();
      console.log('SMS send failed:', res.status, text.slice(0, 200));
      return { sent: false, reason: 'provider_error' };
    }
    return { sent: true };
  } catch (err) {
    console.log('SMS send error:', err.message);
    return { sent: false, reason: 'provider_error' };
  }
}
