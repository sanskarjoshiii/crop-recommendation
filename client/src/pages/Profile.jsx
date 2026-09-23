import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../App.jsx';
import { Search, Crosshair, Pin, Warn, Check, ArrowOut } from '../components/Icons.jsx';

const EMPTY = {
  state: '', district: '', taluka: '', village: '', pincode: '',
  latitude: '', longitude: '', elevation: '', locationSource: 'manual',
  farmSize: 1, irrigation: 'rainfed', soilType: 'other', waterSource: '', previousCrop: '',
};

export default function ProfilePage() {
  const { profile, setProfile } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState(EMPTY);
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (profile) setForm({ ...EMPTY, ...profile });
  }, [profile]);

  const set = (k) => (e) => {
    setForm({ ...form, [k]: e.target.value });
    setSaved(false);
  };

  async function search(e) {
    e?.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true);
    setError('');
    try {
      const { results } = await api.searchPlaces(query);
      setPlaces(results);
      if (!results.length) {
        setError(`No place found for “${query}”. Try a nearby town, or enter coordinates directly.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSearching(false);
    }
  }

  function choose(p) {
    setForm({
      ...form,
      state: p.state || form.state,
      district: p.district || form.district,
      taluka: p.taluka || form.taluka,
      village: form.village || p.name,
      latitude: p.latitude,
      longitude: p.longitude,
      elevation: p.elevation ?? '',
      locationSource: 'geocoded',
    });
    setPlaces([]);
    setQuery('');
    setSaved(false);
  }

  /** Browser GPS, then reverse-geocode to fill in the administrative names. */
  function useMyLocation() {
    if (!navigator.geolocation) {
      setError('This browser cannot share your location. Search for your village instead.');
      return;
    }
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude, altitude } = pos.coords;
        const next = {
          ...form,
          latitude: Number(latitude.toFixed(6)),
          longitude: Number(longitude.toFixed(6)),
          elevation: altitude ?? form.elevation,
          locationSource: 'gps',
        };
        try {
          const { result } = await api.reverseGeocode(latitude, longitude);
          if (result) {
            next.state = result.state || next.state;
            next.district = result.district || next.district;
            next.taluka = result.taluka || next.taluka;
            next.village = next.village || result.locality || '';
            next.pincode = next.pincode || result.postcode || '';
          }
        } catch {
          // Coordinates alone are enough — the names are a convenience.
        }
        setForm(next);
        setLocating(false);
        setSaved(false);
      },
      (err) => {
        setLocating(false);
        setError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Search for your village instead, or enter coordinates.'
            : 'Could not determine your location. Search for your village instead.'
        );
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  async function save(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { profile: updated } = await api.saveProfile({
        ...form,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        farmSize: Number(form.farmSize),
      });
      setProfile(updated);
      setSaved(true);
      setTimeout(() => navigate('/'), 700);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const hasCoords = form.latitude !== '' && form.longitude !== '';

  return (
    <>
      <div className="page-top">
        <div>
          <h1 className="display">Farm <strong>profile</strong></h1>
          <p className="lede">
            Your location decides the climate data behind every recommendation, so set it as
            precisely as you can.
          </p>
        </div>

        {hasCoords && (
          <div className="figures">
            <div className="figure">
              <span className="n">{Number(form.latitude).toFixed(2)}</span>
              <span className="k"><i><Pin size={11} /></i> Latitude</span>
            </div>
            <div className="figure">
              <span className="n">{Number(form.longitude).toFixed(2)}</span>
              <span className="k"><i><Pin size={11} /></i> Longitude</span>
            </div>
          </div>
        )}
      </div>

      {error && <div className="note bad"><i><Warn size={15} /></i><span>{error}</span></div>}
      {saved && (
        <div className="note good">
          <i><Check size={15} /></i>
          <span>Profile saved. Taking you to the recommendation page…</span>
        </div>
      )}

      <form onSubmit={save}>
        <div className="grid cols-12">
          <div className="card" style={{ gridColumn: 'span 7' }}>
            <div className="card-top">
              <h2>Location</h2>
              <button className="btn ghost sm" type="button" onClick={useMyLocation} disabled={locating}>
                <Crosshair size={14} />
                {locating ? 'Locating…' : 'Use my location'}
              </button>
            </div>

            <div className="field">
              <label>Search your village, taluka or town</label>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <div className="search">
                  <Search size={16} style={{ color: 'var(--muted)', flex: 'none' }} />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="e.g. Baramati"
                    onKeyDown={(e) => e.key === 'Enter' && search(e)}
                  />
                </div>
                <button className="btn sm" type="button" onClick={search} disabled={searching}>
                  {searching ? '…' : 'Search'}
                </button>
              </div>
              <div className="hint">
                Choosing a result fills in the state, district and coordinates for you.
              </div>

              {places.length > 0 && (
                <div className="places">
                  {places.map((p, i) => (
                    <div className="place" key={i} onClick={() => choose(p)}>
                      <b>{p.name}</b>
                      <span className="small muted">
                        {' '}— {[p.taluka, p.district, p.state, p.country].filter(Boolean).join(', ')}
                      </span>
                      <div className="tiny muted">
                        {p.latitude.toFixed(4)}, {p.longitude.toFixed(4)}
                        {p.elevation != null && ` · ${p.elevation} m`}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid dashed-top" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}>
              <div className="field"><label>State</label><input value={form.state} onChange={set('state')} placeholder="Maharashtra" /></div>
              <div className="field"><label>District</label><input value={form.district} onChange={set('district')} placeholder="Pune" /></div>
              <div className="field"><label>Taluka / Tehsil</label><input value={form.taluka} onChange={set('taluka')} placeholder="Baramati" /></div>
              <div className="field"><label>Village</label><input value={form.village} onChange={set('village')} placeholder="Malegaon" /></div>
              <div className="field">
                <label>Pincode</label>
                <input value={form.pincode} onChange={set('pincode')} placeholder="413115" maxLength={6} pattern="\d{6}" />
              </div>
            </div>

            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))' }}>
              <div className="field">
                <label>Latitude *</label>
                <input type="number" step="any" value={form.latitude} onChange={set('latitude')} required placeholder="18.1517" />
              </div>
              <div className="field">
                <label>Longitude *</label>
                <input type="number" step="any" value={form.longitude} onChange={set('longitude')} required placeholder="74.5777" />
              </div>
              <div className="field">
                <label>Elevation · m</label>
                <input type="number" step="any" value={form.elevation ?? ''} onChange={set('elevation')} placeholder="552" />
              </div>
            </div>

            {hasCoords && (
              <div className="note info">
                <i><Pin size={15} /></i>
                <span>
                  Climate will be fetched for{' '}
                  <b>{Number(form.latitude).toFixed(4)}, {Number(form.longitude).toFixed(4)}</b>
                  {' — '}
                  {form.locationSource === 'gps'
                    ? 'from your device GPS'
                    : form.locationSource === 'geocoded'
                      ? 'from the place you selected'
                      : 'entered manually'}.
                </span>
              </div>
            )}
          </div>

          <div className="card" style={{ gridColumn: 'span 5' }}>
            <div className="card-top"><h2>Farm details</h2></div>

            <div className="field">
              <label>Farm size · acres</label>
              <input type="number" step="0.1" min="0.1" value={form.farmSize} onChange={set('farmSize')} />
              <div className="hint">Used to turn cost per acre into a total.</div>
            </div>

            <div className="field">
              <label>Irrigation</label>
              <select value={form.irrigation} onChange={set('irrigation')}>
                <option value="rainfed">Rainfed — no irrigation</option>
                <option value="canal">Canal</option>
                <option value="borewell">Borewell</option>
                <option value="drip">Drip</option>
                <option value="sprinkler">Sprinkler</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div className="field">
              <label>Soil type</label>
              <select value={form.soilType} onChange={set('soilType')}>
                <option value="alluvial">Alluvial</option>
                <option value="black">Black — regur</option>
                <option value="red">Red</option>
                <option value="laterite">Laterite</option>
                <option value="sandy">Sandy</option>
                <option value="clay">Clay</option>
                <option value="loamy">Loamy</option>
                <option value="other">Other / not sure</option>
              </select>
            </div>

            <div className="field">
              <label>Water source</label>
              <input value={form.waterSource} onChange={set('waterSource')} placeholder="well, river, tank…" />
            </div>

            <div className="field">
              <label>Previous crop</label>
              <input value={form.previousCrop} onChange={set('previousCrop')} placeholder="e.g. sugarcane" />
            </div>

            <div className="row end dashed-top">
              <button className="btn gold" type="submit" disabled={busy || !hasCoords}>
                {busy ? 'Saving…' : 'Save and continue'}
                {!busy && <ArrowOut size={15} />}
              </button>
            </div>
          </div>
        </div>
      </form>
    </>
  );
}
