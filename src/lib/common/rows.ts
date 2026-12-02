import { BASE_URL, isRecord, numberOr, textOrNull } from './client';

/** One person of a list, as the API returns it, plus has_email for routing. */
export function resultRow(raw: unknown): ResultRow {
  const row = isRecord(raw) ? raw : {};
  const email = textOrNull(row['email']);
  return {
    first_name: String(row['first_name'] ?? ''),
    last_name: String(row['last_name'] ?? ''),
    domain: String(row['domain'] ?? ''),
    email,
    status: String(row['status'] ?? 'pending'),
    confidence: typeof row['confidence'] === 'number' ? row['confidence'] : null,
    pattern: textOrNull(row['pattern']),
    has_email: email !== null && email !== '',
  };
}

export function jobRow(raw: unknown): JobRow {
  const job = isRecord(raw) ? raw : {};
  const counts = isRecord(job['counts']) ? job['counts'] : {};
  const id = String(job['id'] ?? '');
  return {
    id,
    name: textOrNull(job['name']),
    status: String(job['status'] ?? ''),
    waiting_reason: textOrNull(job['waiting_reason']),
    is_done: job['status'] === 'done',
    total: numberOr(job['total']),
    processed: numberOr(job['processed']),
    found: numberOr(counts['found']),
    catch_all: numberOr(counts['catch_all']),
    not_found: numberOr(counts['not_found']),
    skipped: typeof job['skipped'] === 'number' ? job['skipped'] : null,
    created_at: textOrNull(job['created_at']),
    finished_at: textOrNull(job['finished_at']),
    results_csv_url: id === '' ? null : `${BASE_URL}/jobs/${encodeURIComponent(id)}/results`,
  };
}

export const STATUSES = ['found', 'catch_all', 'not_found'];

export type ResultRow = {
  first_name: string;
  last_name: string;
  domain: string;
  email: string | null;
  status: string;
  confidence: number | null;
  pattern: string | null;
  has_email: boolean;
};

export type JobRow = {
  id: string;
  name: string | null;
  status: string;
  waiting_reason: string | null;
  is_done: boolean;
  total: number;
  processed: number;
  found: number;
  catch_all: number;
  not_found: number;
  skipped: number | null;
  created_at: string | null;
  finished_at: string | null;
  results_csv_url: string | null;
};
