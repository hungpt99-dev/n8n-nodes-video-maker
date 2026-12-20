#!/usr/bin/env node
/**
 * Generates n8n node translation files from the canonical flat locale files.
 *
 * n8n loads community-node translations from:
 *   dist/translations/<locale>/nodes/<nodeName>.json
 * with the schema { header: { displayName, description }, nodeView: { ... } }.
 *
 * The flat keys follow the convention:
 *   videoMaker.parameters.<param>.displayName|description|placeholder
 *   videoMaker.parameters.<param>.options.<value>.name
 *
 * Run via `npm run build` (prebuild) so the generated files can never drift
 * from locales/en.json and locales/vi.json.
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const localesDir = path.join(root, 'locales');
const translationsDir = path.join(root, 'nodes', 'VideoMaker', 'translations');
const nodeName = 'videoMaker';

const PARAM_FIELD = /^videoMaker\.parameters\.([^.]+)\.(displayName|description|placeholder)$/;
const OPTION_NAME = /^videoMaker\.parameters\.([^.]+)\.options\.([^.]+)(?:\.name)?$/;

function buildTranslation(locale) {
  const dictionary = JSON.parse(fs.readFileSync(path.join(localesDir, `${locale}.json`), 'utf8'));

  const translation = {
    header: {
      displayName: dictionary['videoMaker.displayName'],
      description: dictionary['videoMaker.description'],
    },
    nodeView: {},
  };

  for (const [key, value] of Object.entries(dictionary)) {
    const field = PARAM_FIELD.exec(key);
    if (field) {
      const [, param, name] = field;
      translation.nodeView[param] = translation.nodeView[param] || {};
      translation.nodeView[param][name] = value;
      continue;
    }

    const option = OPTION_NAME.exec(key);
    if (option) {
      const [, param, optionName] = option;
      translation.nodeView[param] = translation.nodeView[param] || {};
      translation.nodeView[param].options = translation.nodeView[param].options || {};
      translation.nodeView[param].options[optionName] = {
        displayName: value,
      };
    }
  }

  return translation;
}

for (const locale of ['en', 'vi']) {
  const translation = buildTranslation(locale);
  const targetDir = path.join(translationsDir, locale);
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(
    path.join(targetDir, `${nodeName}.json`),
    `${JSON.stringify(translation, null, 2)}\n`,
    'utf8'
  );
  console.log(`generated nodes/VideoMaker/translations/${locale}/videoMaker.json`);
}
