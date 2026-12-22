#!/usr/bin/env node
/**
 * Fails when a node description contains a hardcoded user-facing string.
 *
 * User-facing fields (displayName, description, placeholder, and option names)
 * must go through the i18n helper: t('videoMaker....').
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const nodesDir = path.join(root, 'nodes');

const FIELD = /(displayName|description|placeholder|name)\s*:\s*(['"`])((?:(?!\2).)*)\2/g;
const ALLOWED_LITERAL = /^(videoMaker|main|data|[a-z0-9-]+(?:\.[a-z0-9-]+)*|file:[^'"]+|https?:\/\/[^'"]+)$/;
const IGNORED_FILES = new Set(['index.ts']);

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'translations') continue;
      files.push(...walk(full));
    } else if (entry.name.endsWith('.ts') && !IGNORED_FILES.has(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const violations = [];
for (const file of walk(nodesDir)) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, index) => {
    if (line.trim().startsWith('//') || line.trim().startsWith('*')) return;
    for (const match of line.matchAll(FIELD)) {
      const [, field, , value] = match;
      if (!value.trim()) continue;
      if (ALLOWED_LITERAL.test(value)) continue;
      if (field === 'name' && /^[a-z][a-zA-Z0-9]*$/.test(value)) continue;
      violations.push(`${path.relative(root, file)}:${index + 1} hardcoded ${field}: "${value}"`);
    }
  });
}

if (violations.length > 0) {
  console.error('Hardcoded user-facing strings found. Use t(\'videoMaker....\') instead:\n');
  for (const violation of violations) console.error(`  ${violation}`);
  process.exit(1);
}

console.log('No hardcoded user-facing strings found in nodes/.');
