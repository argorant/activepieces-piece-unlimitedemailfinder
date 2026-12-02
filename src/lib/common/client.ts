export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor({ status, code, message }: { status: number; code: string; message: string }) {
    super(message);
    this.name = 'UnlimitedEmailFinderError';
    this.status = status;
    this.code = code;
  }
}

export function apiKeyOf(auth: unknown): string {
  const raw = typeof auth === 'string' ? auth : isRecord(auth) ? auth['secret_text'] : undefined;
  return String(raw ?? '').trim();
}

export function authHeaders(apiKey: string): Record<string, string> {
  return { Authorization: `Bearer ${apiKey}` };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function requireText({ value, label }: { value: unknown; label: string }): string {
  const text = String(value ?? '').trim();
  if (text === '') {
    throw new Error(`${label} is required.`);
  }
  return text;
}

export function numberOr(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function textOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/** How long to wait before the next try: Retry-After in seconds, else 1, 2, 4, 8 and 16 seconds. */
export function retryDelayMs(headers: Headers, attempt: number): number {
  const retryAfter = Number(headers.get('retry-after'));
  if (Number.isFinite(retryAfter) && retryAfter > 0) {
    return Math.min(retryAfter * 1000, MAX_RETRY_WAIT_MS);
  }
  return Math.min(1000 * 2 ** attempt, MAX_RETRY_WAIT_MS);
}

/** Readable message for an error answer of the API. */
export function friendlyMessage({ status, code, message }: { status: number; code: string; message: string }): string {
  if (status === 401) {
    return `The Unlimited Email Finder API key is missing, wrong or revoked. Create a key in Unlimited Email Finder under API keys (${API_KEYS_URL}) and update the connection.`;
  }
  if (status === 402) {
    return `${message || 'This account has no active plan.'} Every plan is unlimited and plans differ only in speed. Choose one at ${BILLING_URL}.`;
  }
  if (status === 429 && code === 'too_many_jobs') {
    return message || 'Too many lists are in progress. Wait for one to finish (Get Job shows its status), then send the next one.';
  }
  if (status === 429) {
    return 'The speed of your plan was reached for this minute. The step already waited and tried again. Send a whole list with Find List instead of one at a time, or move to a faster plan. Every plan is unlimited.';
  }
  if (status === 502 || status === 503 || status === 504) {
    return 'Unlimited Email Finder is busy right now. The step already waited and tried again. Run the flow again later.';
  }
  if (status === 404) {
    return `${message || 'Not found in your Unlimited Email Finder account.'} Only lists of your own account can be read. Check the job ID.`;
  }
  if (status === 413) {
    return `${message || 'The list is too large for one job.'} Split the list into parts of up to 100,000 people.`;
  }
  return message || `Unlimited Email Finder answered with HTTP ${status}.`;
}

export const api = { request, sleep };

export const APP_URL = 'https://app.unlimitedemailfinder.com';

export const BASE_URL = 'https://app.unlimitedemailfinder.com/api/v1';

export const API_KEYS_URL = 'https://app.unlimitedemailfinder.com/api-keys';

export const BILLING_URL = 'https://app.unlimitedemailfinder.com/billing';

export const DOCS_URL = 'https://unlimitedemailfinder.com/docs';

export const MAX_JOB_ROWS = 100_000;

const MAX_RETRIES = 5;

const MAX_RETRY_WAIT_MS = 60_000;

const REQUEST_TIMEOUT_MS = 150_000;

const RETRY_STATUS = new Set([502, 503, 504]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryable({ status, code }: { status: number; code: string }): boolean {
  return (status === 429 && code !== 'too_many_jobs') || RETRY_STATUS.has(status);
}

async function parseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text === '') {
    return {};
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function errorOf(data: unknown): { code: string; message: string } {
  if (isRecord(data) && isRecord(data['error'])) {
    const error = data['error'];
    return {
      code: typeof error['code'] === 'string' ? error['code'] : '',
      message: typeof error['message'] === 'string' ? error['message'].trim() : '',
    };
  }
  if (isRecord(data) && typeof data['error'] === 'string') {
    return { code: '', message: data['error'].trim() };
  }
  return { code: '', message: '' };
}

async function request({ apiKey, method, path, query, body, wait = api.sleep }: ApiRequest): Promise<unknown> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') {
      params.append(key, String(value));
    }
  }
  const search = params.toString();
  const url = `${BASE_URL}${path}${search === '' ? '' : `?${search}`}`;
  const headers: Record<string, string> = { ...authHeaders(apiKey), Accept: 'application/json', 'User-Agent': 'unlimitedemailfinder-activepieces/1.0.0' };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const data = await parseBody(response);
    if (response.ok) {
      return data;
    }
    const error = errorOf(data);
    const code = error.code || `http_${response.status}`;
    if (isRetryable({ status: response.status, code }) && attempt < MAX_RETRIES) {
      await wait(retryDelayMs(response.headers, attempt));
      continue;
    }
    throw new ApiError({ status: response.status, code, message: friendlyMessage({ status: response.status, code, message: error.message }) });
  }
}

export type ApiRequest = {
  apiKey: string;
  method: 'GET' | 'POST';
  path: string;
  query?: Record<string, string | number | undefined | null>;
  body?: unknown;
  wait?: (ms: number) => Promise<void>;
};
