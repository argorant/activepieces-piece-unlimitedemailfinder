import { vi } from 'vitest';

export function stubFetch(respond: (request: SeenRequest, index: number) => FakeReply): SeenRequest[] {
  const seen: SeenRequest[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      const parsed = new URL(url);
      const rawBody = typeof init?.body === 'string' ? init.body : null;
      const request: SeenRequest = {
        url,
        method: (init?.method ?? 'GET').toUpperCase(),
        path: parsed.pathname,
        query: parsed.searchParams,
        headers: new Headers(init?.headers),
        body: rawBody ? JSON.parse(rawBody) : null,
      };
      seen.push(request);
      const reply = respond(request, seen.length - 1);
      return new Response(JSON.stringify(reply.body ?? {}), {
        status: reply.status ?? 200,
        headers: { 'content-type': 'application/json', ...reply.headers },
      });
    }),
  );
  return seen;
}

export function replies(list: FakeReply[]): (request: SeenRequest, index: number) => FakeReply {
  return (_request, index) => list[Math.min(index, list.length - 1)];
}

export function actionContext(propsValue: Record<string, unknown>): never {
  return Object.assign(Object.create(null), {
    auth: { type: 'SECRET_TEXT', secret_text: API_KEY },
    propsValue,
    files: {},
  });
}

export const BRAND = {
  name: 'Unlimited Email Finder',
  pkg: '@argorant/piece-unlimitedemailfinder',
  app: 'https://app.unlimitedemailfinder.com',
  keyPrefix: 'uf_',
  maxRowsFmt: '100,000',
};

export const API_BASE = 'https://app.unlimitedemailfinder.com/api/v1';

export const API_KEY = 'uf_test_key';

export const TEST_SERVER = { apiUrl: '', publicUrl: '', mintOidcToken: async (): Promise<string> => '' };

export const JOB_ID = '6f1c2b8e-3d4a-4f5b-9c7d-1e2f3a4b5c6d';

export type SeenRequest = { url: string; method: string; path: string; query: URLSearchParams; headers: Headers; body: unknown };
export type FakeReply = { status?: number; body?: unknown; headers?: Record<string, string> };
