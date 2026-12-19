export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string>;

  constructor(
    message: string,
    options: { status: number; code: string; fields?: Record<string, string> }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status;
    this.code = options.code;
    this.fields = options.fields;
  }
}

interface ApiSuccessEnvelope<T> {
  ok: true;
  data: T;
  meta?: Record<string, unknown>;
}

interface ApiErrorEnvelope {
  ok: false;
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');

let customerCsrfToken: string | null = null;
let adminCsrfToken: string | null = null;
let anonCsrfToken: string | null = null;

function isAdminPath(path: string): boolean {
  return path.startsWith('/admin');
}

export function setCsrfToken(scope: 'customer' | 'admin' | 'anon', token: string | null): void {
  if (scope === 'admin') {
    adminCsrfToken = token;
  } else if (scope === 'customer') {
    customerCsrfToken = token;
  } else {
    anonCsrfToken = token;
  }
}

function resolveCsrfTokenForPath(path: string): string | null {
  if (isAdminPath(path)) {
    return path === '/admin/auth/login'
      ? anonCsrfToken
      : adminCsrfToken ?? anonCsrfToken;
  }
  if (
    path === '/auth/login' ||
    path === '/auth/register' ||
    path === '/auth/forgot-password' ||
    path === '/auth/reset-password'
  ) {
    return anonCsrfToken;
  }
  return customerCsrfToken ?? anonCsrfToken;
}

async function parseJsonResponse<T>(
  response: Response,
  method: string,
  path: string
): Promise<ApiSuccessEnvelope<T> | ApiErrorEnvelope> {
  const text = await response.text();
  if (!text.trim()) {
    throw new ApiError(
      `Server returned an empty or invalid response (HTTP ${response.status}) for ${method} ${path}`,
      { status: response.status || 500, code: 'INVALID_RESPONSE' }
    );
  }
  try {
    const parsed = JSON.parse(text) as unknown;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof (parsed as { ok?: unknown }).ok !== 'boolean'
    ) {
      throw new Error('Missing ok envelope');
    }
    return parsed as ApiSuccessEnvelope<T> | ApiErrorEnvelope;
  } catch {
    throw new ApiError(
      `Server returned an empty or invalid response (HTTP ${response.status}) for ${method} ${path}`,
      { status: response.status || 500, code: 'INVALID_RESPONSE' }
    );
  }
}

async function fetchFreshAnonCsrf(): Promise<string> {
  const res = await fetch(`${API_BASE_URL}/auth/csrf`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const json = await parseJsonResponse<{ csrfToken: string }>(res, 'GET', '/auth/csrf');
  if (!res.ok || !json.ok || !json.data?.csrfToken) {
    const msg = (!json.ok && json.error?.message) || 'Unable to initialize security token.';
    throw new ApiError(msg, {
      status: res.status || 500,
      code: (!json.ok && json.error?.code) || 'CSRF_INIT_FAILED',
    });
  }
  anonCsrfToken = json.data.csrfToken;
  return json.data.csrfToken;
}

async function ensureCsrfToken(path: string): Promise<string> {
  const existing = resolveCsrfTokenForPath(path);
  if (existing) {
    return existing;
  }
  return fetchFreshAnonCsrf();
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    retryCsrf?: boolean;
  } = {}
): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const method = options.method ?? 'GET';
  const mutating = method !== 'GET';

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (mutating) {
    headers['X-CSRF-Token'] = await ensureCsrfToken(normalizedPath);
  }

  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    method,
    credentials: 'include',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const parsed = await parseJsonResponse<T>(response, method, normalizedPath);

  if (!response.ok || !parsed.ok) {
    const errPayload = !parsed.ok ? parsed.error : null;

    // Auto-recover once if pre-session CSRF cookie expired/rotated
    if (response.status === 403 && errPayload?.code === 'CSRF_INVALID' && !options.retryCsrf) {
      if (isAdminPath(normalizedPath) && normalizedPath !== '/admin/auth/login') {
        const me = await apiGet<{ admin: unknown; csrfToken?: string }>('/admin/auth/me');
        if (me.csrfToken) setCsrfToken('admin', me.csrfToken);
      } else if (!isAdminPath(normalizedPath) && normalizedPath !== '/auth/login' && normalizedPath !== '/auth/register') {
        const me = await apiGet<{ customer: unknown; csrfToken?: string }>('/auth/me');
        if (me.csrfToken) setCsrfToken('customer', me.csrfToken);
      } else {
        await fetchFreshAnonCsrf();
      }
      return apiRequest<T>(normalizedPath, { ...options, retryCsrf: true });
    }

    throw new ApiError(errPayload?.message || 'Request failed.', {
      status: response.status,
      code: errPayload?.code || 'API_ERROR',
      fields: errPayload?.fields,
    });
  }

  return parsed.data;
}

export function apiGet<T>(path: string): Promise<T> {
  return apiRequest<T>(path, { method: 'GET' });
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, { method: 'POST', body });
}

export function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, { method: 'PATCH', body });
}

export function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, { method: 'PUT', body });
}

export function apiDelete<T>(path: string): Promise<T> {
  return apiRequest<T>(path, { method: 'DELETE' });
}

export async function apiUploadFile<T>(
  path: string,
  formData: FormData,
  retryCsrf = false
): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const csrfToken = await ensureCsrfToken(normalizedPath);

  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'X-CSRF-Token': csrfToken,
    },
    body: formData,
  });

  const parsed = await parseJsonResponse<T>(response, 'POST', normalizedPath);

  if (!response.ok || !parsed.ok) {
    const errPayload = !parsed.ok ? parsed.error : null;
    if (response.status === 403 && errPayload?.code === 'CSRF_INVALID' && !retryCsrf) {
      if (isAdminPath(normalizedPath)) {
        const me = await apiGet<{ admin: unknown; csrfToken?: string }>('/admin/auth/me');
        if (me.csrfToken) setCsrfToken('admin', me.csrfToken);
      } else {
        await fetchFreshAnonCsrf();
      }
      return apiUploadFile<T>(normalizedPath, formData, true);
    }
    throw new ApiError(errPayload?.message || 'Upload failed.', {
      status: response.status,
      code: errPayload?.code || 'UPLOAD_ERROR',
      fields: errPayload?.fields,
    });
  }

  return parsed.data;
}

export async function apiDownloadCsv(path: string, fallbackFilename: string): Promise<void> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'text/csv,application/json' },
  });

  if (!response.ok) {
    const errJson = await parseJsonResponse<unknown>(response, 'GET', normalizedPath);
    if (!errJson.ok && errJson.error) {
      throw new ApiError(errJson.error.message || 'Unable to export CSV.', {
        status: response.status,
        code: errJson.error.code || 'EXPORT_ERROR',
      });
    }
    throw new ApiError('Unable to export CSV.', {
      status: response.status,
      code: 'EXPORT_ERROR',
    });
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fallbackFilename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
