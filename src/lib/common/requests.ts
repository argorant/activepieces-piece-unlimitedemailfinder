import { BILLING_URL, api, isRecord } from './client';
import { JobRow, ResultRow, jobRow, resultRow } from './rows';

async function getJob({ apiKey, jobId }: { apiKey: string; jobId: string }): Promise<JobRow> {
  const data = await api.request({ apiKey, method: 'GET', path: `/jobs/${encodeURIComponent(jobId)}` });
  return jobRow(data);
}

/**
 * Polls a job until it is done or Max Wait is over and returns it as it is then. Stops with a readable error when
 * the job failed or waits for a plan; the job ID is in both messages so the list can be read later.
 */
async function waitForJob({ apiKey, job, maxWaitSeconds, wait = api.sleep, now = Date.now }: WaitForJobParams): Promise<JobRow> {
  const deadline = now() + maxWaitSeconds * 1000;
  let current = job;
  let pause = FIRST_POLL_MS;
  for (;;) {
    if (current.status === 'failed') {
      throw new Error(
        `The list stopped and could not be finished (job ${current.id}). Send it again. If it stops again, contact Unlimited Email Finder support with the job ID.`,
      );
    }
    if (current.status === 'waiting' && current.waiting_reason) {
      throw new Error(
        `The list is waiting for a plan (job ${current.id}). ${current.waiting_reason} Every plan is unlimited and plans differ only in speed. Choose one at ${BILLING_URL}. The list then continues by itself; read it later with Get Job and Get Job Results.`,
      );
    }
    if (current.is_done || now() >= deadline) {
      return current;
    }
    await wait(Math.min(pause, Math.max(0, deadline - now())));
    const next = await getJob({ apiKey, jobId: current.id });
    current = { ...next, skipped: current.skipped };
    pause = Math.min(pause * 2, MAX_POLL_MS);
  }
}

async function getResultsPage({ apiKey, jobId, after }: { apiKey: string; jobId: string; after?: number }): Promise<ResultsPage> {
  const data = await api.request({
    apiKey,
    method: 'GET',
    path: `/jobs/${encodeURIComponent(jobId)}/results`,
    query: { format: 'json', after },
  });
  const record = isRecord(data) ? data : {};
  const rows = Array.isArray(record['results']) ? record['results'].map(resultRow) : [];
  const nextAfter = typeof record['next_after'] === 'number' ? record['next_after'] : null;
  return { results: rows, next_after: nextAfter };
}

async function collectResults({ apiKey, jobId, after, maxPages, statuses }: CollectResultsParams): Promise<CollectedResults> {
  const pages: ResultRow[][] = [];
  let cursor = after;
  let seen = 0;
  let read = 0;
  let nextAfter: number | null = null;
  do {
    const page = await getResultsPage({ apiKey, jobId, after: cursor });
    pages.push(page.results);
    seen += page.results.length;
    read += 1;
    nextAfter = page.next_after;
    cursor = nextAfter ?? undefined;
  } while (nextAfter !== null && read < maxPages);
  const all = pages.flat();
  const filtered = statuses.length === 0 ? all : all.filter((row) => statuses.includes(row.status));
  return { results: filtered, count: filtered.length, rows_read: seen, next_after: nextAfter, has_more: nextAfter !== null };
}

export const requests = { getJob, waitForJob, getResultsPage, collectResults };

export const MAX_INLINE_PAGES = 10;

const FIRST_POLL_MS = 2_000;

const MAX_POLL_MS = 15_000;

export function clampWait(value: unknown): number {
  const number = typeof value === 'number' && Number.isFinite(value) ? value : 120;
  return Math.max(5, Math.min(600, Math.round(number)));
}

type WaitForJobParams = {
  apiKey: string;
  job: JobRow;
  maxWaitSeconds: number;
  wait?: (ms: number) => Promise<void>;
  now?: () => number;
};

type CollectResultsParams = {
  apiKey: string;
  jobId: string;
  after?: number;
  maxPages: number;
  statuses: string[];
};

export type ResultsPage = {
  results: ResultRow[];
  next_after: number | null;
};

export type CollectedResults = {
  results: ResultRow[];
  count: number;
  rows_read: number;
  next_after: number | null;
  has_more: boolean;
};
