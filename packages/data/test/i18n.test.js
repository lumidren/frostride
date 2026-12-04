// Arabic: every text the shipper app, the driver app and their shared parts can show has an
// Arabic version, with the same {placeholders}, and no English is left outside t().

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setLang, strings, t, withLang } from '../src/i18n.js';
import { STATUS_LABELS, STEPS } from '../src/status.js';
import { CARGO_TYPES, TEMPS } from '../src/pricing.js';
import { REGIONS } from '../src/places.js';
import { formatDuration, formatEGP, formatPhone, formatRange, formatTemp, outOfRangeLabel } from '../src/format.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const APPS = ['shipper', 'driver', 'site'];
const SHARED = ['packages/ui/src', 'packages/data/src'];

function files(dir) {
  const out = [];
  for (const name of readdirSync(path.join(root, dir))) {
    const rel = path.join(dir, name);
    if (statSync(path.join(root, rel)).isDirectory()) out.push(...files(rel));
    else if (/\.(js|jsx)$/.test(name) && !/(^|[\\/])ar\.js$/.test(rel)) out.push(rel);
  }
  return out;
}

const unescape = (s) => s.replace(/\\(['"`\\])/g, '$1');

/** Every t('…') in a file: [text, line]. Fails on t(`…${x}…`), which no dictionary can hold. */
function keysIn(file) {
  // Comments may show examples; blank them out, keeping the line numbers.
  const src = readFileSync(path.join(root, file), 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '');
  const keys = [];
  const re = /\b(?:t|msg)\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"|`((?:\\.|[^`\\])*)`)/g;
  for (const m of src.matchAll(re)) {
    const line = src.slice(0, m.index).split('\n').length;
    if (m[3] != null && m[3].includes('${')) assert.fail(`${file}:${line} t() with \${…}: use t('… {name} …', { name })`);
    keys.push([unescape(m[1] ?? m[2] ?? m[3]), `${file}:${line}`]);
  }
  return keys;
}

const holes = (s) => new Set([...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]));
const forms = (v) => (typeof v === 'string' ? [v] : Object.values(v));

// Each app's dictionary registers itself when imported, as in the browser.
await import('../../ui/src/ar.js');
for (const app of APPS) await import(`../../../apps/${app}/src/ar.js`);
const AR = strings('ar');

test('Arabic: every text the apps show has a translation', () => {
  const missing = [];
  for (const app of APPS) {
    for (const file of [...files(`apps/${app}/src`), ...SHARED.flatMap(files)]) {
      for (const [key, where] of keysIn(file)) if (!(key in AR)) missing.push(`${where}  ${key}`);
    }
  }
  assert.deepEqual([...new Set(missing)], [], 'texts with no Arabic');
});

test('Arabic: the shared labels the server sends have a translation', () => {
  const labels = [...Object.values(STATUS_LABELS), ...STEPS.map((s) => s.label), ...Object.values(TEMPS).map((x) => x.label), ...CARGO_TYPES.map((c) => c.label), ...REGIONS];
  assert.deepEqual(labels.filter((l) => !(l in AR)), []);
});

test('Arabic: translations keep every {placeholder} and add none', () => {
  const wrong = [];
  for (const [key, value] of Object.entries(AR)) {
    const want = [...holes(key)].sort().join(',');
    // The 'other' form keeps every placeholder; the forms for one and two may write the
    // number out in words ("ساعتين"), so they may leave the count out.
    const full = typeof value === 'string' ? value : value.other;
    if ([...holes(full)].sort().join(',') !== want) wrong.push(`${key}  →  ${full}`);
    for (const f of forms(value)) if ([...holes(f)].some((h) => !holes(key).has(h))) wrong.push(`${key}  →  ${f} (adds a placeholder)`);
  }
  assert.deepEqual(wrong, []);
});

test('Arabic: no English is left in the screens outside t()', () => {
  // Brand and language names stay as they are.
  const allowed = /^(Frostride|English|العربية|OK|km|EGP|°C|Ref|GPS|PDF|WhatsApp|OpenStreetMap)$/;
  const found = [];
  for (const app of APPS) {
    for (const file of [...files(`apps/${app}/src`), ...files('packages/ui/src')].filter((f) => f.endsWith('.jsx'))) {
      const lines = readFileSync(path.join(root, file), 'utf8').split('\n');
      lines.forEach((line, i) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(line) || /console\.(warn|error|log)/.test(line)) return;
        const hits = [
          // a line of JSX text: only words and punctuation (not a style key such as WebkitLineClamp: 2,)
          ...(/^\s*[A-Z][A-Za-z0-9 ,.'’!?:;()–—-]*[a-z][A-Za-z0-9 ,.'’!?:;()–—-]*$/.test(line) && !/[a-z]\.[A-Za-z]|;\s*$|^\s*\w+:\s/.test(line) ? [line.trim()] : []),
          // >Text< on one line
          ...[...line.matchAll(/>\s*([A-Za-z][^<>{}]*[a-z][^<>{}]*)</g)].map((m) => m[1].trim()),
          // label="Text", placeholder="Text", aria-label="Text", title="Text", alt="Text"
          ...[...line.matchAll(/\b(?:label|placeholder|aria-label|title|alt|helperText|confirmLabel|cancelLabel|appName)="([^"]*[A-Za-z][^"]*)"/g)].map((m) => m[1]),
          // { label: 'Text' } in a list of options or tabs
          ...[...line.matchAll(/\b(?:label|title|hint|text|placeholder|message):\s*'([A-Z][^']*)'/g)].map((m) => m[1]),
        ].filter((h) => !allowed.test(h));
        for (const h of hits) found.push(`${file}:${i + 1}  ${h}`);
      });
    }
  }
  assert.deepEqual(found, []);
});

test('Arabic: numbers, phones and temperatures read right inside Arabic text', () => {
  withLang('ar', () => {
    assert.equal(formatEGP(2450), '⁦2,450⁩ جنيه');
    assert.equal(formatPhone('01005550101'), '⁦0100 555 0101⁩');
    assert.equal(formatTemp(-18.04), '⁦−18.0°C⁩');
    assert.equal(formatRange(2, 8), '⁦2°C⁩ إلى ⁦8°C⁩');
    assert.equal(formatDuration(1), 'دقيقة');
    assert.equal(formatDuration(5), '5 دقايق');
    assert.equal(formatDuration(45), '45 دقيقة');
    assert.equal(formatDuration(120), 'ساعتين');
    assert.equal(formatDuration(135), '2 س 15 د');
    assert.equal(outOfRangeLabel(12), 'برّه الحدود حوالي 12 دقيقة');
    assert.equal(t('Out of range for less than a minute'), 'برّه الحدود أقل من دقيقة');
  });
  setLang('en');
  assert.equal(formatEGP(2450), 'EGP 2,450');
  assert.equal(formatPhone('01005550101'), '0100 555 0101');
  assert.equal(formatDuration(135), '2 h 15 min');
  assert.equal(t('Missing text stays {x}', { x: 'English' }), 'Missing text stays English');
});
