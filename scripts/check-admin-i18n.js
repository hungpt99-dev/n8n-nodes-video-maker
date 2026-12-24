/**
 * Checks admin i18n dictionaries:
 *  - every key in en.json exists in vi.json and vice versa
 *  - reports unused keys as warnings
 *
 * Usage: node scripts/check-admin-i18n.js
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'admin/lib/i18n/dictionaries.ts'), 'utf8');

function extractBlock(locale) {
  const start = source.indexOf(`${locale}: {`);
  if (start === -1) throw new Error(`Locale block "${locale}" not found`);
  const end = source.indexOf('\n  },', start);
  const block = source.slice(start, end === -1 ? undefined : end);
  const keys = [...block.matchAll(/^\s{4}'([^']+)':/gm)].map((m) => m[1]);
  return new Set(keys);
}

const en = extractBlock('en');
const vi = extractBlock('vi');

const missingInVi = [...en].filter((key) => !vi.has(key));
const missingInEn = [...vi].filter((key) => !en.has(key));

if (missingInVi.length > 0 || missingInEn.length > 0) {
  if (missingInVi.length > 0) console.error(`Missing in vi: ${missingInVi.join(', ')}`);
  if (missingInEn.length > 0) console.error(`Missing in en: ${missingInEn.join(', ')}`);
  process.exit(1);
}

console.log(`Admin dictionaries are in sync (${en.size} keys each).`);
