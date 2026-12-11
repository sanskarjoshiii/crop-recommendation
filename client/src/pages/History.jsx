import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useLang } from '../lib/i18n.jsx';
import { Hills } from '../components/Art.jsx';
import { Trash, Arrow } from '../components/Icons.jsx';

export default function History() {
  const { t } = useLang();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = () => api.history().then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function remove(id) {
    await api.remove(id);
    load();
  }

  const a = data?.analytics;
  const maxN = Math.max(1, ...(a?.topCrops ?? []).map((c) => c.n));

  return (
    <>
      <div className="page-head"><Hills /><div><h1>{t('nav_history')}</h1><p>Every plan you have made, and how your advice has changed over time.</p></div></div>
      <div className="wrap lift stack">
        {error && <div className="panel"><div className="err">{error}</div></div>}
        {!data && !error && <div className="panel loader"><i /></div>}
        {data && data.history.length === 0 && (
          <div className="panel"><p>No plans yet.</p><Link to="/recommend" className="btn sun" style={{ marginTop: 14 }}>{t('find')} <Arrow /></Link></div>
        )}
        {a && a.total > 0 && (
          <div className="split">
            <div className="panel">
              <div className="section-title"><h3>Most recommended</h3><span className="muted small">{a.total} plans</span></div>
              <div className="hbars">
                {a.topCrops.slice(0, 6).map((c) => (
                  <div key={c.crop}><span>{c.label}</span><div className="meter"><i style={{ width: `${(c.n / maxN) * 100}%` }} /></div><b>{c.n}</b></div>
                ))}
              </div>
            </div>
            <div className="panel">
              <div className="section-title"><h3>Soil over time</h3><span className="muted small">N · P · K</span></div>
              <Trend points={a.soilTrend} />
            </div>
          </div>
        )}
        {data?.history.length > 0 && (
          <div className="panel">
            {data.history.map((h) => (
              <div className="hist" key={h.id}>
                <div>
                  <b>{new Date(h.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</b>
                  <div className="small muted">{h.location?.label?.split(',').slice(0, 2).join(',') || '—'} · {h.season === 'all' ? 'Any season' : h.season}
                    {h.rainfallOutlook != null && h.rainfallOutlook !== 100
                      ? <> · <span style={{ color: h.rainfallOutlook < 90 ? 'var(--amber)' : undefined }}>{t('adv_mode')}: {t('rain_pct').replace('{pct}', h.rainfallOutlook)}</span></>
                      : h.outlook?.status === 'applied' && <> · <span style={{ color: h.outlook.lean === 'dry' ? 'var(--amber)' : '#0369a1' }}>{t(h.outlook.lean === 'dry' ? 'hist_less' : 'hist_more')} ({h.outlook.pct}%)</span></>}
                    {h.reported && <> · <span className="hist-fb">{t('hist_fb')}</span></>}
                  </div>
                </div>
                <div className="crops">
                  {h.top.map((c, i) => <span key={c.crop} className={`pill ${i === 0 ? 'first' : ''}`}>{c.label} {Math.round(c.match)}%</span>)}
                </div>
                <div className="row">
                  <Link to={`/result/${h.id}`} className="btn ghost" style={{ padding: '9px 16px' }}>Open</Link>
                  <button className="icon-btn" title="Delete" onClick={() => remove(h.id)}><Trash size={16} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function Trend({ points }) {
  if (!points?.length) return null;
  const W = 400, H = 120, keys = [['N', '#16a34a'], ['P', '#eab308'], ['K', '#0f2a1a']];
  const max = Math.max(1, ...points.flatMap((p) => [p.N, p.P, p.K].filter(Number.isFinite)));
  const x = (i) => (points.length === 1 ? W / 2 : (i / (points.length - 1)) * (W - 20) + 10);
  const y = (v) => H - 10 - (v / max) * (H - 20);
  return (
    <>
      <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        {keys.map(([k, c]) => (
          <g key={k}>
            <polyline fill="none" stroke={c} strokeWidth="2.5" points={points.map((p, i) => `${x(i)},${y(p[k] ?? 0)}`).join(' ')} />
            {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p[k] ?? 0)} r="3.5" fill={c} />)}
          </g>
        ))}
      </svg>
      <div className="row small">{keys.map(([k, c]) => <span key={k}><span className="chip-dot" style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 9, background: c, marginRight: 6 }} />{k}</span>)}</div>
    </>
  );
}
