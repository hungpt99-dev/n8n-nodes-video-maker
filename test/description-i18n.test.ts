import type { INodeProperties, INodeTypeDescription } from 'n8n-workflow';
import { VideoMaker } from '../nodes/VideoMaker/VideoMaker.node';
import en from '../locales/en.json';
import vi from '../locales/vi.json';
import enNode from '../nodes/VideoMaker/translations/en/videoMaker.json';
import viNode from '../nodes/VideoMaker/translations/vi/videoMaker.json';

type Dictionary = Record<string, string>;

const enDict = en as unknown as Dictionary;
const viDict = vi as unknown as Dictionary;
const description = new VideoMaker().description as INodeTypeDescription;
const properties = (description.properties ?? []) as INodeProperties[];

const FIELD_KEYS = ['displayName', 'description', 'placeholder'] as const;
const optionList = (property: INodeProperties) =>
  (property.options ?? []) as { value: string; name: string }[];

function flatten(values: Record<string, unknown>, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object')
      Object.assign(out, flatten(value as Record<string, unknown>, path));
    else out[path] = value as string;
  }
  return out;
}

describe('node description i18n', () => {
  it('uses resolved English text, not locale keys', () => {
    expect(description.displayName).toBe(enDict['videoMaker.displayName']);
    expect(description.description).toBe(enDict['videoMaker.description']);
    expect(description.defaults?.name).toBe(enDict['videoMaker.defaults.name']);

    for (const property of properties) {
      expect(property.displayName).toBe(
        enDict[`videoMaker.parameters.${property.name}.displayName`]
      );
      expect(property.description).toBe(
        enDict[`videoMaker.parameters.${property.name}.description`]
      );
      if (property.placeholder !== undefined) {
        expect(property.placeholder).toBe(
          enDict[`videoMaker.parameters.${property.name}.placeholder`]
        );
      }
      for (const option of optionList(property)) {
        expect(option.name).toBe(
          enDict[`videoMaker.parameters.${property.name}.options.${option.value}`]
        );
      }
    }
  });

  it('does not leak translation keys into the UI', () => {
    const uiStrings: string[] = [description.displayName, description.description];
    for (const property of properties) {
      uiStrings.push(property.displayName, property.description);
      if (property.placeholder) uiStrings.push(property.placeholder);
      for (const option of property.options ?? []) uiStrings.push(option.name);
    }
    for (const text of uiStrings) {
      expect(text).not.toMatch(/^videoMaker(?:\.|[A-Z])/);
      expect(text).not.toMatch(/^videoMaker\.parameters\./);
    }
  });

  it('keeps locale keys in sync with the node description', () => {
    const expectedKeys = new Set<string>();
    for (const property of properties) {
      const prefix = `videoMaker.parameters.${property.name}`;
      expectedKeys.add(`${prefix}.displayName`);
      expectedKeys.add(`${prefix}.description`);
      if (property.placeholder !== undefined) expectedKeys.add(`${prefix}.placeholder`);
      for (const option of optionList(property)) {
        expectedKeys.add(`${prefix}.options.${option.value}`);
      }
    }

    const localeKeys = new Set(
      Object.keys(enDict).filter((key) => key.startsWith('videoMaker.parameters.'))
    );

    expect([...localeKeys].sort()).toEqual([...expectedKeys].sort());
  });

  it('ships complete n8n translation files for every parameter and option', () => {
    for (const locale of ['en', 'vi'] as const) {
      const nodeTranslation = locale === 'en' ? enNode : viNode;
      const dict = locale === 'en' ? enDict : viDict;

      expect(nodeTranslation.header.displayName).toBe(dict['videoMaker.displayName']);
      expect(nodeTranslation.header.description).toBe(dict['videoMaker.description']);

      for (const property of properties) {
        const translated = nodeTranslation.nodeView[property.name];
        expect(translated).toBeDefined();

        for (const field of FIELD_KEYS) {
          if (property[field] === undefined) continue;
          expect(translated[field]).toBe(dict[`videoMaker.parameters.${property.name}.${field}`]);
        }

        const options = translated.options ?? {};
        for (const option of optionList(property)) {
          expect(options[option.value]).toBeDefined();
          expect(options[option.value].displayName).toBe(
            dict[`videoMaker.parameters.${property.name}.options.${option.value}`]
          );
        }
      }
    }
  });

  it('actually translates Vietnamese instead of copying English', () => {
    const enStrings = flatten(enNode as unknown as Record<string, unknown>);
    const viStrings = flatten(viNode as unknown as Record<string, unknown>);
    const translated = Object.keys(enStrings).filter((key) => enStrings[key] !== viStrings[key]);

    expect(translated.length).toBeGreaterThan(100);
    expect(viDict['videoMaker.errors.noImages']).not.toBe(enDict['videoMaker.errors.noImages']);
  });
});
