import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../App.jsx';
import { Hills } from '../components/Art.jsx';

/*
 * Staff console. English only: it is used by KVK / agri-department staff entering IMD
 * bulletins, not by farmers. Two jobs: publish official rain outlooks, and give advisor
 * access to colleagues.
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const PRESETS = [
  ['Monsoon (Jun–Sep)', [6, 7, 8, 9]],
  ['Post-monsoon (Oct–Dec)', [10, 11, 12]],
  ['Winter (Jan–Feb)', [1, 2]],
  ['Pre-monsoon (Mar–May)', [3, 4, 5]],
];

const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
const show = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const monthSpan = (ms) => (ms.length > 1 ? `${MONTHS[ms[0] - 1]}–${MONTHS[ms.at(-1) - 1]}` : MONTHS[ms[0] - 1]);

const blank = () => ({
  region: 'India', title: '', months: [], expectedPct: 100, chanceLess: 33, chanceMore: 33,
  source: 'IMD Long Range Forecast', sourceUrl: '', issuedOn: day(new Date()), nextUpdate: '', validUntil: '', active: true,
});

export default function Admin() {
  const { user } = useAuth();
  if (user?.role !== 'admin') {
    return (
      <div className="wrap" style={{ paddingTop: 48 }}>
        <div className="panel"><span className="q">Staff only</span><p className="muted">This page is for administrators.</p></div>
      </div>
    );
  }
  return (
    <>
      <div className="page-head"><Hills /><div>
        <h1>Admin</h1>
        <p>Publish official rain outlooks for farmers and manage staff access.</p>
      </div></div>
      <div className="wrap lift stack">
        <Outlooks />
        <DistrictPlans />
        <HarvestReports />
        <Staff me={user} />
      </div>
    </>
  );
}

function status(o) {
  if (!o.active) return ['Withdrawn', 'neutral'];
  if (!o.inForce) return ['Expired', 'possible'];
  return ['In force', 'good'];
}

function Outlooks() {
  const [list, setList] = useState(null);
  const [regions, setRegions] = useState(['India']);
  const [editing, setEditing] = useState(null); // null | 'new' | outlook id
  const [form, setForm] = useState(blank);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api.admin.outlooks().then((d) => setList(d.outlooks)).catch((e) => setError(e.message));
  useEffect(() => { load(); api.admin.meta().then((d) => setRegions(d.regions)).catch(() => {}); }, []);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const toggleMonth = (m) => set('months', form.months.includes(m) ? form.months.filter((x) => x !== m) : [...form.months, m]);

  const open = (o) => {
    setError(''); setNote('');
    if (!o) { setForm(blank()); setEditing('new'); return; }
    setForm({ ...o, issuedOn: day(o.issuedOn), nextUpdate: day(o.nextUpdate), validUntil: day(o.validUntil), sourceUrl: o.sourceUrl ?? '' });
    setEditing(o._id);
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    // Keep months in season order (Oct–Dec, Dec–Feb) rather than click order.
    const sorted = [...form.months].sort((a, b) => a - b);
    const wraps = sorted.length > 1 && sorted.includes(12) && sorted.includes(1) && sorted.length < 12;
    const months = wraps ? [...sorted.filter((m) => m >= 7), ...sorted.filter((m) => m < 7)] : sorted;
    const body = { ...form, months };
    try {
      if (editing === 'new') await api.admin.createOutlook(body);
      else await api.admin.updateOutlook(editing, body);
      setNote(editing === 'new' ? 'Outlook published.' : 'Outlook updated.');
      setEditing(null);
      load();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const toggle = async (o) => {
    setError(''); setNote('');
    try {
      await api.admin.updateOutlook(o._id, { ...o, active: !o.active });
      setNote(o.active ? 'Outlook withdrawn. Farmers no longer see it.' : 'Outlook restored.');
      load();
    } catch (err) { setError(err.message); }
  };

  const sendAlert = async (o) => {
    if (!window.confirm(`Send “${o.title}” as a rain alert to farmers in ${o.region === 'India' ? 'all states' : o.region} who turned alerts on? Each farmer gets it once.`)) return;
    setError(''); setNote('');
    try {
      const r = await api.admin.sendOutlookAlert(o._id);
      const done = r.sent + r.logged;
      setNote(r.provider === 'log'
        ? `${done} alert${done === 1 ? '' : 's'} prepared (${r.skipped} already had it). No messages left the server: set ALERT_PROVIDER on the server to send them.`
        : `${r.sent} alert${r.sent === 1 ? '' : 's'} sent, ${r.skipped} already had it${r.failed ? `, ${r.failed} failed` : ''}.`);
    } catch (err) { setError(err.message); }
  };

  const remove = async (o) => {
    if (!window.confirm(`Delete “${o.title}”? This cannot be undone. Withdrawing keeps it on record instead.`)) return;
    setError(''); setNote('');
    try { await api.admin.deleteOutlook(o._id); setNote('Outlook deleted.'); load(); } catch (err) { setError(err.message); }
  };

  const normal = Math.max(0, 100 - Number(form.chanceLess || 0) - Number(form.chanceMore || 0));

  return (
    <div className="panel">
      <div className="admin-head">
        <div>
          <span className="q">Official rain outlooks</span>
          <p className="muted small">An outlook in force replaces the model forecast for farms in its region, for the months it covers. A state outlook takes precedence over an all-India one.</p>
        </div>
        {!editing && <button className="btn dark sm" onClick={() => open(null)}>New outlook</button>}
      </div>

      {note && <div className="ok" style={{ marginTop: 16 }}>{note}</div>}
      {error && !editing && <div className="err" style={{ marginTop: 16 }}>{error}</div>}

      {editing && (
        <form className="admin-form" onSubmit={save}>
          <div className="admin-grid">
            <div className="field">
              <label htmlFor="ol-region">Region</label>
              <select id="ol-region" className="input" value={form.region} onChange={(e) => set('region', e.target.value)}>
                {regions.map((r) => <option key={r} value={r}>{r === 'India' ? 'All India' : r}</option>)}
              </select>
            </div>
            <div className="field span2">
              <label htmlFor="ol-title">Title</label>
              <input id="ol-title" className="input" placeholder="e.g. Southwest monsoon 2027, second stage" value={form.title} onChange={(e) => set('title', e.target.value)} />
            </div>
          </div>

          <div className="field">
            <label>Months covered</label>
            <div className="chips">
              {MONTHS.map((m, i) => (
                <button type="button" key={m} className={`chip month ${form.months.includes(i + 1) ? 'on' : ''}`} aria-pressed={form.months.includes(i + 1)} onClick={() => toggleMonth(i + 1)}>{m}</button>
              ))}
            </div>
            <div className="admin-presets">
              {PRESETS.map(([l, ms]) => <button type="button" key={l} className="linkish" onClick={() => set('months', ms)}>{l}</button>)}
            </div>
          </div>

          <div className="admin-grid">
            <div className="field">
              <label htmlFor="ol-exp">Expected rain, % of normal (LPA)</label>
              <input id="ol-exp" className="input" type="number" min="50" max="150" value={form.expectedPct} onChange={(e) => set('expectedPct', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="ol-less">Chance of less rain, %</label>
              <input id="ol-less" className="input" type="number" min="0" max="100" value={form.chanceLess} onChange={(e) => set('chanceLess', e.target.value)} />
              <small className="muted">Below normal + deficient</small>
            </div>
            <div className="field">
              <label htmlFor="ol-more">Chance of more rain, %</label>
              <input id="ol-more" className="input" type="number" min="0" max="100" value={form.chanceMore} onChange={(e) => set('chanceMore', e.target.value)} />
              <small className="muted">Above normal + excess · leaves {normal}% for normal</small>
            </div>
          </div>

          <div className="admin-grid">
            <div className="field">
              <label htmlFor="ol-src">Source</label>
              <input id="ol-src" className="input" value={form.source} onChange={(e) => set('source', e.target.value)} />
            </div>
            <div className="field span2">
              <label htmlFor="ol-url">Link to the bulletin (optional)</label>
              <input id="ol-url" className="input" type="url" placeholder="https://mausam.imd.gov.in/…" value={form.sourceUrl} onChange={(e) => set('sourceUrl', e.target.value)} />
            </div>
          </div>

          <div className="admin-grid">
            <div className="field">
              <label htmlFor="ol-issued">Issued on</label>
              <input id="ol-issued" className="input" type="date" value={form.issuedOn} onChange={(e) => set('issuedOn', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="ol-next">Next update (optional)</label>
              <input id="ol-next" className="input" type="date" value={form.nextUpdate} onChange={(e) => set('nextUpdate', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="ol-until">Applies until</label>
              <input id="ol-until" className="input" type="date" value={form.validUntil} onChange={(e) => set('validUntil', e.target.value)} />
              <small className="muted">Usually the last day of the season</small>
            </div>
          </div>

          {error && <div className="err">{error}</div>}
          <div className="row">
            <button className="btn sun" disabled={busy}>{busy ? 'Saving…' : editing === 'new' ? 'Publish outlook' : 'Save changes'}</button>
            <button type="button" className="btn ghost" onClick={() => { setEditing(null); setError(''); }}>Cancel</button>
          </div>
        </form>
      )}

      {!list && !error && <div className="loader"><i /></div>}
      {list && !list.length && !editing && <p className="muted admin-empty">No outlooks yet. Farmers see the model forecast until one is published.</p>}
      {list?.length > 0 && (
        <div className="table-scroll">
          <table className="plain admin-table">
            <thead><tr><th>Outlook</th><th>Months</th><th>Expected</th><th>Less / more</th><th>Applies until</th><th>Status</th><th /></tr></thead>
            <tbody>
              {list.map((o) => {
                const [label, tone] = status(o);
                return (
                  <tr key={o._id} className={editing === o._id ? 'is-editing' : ''}>
                    <td><b>{o.title}</b><div className="small muted">{o.region === 'India' ? 'All India' : o.region} · issued {show(o.issuedOn)}</div></td>
                    <td>{monthSpan(o.months)}</td>
                    <td>{o.expectedPct}%</td>
                    <td>{o.chanceLess}% / {o.chanceMore}%</td>
                    <td>{show(o.validUntil)}</td>
                    <td><span className={`badge ${tone}`}>{label}</span></td>
                    <td className="admin-actions"><div>
                      <button className="linkish" onClick={() => open(o)}>Edit</button>
                      {o.inForce && <button className="linkish" onClick={() => sendAlert(o)}>Send alert</button>}
                      <button className="linkish" onClick={() => toggle(o)}>{o.active ? 'Withdraw' : 'Restore'}</button>
                      <button className="linkish danger" onClick={() => remove(o)}>Delete</button>
                    </div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const WHEN = { dry: 'Less or late rain', wet: 'Too much rain', any: 'Always' };
const SEASON = { all: 'Any season', kharif: 'Kharif', rabi: 'Rabi', zaid: 'Zaid' };
const blankPlan = () => ({ state: 'Maharashtra', district: '', season: 'kharif', trigger: 'dry', advice: { en: '', hi: '', mr: '' }, source: 'District Agriculture Contingency Plan (ICAR-CRIDA)', sourceUrl: '', active: true });

function DistrictPlans() {
  const [list, setList] = useState(null);
  const [states, setStates] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blankPlan);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api.admin.plans().then((d) => setList(d.plans)).catch((e) => setError(e.message));
  useEffect(() => { load(); api.admin.meta().then((d) => setStates(d.states)).catch(() => {}); }, []);
  useEffect(() => { if (editing) api.admin.districts(form.state).then((d) => setDistricts(d.districts)).catch(() => setDistricts([])); }, [editing, form.state]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setAdvice = (l, v) => setForm((f) => ({ ...f, advice: { ...f.advice, [l]: v } }));
  const open = (pl) => {
    setError(''); setNote('');
    if (!pl) { setForm(blankPlan()); setEditing('new'); return; }
    setForm({ ...pl, advice: { en: '', hi: '', mr: '', ...pl.advice }, sourceUrl: pl.sourceUrl ?? '' });
    setEditing(pl._id);
  };
  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      if (editing === 'new') await api.admin.createPlan(form); else await api.admin.updatePlan(editing, form);
      setNote(editing === 'new' ? 'Plan added. Farms in this district will see it.' : 'Plan updated.');
      setEditing(null); load();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const toggle = async (pl) => {
    setError(''); setNote('');
    try { await api.admin.updatePlan(pl._id, { ...pl, active: !pl.active }); setNote(pl.active ? 'Plan withdrawn.' : 'Plan restored.'); load(); } catch (err) { setError(err.message); }
  };
  const remove = async (pl) => {
    if (!window.confirm(`Delete this advice for ${pl.district}? This cannot be undone.`)) return;
    try { await api.admin.deletePlan(pl._id); setNote('Plan deleted.'); load(); } catch (err) { setError(err.message); }
  };
  const known = districts.some((d) => d.toLowerCase() === form.district.trim().toLowerCase());

  return (
    <div className="panel">
      <div className="admin-head">
        <div>
          <span className="q">District contingency plans</span>
          <p className="muted small">Advice from the official district plan for a bad season. Farms in the district see the advice that matches their rain outlook first.</p>
        </div>
        {!editing && <button className="btn dark sm" onClick={() => open(null)}>Add advice</button>}
      </div>
      {note && <div className="ok" style={{ marginTop: 16 }}>{note}</div>}
      {error && !editing && <div className="err" style={{ marginTop: 16 }}>{error}</div>}

      {editing && (
        <form className="admin-form" onSubmit={save}>
          <div className="admin-grid">
            <div className="field">
              <label htmlFor="cp-state">State</label>
              <select id="cp-state" className="input" value={form.state} onChange={(e) => set('state', e.target.value)}>
                {states.map((st) => <option key={st}>{st}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="cp-district">District</label>
              <input id="cp-district" className="input" list="cp-districts" value={form.district} onChange={(e) => set('district', e.target.value)} />
              <datalist id="cp-districts">{districts.map((d) => <option key={d} value={d} />)}</datalist>
              <small className="muted">{form.district.trim() && !known
                ? 'No registered farm uses this spelling yet. Check it matches the district on farmers\' profiles.'
                : `${districts.length} district${districts.length === 1 ? '' : 's'} with registered farms in ${form.state}`}</small>
            </div>
            <div className="field">
              <label htmlFor="cp-season">Season</label>
              <select id="cp-season" className="input" value={form.season} onChange={(e) => set('season', e.target.value)}>
                {Object.entries(SEASON).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
          </div>
          <div className="field">
            <label>Show this advice when</label>
            <div className="chips">
              {Object.entries(WHEN).map(([k, l]) => (
                <button type="button" key={k} className={`chip ${form.trigger === k ? 'on' : ''}`} aria-pressed={form.trigger === k} onClick={() => set('trigger', k)}>{l}</button>
              ))}
            </div>
          </div>
          <div className="field">
            <label htmlFor="cp-en">Advice in English</label>
            <textarea id="cp-en" className="input" rows="3" maxLength={1200} placeholder="e.g. If the monsoon is two weeks late, sow pigeon pea or pearl millet instead of soybean." value={form.advice.en} onChange={(e) => setAdvice('en', e.target.value)} />
          </div>
          <div className="admin-grid two">
            <div className="field">
              <label htmlFor="cp-hi">Hindi (optional)</label>
              <textarea id="cp-hi" className="input" rows="3" maxLength={1200} value={form.advice.hi} onChange={(e) => setAdvice('hi', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="cp-mr">Marathi (optional)</label>
              <textarea id="cp-mr" className="input" rows="3" maxLength={1200} value={form.advice.mr} onChange={(e) => setAdvice('mr', e.target.value)} />
            </div>
          </div>
          <small className="muted" style={{ marginTop: -10 }}>Farmers reading in Hindi or Marathi see the English text when no translation is given.</small>
          <div className="admin-grid">
            <div className="field">
              <label htmlFor="cp-src">Source</label>
              <input id="cp-src" className="input" value={form.source} onChange={(e) => set('source', e.target.value)} />
            </div>
            <div className="field span2">
              <label htmlFor="cp-url">Link to the plan (optional)</label>
              <input id="cp-url" className="input" type="url" placeholder="https://…" value={form.sourceUrl} onChange={(e) => set('sourceUrl', e.target.value)} />
            </div>
          </div>
          {error && <div className="err">{error}</div>}
          <div className="row">
            <button className="btn sun" disabled={busy}>{busy ? 'Saving…' : editing === 'new' ? 'Add advice' : 'Save changes'}</button>
            <button type="button" className="btn ghost" onClick={() => { setEditing(null); setError(''); }}>Cancel</button>
          </div>
        </form>
      )}

      {!list && !error && <div className="loader"><i /></div>}
      {list && !list.length && !editing && <p className="muted admin-empty">No district advice yet.</p>}
      {list?.length > 0 && (
        <div className="table-scroll">
          <table className="plain admin-table">
            <thead><tr><th>District</th><th>Season</th><th>When</th><th>Advice</th><th>Status</th><th /></tr></thead>
            <tbody>
              {list.map((pl) => (
                <tr key={pl._id} className={editing === pl._id ? 'is-editing' : ''}>
                  <td><b>{pl.district}</b><div className="small muted">{pl.state}</div></td>
                  <td>{SEASON[pl.season]}</td>
                  <td>{WHEN[pl.trigger]}</td>
                  <td className="cp-cell">{pl.advice.en}<div className="small muted">{[pl.advice.hi && 'Hindi', pl.advice.mr && 'Marathi'].filter(Boolean).join(' · ') || 'English only'}</div></td>
                  <td><span className={`badge ${pl.active ? 'good' : 'neutral'}`}>{pl.active ? 'Shown' : 'Withdrawn'}</span></td>
                  <td className="admin-actions"><div>
                    <button className="linkish" onClick={() => open(pl)}>Edit</button>
                    <button className="linkish" onClick={() => toggle(pl)}>{pl.active ? 'Withdraw' : 'Restore'}</button>
                    <button className="linkish danger" onClick={() => remove(pl)}>Delete</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const TOLD = { less: 'Plan said less rain', normal: 'Plan said normal', more: 'Plan said more rain' };

function HarvestReports() {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.admin.feedback().then(setD).catch((e) => setError(e.message)); }, []);

  const rows = d ? Object.entries(d.rain).map(([told, seen]) => [told, seen, seen.less + seen.normal + seen.more]).filter(([, , n]) => n > 0) : [];
  const hits = rows.reduce((s, [told, seen]) => s + seen[told], 0);
  const judged = rows.reduce((s, [, , n]) => s + n, 0);

  return (
    <div className="panel">
      <span className="q">Harvest reports</span>
      <p className="muted small">What farmers reported after harvest, against what their plan expected. Names and villages are not shown.</p>
      {error && <div className="err" style={{ marginTop: 16 }}>{error}</div>}
      {!d && !error && <div className="loader"><i /></div>}
      {d && !d.total && <p className="muted admin-empty">No harvest reports yet. Farmers can add one from any saved plan.</p>}
      {d?.total > 0 && (
        <div className="report-grid">
          <div>
            <h4 className="report-h">By crop <span className="muted">· {d.sown} sown of {d.total} reports</span></h4>
            <div className="table-scroll">
              <table className="plain admin-table compact">
                <thead><tr><th>Crop</th><th>Reports</th><th>Good / avg / poor</th><th>Yield vs expected</th></tr></thead>
                <tbody>
                  {d.crops.map((c) => (
                    <tr key={c.crop}>
                      <td><b>{c.label}</b></td>
                      <td>{c.reports}</td>
                      <td>{c.good} / {c.ok} / {c.poor}</td>
                      <td>{c.avgYield != null ? <>{c.avgYield} vs {c.avgExpected} q/acre <span className="muted small">({c.yieldReports})</span></> : <span className="muted">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h4 className="report-h">Rain outlook vs what farmers saw{judged > 0 && <span className="muted"> · matched {hits} of {judged}</span>}</h4>
            <div className="table-scroll">
              <table className="plain admin-table compact">
                <thead><tr><th /><th>Saw less</th><th>Saw normal</th><th>Saw more</th></tr></thead>
                <tbody>
                  {rows.map(([told, seen]) => (
                    <tr key={told}>
                      <td>{TOLD[told]}</td>
                      {['less', 'normal', 'more'].map((k) => <td key={k} className={k === told ? 'hit' : ''}>{seen[k]}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {d.recent.length > 0 && (
              <>
                <h4 className="report-h" style={{ marginTop: 24 }}>Latest notes</h4>
                <ul className="notes">
                  {d.recent.map((n, i) => (
                    <li key={i}>“{n.note}”<div className="small muted">{n.crop ?? 'Not sown'}{n.place && ` · ${n.place}`} · {show(n.at)}</div></li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const ROLE_HELP = {
  farmer: 'Gets recommendations for their own farm.',
  advisor: 'Can also try rainfall what-ifs when advising farmers.',
  admin: 'Can also publish outlooks and change roles.',
};

function Staff({ me }) {
  const [q, setQ] = useState('');
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  const search = async (e) => {
    e.preventDefault();
    setError(''); setSaved('');
    try { setUsers((await api.admin.users(q.trim())).users); } catch (err) { setError(err.message); }
  };

  const change = async (u, role) => {
    if (role === 'admin' && !window.confirm(`Make ${u.name} an admin? They will be able to publish outlooks and change anyone's role.`)) return;
    setError(''); setSaved('');
    try {
      const { user } = await api.admin.setRole(u.id, role);
      setUsers((list) => list.map((x) => (x.id === u.id ? { ...x, role: user.role } : x)));
      setSaved(`${u.name} is now ${user.role === 'admin' ? 'an admin' : `a ${user.role}`}.`);
    } catch (err) { setError(err.message); }
  };

  return (
    <div className="panel">
      <span className="q">Staff access</span>
      <p className="muted small">Find an account by email or name. {Object.entries(ROLE_HELP).map(([r, h]) => <span key={r}><b className="cap">{r}</b>: {h} </span>)}</p>
      <form className="row" onSubmit={search} style={{ marginTop: 16 }}>
        <input className="input" style={{ flex: 1, minWidth: 220 }} placeholder="Email or name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Email or name" />
        <button className="btn ghost" disabled={q.trim().length < 2}>Search</button>
      </form>
      {error && <div className="err" style={{ marginTop: 16 }}>{error}</div>}
      {saved && <div className="ok" style={{ marginTop: 16 }}>{saved}</div>}
      {users && !users.length && <p className="muted admin-empty">No account matches “{q}”.</p>}
      {users?.length > 0 && (
        <ul className="staff-list">
          {users.map((u) => (
            <li key={u.id}>
              <div><b>{u.name}</b><div className="small muted">{u.email}</div></div>
              {u.id === me._id || u.fromEnv ? (
                <span className="small muted">{u.fromEnv ? 'Admin (set on the server)' : 'Admin (you)'}</span>
              ) : (
                <select className="input role-select" value={u.role} onChange={(e) => change(u, e.target.value)} aria-label={`Role for ${u.name}`}>
                  <option value="farmer">Farmer</option>
                  <option value="advisor">Advisor</option>
                  <option value="admin">Admin</option>
                </select>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
