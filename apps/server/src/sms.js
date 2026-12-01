// Text messages. Production uses Twilio's REST API. The console provider,
// which only prints messages to the server log, is refused in production.

export function toE164(phone) {
  const d = String(phone).replace(/\D/g, '');
  if (d.startsWith('20')) return `+${d}`;
  if (d.startsWith('0')) return `+20${d.slice(1)}`;
  return `+${d}`;
}

export function createSms(config, log = console) {
  const { provider } = config.sms;

  if (provider === 'twilio') {
    const { twilioSid, twilioToken, twilioFrom, twilioService } = config.sms;
    const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
    return {
      provider,
      async send(to, body) {
        const form = new URLSearchParams({ To: toE164(to), Body: body });
        if (twilioService) form.set('MessagingServiceSid', twilioService);
        else form.set('From', twilioFrom);
        const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
          method: 'POST',
          headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form,
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) {
          // Only Twilio's error code: its message can contain the phone number.
          const body = await res.json().catch(() => ({}));
          throw new Error(`Twilio ${res.status}${body.code ? ` error ${body.code}` : ''}`);
        }
      },
    };
  }

  if (provider === 'console') {
    const outbox = [];
    return {
      provider,
      outbox,
      async send(to, body) {
        outbox.push({ to, body, at: Date.now() });
        if (outbox.length > 200) outbox.shift();
        (log.info ?? log.log).call(log, `[sms to ${to}] ${body}`);
      },
    };
  }

  throw new Error(`Unknown SMS_PROVIDER "${provider}"`);
}
