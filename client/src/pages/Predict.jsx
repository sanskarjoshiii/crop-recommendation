import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../App.jsx';
import { useLang } from '../lib/i18n.jsx';
import { Hills } from '../components/Art.jsx';
import { Arrow, Pin } from '../components/Icons.jsx';
import Result from '../components/Result.jsx';

const SEASONS = [['all', 'any_season'], ['kharif', 'Kharif · Jun–Oct'], ['rabi', 'Rabi · Nov–Mar'], ['zaid', 'Zaid · Feb–May'], ['orchard', 'Orchard / fruit']];
const RAIN_PRESETS = [[100, 'rain_normal'], [85, 'rain_below'], [70, 'rain_deficit']];
const NUTRIENTS =[['N', 'Nitrogen (N)', 'e.g. 250'], ['P', 'Phosphorus (P)', 'e.g. 15'], ['K', 'Potassium (K)', 'e.g. 200']];

export default function Predict() {
  const { profile, user } = useAuth();
  const isAdvisor = user?.role === 'advisor' || user?.role === 'admin';
  const { t } = useLang();
  const [hasCard, setHasCard] = useState(false);
  const [soil, setSoil] = useState({ N: {}, P: {}, K: {}, ph: '' });
  const [season, setSeason] = useState('all');
  const [rainfallOutlook, setRainfallOutlook] = useState(100);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const setN = (n, v) => setSoil((s) => ({ ...s, [n]: v }));

  async function run() {
    setBusy(true); setError('');
    try {
      const body = hasCard
        ? { soil: { ...Object.fromEntries(['N', 'P', 'K'].map((n) => [n, soil[n].value ? { value: +soil[n].value } : soil[n].level ? { level: soil[n].level } : null])), ph: soil.ph }, season }
        : { soil: {}, season };
      // Farmers always get the forecast; only an advisor's deliberate what-if overrides it.
      if (isAdvisor && rainfallOutlook !== 100) body.rainfallOutlook = rainfallOutlook;
      setResult(await api.predict(body));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  const place = [profile.village || profile.taluka, profile.district].filter(Boolean).join(', ');

  return (
    <>
      <div className="page-head">
        <Hills />
        <div>
          <h1>{result ? `Your crop plan` : t('nav_recommend')}</h1>
          <p><Pin size={15} /> {place || 'Your farm'} · {profile.irrigation === 'rainfed' ? 'Rainfed' : `Irrigated (${profile.irrigation})`} · {profile.soilType === 'other' ? 'Soil type not set' : `${profile.soilType} soil`} · <Link to="/farm" style={{ color: 'var(--green)' }}>change</Link></p>
        </div>
      </div>

      <div className="wrap lift">
        {result ? <Result data={result} onReset={() => setResult(null)} /> : (
          <div className="panel stack">
            <div>
              <span className="q">1. {t('season_q')}</span>
              <div className="chips">
                {SEASONS.map(([k, l]) => <button key={k} className={`chip ${season === k ? 'on' : ''}`} onClick={() => setSeason(k)}>{l.includes(' ') || l.includes('/') ? l : t(l)}</button>)}
              </div>
            </div>

            <div>
              <span className="q">2. {t('soil_test_q')}</span>
              <div className="chips">
                <button className={`chip ${!hasCard ? 'on' : ''}`} onClick={() => setHasCard(false)}>{t('no')}</button>
                <button className={`chip ${hasCard ? 'on' : ''}`} onClick={() => setHasCard(true)}>{t('yes')}</button>
              </div>
              {!hasCard && <p className="muted small" style={{ marginTop: 10 }}>No problem — we’ll use your soil type and location. A soil test makes the fertiliser plan more exact.</p>}
              {hasCard && (
                <>
                  <p className="muted small" style={{ marginTop: 10 }}>Tap the rating printed on your card — or type the number (kg/ha) if you have it.</p>
                  <div className="grid3">
                    {NUTRIENTS.map(([n, label, ph]) => (
                      <div className="nutrient" key={n}>
                        <h4>{label}</h4>
                        <div className="chips">
                          {['low', 'medium', 'high'].map((lv) => (
                            <button key={lv} className={`chip ${soil[n].level === lv && !soil[n].value ? 'on' : ''}`} onClick={() => setN(n, { level: lv })}>{t(lv)}</button>
                          ))}
                        </div>
                        <input className="input" style={{ marginTop: 10 }} placeholder={ph} inputMode="decimal" value={soil[n].value ?? ''} onChange={(e) => setN(n, { value: e.target.value })} />
                      </div>
                    ))}
                  </div>
                  <div className="field" style={{ maxWidth: 260, marginTop: 14 }}>
                    <label>Soil pH (optional)</label>
                    <input className="input" inputMode="decimal" placeholder="e.g. 7.2" value={soil.ph} onChange={(e) => setN('ph', e.target.value)} />
                  </div>
                </>
              )}
            </div>

            {isAdvisor && (
              <div className="advisor-box">
                <span className="q" style={{ fontSize: 16, marginBottom: 6 }}>{t('adv_mode')}</span>
                <p className="muted small" style={{ marginBottom: 12 }}>{t('adv_mode_help')}</p>
                <div className="chips">
                  {RAIN_PRESETS.map(([v, k]) => (
                    <button key={v} className={`chip ${rainfallOutlook === v ? 'on' : ''}`} onClick={() => setRainfallOutlook(v)}>{t(k)} <small>{v}%</small></button>
                  ))}
                </div>
                <div style={{ marginTop: 14, maxWidth: 420 }}>
                  <input className="range" type="range" min="50" max="120" step="5" value={rainfallOutlook}
                    aria-label={t('adv_mode')} onChange={(e) => setRainfallOutlook(+e.target.value)} />
                  <b>{t('rain_pct').replace('{pct}', rainfallOutlook)}</b>
                </div>
              </div>
            )}

            {error && <div className="err">{error}</div>}
            <div>
              <button className="btn sun big" onClick={run} disabled={busy}>{busy ? t('finding') : t('find')} {!busy && <Arrow />}</button>
            </div>
            {busy && <div className="loader"><i /> {t('finding')}</div>}
          </div>
        )}
      </div>
    </>
  );
}
