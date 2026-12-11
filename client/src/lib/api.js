const TOKEN_KEY = 'crop_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

/** Forget the farmer data kept for offline use, so the next person on this phone cannot see it. */
export function clearOfflineData() {
  if ('caches' in window) caches.delete('kisan-user-data').catch(() => {});
}

export function logout() {
  setToken(null);
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error(navigator.onLine === false
      ? 'You are offline. Connect to the internet and try again.'
      : 'Could not reach KisanAI. Check your connection and try again.');
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    // Non-JSON response (e.g. a proxy error) — fall through to the status check.
  }

  if (!res.ok) {
    if (res.status === 401) setToken(null);
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  register: (body) => request('/auth/register', { method: 'POST', body, auth: false }),
  login: (body) => request('/auth/login', { method: 'POST', body, auth: false }),
  me: () => request('/auth/me'),
  alerts: () => request('/auth/alerts'),
  alertsOn: (body) => request('/auth/alerts', { method: 'PUT', body }),
  alertsOff: () => request('/auth/alerts', { method: 'DELETE' }),
  deleteAccount: (password) => request('/auth/me', { method: 'DELETE', body: { password } }),

  getProfile: () => request('/profile'),
  saveProfile: (body) => request('/profile', { method: 'PUT', body }),
  searchPlaces: (q) => request(`/profile/places?q=${encodeURIComponent(q)}`),
  reverseGeocode: (lat, lon) => request(`/profile/reverse?latitude=${lat}&longitude=${lon}`),
  currentWeather: () => request('/profile/weather'),

  meta: () => request('/predict/meta'),
  predict: (body) => request('/predict', { method: 'POST', body }),
  customize: (id, body) => request(`/predict/${id}/customize`, { method: 'POST', body }),
  explainCrop: (id, crop) => request(`/predict/${id}/explain/${crop}`),
  history: () => request('/predict/history'),
  result: (id) => request(`/predict/${id}`),
  remove: (id) => request(`/predict/${id}`, { method: 'DELETE' }),
  feedback: (id, body) => request(`/predict/${id}/feedback`, { method: 'PUT', body }),
  prices: () => request('/predict/market/prices'),

  admin: {
    meta: () => request('/admin/meta'),
    outlooks: () => request('/admin/outlooks'),
    createOutlook: (body) => request('/admin/outlooks', { method: 'POST', body }),
    updateOutlook: (id, body) => request(`/admin/outlooks/${id}`, { method: 'PUT', body }),
    sendOutlookAlert: (id) => request(`/admin/outlooks/${id}/alert`, { method: 'POST' }),
    deleteOutlook: (id) => request(`/admin/outlooks/${id}`, { method: 'DELETE' }),
    users: (q) => request(`/admin/users?q=${encodeURIComponent(q)}`),
    feedback: () => request('/admin/feedback'),
    districts: (state) => request(`/admin/districts?state=${encodeURIComponent(state)}`),
    plans: () => request('/admin/contingency'),
    createPlan: (body) => request('/admin/contingency', { method: 'POST', body }),
    updatePlan: (id, body) => request(`/admin/contingency/${id}`, { method: 'PUT', body }),
    deletePlan: (id) => request(`/admin/contingency/${id}`, { method: 'DELETE' }),
    setRole: (id, role) => request(`/admin/users/${id}/role`, { method: 'PATCH', body: { role } }),
  },
};
