import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../App.jsx';
import { Logo } from '../components/Art.jsx';

export default function Login() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState(params.get('new') ? 'register' : 'login');
  const [form, setForm] = useState({ name: '', phone: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = mode === 'login'
        ? await api.login({ email: form.email, password: form.password })
        : await api.register(form);
      const me = await (async () => { signIn(res.token, res.user); return api.me(); })();
      signIn(res.token, me.user, me.profile);
      navigate(me.profile ? '/recommend' : '/farm');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <div className="art">
        <img src="/img/indian-farmers.jpg" alt="Farmers preparing a paddy field" />
        <Link to="/" className="brand"><Logo /> KisanAI</Link>
        <div className="art-text">
          <h2>Right crop. Right season. Right price.</h2>
          <p>Crop advice built on your farm’s own weather, soil and water.</p>
        </div>
      </div>
      <div className="form">
        <form onSubmit={submit}>
          <h1>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
          <p className="muted">{mode === 'login' ? 'Sign in to see your crop plan.' : 'Free. Takes one minute.'}</p>
          {mode === 'register' && (
            <>
              <div className="field"><label>Your name</label><input className="input" value={form.name} onChange={set('name')} required /></div>
              <div className="field"><label>Mobile (optional)</label><input className="input" value={form.phone} onChange={set('phone')} inputMode="tel" /></div>
            </>
          )}
          <div className="field"><label>Email</label><input className="input" type="email" value={form.email} onChange={set('email')} required /></div>
          <div className="field"><label>Password</label><input className="input" type="password" value={form.password} onChange={set('password')} minLength={6} required /></div>
          {error && <div className="err">{error}</div>}
          <button className="btn sun big full" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
          <p className="small muted">
            {mode === 'login' ? 'New here? ' : 'Already have an account? '}
            <button type="button" className="switch" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? 'Create an account' : 'Sign in'}
            </button>
          </p>
          <p className="small muted">Demo: demo@vit.edu / demo1234</p>
        </form>
      </div>
    </div>
  );
}
