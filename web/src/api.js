// Thin fetch wrapper. All REST calls go through the Vite proxy at /api/*,
// which strips the /api prefix and forwards to http://localhost:8020.

const TOKEN_KEY = 'mesh_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 204) return null;

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON body */
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    if (data && data.detail) {
      message =
        typeof data.detail === 'string'
          ? data.detail
          : Array.isArray(data.detail)
            ? data.detail.map((d) => d.msg || String(d)).join('; ')
            : JSON.stringify(data.detail);
    }
    throw new ApiError(message, res.status, data);
  }

  return data;
}

// WebSocket URL for a match's chat. Rides through the Vite /ws proxy.
export function chatSocketUrl(matchId) {
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  const token = encodeURIComponent(getToken() || '');
  return `${proto}://${window.location.host}/ws/chat/${matchId}?token=${token}`;
}

export function avatarUrl(seed) {
  return `https://api.dicebear.com/9.x/bottts/svg?seed=${encodeURIComponent(seed || 'mesh')}`;
}
