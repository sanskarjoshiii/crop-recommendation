import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useLang } from '../lib/i18n.jsx';
import { Check } from './Icons.jsx';

/** After harvest: the farmer tells us what they sowed and how it went. One report per plan. */
export default function HarvestReport({ plan }) {
  const { t, tf, date } = useLang();
  const suggested = (plan.recommendations ?? []).map((r) => ({ crop: r.crop, label: r.label, yield: r.profit?.yieldPerAcre }));
  // Expected yields are known for every crop scored on the plan; the rest come from the crop list.
  const shown = Object.fromEntries([...(plan.recommendations ?? []), ...(plan.others ?? [])].map((r) => [r.crop, r.profit?.yieldPerAcre]));
  const [catalogue, setCatalogue] = useState([]);
  useEffect(() => { api.meta().then((m) => setCatalogue(m.crops ?? [])).catch(() => {}); }, []);
  const rest = catalogue.filter((c) => !suggested.some((s) => s.crop === c.key))
    .map((c) => ({ crop: c.key, label: c.label, yield: shown[c.key] }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const all = [...suggested, ...rest];

  const [saved, setSaved] = useState(plan.feedback ?? null);
  const [editing, setEditing] = useState(!plan.feedback);
  const init = plan.feedback ?? {};
  const [crop, setCrop] = useState(init.crop === undefined ? suggested[0]?.crop ?? null : init.crop);
  const [otherOpen, setOtherOpen] = useState(!!init.crop && !suggested.some((s) => s.crop === init.crop));
  const [rain, setRain] = useState(init.rain ?? '');
  const [outcome, setOutcome] = useState(init.outcome ?? '');
  const [yieldPerAcre, setYield] = useState(init.yieldPerAcre ?? '');
  const [note, setNote] = useState(init.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const chosen = all.find((c) => c.crop === crop);
  const ready = rain && crop !== '' && (crop === null || outcome);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const { feedback } = await api.feedback(plan.id, { crop, rain, outcome: crop ? outcome : null, yieldPerAcre: crop ? yieldPerAcre : null, note });
      setSaved(feedback);
      setEditing(false);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const Opt = ({ on, onClick, children }) => (
    <button type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={onClick}>{on && <Check size={16} />}{children}</button>
  );

  if (!editing && saved) {
    const label = saved.crop ? all.find((c) => c.crop === saved.crop)?.label ?? saved.crop : t('fb_none');
    return (
      <div className="panel harvest">
        <div className="harvest-head">
          <div>
            <span className="q">{t('fb_title')}</span>
            <p className="ok-line"><Check size={16} /> {t('fb_thanks')} <span className="muted">· {date(saved.at)}</span></p>
          </div>
          <button className="btn ghost sm" onClick={() => setEditing(true)}>{t('fb_edit')}</button>
        </div>
        <dl className="harvest-sum">
          <div><dt>{t('fb_crop')}</dt><dd>{label}</dd></div>
          <div><dt>{t('fb_rain')}</dt><dd>{t(`rain_${saved.rain}`)}</dd></div>
          {saved.crop && <div><dt>{t('fb_outcome')}</dt><dd>{t(`out_${saved.outcome}`)}</dd></div>}
          {saved.yieldPerAcre != null && <div><dt>{t('fb_yield')}</dt><dd>{saved.yieldPerAcre} {t('fb_q')}</dd></div>}
        </dl>
        {saved.note && <p className="harvest-note">“{saved.note}”</p>}
      </div>
    );
  }

  return (
    <form className="panel harvest stack" onSubmit={save}>
      <div>
        <span className="q">{t('fb_title')}</span>
        <p className="muted">{t('fb_sub')}</p>
      </div>

      <fieldset>
        <legend>{t('fb_crop')}</legend>
        <div className="chips">
          {suggested.map((c) => <Opt key={c.crop} on={crop === c.crop && !otherOpen} onClick={() => { setCrop(c.crop); setOtherOpen(false); }}>{c.label}</Opt>)}
          <Opt on={otherOpen} onClick={() => { setOtherOpen(true); setCrop(''); }}>{t('fb_other')}</Opt>
          <Opt on={crop === null} onClick={() => { setCrop(null); setOtherOpen(false); }}>{t('fb_none')}</Opt>
        </div>
        {otherOpen && (
          <select className="input harvest-other" value={crop ?? ''} onChange={(e) => setCrop(e.target.value)} aria-label={t('fb_other')}>
            <option value="" disabled>{t('fb_pick')}</option>
            {rest.map((c) => <option key={c.crop} value={c.crop}>{c.label}</option>)}
          </select>
        )}
      </fieldset>

      <fieldset>
        <legend>{t('fb_rain')}</legend>
        <div className="chips">
          {['less', 'normal', 'more'].map((r) => <Opt key={r} on={rain === r} onClick={() => setRain(r)}>{t(`rain_${r}`)}</Opt>)}
        </div>
      </fieldset>

      {crop !== null && crop !== '' && (
        <>
          <fieldset>
            <legend>{t('fb_outcome')}</legend>
            <div className="chips">
              {['good', 'ok', 'poor'].map((o) => <Opt key={o} on={outcome === o} onClick={() => setOutcome(o)}>{t(`out_${o}`)}</Opt>)}
            </div>
          </fieldset>
          <div className="field harvest-yield">
            <label htmlFor="hv-yield">{t('fb_yield')}</label>
            <input id="hv-yield" className="input" type="number" min="0" max="1000" step="0.1" inputMode="decimal" value={yieldPerAcre} onChange={(e) => setYield(e.target.value)} />
            {chosen?.yield != null && <small className="muted">{tf('fb_yield_hint', { n: chosen.yield })}</small>}
          </div>
        </>
      )}

      <div className="field">
        <label htmlFor="hv-note">{t('fb_note')}</label>
        <textarea id="hv-note" className="input" rows="2" maxLength={500} placeholder={t('fb_note_ph')} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>

      {error && <div className="err">{error}</div>}
      <div className="row">
        <button className="btn sun" disabled={!ready || busy}>{busy ? t('fb_saving') : t('fb_save')}</button>
        {saved && <button type="button" className="btn ghost" onClick={() => setEditing(false)}>{t('cancel')}</button>}
      </div>
    </form>
  );
}
