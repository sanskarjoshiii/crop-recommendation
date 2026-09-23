import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../App.jsx';

import HeroCrop from '../components/HeroCrop.jsx';
import CropCard from '../components/CropCard.jsx';
import ExplanationChart from '../components/ExplanationChart.jsx';
import ConfidenceRing from '../components/ConfidenceRing.jsx';
import SegmentStrip from '../components/SegmentStrip.jsx';
import Customizer from '../components/Customizer.jsx';
import {
  ArrowOut, Check, Flask, Layers, Pin, Rain, Sprout, Thermo, Drop, Warn, Chart, Clip,
} from '../components/Icons.jsx';

export default function Predict() {
  const { user, profile } = useAuth();
  const [meta, setMeta] = useState(null);
  const [soil, setSoil] = useState({ N: '', P: '', K: '', ph: '' });
  const [result, setResult] = useState(null);
  const [live, setLive] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.meta().then(setMeta).catch((e) => setError(e.message));
    api.currentWeather().then(setLive).catch(() => setLive(null));
  }, []);

  const set = (k) => (e) => setSoil({ ...soil, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    setResult(null);
    try {
      setResult(
        await api.predict({
          N: Number(soil.N), P: Number(soil.P), K: Number(soil.K), ph: Number(soil.ph),
        })
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!meta) return <div className="spinner">{error || 'Loading…'}</div>;

  const top = result?.recommendations?.[0];
  const farmSize = profile?.farmSize ?? 1;

  return (
    <>
      <div className="page-top">
        <div>
          <h1 className="display">
            Welcome back, <strong>{user.name.split(' ')[0]}</strong>
          </h1>
          <p className="lede">
            <Pin size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
            {profile?.locationLabel || 'Location not set'} · climate is pulled from your coordinates
            automatically.
          </p>
        </div>

        <div className="figures">
          <div className="figure">
            <span className="n">{meta.model.crops}</span>
            <span className="k"><i><Sprout size={11} /></i> Crops</span>
          </div>
          <div className="figure">
            <span className="n">{(meta.model.samples / 1000).toFixed(1)}k</span>
            <span className="k"><i><Layers size={11} /></i> Samples</span>
          </div>
          <div className="figure">
            <span className="n">{(meta.model.top3 * 100).toFixed(0)}<span style={{ fontSize: '0.5em' }}>%</span></span>
            <span className="k"><i><Chart size={11} /></i> Top-3 accuracy</span>
          </div>
        </div>
      </div>

      {/* ---------- soil entry ---------- */}
      <form onSubmit={submit}>
        <div className="grid cols-12">
          <div className="card" style={{ gridColumn: 'span 8' }}>
            <div className="card-top">
              <div>
                <h2>Soil parameters</h2>
                <p className="small muted" style={{ margin: '4px 0 0' }}>
                  From your soil health card or a lab test. Enter them exactly as reported.
                </p>
              </div>
              <Link to="/profile" className="btn ghost sm">Change location</Link>
            </div>

            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}>
              {meta.soilInputs.map((f) => (
                <div className="field" key={f.key}>
                  <label>{f.label}{f.unit ? ` · ${f.unit}` : ''}</label>
                  <input
                    type="number" step="0.01" min={f.min} max={f.max}
                    value={soil[f.key]} onChange={set(f.key)} required
                    placeholder={`${f.min} – ${f.max}`}
                  />
                  <div className="hint">Range {f.min} – {f.max}</div>
                </div>
              ))}
            </div>

            {error && <div className="note bad"><i><Warn size={15} /></i><span>{error}</span></div>}

            <div className="row end dashed-top">
              <button className="btn gold" type="submit" disabled={busy}>
                {busy ? 'Analysing…' : 'Get recommendation'}
                {!busy && <ArrowOut size={15} />}
              </button>
            </div>
          </div>

          <LiveCard live={live} />
        </div>
      </form>

      {/* Before a prediction the page would otherwise be mostly empty, so show what the
          system already knows about this farm and how it will use it. */}
      {!result && (
        <div className="grid cols-12" style={{ marginTop: 16 }}>
          <div className="card" style={{ gridColumn: 'span 4' }}>
            <div className="card-top">
              <h2>Your farm</h2>
              <Link to="/profile" className="corner" title="Edit profile"><ArrowOut size={14} /></Link>
            </div>
            <div className="kv" style={{ rowGap: 16 }}>
              <div>
                <div className="k">Size</div>
                <div className="v">{profile?.farmSize ?? 1} acres</div>
              </div>
              <div>
                <div className="k">Irrigation</div>
                <div className="v" style={{ textTransform: 'capitalize' }}>{profile?.irrigation ?? '—'}</div>
              </div>
              <div>
                <div className="k">Soil type</div>
                <div className="v" style={{ textTransform: 'capitalize' }}>{profile?.soilType ?? '—'}</div>
              </div>
              <div>
                <div className="k">Previous crop</div>
                <div className="v" style={{ textTransform: 'capitalize' }}>{profile?.previousCrop || '—'}</div>
              </div>
            </div>
            <p className="tiny muted dashed-top" style={{ marginBottom: 0 }}>
              Coordinates {Number(profile?.latitude).toFixed(4)}, {Number(profile?.longitude).toFixed(4)}
              {profile?.elevation ? ` · ${Math.round(profile.elevation)} m` : ''}
            </p>
          </div>

          <div className="card" style={{ gridColumn: 'span 8' }}>
            <div className="card-top">
              <h2>How the recommendation is made</h2>
              <span className="badge neutral plain">7 parameters</span>
            </div>

            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 18 }}>
              <Step
                n="01" icon={<Flask size={15} />} title="Four from your soil"
                body="Nitrogen, phosphorus, potassium and pH, exactly as your soil health card reports them."
              />
              <Step
                n="02" icon={<Rain size={15} />} title="Three from your location"
                body="Season temperature, humidity and rainfall, derived from 12 months of reanalysis at your coordinates."
              />
              <Step
                n="03" icon={<Sprout size={15} />} title="Three crops, with reasons"
                body="Ranked by a model trained on 2,200 samples, each with the exact contribution of every parameter."
              />
            </div>
          </div>
        </div>
      )}

      {/* ---------- results ---------- */}
      {result && (
        <>
          <div style={{ padding: '30px 0 18px' }}>
            <div className="row between" style={{ marginBottom: 16 }}>
              <div>
                <h2>What drove this recommendation</h2>
                <p className="small muted" style={{ margin: '3px 0 0' }}>
                  Share of the total attribution for {top.meta.label}, by parameter group.
                </p>
              </div>
            </div>
            <SegmentStrip items={attributionSplit(top.explanation)} />
          </div>

          {result.warnings.map((w, i) => (
            <div className="note warn" key={i}><i><Warn size={15} /></i><span>{w}</span></div>
          ))}

          <div className="grid cols-12">
            <div style={{ gridColumn: 'span 4' }}>
              <HeroCrop rec={top} farmSize={farmSize} />
            </div>

            <div className="card" style={{ gridColumn: 'span 5' }}>
              <div className="card-top">
                <h2>Why {top.meta.label}</h2>
                <span className="badge neutral plain">exact Shapley</span>
              </div>
              <ExplanationChart explanation={top.explanation} />
            </div>

            <div className="card" style={{ gridColumn: 'span 3' }}>
              <div className="card-top"><h2>Confidence</h2></div>
              <ConfidenceRing value={top.probability} />
              <p className="tiny muted dashed-top" style={{ marginBottom: 0 }}>
                Worst parameter sits {top.maxAbsZ} SD from what {top.meta.label} needs.
              </p>
            </div>
          </div>

          <div className="grid cols-12" style={{ marginTop: 16 }}>
            {result.recommendations.slice(1).map((rec, i) => (
              <div key={rec.crop} style={{ gridColumn: 'span 6' }}>
                <CropCard rank={i + 2} rec={rec} farmSize={farmSize} />
              </div>
            ))}
          </div>

          <div className="grid cols-12" style={{ marginTop: 16 }}>
            <div style={{ gridColumn: 'span 7' }}>
              <SoilAdvice advice={result.soilAdvice} />
            </div>
            <div style={{ gridColumn: 'span 5' }}>
              <ClimateCard weather={result.weather} location={result.location} />
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <Customizer
              predictionId={result.id}
              bounds={meta.bounds}
              crops={meta.crops}
              farmSize={farmSize}
            />
          </div>
        </>
      )}
    </>
  );
}

/**
 * Groups the seven per-feature attributions into the three things a farmer can act on
 * separately: nutrients they can amend, pH they can correct, and climate they cannot change.
 */
function attributionSplit(explanation) {
  const abs = (keys) =>
    explanation.contributions
      .filter((c) => keys.includes(c.feature))
      .reduce((a, c) => a + Math.abs(c.contribution), 0);

  const nutrients = abs(['N', 'P', 'K']);
  const ph = abs(['ph']);
  const climate = abs(['temperature', 'humidity', 'rainfall']);
  const total = nutrients + ph + climate || 1;

  return [
    { label: 'Soil nutrients', value: (nutrients / total) * 100, tone: 'dark' },
    { label: 'Soil pH', value: (ph / total) * 100, tone: 'gold' },
    { label: 'Climate', value: (climate / total) * 100, tone: 'hatch' },
  ];
}

/** One numbered step in the method card. */
function Step({ n, icon, title, body }) {
  return (
    <div>
      <div className="row" style={{ gap: 9, marginBottom: 8 }}>
        <span className="seedmark">{icon}</span>
        <span className="eyebrow">{n}</span>
      </div>
      <b style={{ fontSize: '0.875rem', display: 'block', marginBottom: 4 }}>{title}</b>
      <p className="tiny muted" style={{ margin: 0, lineHeight: 1.55 }}>{body}</p>
    </div>
  );
}

function LiveCard({ live }) {
  if (!live) {
    return (
      <div className="card flat" style={{ gridColumn: 'span 4' }}>
        <h3>Conditions now</h3>
        <p className="small muted" style={{ marginTop: 8, marginBottom: 0 }}>
          Live weather is unavailable right now. It is shown for context only and is never an
          input to the model.
        </p>
      </div>
    );
  }

  const c = live.current;
  return (
    <div className="card" style={{ gridColumn: 'span 4' }}>
      <div className="card-top">
        <div>
          <h2>Conditions now</h2>
          <span className="tiny muted">{c.description}</span>
        </div>
        <span className="badge neutral plain">display only</span>
      </div>

      <div className="kv">
        <div>
          <div className="k"><Thermo size={12} style={{ verticalAlign: '-2px' }} /> Temp</div>
          <div className="v">{c.temperature}°C</div>
        </div>
        <div>
          <div className="k"><Drop size={12} style={{ verticalAlign: '-2px' }} /> Humidity</div>
          <div className="v">{c.humidity}%</div>
        </div>
        <div>
          <div className="k"><Rain size={12} style={{ verticalAlign: '-2px' }} /> Rain today</div>
          <div className="v">{c.precipitation} mm</div>
        </div>
      </div>

      {live.forecast?.length > 0 && (
        <div className="dashed-top">
          <div className="eyebrow" style={{ marginBottom: 8 }}>Next 7 days</div>
          <div className="days">
            {live.forecast.map((d) => (
              <div className={`day${d.rain >= 1 ? ' wet' : ''}`} key={d.date}>
                <div className="d">
                  {new Date(d.date).toLocaleDateString('en-IN', { weekday: 'short' }).slice(0, 2)}
                </div>
                <div className="t">{Math.round(d.max)}°</div>
                <div className="r">{d.rain > 0 ? `${d.rain.toFixed(1)}` : '—'}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="tiny muted dashed-top" style={{ marginBottom: 0 }}>{live.note}</p>
    </div>
  );
}

/** Makes explicit which values actually entered the model, and where they came from. */
function ClimateCard({ weather, location }) {
  return (
    <div className="card" style={{ height: '100%' }}>
      <div className="card-top">
        <div>
          <h2>Climate used</h2>
          <span className="tiny muted">{weather.meta.source}</span>
        </div>
        <span className="badge ink plain">model input</span>
      </div>

      <div className="kv">
        <div>
          <div className="k">Avg temperature</div>
          <div className="v">{weather.temperature} °C</div>
        </div>
        <div>
          <div className="k">Avg humidity</div>
          <div className="v">{weather.humidity} %</div>
        </div>
        <div>
          <div className="k">Rainfall</div>
          <div className="v">{weather.rainfall} <span className="tiny muted">mm/mo</span></div>
        </div>
        <div>
          <div className="k">Annual rainfall</div>
          <div className="v">{weather.meta.annualRainfall} <span className="tiny muted">mm</span></div>
        </div>
      </div>

      <div className="dashed-top">
        <Prov k="Source" v={weather.meta.source} />
        <Prov k="Coordinates" v={`${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`} />
        <Prov k="Window" v={`${weather.meta.window.from} → ${weather.meta.window.to}`} />
        <Prov k="Days measured" v={weather.meta.days} />
      </div>

      <p className="tiny muted dashed-top" style={{ marginBottom: 0 }}>{weather.meta.basis}</p>
    </div>
  );
}

/** A labelled provenance row — what the number is and where it came from. */
function Prov({ k, v }) {
  return (
    <div className="row between" style={{ padding: '7px 0', gap: 12, flexWrap: 'nowrap' }}>
      <span className="tiny muted" style={{ flex: 'none' }}>{k}</span>
      <span className="tiny" style={{ textAlign: 'right', fontWeight: 500 }}>{v}</span>
    </div>
  );
}

/**
 * Soil guidance on a dark panel — the one place the interface goes near-black, to separate
 * "here is what to do" from the analysis above it.
 */
function SoilAdvice({ advice }) {
  if (!advice) return null;

  const done = advice.actions.filter((a) => a.severity === 'none').length;

  return (
    <div className="card dark" style={{ height: '100%' }}>
      <div className="card-top">
        <div>
          <h2>Soil improvement</h2>
          <span className="tiny" style={{ color: 'rgba(255,255,255,.45)' }}>for {advice.crop}</span>
        </div>
        <span style={{ fontSize: '1.05rem', fontWeight: 600 }}>
          {done}<span style={{ color: 'rgba(255,255,255,.35)' }}>/{advice.actions.length}</span>
        </span>
      </div>

      <div className="tasks">
        {advice.actions.map((a, i) => {
          const ok = a.severity === 'none';
          return (
            <div className={`task${ok ? ' done' : ''}`} key={i}>
              <div className="ic">
                {a.parameter === 'Soil pH' ? <Flask size={15} /> : <Clip size={15} />}
              </div>
              <div className="tx">
                <b>{a.parameter}</b>
                <span>{a.message}</span>
                {a.action && <p>{a.action}</p>}
              </div>
              <div className={`tick ${ok ? 'done' : 'open'}`}>{ok && <Check size={12} />}</div>
            </div>
          );
        })}
      </div>

      <p className="tiny" style={{ color: 'rgba(255,255,255,.4)', marginTop: 14, marginBottom: 0 }}>
        {advice.disclaimer}
      </p>
    </div>
  );
}
