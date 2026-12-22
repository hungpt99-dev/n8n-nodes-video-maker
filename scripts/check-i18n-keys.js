#!/usr/bin/env node
/**
 * Fails when the locale files drift: every key in en.json must exist in the
 * other locales (and vice versa), and no value may be empty.
 */
const fs = require('fs');
const path = require('path');

const localesDir = path.join(__dirname, '..', 'locales');
const base = 'en';
const locales = fs
  .readdirSync(localesDir)
  .filter((file) => file.endsWith('.json'))
  .map((file) => file.replace(/\.json$/, ''));

const dictionaries = {};
for (const locale of locales) {
  dictionaries[locale] = JSON.parse(
    fs.readFileSync(path.join(localesDir, `${locale}.json`), 'utf8')
  );
}

const baseKeys = new Set(Object.keys(dictionaries[base]));
let failed = false;

for (const locale of locales) {
  if (locale === base) continue;
  const keys = new Set(Object.keys(dictionaries[locale]));
  const missing = [...baseKeys].filter((key) => !keys.has(key));
  const extra = [...keys].filter((key) => !baseKeys.has(key));
  if (missing.length) {
    failed = true;
    console.error(`${locale}.json is missing ${missing.length} key(s):`);
    for (const key of missing) console.error(`  ${key}`);
  }
  if (extra.length) {
    failed = true;
    console.error(`${locale}.json has ${extra.length} key(s) not present in ${base}.json:`);
    for (const key of extra) console.error(`  ${key}`);
  }
}

for (const locale of locales) {
  for (const [key, value] of Object.entries(dictionaries[locale])) {
    if (typeof value !== 'string' || !value.trim()) {
      failed = true;
      console.error(`${locale}.json: "${key}" has an empty value`);
    }
  }
}

if (failed) process.exit(1);
console.log(`Locale files are in sync (${locales.join(', ')}, ${baseKeys.size} keys each).`);
