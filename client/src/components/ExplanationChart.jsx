/**
 * Diverging bar chart of the exact Shapley attributions.
 *
 * Bars are drawn from `share` (each contribution as a percentage of the total absolute
 * attribution) rather than the raw φ, because φ is heavy-tailed — a feature whose class
 * variance is far narrower than the population's earns a legitimately huge value that
 * would flatten every other bar. The exact φ stays as the numeric label.
 *
 * The single strongest driver is picked out in yellow, matching how one bar is
 * highlighted rather than colouring everything.
 */
export default function ExplanationChart({ explanation }) {
  const rows = explanation.ranked;
  const maxShare = Math.max(...rows.map((r) => Math.abs(r.share)), 1);
  const leader = rows[0]?.feature;

  // Where every parameter supports the crop — common, since the top recommendation is
  // usually a good fit — a centre axis would leave half the chart permanently blank.
  const twoSided = rows.some((r) => r.contribution < 0);
  const span = twoSided ? 50 : 100;

  return (
    <div>
      <div className={`bars${twoSided ? '' : ' one-sided'}`}>
        {rows.map((r) => {
          const width = (Math.abs(r.share) / maxShare) * span;
          const positive = r.contribution >= 0;
          const isLead = r.feature === leader && positive;

          return (
            <div className="bar-row" key={r.feature} title={r.note}>
              <div className="bar-name">
                {r.label}
                <span>{r.value}{r.unit ? ` ${r.unit}` : ''}</span>
              </div>

              <div className="bar-track">
                <div
                  className={`bar-fill ${positive ? 'pos' : 'neg'}${isLead ? ' lead' : ''}`}
                  style={{ width: `${width}%` }}
                />
              </div>

              <div className="bar-val">{positive ? '+' : ''}{r.contribution.toFixed(1)}</div>
            </div>
          );
        })}
      </div>

      <div className="legend">
        <b><i style={{ background: 'var(--yellow)' }} /> strongest driver</b>
        <b><i style={{ background: 'var(--ink)' }} /> supports</b>
        {twoSided && <b><i style={{ background: 'var(--faint)' }} /> counts against</b>}
      </div>
      <p className="tiny muted" style={{ margin: '10px 0 0' }}>
        {twoSided
          ? 'Exact Shapley values in log-evidence.'
          : 'Every parameter supports this crop. Exact Shapley values in log-evidence.'}{' '}
        They sum, with the model's baseline, to its total score.
      </p>
    </div>
  );
}
