import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { Warn, Sprout, Clock, ArrowOut } from '../components/Icons.jsx';

const VERDICT = { high: 'Strong', moderate: 'Partial', low: 'Weak' };

export default function History() {
  const [history, setHistory] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.history().then((d) => setHistory(d.history)).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="note bad"><i><Warn size={15} /></i><span>{error}</span></div>;
  if (!history) return <div className="spinner">Loading…</div>;

  const strong = history.filter((h) => h.top?.[0]?.reliability === 'high').length;

  return (
    <>
      <div className="page-top">
        <div>
          <h1 className="display">Past <strong>recommendations</strong></h1>
          <p className="lede">
            Every recommendation is kept with the soil and climate values it was based on, so it
            can be reviewed exactly as it was given.
          </p>
        </div>

        {history.length > 0 && (
          <div className="figures">
            <div className="figure">
              <span className="n">{history.length}</span>
              <span className="k"><i><Clock size={11} /></i> Runs</span>
            </div>
            <div className="figure">
              <span className="n">{strong}</span>
              <span className="k"><i><Sprout size={11} /></i> Strong matches</span>
            </div>
          </div>
        )}
      </div>

      {!history.length ? (
        <div className="card center" style={{ padding: '54px 24px' }}>
          <h2>Nothing here yet</h2>
          <p className="lede" style={{ margin: '8px auto 20px' }}>
            Your recommendations will be listed here once you run the first one.
          </p>
          <Link to="/" className="btn gold">
            Get your first recommendation <ArrowOut size={15} />
          </Link>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Location</th>
                <th className="num">N · P · K · pH</th>
                <th className="num">Climate</th>
                <th>Top 3 crops</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h, i) => (
                <tr key={h.id} className={i === 0 ? 'pick' : ''}>
                  <td>
                    <b>
                      {new Date(h.createdAt).toLocaleDateString('en-IN', {
                        day: 'numeric', month: 'short', year: 'numeric',
                      })}
                    </b>
                    <div className="tiny muted">
                      {new Date(h.createdAt).toLocaleTimeString('en-IN', {
                        hour: '2-digit', minute: '2-digit',
                      })}
                    </div>
                  </td>
                  <td>{h.location?.label || '—'}</td>
                  <td className="num">
                    {h.soil.N} · {h.soil.P} · {h.soil.K} · {h.soil.ph}
                  </td>
                  <td className="num">
                    {h.weather.temperature}°C
                    <div className="tiny muted">{h.weather.rainfall} mm/mo</div>
                  </td>
                  <td>
                    <div className="row" style={{ gap: 6 }}>
                      {h.top.map((t, n) => (
                        <span
                          key={t.crop}
                          className={`badge ${n === 0 ? t.reliability : 'neutral'}`}
                          title={`${VERDICT[t.reliability]} match`}
                        >
                          {t.label ?? t.crop}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
