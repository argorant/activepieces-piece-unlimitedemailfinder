/**
 * Input helpers for finds, ported from the n8n node. The API accepts {first_name, last_name, domain} or
 * {full_name, domain}; the domain may be a website link or an address at the company. People of a list are cleaned
 * the same way, so the same person at the same company is sent once.
 */
import { isRecord } from './client';

/** "https://www.Amazon.com/jobs", "maya@amazon.com" or "amazon.com." -> "amazon.com"; "" when it is no domain. */
export function cleanDomain(input: unknown): string {
  if (input === undefined || input === null) return '';
  let s = String(input).trim().toLowerCase();
  if (!s || s.length > 300) return '';
  if (s.includes('@')) s = s.slice(s.lastIndexOf('@') + 1);
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  s = s.split(/[/?#\s]/)[0];
  s = s.replace(/:\d+$/, '').replace(/\.$/, '');
  s = s.replace(/^www\d?\./, '');
  return /^[a-z0-9¡-￿-]+(\.[a-z0-9¡-￿-]+)+$/.test(s) ? s : '';
}

/** Letters only, no accents, lower case: "Anna-Lena Müller" -> "annalenamuller". */
export function foldName(value: unknown): string {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

/** One person at one company, the same key for every spelling of the input. */
export function personKey(name: string, domain: string): string {
  return `${cleanDomain(domain)}|${foldName(name)}`;
}

export type NameFormat = 'first_last' | 'full_name';

export type PersonInput = {
  first_name?: string;
  last_name?: string;
  full_name?: string;
  domain: string;
};

export type PersonValues = { firstName?: unknown; lastName?: unknown; fullName?: unknown; domain?: unknown };

export function nameFormatOf(value: unknown): NameFormat {
  return value === 'full_name' ? 'full_name' : 'first_last';
}

/** Builds the API body for one person, or says what is missing. */
export function readPerson(format: NameFormat, values: PersonValues): { person: PersonInput; key: string } | { missing: string } {
  const str = (v: unknown) => (v === undefined || v === null ? '' : String(v).trim());
  const domain = str(values.domain);
  if (format === 'full_name') {
    const full = str(values.fullName);
    if (!full) return { missing: 'Full Name is empty' };
    if (!domain) return { missing: 'Company Domain is empty' };
    return { person: { full_name: full, domain }, key: personKey(full, domain) };
  }
  const first = str(values.firstName);
  const last = str(values.lastName);
  if (!first) return { missing: 'First Name is empty' };
  if (!last) return { missing: 'Last Name is empty' };
  if (!domain) return { missing: 'Company Domain is empty' };
  return { person: { first_name: first, last_name: last, domain }, key: personKey(first + last, domain) };
}

/** Reads one row of a list, from the fields of the piece or a mapped object with common field names. */
export function valuesOf(row: unknown): PersonValues {
  const r = isRecord(row) ? row : {};
  const pick = (...keys: string[]) => keys.map((k) => r[k]).find((v) => v !== undefined && v !== null && String(v).trim() !== '');
  return {
    firstName: pick('first_name', 'firstName', 'first', 'First Name'),
    lastName: pick('last_name', 'lastName', 'last', 'Last Name'),
    fullName: pick('full_name', 'fullName', 'name', 'Full Name'),
    domain: pick('domain', 'company_domain', 'companyDomain', 'website', 'company_website', 'Company Domain'),
  };
}

/** Rows of a list as an array, also from a JSON text of an array. */
export function rowsOf(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim().startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return isRecord(value) ? [value] : [];
}

/** People of a list: unique by name and company, rows without a name or domain counted as skipped. */
export function readPeople(format: NameFormat, value: unknown): { people: PersonInput[]; skipped: number; firstMissing: string } {
  const seen = new Set<string>();
  const people: PersonInput[] = [];
  let skipped = 0;
  let firstMissing = '';
  rowsOf(value).forEach((row, index) => {
    const read = readPerson(format, valuesOf(row));
    if ('missing' in read) {
      skipped += 1;
      firstMissing ||= `${read.missing} on row ${index + 1}`;
      return;
    }
    if (seen.has(read.key)) {
      skipped += 1;
      return;
    }
    seen.add(read.key);
    people.push(read.person);
  });
  return { people, skipped, firstMissing };
}
