function normalizeWhatsAppNumber(raw) {
  const cleaned = String(raw || '').replace(/[\s\-()]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('whatsapp:')) return cleaned.replace('whatsapp:', '');
  if (cleaned.startsWith('+')) return cleaned;
  // Convert local Pakistani 03xx... format to E.164 (+92...)
  if (cleaned.startsWith('03') && cleaned.length === 11) {
    return `+92${cleaned.slice(1)}`;
  }
  return `+${cleaned}`;
}

function isTwilioConfigured() {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_WHATSAPP_FROM
  );
}

function isMetaConfigured() {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

function isWhatsAppConfigured() {
  return isTwilioConfigured() || isMetaConfigured();
}

async function sendWhatsApp({ to, message }) {
  const normalized = normalizeWhatsAppNumber(to);
  if (!normalized || !message) {
    return { sent: false, skipped: true, reason: 'Missing recipient or message' };
  }

  const provider = String(process.env.WHATSAPP_PROVIDER || (isMetaConfigured() ? 'meta' : 'twilio')).toLowerCase();

  if (provider === 'meta' && isMetaConfigured()) {
    try {
      const url = `https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: normalized.replace(/^\+/, ''),
          type: 'text',
          text: { body: message },
        }),
      });
      if (!res.ok) {
        const errBody = await res.text();
        console.error(`[WhatsApp] Failed sending to ${normalized}:`, errBody);
        return { sent: false, skipped: false, error: errBody };
      }
      const resJson = await res.json().catch(() => ({}));
      const msgId = resJson?.messages?.[0]?.id || 'ok';
      console.info(`[WhatsApp] Sent to ${normalized} (wamid: ${msgId})`);
      return { sent: true, skipped: false, to: normalized, messageId: msgId };
    } catch (err) {
      console.error(`[WhatsApp] Error sending to ${normalized}:`, err.message);
      return { sent: false, skipped: false, error: err.message };
    }
  }

  if (isTwilioConfigured()) {
    try {
      const sid = process.env.TWILIO_ACCOUNT_SID.trim();
      const token = process.env.TWILIO_AUTH_TOKEN.trim();
      const from = process.env.TWILIO_WHATSAPP_FROM.startsWith('whatsapp:')
        ? process.env.TWILIO_WHATSAPP_FROM
        : `whatsapp:${process.env.TWILIO_WHATSAPP_FROM}`;
      const body = new URLSearchParams({
        From: from,
        To: `whatsapp:${normalized}`,
        Body: message,
      });

      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });
      if (!res.ok) {
        const errBody = await res.text();
        console.error(`[WhatsApp] Failed sending to ${normalized}:`, errBody);
        return { sent: false, skipped: false, error: errBody };
      }
      const resJson = await res.json().catch(() => ({}));
      const msgId = resJson?.messages?.[0]?.id || 'ok';
      console.info(`[WhatsApp] Sent to ${normalized} (wamid: ${msgId})`);
      return { sent: true, skipped: false, to: normalized, messageId: msgId };
    } catch (err) {
      console.error(`[WhatsApp] Error sending to ${normalized}:`, err.message);
      return { sent: false, skipped: false, error: err.message };
    }
  }

  console.info(`[WhatsApp] Provider not configured; skipping WhatsApp to ${normalized}`);
  return { sent: false, skipped: true, to: normalized };
}

function sendFastWhatsApp({ to, message }) {
  if (!to || !message) return { queued: false };
  setImmediate(() => {
    sendWhatsApp({ to, message }).catch(() => {});
  });
  return { queued: true, to };
}

module.exports = {
  normalizeWhatsAppNumber,
  isWhatsAppConfigured,
  sendWhatsApp,
  sendFastWhatsApp,
};
