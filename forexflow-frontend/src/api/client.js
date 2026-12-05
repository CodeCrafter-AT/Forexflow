export const API_BASE = import.meta.env.VITE_API_URL || '';

const TOKEN_KEY = 'ff_token';

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || null;
  } catch {
    return null;
  }
}

export function setToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ff-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

export async function apiFetch(path, options = {}) {
  const {
    idempotency = false,
    idempotencyKey,
    headers: customHeaders = {},
    body: rawBody,
    ...restOptions
  } = options;

  const headers = { ...customHeaders };
  const token = getToken();

  if (token && !headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  let body = rawBody;
  if (body !== undefined && body !== null) {
    if (typeof FormData !== 'undefined' && body instanceof FormData) {
      // Let the browser set multipart boundary
    } else if (typeof body === 'object' && typeof body !== 'string') {
      body = JSON.stringify(body);
      if (!headers['Content-Type'] && !headers['content-type']) {
        headers['Content-Type'] = 'application/json';
      }
    } else if (!headers['Content-Type'] && !headers['content-type']) {
      headers['Content-Type'] = 'application/json';
    }
  }

  if (idempotency && !headers['X-Idempotency-Key'] && !headers['x-idempotency-key']) {
    headers['X-Idempotency-Key'] = idempotencyKey || generateIdempotencyKey();
  }

  const url = path.startsWith('http://') || path.startsWith('https://')
    ? path
    : `${API_BASE}${path}`;

  const res = await fetch(url, {
    ...restOptions,
    headers,
    ...(body !== undefined ? { body } : {}),
  });

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = res.status === 204
    ? null
    : isJson
      ? await res.json().catch(() => null)
      : await res.text().catch(() => '');

  if (!res.ok) {
    const message =
      (data && typeof data === 'object' && (data.error || data.message)) ||
      (typeof data === 'string' && data.trim()) ||
      res.statusText ||
      `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}
