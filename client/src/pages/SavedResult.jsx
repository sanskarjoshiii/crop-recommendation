import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { Hills } from '../components/Art.jsx';
import Result from '../components/Result.jsx';
import HarvestReport from '../components/HarvestReport.jsx';

export default function SavedResult() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { api.result(id).then(setData).catch((e) => setError(e.message)); }, [id]);

  return (
    <>
      <div className="page-head"><Hills /><div>
        <h1>Saved crop plan</h1>
        <p>{data ? new Date(data.createdAt).toLocaleString('en-IN', { dateStyle: 'long', timeStyle: 'short' }) : ''} · <Link to="/history" style={{ color: 'var(--green)' }}>back to history</Link></p>
      </div></div>
      <div className="wrap lift">
        {error && <div className="panel"><div className="err">{error}</div></div>}
        {!data && !error && <div className="panel loader"><i /></div>}
        {data && (data.recommendations?.[0]?.factors
          ? <div className="stack"><Result data={data} /><HarvestReport plan={data} /></div>
          : <div className="panel"><p>This plan was made with an older version and can’t be shown in detail. Please run a new search.</p></div>)}
      </div>
    </>
  );
}
