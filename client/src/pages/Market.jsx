import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useLang } from '../lib/i18n.jsx';
import { Hills } from '../components/Art.jsx';
import { rs } from '../components/Result.jsx';

export default function Market() {
  const { t } = useLang();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.prices().then(setData).catch((e) => setError(e.message)); }, []);

  return (
    <>
      <div className="page-head"><Hills /><div>
        <h1>{t('nav_market')}</h1>
        <p>{data?.live ? 'Live Agmarknet mandi prices for your state (median of today’s reports), with MSP / reference price where no report is available.' : 'Government MSP and reference mandi prices. Add a data.gov.in key on the server to switch to live Agmarknet prices.'}</p>
      </div></div>
      <div className="wrap lift">
        <div className="panel">
          {error && <div className="err">{error}</div>}
          {!data && !error && <div className="loader"><i /></div>}
          {data && (
            <table className="plain">
              <thead><tr><th>Crop</th><th>Price / quintal</th><th>Source</th></tr></thead>
              <tbody>
                {data.prices.sort((a, b) => a.label.localeCompare(b.label)).map((p) => (
                  <tr key={p.crop}>
                    <td><b>{p.label}</b></td>
                    <td><b>{rs(p.price)}</b></td>
                    <td className="small">{p.live ? <span className="badge good" style={{ marginRight: 8 }}>Live</span> : null}{p.basis}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}
