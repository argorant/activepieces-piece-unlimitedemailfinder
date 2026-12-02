import { afterEach, describe, expect, test, vi } from 'vitest';
import { HttpMethod } from '@activepieces/pieces-common';
import { unlimitedEmailFinder } from '../src/index';
import { pieceAuth } from '../src/lib/auth';
import { findEmailAction } from '../src/lib/actions/find-email';
import { findListAction } from '../src/lib/actions/find-list';
import { getJobAction } from '../src/lib/actions/get-job';
import { getJobResultsAction } from '../src/lib/actions/get-job-results';
import { getAccountAction } from '../src/lib/actions/get-account';
import { customApiCallAction } from '../src/lib/actions/custom-api-call';
import { api, retryDelayMs } from '../src/lib/common/client';
import { cleanDomain, foldName, personKey, readPeople } from '../src/lib/common/input';
import { API_BASE, API_KEY, JOB_ID, TEST_SERVER, actionContext, replies, stubFetch } from './helpers';

const FOUND = { first_name: 'Maya', last_name: 'Chen', domain: 'amazon.com', email: 'maya.chen@amazon.com', status: 'found', confidence: 96, pattern: 'first.last' };
const CATCH_ALL = { first_name: 'Sam', last_name: 'Lee', domain: 'stripe.com', email: 'sam.lee@stripe.com', status: 'catch_all', confidence: 61, pattern: 'first.last' };
const NOT_FOUND = { first_name: 'Priya', last_name: 'Nair', domain: 'hubspot.com', email: null, status: 'not_found', confidence: 0, pattern: null };

function job(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: JOB_ID,
    name: 'Trade show leads',
    source: 'api',
    status: 'queued',
    waiting_reason: null,
    total: 3,
    processed: 0,
    counts: { found: 0, catch_all: 0, not_found: 0 },
    created_at: '2026-12-01T20:00:00.000Z',
    finished_at: null,
    ...overrides,
  };
}

function skipWaits(): number[] {
  const waits: number[] = [];
  vi.spyOn(api, 'sleep').mockImplementation(async (ms: number) => {
    waits.push(ms);
  });
  return waits;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('piece', () => {
  test('lists the five actions and the custom API call', () => {
    expect(Object.keys(unlimitedEmailFinder.actions()).sort()).toEqual(
      ['custom_api_call', 'find_email', 'find_list', 'get_account', 'get_job', 'get_job_results'].sort(),
    );
  });

  test('shows the brand name and the real logo', () => {
    expect(unlimitedEmailFinder.displayName).toBe('Unlimited Email Finder');
    expect(unlimitedEmailFinder.logoUrl).toBe('https://unlimitedemailfinder.com/icon.svg');
  });

  test('the network guard is on when fetch is not stubbed', async () => {
    await expect(fetch('https://app.unlimitedemailfinder.com/api/v1/account')).rejects.toThrow('must not open network connections');
  });
});

describe('auth', () => {
  test('a working key is valid and is sent as a bearer token to /account', async () => {
    const seen = stubFetch(() => ({ body: { plan: 'lite', limits: { finds_per_minute: 25 } } }));
    await expect(pieceAuth.validate?.({ auth: ` ${API_KEY} `, server: TEST_SERVER })).resolves.toEqual({ valid: true });
    expect(seen[0].url).toBe(`${API_BASE}/account`);
    expect(seen[0].headers.get('authorization')).toBe(`Bearer ${API_KEY}`);
  });

  test('a 401 is reported as a wrong key', async () => {
    stubFetch(() => ({ status: 401, body: { error: { code: 'unauthorized', message: 'Send a valid API key' } } }));
    const result = await pieceAuth.validate?.({ auth: 'uf_bad', server: TEST_SERVER });
    expect(result).toMatchObject({ valid: false, error: expect.stringContaining('wrong or was revoked') });
  });

  test('an empty key is refused without a request', async () => {
    const seen = stubFetch(() => ({ body: {} }));
    const result = await pieceAuth.validate?.({ auth: '', server: TEST_SERVER });
    expect(result?.valid).toBe(false);
    expect(seen).toHaveLength(0);
  });
});

describe('input', () => {
  test('cleanDomain takes links, addresses and plain domains', () => {
    expect(cleanDomain('https://www.Amazon.com/jobs?x=1')).toBe('amazon.com');
    expect(cleanDomain('maya@amazon.com')).toBe('amazon.com');
    expect(cleanDomain('amazon.com.')).toBe('amazon.com');
    expect(cleanDomain('not a domain')).toBe('');
  });

  test('foldName drops accents, case and other characters', () => {
    expect(foldName('Anna-Lena Müller')).toBe('annalenamuller');
    expect(personKey('Maya Chen', 'https://amazon.com')).toBe(personKey('maya', 'amazon.com') + 'chen');
  });

  test('readPeople reads mapped objects with common field names, dedupes and counts skipped rows', () => {
    const read = readPeople('first_last', [
      { first_name: 'Maya', last_name: 'Chen', domain: 'amazon.com' },
      { firstName: 'MAYA', lastName: 'Chén', website: 'https://www.amazon.com' },
      { first: 'Sam', last: 'Lee', company_domain: 'stripe.com' },
      { first_name: 'Priya', domain: 'hubspot.com' },
    ]);
    expect(read.people).toEqual([
      { first_name: 'Maya', last_name: 'Chen', domain: 'amazon.com' },
      { first_name: 'Sam', last_name: 'Lee', domain: 'stripe.com' },
    ]);
    expect(read.skipped).toBe(2);
    expect(read.firstMissing).toBe('Last Name is empty on row 4');
  });

  test('readPeople with Full Name reads full_name or name, also from JSON text', () => {
    const read = readPeople('full_name', JSON.stringify([{ full_name: 'Maya Chen', domain: 'amazon.com' }, { name: 'Sam Lee', domain: 'stripe.com' }]));
    expect(read.people).toEqual([
      { full_name: 'Maya Chen', domain: 'amazon.com' },
      { full_name: 'Sam Lee', domain: 'stripe.com' },
    ]);
  });
});

describe('find email', () => {
  test('first and last name: posts the person and returns the result with the names', async () => {
    const answer = { email: 'maya.chen@amazon.com', status: 'found', confidence: 96, pattern: 'first.last', domain: 'amazon.com', checked: '2026-12-01T10:00:00.000Z' };
    const seen = stubFetch(() => ({ body: answer }));
    const output = await findEmailAction.run(
      actionContext({ name_format: 'first_last', first_name: ' Maya ', last_name: 'Chen', full_name: 'ignored', domain: 'amazon.com' }),
    );
    expect(seen[0].method).toBe('POST');
    expect(seen[0].url).toBe(`${API_BASE}/find`);
    expect(seen[0].body).toEqual({ first_name: 'Maya', last_name: 'Chen', domain: 'amazon.com' });
    expect(output).toEqual({ first_name: 'Maya', last_name: 'Chen', ...answer, has_email: true });
  });

  test('full name: sends full_name only', async () => {
    const seen = stubFetch(() => ({ body: { email: null, status: 'not_found', confidence: 0, pattern: null, domain: 'amazon.com', checked: '2026-12-01T10:00:00.000Z' } }));
    const output = await findEmailAction.run(actionContext({ name_format: 'full_name', first_name: 'x', full_name: 'Maya Chen', domain: 'https://www.amazon.com' }));
    expect(seen[0].body).toEqual({ full_name: 'Maya Chen', domain: 'https://www.amazon.com' });
    expect(output).toMatchObject({ full_name: 'Maya Chen', email: null, status: 'not_found', has_email: false, domain: 'amazon.com' });
  });

  test('a missing name is refused before calling the API', async () => {
    const seen = stubFetch(() => ({ body: {} }));
    await expect(findEmailAction.run(actionContext({ name_format: 'first_last', first_name: 'Maya', domain: 'amazon.com' }))).rejects.toThrow('Last Name is empty');
    await expect(findEmailAction.run(actionContext({ name_format: 'full_name', full_name: 'Maya Chen', domain: ' ' }))).rejects.toThrow('Company Domain is empty');
    expect(seen).toHaveLength(0);
  });

  test('retries a 429 rate limit after Retry-After, then succeeds', async () => {
    const waits = skipWaits();
    const seen = stubFetch(
      replies([
        { status: 429, body: { error: { code: 'rate_limited', message: 'Slow down' } }, headers: { 'retry-after': '7' } },
        { body: { email: 'maya.chen@amazon.com', status: 'found', confidence: 96, pattern: 'first.last', domain: 'amazon.com' } },
      ]),
    );
    const output = await findEmailAction.run(actionContext({ first_name: 'Maya', last_name: 'Chen', domain: 'amazon.com' }));
    expect(seen).toHaveLength(2);
    expect(waits).toEqual([7000]);
    expect(output).toMatchObject({ status: 'found', has_email: true });
  });

  test('a rate limit that does not clear fails after five retries with a readable message', async () => {
    const waits = skipWaits();
    const seen = stubFetch(() => ({ status: 429, body: { error: { code: 'rate_limited', message: 'x' } }, headers: { 'retry-after': '2' } }));
    await expect(findEmailAction.run(actionContext({ first_name: 'Maya', last_name: 'Chen', domain: 'amazon.com' }))).rejects.toThrow(
      'The speed of your plan was reached',
    );
    expect(seen).toHaveLength(6);
    expect(waits).toEqual([2000, 2000, 2000, 2000, 2000]);
  });

  test('no_mail_server is not retried and keeps the API message', async () => {
    const seen = stubFetch(() => ({ status: 400, body: { error: { code: 'no_mail_server', message: 'This domain has no mail server.' } } }));
    await expect(findEmailAction.run(actionContext({ first_name: 'Maya', last_name: 'Chen', domain: 'amazon.invalid' }))).rejects.toThrow(
      'This domain has no mail server.',
    );
    expect(seen).toHaveLength(1);
  });

  test('a 502 gateway answer is retried with backoff', async () => {
    const waits = skipWaits();
    stubFetch(replies([{ status: 502, body: {} }, { body: { email: 'maya.chen@amazon.com', status: 'found', confidence: 96, pattern: 'first.last', domain: 'amazon.com' } }]));
    await expect(findEmailAction.run(actionContext({ first_name: 'Maya', last_name: 'Chen', domain: 'amazon.com' }))).resolves.toMatchObject({ status: 'found' });
    expect(waits).toEqual([1000]);
  });

  test('Retry-After is capped at 60 seconds', () => {
    expect(retryDelayMs(new Headers({ 'retry-after': '120' }), 0)).toBe(60_000);
  });
});

describe('find list', () => {
  test('starts one job for unique people, waits until done and returns filtered rows', async () => {
    skipWaits();
    const seen = stubFetch(
      replies([
        { status: 202, body: { ...job(), skipped: 0 } },
        { body: job({ status: 'running', processed: 1 }) },
        { body: job({ status: 'done', processed: 3, counts: { found: 1, catch_all: 1, not_found: 1 }, finished_at: '2026-12-01T20:00:09.000Z' }) },
        { body: { results: [FOUND, CATCH_ALL, NOT_FOUND], next_after: null } },
      ]),
    );
    const output = await findListAction.run(
      actionContext({
        name_format: 'first_last',
        people: [
          { first_name: 'Maya', last_name: 'Chen', domain: 'amazon.com' },
          { first_name: 'maya', last_name: 'chen', domain: 'www.amazon.com' },
          { first_name: 'Sam', last_name: 'Lee', domain: 'stripe.com' },
          { first_name: 'Priya', last_name: 'Nair', domain: 'hubspot.com' },
          { first_name: '', last_name: 'Nobody', domain: 'hubspot.com' },
        ],
        name: 'Trade show leads',
        statuses: ['found', 'catch_all'],
      }),
    );
    expect(seen.map((r) => `${r.method} ${r.path}`)).toEqual([
      'POST /api/v1/find/bulk',
      `GET /api/v1/jobs/${JOB_ID}`,
      `GET /api/v1/jobs/${JOB_ID}`,
      `GET /api/v1/jobs/${JOB_ID}/results`,
    ]);
    expect(seen[0].body).toEqual({
      people: [
        { first_name: 'Maya', last_name: 'Chen', domain: 'amazon.com' },
        { first_name: 'Sam', last_name: 'Lee', domain: 'stripe.com' },
        { first_name: 'Priya', last_name: 'Nair', domain: 'hubspot.com' },
      ],
      name: 'Trade show leads',
    });
    expect(output).toMatchObject({ id: JOB_ID, is_done: true, found: 1, catch_all: 1, not_found: 1, skipped: 2, results_count: 2, has_more_results: false });
    expect(output).toMatchObject({ results: [{ email: 'maya.chen@amazon.com', has_email: true }, { status: 'catch_all', has_email: true }] });
  });

  test('full name rows and the skipped count of the API add up; without waiting only the job comes back', async () => {
    const seen = stubFetch(() => ({ status: 202, body: { ...job(), skipped: 1 } }));
    const output = await findListAction.run(
      actionContext({
        name_format: 'full_name',
        people: [{ full_name: 'Maya Chen', domain: 'amazon.com' }, { full_name: 'Sam Lee', domain: 'gmail.com' }, { full_name: '', domain: 'x.com' }],
        wait_for_results: false,
      }),
    );
    expect(seen).toHaveLength(1);
    expect(seen[0].body).toEqual({ people: [{ full_name: 'Maya Chen', domain: 'amazon.com' }, { full_name: 'Sam Lee', domain: 'gmail.com' }] });
    expect(output).toMatchObject({ id: JOB_ID, is_done: false, skipped: 2, results: [] });
  });

  test('a list without usable people is refused before calling the API', async () => {
    const seen = stubFetch(() => ({ body: {} }));
    await expect(findListAction.run(actionContext({ name_format: 'first_last', people: [{ first_name: 'Maya', domain: 'amazon.com' }] }))).rejects.toThrow(
      'No people found in the list. Each person needs a first and last name (or a full name) and the company domain. Last Name is empty on row 1.',
    );
    expect(seen).toHaveLength(0);
  });

  test('refuses more than 100,000 people before calling the API', async () => {
    const seen = stubFetch(() => ({ body: {} }));
    const letters = (n: number): string => (n < 26 ? '' : letters(Math.floor(n / 26) - 1)) + String.fromCharCode(97 + (n % 26));
    const people = Array.from({ length: 100_000 + 1 }, (_, i) => ({ full_name: `Maya ${letters(i)}`, domain: 'amazon.com' }));
    await expect(findListAction.run(actionContext({ name_format: 'full_name', people }))).rejects.toThrow('up to 100,000');
    expect(seen).toHaveLength(0);
  });

  test('a job waiting for a plan stops with the reason and the job ID', async () => {
    skipWaits();
    stubFetch(
      replies([
        { status: 202, body: { ...job(), skipped: 0 } },
        { body: job({ status: 'waiting', waiting_reason: 'Free finds used up. Choose a plan to finish this list.' }) },
      ]),
    );
    await expect(findListAction.run(actionContext({ people: [FOUND] }))).rejects.toThrow(`waiting for a plan (job ${JOB_ID})`);
  });

  test('too_many_jobs is not retried', async () => {
    const seen = stubFetch(() => ({ status: 429, body: { error: { code: 'too_many_jobs', message: 'You already have 5 lists in progress.' } } }));
    await expect(findListAction.run(actionContext({ people: [FOUND] }))).rejects.toThrow('5 lists in progress');
    expect(seen).toHaveLength(1);
  });

  test('a 413 says how to split the list', async () => {
    stubFetch(() => ({ status: 413, body: { error: { code: 'too_large', message: 'Send up to 16 MB of JSON per request.' } } }));
    await expect(findListAction.run(actionContext({ people: [FOUND] }))).rejects.toThrow('Split the list into parts of up to 100,000 people.');
  });
});

describe('get job and results', () => {
  test('get job returns flat counts and the CSV URL', async () => {
    stubFetch(() => ({ body: { ...job({ status: 'done', processed: 3, counts: { found: 2, catch_all: 0, not_found: 1 } }), results_url: 'x' } }));
    const output = await getJobAction.run(actionContext({ job_id: ` ${JOB_ID} ` }));
    expect(output).toMatchObject({ id: JOB_ID, is_done: true, found: 2, not_found: 1, results_csv_url: `${API_BASE}/jobs/${JOB_ID}/results` });
  });

  test('several pages follow next_after and filter by status', async () => {
    const seen = stubFetch(
      replies([
        { body: { results: [FOUND], next_after: 999 } },
        { body: { results: [CATCH_ALL, NOT_FOUND], next_after: null } },
      ]),
    );
    const output = await getJobResultsAction.run(actionContext({ job_id: JOB_ID, all_pages: true, statuses: ['not_found'] }));
    expect(seen.map((r) => r.query.get('after'))).toEqual([null, '999']);
    expect(output).toMatchObject({ count: 1, rows_read: 3, has_more: false, results: [{ first_name: 'Priya', email: null, has_email: false }] });
  });

  test('pending rows keep status pending', async () => {
    stubFetch(() => ({ body: { results: [{ ...NOT_FOUND, status: 'pending', confidence: null }], next_after: null } }));
    const output = await getJobResultsAction.run(actionContext({ job_id: JOB_ID }));
    expect(output).toMatchObject({ results: [{ status: 'pending', confidence: null }] });
  });
});

describe('account and custom API call', () => {
  test('get account returns the account object', async () => {
    const account = { plan: 'lite', limits: { finds_per_minute: 20 }, usage: { today: 3, this_minute: 0 }, free_finds_left: 0 };
    stubFetch(() => ({ body: account }));
    await expect(getAccountAction.run(actionContext({}))).resolves.toEqual(account);
  });

  test('custom API call sends the bearer key to the API base URL', async () => {
    const seen = stubFetch(() => ({ body: { plan: 'lite' } }));
    await customApiCallAction.run(
      actionContext({ method: HttpMethod.GET, url: { url: `${API_BASE}/account` }, headers: {}, queryParams: {}, failsafe: false }),
    );
    expect(seen[0].url).toBe(`${API_BASE}/account`);
    expect(seen[0].headers.get('authorization')).toBe(`Bearer ${API_KEY}`);
  });
});
