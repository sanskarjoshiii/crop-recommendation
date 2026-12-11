import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../App.jsx';
import { useLang } from '../lib/i18n.jsx';
import { Check } from './Icons.jsx';

const CHANNELS = [['whatsapp', 'WhatsApp'], ['sms', 'SMS']];
const masked = (p) => p.replace(/^\+91(\d{2})\d{5}(\d{3})$/, '+91 $1xxxxx$2');

/** Opt in to rain alerts with an explicit, informed yes; opting out is one tap. */
export function RainAlerts() {
  const { user, profile } = useAuth();
  const { t, tf, lang, date } = useLang();
  const [state, setState] = useState(null);
  const [channel, setChannel] = useState('whatsapp');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => { api.alerts().then((d) => setState(d.alerts)).catch((e) => setError(e.message)); }, []);

  const on = async (e) => {
    e.preventDefault();
    setBusy(true); setError(''); setNote('');
    try {
      const { alerts } = await api.alertsOn({ channel, phone, lang, consent: agree });
      setState(alerts); setAgree(false);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const off = async () => {
    setBusy(true); setError('');
    try { const { alerts } = await api.alertsOff(); setState(alerts); setNote('off'); setPhone(''); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  if (!state && !error) return null;
  const active = !!state?.channel;

  return (
    <div className="panel settings">
      <span className="q">{t('al_title')}</span>
      <p className="muted">{t('al_sub')}</p>

      {active ? (
        <div className="alerts-on">
          <p className="ok-line"><Check size={16} /> {tf('al_is_on', { channel: CHANNELS.find(([k]) => k === state.channel)?.[1], phone: masked(state.phone), date: date(state.consentAt) })}</p>
          <button className="btn ghost sm" onClick={off} disabled={busy}>{t('al_off_btn')}</button>
        </div>
      ) : !profile ? (
        <p className="small muted" style={{ marginTop: 14 }}>{t('al_need_farm')}</p>
      ) : (
        <form className="alerts-form" onSubmit={on}>
          <div className="field">
            <label>{t('al_channel')}</label>
            <div className="chips">
              {CHANNELS.map(([k, l]) => (
                <button type="button" key={k} className={`chip ${channel === k ? 'on' : ''}`} aria-pressed={channel === k} onClick={() => setChannel(k)}>{channel === k && <Check size={16} />}{l}</button>
              ))}
            </div>
          </div>
          <div className="field alerts-phone">
            <label htmlFor="al-phone">{t('al_phone')}</label>
            <div className="phone-input"><span>+91</span><input id="al-phone" className="input" inputMode="numeric" autoComplete="tel-national" placeholder="98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
            <small className="muted">{t('al_lang')}</small>
          </div>
          <div className="notice">
            <p>{t('al_notice')}</p>
            <label className="consent">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>{t('al_agree')}</span>
            </label>
          </div>
          {error && <div className="err">{error}</div>}
          <div><button className="btn sun" disabled={!agree || phone.replace(/\D/g, '').length < 10 || busy}>{t('al_on_btn')}</button></div>
        </form>
      )}
      {active && error && <div className="err" style={{ marginTop: 12 }}>{error}</div>}
      {note === 'off' && !active && <div className="ok" style={{ marginTop: 14 }}>{t('al_off_done')}</div>}
    </div>
  );
}

/** Delete the account. Asks for the password and a final confirmation. */
export function DeleteAccount() {
  const { signOut } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const remove = async (e) => {
    e.preventDefault();
    if (!window.confirm(t('del_confirm'))) return;
    setBusy(true); setError('');
    try {
      await api.deleteAccount(password);
      signOut();
      navigate('/', { replace: true });
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <form className="panel settings danger-zone" onSubmit={remove}>
      <span className="q">{t('del_title')}</span>
      <p className="muted">{t('del_sub')}</p>
      <div className="row" style={{ marginTop: 16, alignItems: 'flex-end' }}>
        <div className="field" style={{ flex: 1, minWidth: 220, maxWidth: 360 }}>
          <label htmlFor="del-pw">{t('del_pw')}</label>
          <input id="del-pw" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <button className="btn danger" disabled={!password || busy}>{t('del_btn')}</button>
      </div>
      {error && <div className="err" style={{ marginTop: 12 }}>{error}</div>}
    </form>
  );
}
