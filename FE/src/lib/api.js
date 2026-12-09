const DEFAULT_DEPLOYED_BACKEND = 'https://soter-backend.onrender.com';

export const API_BASE = (
  import.meta.env.VITE_API_BASE ||
  (typeof window !== 'undefined' && window.API_BASE) ||
  (typeof localStorage !== 'undefined' && localStorage.getItem('soter_api_base')) ||
  DEFAULT_DEPLOYED_BACKEND
).replace(/\/+$/, '');

export const HEALTH_PROXY_URL = (
  import.meta.env.VITE_PROXY_URL ||
  (typeof window !== 'undefined' && window.HEALTH_PROXY_URL) ||
  (typeof localStorage !== 'undefined' && localStorage.getItem('soter_proxy_url')) ||
  API_BASE
).replace(/\/+$/, '');

export const TOKEN_KEY = 'soter_jwt';
export const CURRENT_USER_KEY = 'current_user';
export const IMPERSONATED_COMPANY_KEY = 'impersonated_company_id';

export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || null;
}

export function setToken(token) {
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(TOKEN_KEY, token);
  }
}

export function clearToken() {
  sessionStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(TOKEN_KEY);
}

function getAuthHeaders(extra = {}) {
  const headers = { 'Content-Type': 'application/json', ...extra };
  const token = getToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function parseErrorMessage(res, fallback) {
  try {
    const data = await res.json();
    if (data && data.error) return data.error;
  } catch {
    // ignore JSON parse failure
  }
  return fallback;
}

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: getAuthHeaders(options.headers),
  });

  if (!res.ok) {
    const msg = await parseErrorMessage(res, `API request failed (${res.status})`);
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }

  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

export const api = {
  get(resource, queryParams) {
    let url = `/${resource}`;
    if (queryParams && typeof queryParams === 'object') {
      const params = new URLSearchParams();
      Object.entries(queryParams).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          params.append(key, String(value));
        }
      });
      const qs = params.toString();
      if (qs) url += `?${qs}`;
    }
    return request(url, { method: 'GET' });
  },

  getById(resource, id) {
    return request(`/${resource}/${encodeURIComponent(id)}`, { method: 'GET' });
  },

  post(resource, data) {
    return request(`/${resource}`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  put(resource, id, data) {
    return request(`/${resource}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  patch(resource, id, data) {
    return request(`/${resource}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  async delete(resource, id) {
    const res = await fetch(`${API_BASE}/${resource}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    if (res.status === 404) return {};
    if (!res.ok) {
      const msg = await parseErrorMessage(res, `API DELETE failed: ${res.status}`);
      throw new Error(msg);
    }
    const text = await res.text();
    try {
      return text ? JSON.parse(text) : {};
    } catch {
      return {};
    }
  },
};

export async function loginRequest(email, password) {
  try {
    const res = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!data.success) {
      return {
        success: false,
        error: data.error || 'Invalid email or password.',
        status: data.status,
      };
    }
    return {
      success: true,
      token: data.token,
      user: data.user,
      redirect: data.redirect || 'dashboard.html',
    };
  } catch {
    return { success: false, error: 'Network error. Please try again.' };
  }
}

export async function signupRequest({ name, email, password, role = 'junior', inviteCode }) {
  try {
    const res = await fetch(`${API_BASE}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, role, inviteCode }),
    });
    const data = await res.json();
    if (!data.success) {
      return { success: false, error: data.error || 'Signup failed.' };
    }
    return { success: true, token: data.token || null, user: data.user };
  } catch {
    return { success: false, error: 'Network error. Please try again.' };
  }
}

export async function registerCompanyRequest(payload) {
  try {
    const res = await fetch(`${API_BASE}/api/auth/register-company`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        adminPassword: payload.adminPassword || 'admin123',
      }),
    });
    const data = await res.json();
    if (!data.success) {
      return { success: false, error: data.error || 'Registration failed.' };
    }
    return { success: true, pending: true, companyId: data.companyId };
  } catch {
    return { success: false, error: 'Network error. Please try again.' };
  }
}

export async function proxyHealthCheck({ url, method = 'GET', body }) {
  const proxyPayload = { url, method: method.toUpperCase() };
  if (body && proxyPayload.method !== 'GET' && proxyPayload.method !== 'HEAD') {
    proxyPayload.body = body;
  }

  const res = await fetch(`${HEALTH_PROXY_URL}/proxy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(proxyPayload),
  });
  if (!res.ok) {
    const msg = await parseErrorMessage(res, `Proxy request failed (${res.status})`);
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return res.json();
}
