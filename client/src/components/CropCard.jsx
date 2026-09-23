import { useState } from 'react';
import ExplanationChart from './ExplanationChart.jsx';
import { Chevron, Warn } from './Icons.jsx';

const VERDICT = { high: 'Strong match', moderate: 'Partial match', low: 'Weak match' };

/** A runner-up recommendation: facts up front, reasoning on request. */
export default function CropCard({ rank, rec, farmSize = 1 }) {
  const [open, setOpen] = useState(false);
  const m = rec.meta;

  // The posterior is sharply peaked, so runners-up often round to 0.00% — which reads as
  // "impossible" rather than "much less likely".
  const pct = rec.probability * 100;
  const confidence = pct >= 0.01 ? `${pct.toFixed(2)}%` : '<0.01%';

  return (
    <div className="card">
      <div className="card-top" style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 9 }}>
          <span className="seedmark">#{rank}</span>
          <div>
            <h3>{m.label}</h3>
            <span className="tiny muted">{m.category} · {m.season}</span>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '1.15rem', fontWeight: 600, letterSpacing: '-0.03em' }}>{confidence}</div>
          <span className={`badge ${rec.reliability}`}>{VERDICT[rec.reliability]}</span>
        </div>
      </div>

      <div className="kv dashed-top">
        <div>
          <div className="k">Duration</div>
          <div className="v">{m.durationDays ? `${m.durationDays}d` : '—'}</div>
        </div>
        <div>
          <div className="k">Cost / acre</div>
          <div className="v">{m.costPerAcre ? `₹${(m.costPerAcre / 1000).toFixed(0)}k` : '—'}</div>
        </div>
        <div>
          <div className="k">Your {farmSize} ac</div>
          <div className="v">
            {m.costPerAcre ? `₹${Math.round((m.costPerAcre * farmSize) / 1000)}k` : '—'}
          </div>
        </div>
        <div>
          <div className="k">Yield / acre</div>
          <div className="v">{m.yieldPerAcre ? `${m.yieldPerAcre} qtl` : '—'}</div>
        </div>
      </div>

      {rec.reliability !== 'high' && (
        <div className={`note ${rec.reliability === 'low' ? 'bad' : 'warn'}`} style={{ marginTop: 14 }}>
          <i><Warn size={15} /></i>
          <span>{rec.reliabilityMessage}</span>
        </div>
      )}

      <p className="small" style={{ margin: '14px 0 0', color: 'var(--body)' }}>
        {rec.explanation.summary}
      </p>

      <button
        className="btn ghost sm"
        style={{ marginTop: 14 }}
        onClick={() => setOpen(!open)}
        type="button"
      >
        {open ? 'Hide reasoning' : 'Why this crop'}
        <Chevron size={14} style={{ transform: open ? 'rotate(180deg)' : 'none' }} />
      </button>

      {open && (
        <div className="dashed-top" style={{ marginTop: 16 }}>
          <ExplanationChart explanation={rec.explanation} />
        </div>
      )}
    </div>
  );
}
