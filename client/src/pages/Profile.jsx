import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../App.jsx';
import { useLang } from '../lib/i18n.jsx';
import { Hills } from '../components/Art.jsx';
import { Search, Crosshair, Pin, Check } from '../components/Icons.jsx';
import { RainAlerts, DeleteAccount } from '../components/AccountSettings.jsx';

const EMPTY = {
  state: '', district: '', taluka: '', village: '', pincode: '',
  latitude: '', longitude: '', elevation: '', locationSource: 'manual',
  farmSize: 1, irrigation: 'rainfed', soilType: 'other', previousCrop: '',
};

const WATER = [
  ['rainfed', 'Rain only'], ['borewell', 'Borewell / well'], ['canal', 'Canal'],
  ['drip', 'Drip'], ['sprinkler', 'Sprinkler'],
];
const SOILS = [
  ['black', 'Black (regur)', '#2c2620', 'Deccan, cotton soil'],
  ['red', 'Red', '#a4472b', 'South & east'],
  ['alluvial', 'Alluvial', '#b59a6a', 'River plains'],
  ['laterite', 'Laterite', '#b5653a', 'Konkan, Kerala'],
  ['sandy', 'Sandy', '#e0c98e', 'Desert, coast'],
  ['clay', 'Clay', '#7a5a43', 'Sticky, holds water'],
  ['loamy', 'Loamy', '#6b4a2e', 'Soft, crumbly'],
  ['other', "Don't know", '#cfc8ad', ''],
];

export default function ProfilePage() {
  const { profile, setProfile } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => { if (profile) setForm({ ...EMPTY, ...profile }); }, [profile]);
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setSaved(false); };

  async function search(e) {
    e?.preventDefault();
    if (query.trim().length < 2) return;
    setBusy('search'); setError('');
    try {
      const { results } = await api.searchPlaces(query);
      setPlaces(results.filter((p) => !p.country || p.country === 'India').concat(results.filter((p) => p.country && p.country !== 'India')).slice(0, 6));
      if (!results.length) setError(`Nothing found for “${query}”. Try the nearest town or your district.`);
    } catch (err) { setError(err.message); } finally { setBusy(''); }
  }

  function choose(p) {
    setForm((f) => ({
      ...f, state: p.state, district: p.district, taluka: p.taluka, village: p.name,
      latitude: p.latitude, longitude: p.longitude, elevation: p.elevation ?? '', locationSource: 'geocoded',
    }));
    setPlaces([]); setQuery(''); setSaved(false);
  }

  function locate() {
    if (!navigator.geolocation) return setError('This phone/browser cannot share location. Please search instead.');
    setBusy('gps'); setError('');
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude, longitude } = pos.coords;
      const next = { latitude: +latitude.toFixed(6), longitude: +longitude.toFixed(6), locationSource: 'gps' };
      try {
        const { result } = await api.reverseGeocode(latitude, longitude);
        if (result) Object.assign(next, { state: result.state, district: result.district, taluka: result.taluka, village: result.locality, pincode: result.postcode });
      } catch { /* coordinates are enough */ }
      setForm((f) => ({ ...f, ...next })); setBusy(''); setSaved(false);
    }, () => { setBusy(''); setError('Could not get your location. Please search for your village instead.'); },
    { enableHighAccuracy: true, timeout: 12000 });
  }

  async function save() {
    setBusy('save'); setError('');
    try {
      const { profile: p } = await api.saveProfile({ ...form, latitude: +form.latitude, longitude: +form.longitude, farmSize: +form.farmSize || 1 });
      setProfile(p); setSaved(true);
      setTimeout(() => navigate('/recommend'), 600);
    } catch (err) { setError(err.message); } finally { setBusy(''); }
  }

  const has = form.latitude !== '' && form.longitude !== '';
  const place = [form.village, form.taluka, form.district, form.state].filter(Boolean).join(', ');

  return (
    <>
      <div className="page-head"><Hills /><div><h1>{t('nav_farm')}</h1><p>Set this once. Every recommendation uses your farm’s exact location, water and soil.</p></div></div>
      <div className="wrap lift stack">
        <div className="panel">
          <span className="q">1. {t('step_where')}</span>
          <div className="row">
            <button className="btn dark" onClick={locate} disabled={!!busy}><Crosshair /> {busy === 'gps' ? 'Locating…' : t('use_location')}</button>
            <span className="muted">or</span>
            <form onSubmit={search} className="row" style={{ flex: 1, minWidth: 260 }}>
              <input className="input" style={{ flex: 1 }} placeholder={t('search_village')} value={query} onChange={(e) => setQuery(e.target.value)} />
              <button className="btn sun" disabled={!!busy}><Search /> {busy === 'search' ? '…' : 'Search'}</button>
            </form>
          </div>
          {places.length > 0 && (
            <div className="place-list">
              {places.map((p, i) => (
                <button key={i} onClick={() => choose(p)}>
                  <b>{p.name}</b> <small>{[p.taluka, p.district, p.state, p.country !== 'India' ? p.country : ''].filter(Boolean).join(', ')}</small>
                </button>
              ))}
            </div>
          )}
          {has && (
            <div className="located">
              <Pin size={26} />
              <div><b>{place || 'Location set'}</b><small>{(+form.latitude).toFixed(4)}, {(+form.longitude).toFixed(4)}{form.elevation ? ` · ${Math.round(form.elevation)} m` : ''}</small></div>
            </div>
          )}
          <details>
            <summary>Edit village / pincode / coordinates</summary>
            <div className="grid3">
              {[['village', 'Village'], ['taluka', 'Taluka'], ['district', 'District'], ['state', 'State'], ['pincode', 'Pincode'], ['previousCrop', 'Last crop grown']].map(([k, l]) => (
                <div className="field" key={k}><label>{l}</label><input className="input" value={form[k] ?? ''} onChange={(e) => set(k, e.target.value)} /></div>
              ))}
              <div className="field"><label>Latitude</label><input className="input" value={form.latitude} onChange={(e) => { set('latitude', e.target.value); set('locationSource', 'manual'); }} /></div>
              <div className="field"><label>Longitude</label><input className="input" value={form.longitude} onChange={(e) => { set('longitude', e.target.value); set('locationSource', 'manual'); }} /></div>
            </div>
          </details>
        </div>

        <div className="panel stack">
          <div>
            <span className="q">2. {t('water')}</span>
            <div className="chips">
              {WATER.map(([k, l]) => <button key={k} className={`chip ${form.irrigation === k ? 'on' : ''}`} onClick={() => set('irrigation', k)}>{form.irrigation === k && <Check size={16} />}{l}</button>)}
            </div>
          </div>
          <div>
            <span className="q">3. {t('soil_type')}</span>
            <div className="chips">
              {SOILS.map(([k, l, c, hint]) => (
                <button key={k} className={`chip ${form.soilType === k ? 'on' : ''}`} onClick={() => set('soilType', k)}>
                  <span className="sw" style={{ background: c }} />{l}{hint && <small>{hint}</small>}
                </button>
              ))}
            </div>
          </div>
          <div style={{ maxWidth: 260 }}>
            <span className="q">4. {t('farm_size')}</span>
            <input className="input" type="number" min="0.1" step="0.1" value={form.farmSize} onChange={(e) => set('farmSize', e.target.value)} />
          </div>
          {error && <div className="err">{error}</div>}
          {saved && <div className="ok">{t('saved')} ✓</div>}
          <div><button className="btn sun big" disabled={!has || !!busy} onClick={save}>{busy === 'save' ? 'Saving…' : t('save_farm')}</button>
            {!has && <span className="muted small" style={{ marginLeft: 12 }}>Set your location first</span>}</div>
        </div>
        <RainAlerts />
        <DeleteAccount />
      </div>
    </>
  );
}
