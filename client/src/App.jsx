import { useEffect, useState, createContext, useContext } from 'react';
import { Routes, Route, Navigate, NavLink, Link, useNavigate } from 'react-router-dom';
import { api, getToken, setToken, clearOfflineData } from './lib/api.js';
import { LangProvider, LangSwitch, useLang } from './lib/i18n.jsx';
import { Logo } from './components/Art.jsx';
import { Logout } from './components/Icons.jsx';

import Landing from './pages/Landing.jsx';
import Login from './pages/Login.jsx';
import ProfilePage from './pages/Profile.jsx';
import Predict from './pages/Predict.jsx';
import History from './pages/History.jsx';
import Market from './pages/Market.jsx';
import SavedResult from './pages/SavedResult.jsx';
import Admin from './pages/Admin.jsx';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export default function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!getToken()) return setLoading(false);
    api.me()
      .then(({ user, profile }) => { setUser(user); setProfile(profile); })
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  const signIn = (token, u, p = null) => { clearOfflineData(); setToken(token); setUser(u); setProfile(p); };
  const signOut = () => { clearOfflineData(); setToken(null); setUser(null); setProfile(null); };

  if (loading) return <div className="loader" style={{ minHeight: '100vh', background: 'var(--bg)' }}><i /></div>;

  const guard = (el) => (user ? el : <Navigate to="/login" replace />);
  const needsFarm = (el) => guard(profile ? el : <Navigate to="/farm" replace />);

  return (
    <LangProvider>
      <AuthContext.Provider value={{ user, profile, setProfile, signIn, signOut }}>
        <Routes>
          <Route path="/" element={user ? <Navigate to="/recommend" replace /> : <Landing />} />
          <Route path="/login" element={user ? <Navigate to="/recommend" replace /> : <Login />} />
          <Route path="/farm" element={guard(<Shell><ProfilePage /></Shell>)} />
          <Route path="/recommend" element={needsFarm(<Shell><Predict /></Shell>)} />
          <Route path="/result/:id" element={guard(<Shell><SavedResult /></Shell>)} />
          <Route path="/history" element={guard(<Shell><History /></Shell>)} />
          <Route path="/market" element={guard(<Shell><Market /></Shell>)} />
          <Route path="/admin" element={guard(<Shell><Admin /></Shell>)} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthContext.Provider>
    </LangProvider>
  );
}

/** Tracks the browser's connection, for the offline notice. */
function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);
  return online;
}

function Shell({ children }) {
  const { user, profile, signOut } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  const online = useOnline();
  const items = [['/recommend', t('nav_recommend')], ['/farm', t('nav_farm')], ['/market', t('nav_market')], ['/history', t('nav_history')]];
  if (user.role === 'admin') items.push(['/admin', 'Admin']);

  return (
    <>
      <header className="topbar solid">
        <Link to="/recommend" className="brand"><Logo /> <span>Kisan<b>AI</b></span></Link>
        <nav className="links">
          {items.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
        </nav>
        <div className="bar-end">
          <LangSwitch />
          <div className="who">
            {user.name.split(' ')[0]}
            <small>{profile?.district || profile?.state || '—'}</small>
          </div>
          <button className="bar-square" title={t('logout')} onClick={() => { signOut(); navigate('/'); }}>
            <Logout size={20} />
          </button>
        </div>
      </header>
      {!online && <div className="offline-bar" role="status">{t('offline_bar')}</div>}
      <main className="page">{children}</main>
      <nav className="mobile-nav">
        {items.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
      </nav>
    </>
  );
}
