import { useState } from 'react';
import { api } from '../lib/api.js';
import { Sliders, Chevron, Warn } from './Icons.jsx';

/**
 * Customisation step.
 *
 * Re-ranks ALL 22 crops against budget, duration and crop preference — not just the
 * original top 3 — because the best agronomic match is often not the best choice once
 * capital and time are accounted for. Crops that fail a constraint are listed separately
 * with the reason, rather than hidden.
 */
export default function Customizer({ predictionId, bounds, crops, farmSize }) {
  const [budget, setBudget] = useState('');
  const [duration, setDuration] = useState('');
  const [preferred, setPreferred] = useState([]);
  const [showCrops, setShowCrops] = useState(false);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const toggle = (key) =>
    setPreferred((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));

  async function apply() {
    setBusy(true);
    setError('');
    try {
      setResult(
        await api.customize(predictionId, {
          budgetPerAcre: budget ? Number(budget) : null,
          maxDurationDays: duration ? Number(duration) : null,
          preferredCrops: preferred,
          farmSize,
        })
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setBudget('');
    setDuration('');
    setPreferred([]);
    setResult(null);
  }

  const rupee = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

  return (
    <div className="card">
      <div className="card-top">
        <div>
          <h2>Refine by budget and time</h2>
          <p className="small muted" style={{ margin: '4px 0 0' }}>
            All 22 crops are scored against your constraints, not only the three above — with
            limited capital or a short window, a lower-ranked crop is often the better choice.
          </p>
        </div>
        {result && <button className="linkbtn" onClick={reset} type="button">Clear</button>}
      </div>

      {error && <div className="note bad"><i><Warn size={15} /></i><span>{error}</span></div>}

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))' }}>
        <div className="field">
          <label>Budget available · ₹ per acre</label>
          <input
            type="number" min={0} step={1000} value={budget}
            onChange={(e) => setBudget(e.target.value)}
            placeholder={`e.g. ${bounds?.budget?.min?.toLocaleString('en-IN')}`}
          />
          <div className="hint">
            Crops range {rupee(bounds?.budget?.min)} – {rupee(bounds?.budget?.max)} per acre.
            Blank means no limit.
          </div>
        </div>

        <div className="field">
          <label>Maximum growth duration · days</label>
          <input
            type="number" min={0} step={10} value={duration}
            onChange={(e) => setDuration(e.target.value)}
            placeholder={`e.g. ${bounds?.duration?.min}`}
          />
          <div className="hint">
            From {bounds?.duration?.min} to {bounds?.duration?.max} days. Blank means no limit.
          </div>
        </div>
      </div>

      <div className="field">
        <button
          className="btn ghost sm"
          type="button"
          onClick={() => setShowCrops(!showCrops)}
        >
          <Sliders size={14} />
          {preferred.length ? `${preferred.length} crop${preferred.length > 1 ? 's' : ''} selected` : 'Restrict to specific crops'}
          <Chevron size={14} style={{ transform: showCrops ? 'rotate(180deg)' : 'none' }} />
        </button>

        {showCrops && (
          <div className="row" style={{ gap: 7, marginTop: 12 }}>
            {crops.map((c) => (
              <button
                key={c.key}
                type="button"
                className={`chip${preferred.includes(c.key) ? ' on' : ''}`}
                onClick={() => toggle(c.key)}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="row dashed-top">
        <button className="btn" onClick={apply} disabled={busy} type="button">
          {busy ? 'Working…' : 'Apply constraints'}
        </button>
      </div>

      {result && <Results result={result} farmSize={farmSize} />}
    </div>
  );
}

function Results({ result, farmSize }) {
  const { feasible, infeasible, weights } = result;
  const [showOut, setShowOut] = useState(false);

  return (
    <div style={{ marginTop: 22 }}>
      <h3 style={{ marginBottom: 12 }}>Best options within your constraints</h3>

      {!feasible.length ? (
        <div className="note warn">
          <i><Warn size={15} /></i>
          <span>
            No crop fits all of those constraints. Try raising the budget or allowing a longer
            growing period.
          </span>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th style={{ width: 44 }}></th>
                <th>Crop</th>
                <th className="num">Agronomic fit</th>
                <th className="num">Duration</th>
                <th className="num">Cost / acre</th>
                <th className="num">Total · {farmSize} ac</th>
                <th className="num">Score</th>
              </tr>
            </thead>
            <tbody>
              {feasible.slice(0, 10).map((c, i) => (
                <tr key={c.crop} className={i === 0 ? 'pick' : ''}>
                  <td><span className="seedmark">{i + 1}</span></td>
                  <td>
                    <div className="cell-lead">
                      <div>
                        <b>{c.label}</b>
                        <span>{c.category} · {c.season} · {c.water} water</span>
                      </div>
                    </div>
                  </td>
                  <td className="num">
                    <b>{(c.suitability * 100).toFixed(0)}%</b>
                    <div className="tiny muted">worst {c.maxAbsZ} SD</div>
                  </td>
                  <td className="num">{c.durationDays ?? '—'} d</td>
                  <td className="num">₹{c.costPerAcre?.toLocaleString('en-IN') ?? '—'}</td>
                  <td className="num">
                    ₹{c.totalCost ? Math.round(c.totalCost).toLocaleString('en-IN') : '—'}
                  </td>
                  <td className="num"><b>{c.score?.toFixed(3)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="tiny muted" style={{ marginTop: 12 }}>
        Score = {weights.suitability} × agronomic fit + {weights.budget} × budget fit +{' '}
        {weights.duration} × duration fit. Fit measures how far the worst-matching parameter sits
        from each crop's own requirement, in standard deviations. Costs are indicative reference
        figures, not live market data.
      </p>

      {infeasible.length > 0 && (
        <div className="dashed-top" style={{ marginTop: 18 }}>
          <button className="linkbtn" type="button" onClick={() => setShowOut(!showOut)}>
            {showOut ? 'Hide' : 'Show'} the {infeasible.length} crops ruled out
          </button>

          {showOut && (
            <div className="stack" style={{ marginTop: 14 }}>
              {infeasible.map((c) => (
                <div className="note info" key={c.crop} style={{ display: 'block' }}>
                  <div className="row between" style={{ marginBottom: 4 }}>
                    <b style={{ color: 'var(--ink)' }}>{c.label}</b>
                    <span className="tiny muted">
                      agronomic fit {(c.suitability * 100).toFixed(0)}%
                    </span>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 16 }}>
                    {c.reasons.map((r, i) => (
                      <li key={i} className="tiny">{r}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
