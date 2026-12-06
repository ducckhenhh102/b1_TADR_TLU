const AUTH_REFRESH_BYPASS_PATHS = new Set([
  '/api/auth/refresh',
  '/api/auth/login',
  '/api/auth/register',
]);

export class ApiError extends Error {
  constructor(status, message, code = 'API_ERROR', details = undefined) {
    super(message || 'Request failed');
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const apiConfig = {
  baseUrl: '',
  onUnauthorized: undefined,
};

let refreshPromise = null;

export function configureApi(config = {}) {
  if ('baseUrl' in config) {
    apiConfig.baseUrl = config.baseUrl ? String(config.baseUrl).replace(/\/+$/, '') : '';
  }
  if ('onUnauthorized' in config) {
    apiConfig.onUnauthorized =
      typeof config.onUnauthorized === 'function' ? config.onUnauthorized : undefined;
  }
}

function normalizePath(path) {
  const withoutOrigin = String(path || '').replace(/^https?:\/\/[^/]+/i, '');
  return withoutOrigin.split('?')[0];
}

function resolveUrl(path) {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${apiConfig.baseUrl}${normalizedPath}`;
}

function isPlainJsonBody(body) {
  if (body === undefined || body === null) return false;
  if (typeof FormData !== 'undefined' && body instanceof FormData) return false;
  if (typeof Blob !== 'undefined' && body instanceof Blob) return false;
  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) return false;
  if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) return false;
  return typeof body === 'object' || typeof body === 'string';
}

async function parseResponseBody(response) {
  if (response.status === 204) {
    return null;
  }
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function toApiError(response) {
  const data = await parseResponseBody(response);
  if (data && typeof data === 'object' && data.error) {
    return new ApiError(
      response.status,
      data.error.message || response.statusText || 'Request failed',
      data.error.code || 'API_ERROR',
      data.error.details,
    );
  }
  const message =
    typeof data === 'string' && data.trim()
      ? data.trim()
      : data?.message || response.statusText || 'Request failed';
  return new ApiError(response.status, message, data?.code || 'API_ERROR');
}

async function refreshAccessSession() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const response = await fetch(resolveUrl('/api/auth/refresh'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        const error = await toApiError(response);
        apiConfig.onUnauthorized?.();
        throw error;
      }
      return parseResponseBody(response);
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export async function apiRequest(path, options = {}) {
  const { headers: customHeaders = {}, body, _retried = false, ...restOptions } = options;
  const headers = { ...customHeaders };
  let preparedBody = body;

  if (isPlainJsonBody(body)) {
    if (!Object.keys(headers).some((key) => key.toLowerCase() === 'content-type')) {
      headers['Content-Type'] = 'application/json';
    }
    if (typeof body !== 'string') {
      preparedBody = JSON.stringify(body);
    }
  }

  const response = await fetch(resolveUrl(path), {
    ...restOptions,
    credentials: 'include',
    headers,
    ...(preparedBody !== undefined ? { body: preparedBody } : {}),
  });

  const normalizedPath = normalizePath(path);
  if (
    response.status === 401 &&
    !_retried &&
    !AUTH_REFRESH_BYPASS_PATHS.has(normalizedPath)
  ) {
    await refreshAccessSession();
    return apiRequest(path, { ...options, _retried: true });
  }

  if (!response.ok) {
    throw await toApiError(response);
  }

  return parseResponseBody(response);
}
