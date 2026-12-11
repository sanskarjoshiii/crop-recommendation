import { useState } from 'react';
import { api } from '../lib/api.js';
import { useLang } from '../lib/i18n.jsx';
import { Ring } from './Art.jsx';
import { Check, Warn, Drop, Sun, Cloud, Mountain, Print, Calendar, Bag } from './Icons.jsx';

export const rs = (n) => (n == null ? '—' : `₹${Math.round(n).toLocaleString('en-IN')}`);
const MONTHS = 'JFMAMJJASOND'.split('');
const RATING = { excellent: 'Excellent fit', good: 'Good fit', possible: 'Possible with care', poor: 'Not recommended' };

export default function Result({ data, onReset }) {
  const { t } = useLang();
  const [sel, setSel] = useState(0);
  const [extra, setExtra] = useState(null);
  const crop = extra ?? data.recommendations[sel];
  const outlook = data.rainfallOutlook ?? 100; // older saved plans have no outlook: normal year

  async function explain(key) {
    try {
      setExtra(await api.explainCrop(data.id, key));
      document.getElementById('detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch { /* ignore */ }
  }

  return (
    <div className="stack">
      <Climate c={data.climate} location={data.location} irrigation={data.irrigation} />
      {outlook < 90 && <div className="warn-box"><Drop /> {t('deficit_warn').replace('{pct}', outlook)}</div>}
      {data.warnings?.map((w, i) => <div className="warn-box" key={i}><Warn /> {w}</div>)}
      {outlook !== 100 && data.comparison?.crops?.length > 0 && <OutlookComparison c={data.comparison} />}

      <div>
        <div className="section-title">
          <h3>{t('best_crop')}</h3>
          <div className="row no-print">
            <button className="btn ghost" onClick={() => window.print()}><Print /> {t('print')}</button>
            {onReset && <button className="btn dark" onClick={onReset}>{t('new_search')}</button>}
          </div>
        </div>
        <div className="tabs" id="detail">
          {data.recommendations.map((r, i) => (
            <button key={r.crop} className={`tab ${!extra && sel === i ? 'on' : ''}`} onClick={() => { setExtra(null); setSel(i); }}>
              <span><small>#{i + 1} · {r.season}</small><b>{r.label}</b></span>
              <span className="pct">{Math.round(r.match)}%</span>
            </button>
          ))}
        </div>
        <CropDetail crop={crop} isExtra={!!extra} />
      </div>

      {data.others?.length > 0 && (
        <div>
          <div className="section-title"><h3>{t('other_options')}</h3><span className="muted small">Tap any crop to see why it ranks lower</span></div>
          <div className="alts">
            {data.others.map((o) => (
              <button key={o.crop} className="alt" onClick={() => explain(o.crop)}>
                <span><b>{o.label}</b><br /><span className="muted small">{o.season}</span></span>
                <span><div className="meter"><i style={{ width: `${o.match}%` }} /></div><span className="small muted">{o.concern}</span></span>
                <span>{o.profit ? `${rs(o.profit.profitPerAcre)} / acre` : '—'}</span>
                <span className="pct">{Math.round(o.match)}%</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <Planner id={data.id} />
    </div>
  );
}

/** Normal year vs the chosen rainfall outlook — who moves up or down. */
function OutlookComparison({ c }) {
  const { t } = useLang();
  const cell = (s) => <><b>#{s.rank}</b> <span className="muted small">· {Math.round(s.match)}%</span></>;
  return (
    // minWidth 0: as a grid item the panel would otherwise grow to the table's natural width
    // and push the whole result page past a phone screen instead of scrolling the table.
    <div className="panel" style={{ minWidth: 0 }}>
      <div className="section-title"><h3>{t('cmp_title')}</h3><span className="muted small">{t('rain_pct').replace('{pct}', c.rainfallOutlook)}</span></div>
      <div style={{ overflowX: 'auto' }}>
        <table className="plain">
          <thead><tr><th>{t('cmp_crop')}</th><th>{t('cmp_normal')}</th><th>{t('cmp_season')}</th><th>{t('cmp_change')}</th></tr></thead>
          <tbody>
            {c.crops.map((r) => (
              <tr key={r.crop}>
                <td><b>{r.label}</b></td>
                <td style={{ whiteSpace: 'nowrap' }}>{cell(r.normal)}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{cell(r.outlook)}</td>
                <td style={{ whiteSpace: 'nowrap', fontWeight: 600, color: r.rankChange > 0 ? 'var(--green-600)' : r.rankChange < 0 ? 'var(--red)' : 'var(--muted)' }}>
                  {r.rankChange > 0 ? `▲ ${r.rankChange} ${t('cmp_up')}` : r.rankChange < 0 ? `▼ ${-r.rankChange} ${t('cmp_down')}` : `– ${t('cmp_same')}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted" style={{ marginTop: 10 }}>{t('cmp_note')}</p>
    </div>
  );
}

function Climate({ c, location, irrigation }) {
  if (!c) return null;
  const max = Math.max(...(c.months ?? []).map((m) => m.rain), 1);
  return (
    <div className="climate-strip">
      <div><div className="k"><Drop size={14} /> Rain / year</div><div className="v">{Math.round(c.rainfall)} mm</div></div>
      <div><div className="k"><Sun size={14} /> Avg temp</div><div className="v">{c.temperature} °C</div></div>
      <div><div className="k"><Cloud size={14} /> Humidity</div><div className="v">{c.humidity}%</div></div>
      <div><div className="k"><Mountain size={14} /> {location?.label?.split(',')[0] || 'Farm'}</div><div className="v">{c.elevation != null ? `${Math.round(c.elevation)} m` : '—'} · {irrigation === 'rainfed' ? 'Rainfed' : 'Irrigated'}</div></div>
      {c.months && (
        <div className="rainbars" title="Average monthly rainfall, last 3 years">
          {c.months.map((m, i) => <div key={i} style={{ height: `${(m.rain / max) * 100}%` }}><span>{MONTHS[i]}</span></div>)}
        </div>
      )}
    </div>
  );
}

function CropDetail({ crop, isExtra }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const p = crop.profit;
  const advice = crop.soilAdvice;
  return (
    <>
      <div className="crop-hero">
        <div className="main">
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'start' }}>
            <div>
              <span className={`badge ${crop.rating}`}>{RATING[crop.rating]}</span>
              {isExtra && <span className="badge poor" style={{ marginLeft: 8 }}>Not in top 3</span>}
              <h2 style={{ marginTop: 14 }}>{crop.label}</h2>
              <p className="sub"><Calendar size={15} /> {crop.sowing} · grows {crop.period} · {crop.meta?.durationDays} days</p>
            </div>
            <Ring value={crop.match} size={110} />
          </div>
          {crop.needsIrrigation && <div className="warn-box" style={{ marginTop: 20, color: 'var(--ink)' }}><Drop /> Needs irrigation here — rain alone is not enough.</div>}
          <div className="reasons">
            <div className="good"><h4>{t('why')}</h4><ul>{(crop.strengths.length ? crop.strengths : ['No strong advantages here.']).map((s, i) => <li key={i}><Check size={18} />{s}</li>)}</ul></div>
            <div className="bad"><h4>{t('watch')}</h4><ul>{(crop.concerns.length ? crop.concerns : ['Nothing major — conditions suit this crop.']).map((s, i) => <li key={i}><Warn size={18} />{s}</li>)}</ul></div>
          </div>
        </div>
        <div className="money">
          <span className="eyebrow" style={{ margin: 0 }}>{t('profit')}</span>
          {p ? (
            <>
              <div className={`big ${p.profitPerAcre < 0 ? 'neg' : ''}`}>{rs(p.profitPerAcre)}</div>
              <span className="muted">{t('per_acre')} · {rs(p.farmProfit)} {t('your_farm')}</span>
              {p.waitYears > 0 && <span className="small" style={{ color: 'var(--amber)' }}>Orchard: first harvest after about {p.waitYears} years.</span>}
              <dl>
                <div><dt>{t('yield')}</dt><dd>{p.yieldPerAcre} q / acre</dd></div>
                <div><dt>{t('price')}</dt><dd>{rs(p.pricePerQuintal)} / q</dd></div>
                <div><dt>{t('cost')}</dt><dd>{rs(p.costPerAcre)}</dd></div>
                <div><dt>Return</dt><dd>{p.roi}%</dd></div>
              </dl>
              <span className="small muted">{p.priceBasis}. Yield adjusted for this farm’s match.</span>
            </>
          ) : <span className="muted">No price data for this crop.</span>}
        </div>
      </div>

      <div className="split" style={{ marginTop: 18 }}>
        <div className="panel">
          <div className="section-title"><h3>{t('fert_plan')}</h3><Bag /></div>
          <p className="muted" style={{ marginBottom: 12 }}>{advice.summary}</p>
          <table className="plain">
            <thead><tr><th>{t('product')}</th><th>{t('kg_acre')}</th><th>{t('bags')}</th><th>{t('when')}</th></tr></thead>
            <tbody>
              {advice.fertilisers.map((f) => (
                <tr key={f.name}><td><b>{f.name}</b><br /><span className="small muted">{f.purpose}</span></td><td><b>{f.kgPerAcre}</b></td><td>{f.bags}</td><td className="small">{f.when}</td></tr>
              ))}
            </tbody>
          </table>
          {advice.actions.filter((a) => a.action).map((a, i) => <div key={i} className="warn-box" style={{ marginTop: 14 }}><Warn /> <span><b>{a.message}</b> {a.action}</span></div>)}
          <p className="small" style={{ marginTop: 14 }}>{advice.organic}</p>
          <p className="small muted" style={{ marginTop: 8 }}>{advice.disclaimer}</p>
        </div>

        <div className="panel">
          <div className="section-title">
            <h3>{t('full_expl')}</h3>
            <button className="switch no-print" onClick={() => setOpen(!open)}>{open ? 'Hide notes' : 'Show notes'}</button>
          </div>
          {crop.factors.map((f) => (
            <div className="factor" key={f.key}>
              <span><b>{f.label}</b><br /><span className="small muted">{f.value} · needs {f.needs}</span></span>
              <div className="bar"><i className={`${f.status}-bg`} style={{ width: `${Math.max(4, f.score * 100)}%` }} /></div>
              <span className="small">{Math.round(f.score * 100)}%</span>
              {open && <span className="note">{f.note}</span>}
            </div>
          ))}
          <p className="small muted" style={{ marginTop: 14 }}>
            Match = weighted product of the factor scores. Each factor’s share is exact — they multiply back to {Math.round(crop.match)}%.
          </p>
        </div>
      </div>
    </>
  );
}

function Planner({ id }) {
  const { t } = useLang();
  const [budget, setBudget] = useState(30000);
  const [months, setMonths] = useState(null);
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try { setRes(await api.customize(id, { budgetPerAcre: budget, maxDurationDays: months ? months * 30 : null })); } finally { setBusy(false); }
  }

  return (
    <div className="panel no-print">
      <div className="section-title"><h3>{t('plan_budget')}</h3><span className="muted small">Ranks all 22 crops by fit, profit, cost and time</span></div>
      <div className="split">
        <div>
          <span className="q" style={{ fontSize: 16 }}>{t('budget')}: <b>{rs(budget)}</b></span>
          <input className="range" type="range" min="8000" max="150000" step="1000" value={budget} onChange={(e) => setBudget(+e.target.value)} />
        </div>
        <div>
          <span className="q" style={{ fontSize: 16 }}>{t('months')}</span>
          <div className="chips">
            {[[3, '3 months'], [4, '4 months'], [6, '6 months'], [12, '1 year'], [null, 'Any']].map(([v, l]) => (
              <button key={l} className={`chip ${months === v ? 'on' : ''}`} onClick={() => setMonths(v)}>{l}</button>
            ))}
          </div>
        </div>
      </div>
      <button className="btn sun" style={{ marginTop: 18 }} onClick={run} disabled={busy}>{busy ? '…' : t('show_plan')}</button>

      {res && (
        <div style={{ marginTop: 22 }}>
          {res.feasible.length === 0 && <div className="warn-box"><Warn /> No crop fits this budget and time. Try a higher budget or longer time.</div>}
          {res.feasible.length > 0 && (
            <table className="plain">
              <thead><tr><th>Crop</th><th>Fit</th><th>Profit / acre</th><th>Cost / acre</th><th>Days</th></tr></thead>
              <tbody>
                {res.feasible.slice(0, 8).map((c, i) => (
                  <tr key={c.crop}>
                    <td><b>{i + 1}. {c.label}</b><br /><span className="small muted">{c.season}</span></td>
                    <td>{Math.round(c.match)}%</td>
                    <td>{rs(c.profit?.profitPerAcre)}</td>
                    <td>{rs(c.costPerAcre)}</td>
                    <td>{c.durationDays}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {res.infeasible.length > 0 && (
            <details style={{ marginTop: 14 }}>
              <summary>Why some good crops are left out ({res.infeasible.length})</summary>
              {res.infeasible.map((c) => <p key={c.crop} className="small" style={{ marginTop: 8 }}><b>{c.label}:</b> {c.reasons.join(' ')}</p>)}
            </details>
          )}
        </div>
      )}
    </div>
  );
}
