import { useEffect, useState, createContext, useContext } from 'react';
import { Routes, Route, Navigate, NavLink, useNavigate } from 'react-router-dom';
import { api, getToken, setToken } from './lib/api.js';
import { Bell, Gear, Logout } from './components/Icons.jsx';

import Login from './pages/Login.jsx';
import ProfilePage from './pages/Profile.jsx';
import Predict from './pages/Predict.jsx';
import History from './pages/History.jsx';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export default function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore the session on load, if a token is still valid.
  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    api
      .me()
      .then(({ user, profile }) => {
        setUser(user);
        setProfile(profile);
      })
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  const signIn = (token, user, profile = null) => {
    setToken(token);
    setUser(user);
    setProfile(profile);
  };

  const signOut = () => {
    setToken(null);
    setUser(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider value={{ user, profile, setProfile, signIn, signOut }}>
      <div className="stage">
        <div className="shell">
          {loading ? (
            <div className="spinner">Loading…</div>
          ) : (
            <>
              {user ? <Nav /> : <PlainNav />}
              <div className="shell-body">
                <Routes>
                  <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
                  <Route path="/profile" element={<Protected><ProfilePage /></Protected>} />
                  <Route path="/history" element={<Protected><History /></Protected>} />
                  <Route
                    path="/"
                    element={
                      <Protected>
                        {/* A prediction needs coordinates, so route to the profile first. */}
                        {profile ? <Predict /> : <Navigate to="/profile" replace />}
                      </Protected>
                    }
                  />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </div>
            </>
          )}
        </div>
      </div>
    </AuthContext.Provider>
  );
}

function Protected({ children }) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
}

function initials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

function Nav() {
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="nav">
      <span className="logo">Kisan<b style={{ fontWeight: 800 }}>AI</b></span>

      <nav className="nav-group">
        <NavLink to="/" end>Recommend</NavLink>
        <NavLink to="/profile">Farm Profile</NavLink>
        <NavLink to="/history">History</NavLink>
      </nav>

      <div className="nav-actions">
        <button className="icon-btn" title="Notifications" type="button"><Bell /></button>
        <button className="icon-btn" title="Settings" type="button" onClick={() => navigate('/profile')}>
          <Gear />
        </button>
        <div className="nav-user">
          <span className="avatar">{initials(user.name)}</span>
          <span className="who">
            {user.name.split(' ')[0]}
            <span>{profile?.district || profile?.state || 'No location set'}</span>
          </span>
        </div>
        <button
          className="icon-btn solid"
          title="Sign out"
          type="button"
          onClick={() => {
            signOut();
            navigate('/login');
          }}
        >
          <Logout />
        </button>
      </div>
    </header>
  );
}

function PlainNav() {
  return (
    <header className="nav">
      <span className="logo">Kisan<b style={{ fontWeight: 800 }}>AI</b></span>
    </header>
  );
}
