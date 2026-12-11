import AlertLog from '../models/AlertLog.js';

/**
 * Sends rain alerts by SMS or WhatsApp.
 *
 * ALERT_PROVIDER=log (default)  nothing leaves the server; each alert is printed (number
 *                               masked) and recorded as "logged". Safe for development.
 * ALERT_PROVIDER=twilio         Twilio's Messages API. Needs, in server/.env:
 *                                 TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN,
 *                                 TWILIO_SMS_FROM        sender for SMS
 *                                 TWILIO_WHATSAPP_FROM   e.g. whatsapp:+14155238886
 *
 * Before a real launch in India: commercial SMS needs TRAI DLT registration (sender ID and
 * every message template), and WhatsApp messages a business starts need a Meta-approved
 * template. The text below is written to be registered as such templates.
 */

export const NOTICE_VERSION = '2026-12';

const MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  hi: ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुला', 'अग', 'सित', 'अक्टू', 'नव', 'दिस'],
  mr: ['जाने', 'फेब्रु', 'मार्च', 'एप्रि', 'मे', 'जून', 'जुलै', 'ऑग', 'सप्टें', 'ऑक्टो', 'नोव्हें', 'डिसें'],
};

const TEXT = {
  en: {
    less: 'less rain than usual', more: 'more rain than usual', normal: 'normal rain',
    body: 'KisanAI: {source} expects {what} for {months} in {place} (about {pct}% of normal). Open KisanAI to see which crops are safe to sow.',
    stop: 'To stop alerts, turn them off under My farm.',
  },
  hi: {
    less: 'सामान्य से कम बारिश', more: 'सामान्य से ज़्यादा बारिश', normal: 'सामान्य बारिश',
    body: 'KisanAI: {source} के अनुसार {place} में {months} के दौरान {what} की संभावना है (सामान्य का लगभग {pct}%)। कौन-सी फसल बोना सुरक्षित है, KisanAI में देखें।',
    stop: 'अलर्ट बंद करने के लिए "मेरा खेत" में जाएँ।',
  },
  mr: {
    less: 'नेहमीपेक्षा कमी पाऊस', more: 'नेहमीपेक्षा जास्त पाऊस', normal: 'सामान्य पाऊस',
    body: 'KisanAI: {source} नुसार {place} मध्ये {months} दरम्यान {what} होण्याची शक्यता आहे (सामान्यच्या सुमारे {pct}%). कोणते पीक पेरणे सुरक्षित आहे ते KisanAI मध्ये पाहा.',
    stop: 'अलर्ट बंद करण्यासाठी "माझे शेत" मध्ये जा.',
  },
};

const SOURCE = {
  model: { en: 'The seasonal forecast', hi: 'मौसमी पूर्वानुमान', mr: 'हंगामी अंदाज' },
};

function span(months, lang) {
  const names = MONTHS[lang] ?? MONTHS.en;
  return months.length > 1 ? `${names[months[0] - 1]}–${names[months.at(-1) - 1]}` : names[months[0] - 1];
}

/** Message text for one farmer. lean: 'dry' | 'wet' | null. source: a forecast name, or 'model'. */
export function alertText({ lang = 'en', lean, pct, months, place, source }) {
  const T = TEXT[lang] ?? TEXT.en;
  const what = lean === 'dry' ? T.less : lean === 'wet' ? T.more : T.normal;
  const src = source === 'model' ? SOURCE.model[lang] ?? SOURCE.model.en : source;
  return `${T.body
    .replace('{source}', src)
    .replace('{what}', what)
    .replace('{months}', span(months, lang))
    .replace('{place}', place)
    .replace('{pct}', Math.round(pct))} ${T.stop}`;
}

/** Normalise an Indian mobile number to +91XXXXXXXXXX, or null if it is not one. */
export function indianMobile(input) {
  const digits = String(input ?? '').replace(/[\s()-]/g, '').replace(/^\+?91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

const mask = (phone) => phone.replace(/(\+91)(\d{2})\d{5}(\d{3})/, '$1 $2xxxxx$3');

export function providerName() {
  return (process.env.ALERT_PROVIDER || 'log').toLowerCase();
}

async function viaTwilio(channel, phone, body) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = channel === 'whatsapp' ? process.env.TWILIO_WHATSAPP_FROM : process.env.TWILIO_SMS_FROM;
  if (!sid || !token || !from) throw new Error(`Twilio is not configured for ${channel}`);
  const to = channel === 'whatsapp' ? `whatsapp:${phone}` : phone;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: to, From: from, Body: body }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(`Twilio ${res.status}: ${data.message ?? 'request failed'}`);
  }
}

/**
 * Send one alert to one user, at most once per key. Returns 'sent' | 'logged' | 'skipped' |
 * 'failed'. A failed attempt does not block a later retry.
 */
export async function sendAlert(user, key, body) {
  const { channel, phone } = user.alerts ?? {};
  if (!channel || !phone) return 'skipped';
  const prior = await AlertLog.findOne({ user: user._id, key });
  if (prior && prior.status !== 'failed') return 'skipped';

  const provider = providerName();
  let status = 'logged';
  let error = '';
  try {
    if (provider === 'twilio') {
      await viaTwilio(channel, phone, body);
      status = 'sent';
    } else {
      console.log(`  [alert:${channel}] ${mask(phone)} ${body}`);
    }
  } catch (err) {
    status = 'failed';
    error = err.message;
    console.warn(`  [alert] ${mask(phone)} failed: ${err.message}`);
  }
  await AlertLog.findOneAndUpdate(
    { user: user._id, key },
    { channel, provider, status, error, message: body },
    { upsert: true, setDefaultsOnInsert: true }
  );
  return status;
}
