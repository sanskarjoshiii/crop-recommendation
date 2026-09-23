import { Clock, Wallet } from './Icons.jsx';

const VERDICT = { high: 'Strong match', moderate: 'Partial match', low: 'Weak match' };

/** The leading recommendation, given the visual weight of a feature tile. */
export default function HeroCrop({ rec, farmSize = 1 }) {
  const m = rec.meta;
  const total = m.costPerAcre ? Math.round(m.costPerAcre * farmSize) : null;

  return (
    <div className="hero">
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <span className="rank">TOP MATCH</span>
        <span className={`badge ${rec.reliability}`}>{VERDICT[rec.reliability]}</span>
      </div>

      <div>
        <p className="eyebrow" style={{ marginBottom: 6 }}>{m.category} · {m.season}</p>
        <h2 className="name">{m.label}</h2>
        <p className="role">
          {m.durationDays ? `${m.durationDays} days to harvest` : 'Perennial'} · {m.water} water need
        </p>
      </div>

      <div className="foot">
        <div style={{ display: 'flex', gap: 20 }}>
          <div>
            <div className="tiny muted" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <Clock size={13} /> Duration
            </div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
              {m.durationDays ? `${m.durationDays}d` : '—'}
            </div>
          </div>
          <div>
            <div className="tiny muted" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <Wallet size={13} /> {farmSize} acre{farmSize === 1 ? '' : 's'}
            </div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
              {total ? `₹${total.toLocaleString('en-IN')}` : '—'}
            </div>
          </div>
        </div>

        <span className="tag-pill">
          {m.costPerAcre ? `₹${m.costPerAcre.toLocaleString('en-IN')}/acre` : '—'}
        </span>
      </div>
    </div>
  );
}
