import * as fs from 'fs';
import * as path from 'path';

import en from '../locales/en.json';
import vi from '../locales/vi.json';
import viNode from '../nodes/VideoMaker/translations/vi/videoMaker.json';

const translationsDir = path.join(__dirname, '..', 'nodes', 'VideoMaker', 'translations');

describe('locale files', () => {
  it('keep the same key set in English and Vietnamese', () => {
    expect(Object.keys(vi).sort()).toEqual(Object.keys(en).sort());
  });

  it('contains the documented example keys', () => {
    expect(en['videoMaker.displayName']).toBe('Video Maker');
    expect(en['videoMaker.parameters.imagesSource.options.binary']).toBe('Binary Data');
    expect(en['videoMaker.parameters.imagesSource.options.url']).toBe('URLs');
    expect(en['videoMaker.errors.noImages']).toBe('No images provided');
    expect(vi['videoMaker.errors.noImages']).toBe('Không có ảnh nào được cung cấp');
  });

  it('ships n8n translation files for both locales', () => {
    for (const locale of ['en', 'vi']) {
      const file = path.join(translationsDir, locale, 'videoMaker.json');
      expect(fs.existsSync(file)).toBe(true);
      const translation = JSON.parse(fs.readFileSync(file, 'utf8'));
      expect(translation.header.displayName).toBeTruthy();
      expect(translation.nodeView.imagesSource.displayName).toBeTruthy();
      expect(translation.nodeView.imagesSource.options.binary.displayName).toBeTruthy();
    }
  });

  it('places translations where n8n loads community packages from, after build', () => {
    const distFile = path.join(
      __dirname,
      '..',
      'dist',
      'translations',
      'vi',
      'nodes',
      'videoMaker.json'
    );
    if (!fs.existsSync(distFile)) return;

    const built = JSON.parse(fs.readFileSync(distFile, 'utf8'));
    expect(built.header.displayName).toBe(viNode.header.displayName);
    expect(built.nodeView.imagesSource.displayName).toBe(
      viNode.nodeView.imagesSource.displayName
    );
  });
});
