// Copy rules for every text a user or an AI agent reads: no long dashes, no supplier, data source or other brand
// names, no credit or quota talk, no per-day or per-month numbers, no durations, no prices, no "Label: text"
// sentences, unlimited-first. Checks the piece metadata (actions, props, auth, AI descriptions), the error texts in
// the source, README and package.json.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { unlimitedEmailFinder } from '../src/index';
import { friendlyMessage } from '../src/lib/common/client';
import { BRAND } from './helpers';

const root = path.join(__dirname, '..');

function strings(value: unknown, out: string[] = [], seen = new Set<unknown>()): string[] {
  if (typeof value === 'string') out.push(value);
  else if (value && typeof value === 'object' && !seen.has(value)) {
    seen.add(value);
    for (const v of Array.isArray(value) ? value : Object.values(value)) strings(v, out, seen);
  }
  return out;
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? sourceFiles(p) : p.endsWith('.ts') ? [p] : [];
  });
}

/** Our own texts of the piece; the Custom API Call props come from the Activepieces library and are left out. */
function pieceTexts(): string[] {
  const actions = unlimitedEmailFinder.actions();
  const own = Object.values(actions).filter((a) => a.name !== 'custom_api_call');
  return [
    unlimitedEmailFinder.displayName,
    unlimitedEmailFinder.description,
    ...strings(unlimitedEmailFinder.auth),
    ...strings(own.map((a) => ({ displayName: a.displayName, description: a.description, ai: a.aiMetadata, props: a.props }))),
  ];
}

const errorTexts = [401, 402, 404, 413, 429, 502, 503, 504, 500].flatMap((status) =>
  ['', 'too_many_jobs'].map((code) => friendlyMessage({ status, code, message: '' })),
);
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

const texts: Record<string, string> = {
  piece: pieceTexts().join('\n'),
  errors: errorTexts.join('\n'),
  source: sourceFiles(path.join(root, 'src')).map((f) => fs.readFileSync(f, 'utf8')).join('\n'),
  readme: fs.readFileSync(path.join(root, 'README.md'), 'utf8'),
  'package.json': [pkg.description, ...pkg.keywords].join('\n'),
};

const BANNED = [
  'neverbounce', 'zerobounce', 'millionverifier', 'bouncer', 'kickbox', 'debounce', 'emailable', 'reoon',
  'myemailverifier', 'clearout', 'hunter', 'snov', 'apollo api', 'voila norbert', 'findymail', 'prospeo',
  'dropcontact', 'overage', 'per day', 'a day', 'daily', 'per month', 'a month', 'monthly', 'monthly cap', 'smtp',
  'mx record', 'cache', 'quota', 'checks per', 'finds per',
];
// Company, brand and supplier names this package must never print. Kept as SHA-256 so this public file
// does not spell them out; every one- and two-word phrase of a text is hashed and looked up.
const HIDDEN = new Set([
  '34e47f78d7ac17b915c38f2c5addbb0f28187c10c79d69abc9558b29fd186da1',
  'b96b3af05b38f00b4f65880f6dba987867134ce791de04975067cbc9742f9004',
  'a422b05a81b9fa6b52eba7d7f67f8f0afde60c191f9f30636692172feb615c28',
  'f14f00693d360a564b50da14b758839fc3d7ae6653ece71ed52bd1929473a322',
  'bc9a73ba340f98d3e2ebdb2e675344b47b4e0dda95c7f336d0ac63fc6e7543ae',
  'ff17a044de83de5529afb13af695eedbfcf12f552b55c9f4338467b5fa0360f1',
  '676f7735542ca282c6107a3964f71cab5cb17ab499291eba11ad002d1ba1e804',
  '2db66b5a13e8f96512bf41047a1a1540830da1b081cf13e351a6a2cf1f2ba790',
  '812254f35da85b1aa3f663c0ab7610e0f7ea2e2dd3a567bf785b0ed19321f514',
  '868bf831c705eb3f9dc27ee73c793781dd57c254c76cb97059946f083cc976ae',
  'ff3ed7cbf694b9da51b7617e827def2dfaf824596500228573f4cd5857793b33',
  '7b7a5d83f6960f04d0922a34bd16ea727babb62029c00a63859e8b51b8e89a21',
  '2f934b37bf18abd13ee7fb522b20675d16c8ddeb27d3723f51c5b5573cee566b',
]);
function hiddenHits(lower: string): string[] {
  const words = lower.split(/[^a-z0-9]+/).filter(Boolean);
  const hits: string[] = [];
  for (let n = 1; n <= 2; n++) {
    for (let i = 0; i + n <= words.length; i++) {
      const phrase = words.slice(i, i + n).join(' ');
      if (HIDDEN.has(createHash('sha256').update(phrase).digest('hex'))) hits.push(phrase);
    }
  }
  return hits;
}
const DURATIONS = [
  /\bin (about |under |less than )?(a|one|two|\d+) (second|minute|hour)s?\b/i,
  /\bwithin (a|one|\d+) (second|minute|hour)s?\b/i,
  /\btakes? a while\b/i,
  /\binstantly\b/i,
  /\bin real time\b/i,
  /\bright away\b/i,
  /\bin seconds\b/i,
];
const CLAIMS = [/\bthe only\b/i, /\bthe first\b(?! name)/i, /\bfirst (email )?(verifier|finder)\b/i, /\bfirst public\b/i];
const PRICES = [/[$€£]\s?\d/, /\b\d+(\.\d+)? ?(usd|eur|dollars?)\b/i, /\bper (seat|user)\b/i];
const COLON_SENTENCE = /(^|\. )[A-Z][A-Za-z ]{0,30}: [A-Za-z]/;

/** The npm scope, the author address and the repo link may name the publisher; nothing else may. */
function withoutAllowedNames(text: string): string {
  return text
    .replace(/@argorant\/piece-[a-z]+/g, ' ')
    .replace(/support@argorant\.com/g, ' ')
    .replace(/github\.com\/argorant\/[\w.-]+/g, ' ');
}

/** Prose only: drops code blocks, inline code and URLs. */
function prose(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ');
}

for (const [name, text] of Object.entries(texts)) {
  describe(name, () => {
    test('no long dashes', () => {
      expect(/[\u2013\u2014]/.test(text)).toBe(false);
    });
    test('no banned names or internals', () => {
      const lower = withoutAllowedNames(text).toLowerCase();
      for (const word of BANNED) expect(new RegExp(`\\b${word}\\b`).test(lower), `"${word}" found`).toBe(false);
      expect(hiddenHits(lower), 'hidden name found').toEqual([]);
    });
    test('credits only as "no credits"', () => {
      const hits = text.toLowerCase().match(/[a-z]+ credits?\b/g) ?? [];
      for (const h of hits) expect(/^no credits?$/.test(h), `"${h}"`).toBe(true);
    });
    if (name !== 'source') {
      test('never says how long anything takes, no first or only claims, no prices', () => {
        const p = prose(text);
        for (const re of [...DURATIONS, ...CLAIMS, ...PRICES]) expect(re.test(p), `${re} found: ${(p.match(re) ?? [])[0]}`).toBe(false);
      });
    }
  });
}

test('piece texts and error texts have no "Label: text" sentences', () => {
  for (const s of [...pieceTexts(), ...errorTexts]) {
    if (s.startsWith('http')) continue;
    expect(COLON_SENTENCE.test(prose(s)), `colon sentence in "${s}"`).toBe(false);
  }
});

test('README prose has no "Label: text" sentences', () => {
  const lines = prose(texts.readme).split('\n').filter((l) => !l.startsWith('|') && !l.startsWith('#'));
  for (const l of lines) {
    const clean = l.replace(/^\s*([-*]|\d+\.)\s+/, '').replace(/\*\*/g, '');
    expect(COLON_SENTENCE.test(clean), `colon sentence in "${l}"`).toBe(false);
  }
});

test('README and piece say every plan is unlimited; README names the package', () => {
  expect(texts.readme).toMatch(/Every plan is unlimited/);
  expect(texts.readme).toContain(BRAND.pkg);
  expect(unlimitedEmailFinder.description).toMatch(/Every plan is unlimited; plans differ only in speed/);
});

test('example data uses Maya Chen at amazon.com', () => {
  expect(texts.piece + texts.readme).toMatch(/amazon\.com/);
  expect(texts.piece).not.toMatch(/example\.com|john\.doe|jane\.doe/i);
});
