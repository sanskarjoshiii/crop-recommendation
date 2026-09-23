/**
 * Proportional segment strip: solid pills for the parts that carry weight, diagonal
 * hatching for the remainder. Widths are proportional to value, with a floor so a small
 * segment still shows its label.
 *
 * @param items [{ label, value, tone: 'dark' | 'gold' | 'hatch' | 'ghost' }]
 *              `value` is a percentage; the set is expected to sum to roughly 100.
 */
export default function SegmentStrip({ items }) {
  const total = items.reduce((a, i) => a + i.value, 0) || 1;

  return (
    <div className="strip">
      {items.map((it) => {
        const pct = (it.value / total) * 100;
        return (
          <div
            className="strip-item"
            key={it.label}
            style={{ flex: `${Math.max(pct, 9)} 1 0`, minWidth: it.tone === 'hatch' ? 70 : 94 }}
          >
            <span className="eyebrow">{it.label}</span>
            <div className={`seg ${it.tone}${it.tone === 'hatch' ? ' hatch' : ''}`}>
              {Math.round(it.value)}%
            </div>
          </div>
        );
      })}
    </div>
  );
}
