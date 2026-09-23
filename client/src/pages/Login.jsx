import { useState } from 'react';
import { api, setToken } from '../lib/api.js';
import { useAuth } from '../App.jsx';
import { ArrowOut, Warn } from '../components/Icons.jsx';

export default function Login() {
  const { signIn } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = mode === 'login'
        ? await api.login({ email: form.email, password: form.password })
        : await api.register(form);

      // Store the token first — fetching the profile is an authenticated request.
      setToken(res.token);

      let profile = null;
      if (res.hasProfile) profile = (await api.me()).profile ?? null;

      signIn(res.token, res.user, profile);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <div className="center" style={{ marginBottom: 30 }}>
        <h1 className="display" style={{ fontSize: 'clamp(1.9rem,4vw,2.6rem)' }}>
          Know what to <strong>sow</strong>
        </h1>
        <p className="lede" style={{ margin: '10px auto 0' }}>
          Soil analysis and local climate, turned into three crop recommendations you can see
          the reasoning behind.
        </p>
      </div>

      <div className="tabs">
        <button
          type="button"
          className={mode === 'login' ? 'on' : ''}
          onClick={() => { setMode('login'); setError(''); }}
        >
          Sign in
        </button>
        <button
          type="button"
          className={mode === 'register' ? 'on' : ''}
          onClick={() => { setMode('register'); setError(''); }}
        >
          Create account
        </button>
      </div>

      <div className="card">
        {error && <div className="note bad"><i><Warn size={15} /></i><span>{error}</span></div>}

        <form onSubmit={submit}>
          {mode === 'register' && (
            <>
              <div className="field">
                <label>Full name</label>
                <input value={form.name} onChange={set('name')} required placeholder="Your name" />
              </div>
              <div className="field">
                <label>Phone number</label>
                <input value={form.phone} onChange={set('phone')} placeholder="Optional" />
              </div>
            </>
          )}

          <div className="field">
            <label>Email</label>
            <input
              type="email" value={form.email} onChange={set('email')}
              required placeholder="you@example.com"
            />
          </div>

          <div className="field">
            <label>Password</label>
            <input
              type="password" value={form.password} onChange={set('password')}
              required minLength={6} placeholder="At least 6 characters"
            />
          </div>

          <button className="btn gold block" type="submit" disabled={busy} style={{ marginTop: 6 }}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
            {!busy && <ArrowOut size={15} />}
          </button>
        </form>
      </div>

      <p className="tiny muted center" style={{ marginTop: 18 }}>
        You will be asked for your farm location next — it determines the climate data every
        recommendation is built on.
      </p>
    </div>
  );
}
