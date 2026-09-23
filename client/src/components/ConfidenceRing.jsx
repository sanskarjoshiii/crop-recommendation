/**
 * Progress ring drawn as a ring of fine ticks with a solid arc laid over it.
 *
 * The arc is deliberately capped just short of a full turn — a closed circle reads as
 * "complete" rather than "99% confident", and the model's posterior is peaked enough that
 * most leading crops would otherwise draw a full ring.
 */
export default function ConfidenceRing({ value, size = 168, label = 'confidence', tone = 'gold' }) {
  const stroke = 9;
  const r = (size - stroke * 2 - 14) / 2;
  const c = size / 2;
  const circumference = 2 * Math.PI * r;

  const pct = Math.max(0, Math.min(1, value));
  const arc = circumference * pct * 0.995;

  const arcColor = tone === 'dark' ? 'var(--ink)' : 'var(--yellow)';
  const shown = pct * 100 >= 0.01 ? `${(pct * 100).toFixed(pct >= 0.9995 ? 1 : 2)}%` : '<0.01%';

  return (
    <div className="ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden="true">
        {/* Tick track */}
        <circle
          cx={c} cy={c} r={r + 11}
          fill="none"
          stroke="rgba(28,28,28,0.17)"
          strokeWidth="6"
          strokeDasharray="1.5 7"
          strokeLinecap="round"
        />
        {/* Arc base */}
        <circle
          cx={c} cy={c} r={r}
          fill="none"
          stroke="rgba(28,28,28,0.06)"
          strokeWidth={stroke}
        />
        {/* Value arc */}
        <circle
          cx={c} cy={c} r={r}
          fill="none"
          stroke={arcColor}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${arc} ${circumference}`}
          transform={`rotate(-90 ${c} ${c})`}
        />
      </svg>

      <div className="ring-mid">
        <span className="v">{shown}</span>
        <span className="l">{label}</span>
      </div>
    </div>
  );
}
