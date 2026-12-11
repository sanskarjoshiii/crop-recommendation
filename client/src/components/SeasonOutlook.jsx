import { useLang } from '../lib/i18n.jsx';
import { Drop, Cloud, Sun, Calendar, Warn, ArrowUpRight } from './Icons.jsx';

/**
 * The season's rain outlook in plain words: one headline, one sentence on how much, how far
 * the forecast agrees with itself (as "8 of 10 runs", the frequency format farmers read most
 * reliably), and where it comes from. Every state says what the advice below is based on.
 */
export default function SeasonOutlook({ o }) {
  const { t, tf, monthRange, date } = useLang();
  if (!o) return null;
  const months = monthRange(o.months?.length ? o.months : o.wanted);

  let tone = 'neutral';
  let Icon = Cloud;
  let title;
  let body;
  if (o.status === 'applied') {
    tone = o.lean;
    Icon = o.lean === 'dry' ? Sun : Drop;
    title = t(`ol_${o.lean}_${o.strength}`);
    body = tf(o.lean === 'dry' ? 'ol_amount_dry' : 'ol_amount_wet', { n: Math.abs(100 - o.pct), months });
  } else if (o.status === 'whatif') {
    tone = o.pct < 100 ? 'dry' : 'wet';
    Icon = Warn;
    title = tf('ol_whatif', { n: o.pct });
    body = t('ol_whatif_sub');
  } else if (o.status === 'no-signal') {
    title = tf('ol_nosignal', { months });
    body = t('ol_nosignal_sub');
  } else if (o.status === 'dry-season') {
    Icon = Sun;
    title = tf('ol_dryseason', { months });
    body = t('ol_dryseason_sub');
  } else if (o.status === 'not-covered') {
    Icon = Calendar;
    title = tf('ol_notcovered', { months: monthRange(o.wanted) });
    body = tf('ol_notcovered_sub', { horizon: o.horizon ? date(`${o.horizon}-01`).replace(/^\d+\s/, '') : '—' });
  } else {
    title = t('ol_unavailable');
    body = t('ol_unavailable_sub');
  }

  const official = o.sourceType === 'official';
  const agree = o.status === 'applied' && !official && o.agree != null ? Math.round(o.agree * 10) : null;
  const officialChance = o.status === 'applied' && official && o.agree != null ? Math.round(o.agree * 100) : null;

  return (
    <section className={`outlook ${tone}`} aria-label={t('ol_title')}>
      <div className="ol-ic"><Icon size={22} /></div>
      <div className="ol-main">
        <span className="ol-eyebrow">{t('ol_title')}{months && o.status !== 'not-covered' ? ` · ${months}` : ''}</span>
        <h3>{title}</h3>
        <p>{body}</p>
        {agree != null && (
          <div className="ol-agree" aria-label={tf('ol_agree', { n: agree })}>
            <span className="dots">{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < agree ? 'on' : ''} />)}</span>
            <span>{tf('ol_agree', { n: agree })}</span>
          </div>
        )}
        {officialChance != null && <p className="ol-chance">{tf(o.lean === 'dry' ? 'ol_official_chance_less' : 'ol_official_chance_more', { n: officialChance })}</p>}
        {o.status === 'applied' && <p className="ol-note">{t('ol_adjusted')}</p>}
      </div>
      {o.source && o.status !== 'whatif' && (
        <dl className="ol-meta">
          <dt>{official ? t('ol_official') : t('ol_model')}</dt>
          <dd>
            {official && o.sourceUrl ? <a href={o.sourceUrl} target="_blank" rel="noreferrer">{o.title || o.source} <ArrowUpRight size={13} /></a> : official ? (o.title || o.source) : null}
          </dd>
          {o.issued && <dd>{tf('ol_issued', { date: date(o.issued) })}</dd>}
          {o.nextUpdate && <dd>{tf('ol_next', { date: date(o.nextUpdate) })}</dd>}
          {o.status === 'applied' && <dd className="ol-caveat">{t('ol_caveat')}</dd>}
        </dl>
      )}
    </section>
  );
}

/** Small label for a crop's robustness this season. */
export function AdviceTag({ advice, detail = false }) {
  const { t } = useLang();
  if (!advice) return null;
  return (
    <span className={`adv adv-${advice}`} title={t(`adv_${advice}_d`)}>
      <i aria-hidden="true" />{t(`adv_${advice}`)}
      {detail && <em>{t(`adv_${advice}_d`)}</em>}
    </span>
  );
}

/**
 * Advice from the district's official contingency plan. The plans the season's outlook calls
 * for are shown open; the rest of the district plan is one tap away.
 */
export function DistrictPlans({ plans }) {
  const { t, tf, lang } = useLang();
  if (!plans?.length) return null;
  const now = plans.filter((p) => p.applies);
  const later = plans.filter((p) => !p.applies);
  const text = (p) => p.advice?.[lang] || p.advice?.en;
  const Item = ({ p }) => (
    <li className={`cp-item cp-${p.trigger}`}>
      <span className="cp-when">{t(`cp_${p.trigger}`)}</span>
      <p>{text(p)}</p>
      <span className="small muted">
        {t('cp_source')}: {p.sourceUrl ? <a href={p.sourceUrl} target="_blank" rel="noreferrer">{p.source} <ArrowUpRight size={12} /></a> : p.source}
      </span>
    </li>
  );
  return (
    <section className="cp">
      <h3 className="cp-title">{tf('cp_title', { district: plans[0].district })}</h3>
      {now.length > 0 && <ul className="cp-list">{now.map((p) => <Item key={p.id} p={p} />)}</ul>}
      {later.length > 0 && (
        <details className="cp-more" open={!now.length}>
          <summary>{tf('cp_more', { n: later.length })}</summary>
          <ul className="cp-list">{later.map((p) => <Item key={p.id} p={p} />)}</ul>
        </details>
      )}
    </section>
  );
}
