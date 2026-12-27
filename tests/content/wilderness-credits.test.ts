// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import credits from '../../assets-src/spec007/credits.json';
import release from '../../docs/evidence/spec007/T006/readback.json';
import sources from '../../src/manual/edition-sources.json';

const sha = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
const text = (path: string) => readFileSync(path, 'utf8');
const media = text('public/credits/media.html');

function file(path: string) {
  const data = readFileSync(path);
  // Canonical object key order in the independently generated Python digest.
  return { bytes: data.length, path, sha256: sha(data) };
}

function pathsIn(directory: string) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter(entry => !entry.isDirectory())
    .map(entry => join(entry.parentPath, entry.name).replaceAll('\\', '/'));
}

function checkFiles(paths: string[], set: { files: number; bytes: number; sha256: string }) {
  const rows = paths.sort().map(file);
  expect(rows.length).toBe(set.files);
  expect(rows.reduce((sum, row) => sum + row.bytes, 0)).toBe(set.bytes);
  expect(sha(JSON.stringify(rows))).toBe(set.sha256);
}

it('restores the exact earlier public credit page around the three-realm additions', () => {
  const head = '<a href="#field-guides">Field guides</a> · <a href="#wilderness">Wilderness media</a> · ';
  const chapter = '<h2 id="field-guides">';
  expect(media.split(head)).toHaveLength(2);
  expect(media.split(chapter)).toHaveLength(2);
  const cover = 'Levels 1 and 2 share this picture. The Level 3 checkout uses a JPEG copy of The Kit and the Castle, '
    + 'the Arcade cover by John Capobianco and Network Quest contributors with OpenAI image generation. '
    + 'The Field guides section links to its artwork and credits.';
  expect(media).toContain(cover);
  const previous = media.split(chapter)[0]!.replace(head, '')
    .replace(cover, 'It is the only product image the project has: there is no separate Level 2 product image.')
    .replace(/<style id="campaign-style">[^<]*<\/style>/, '') + '</main></body></html>\n';
  expect(sha(previous)).toBe('0aa6c411a5d4f4283032dc8ec71af6d0b5e4384f7efe73bb01918a9b54884171');
  expect(sha(text('public/credits/notices.txt'))).toBe('36f9fd14bfbed821ace2cf41b943aa2eb0844ae2d52ac72426058d6ffd35c693');
  expect(credits.sources).toEqual(sources);
  expect(sources.earlierRelease).toBe(release.public);
  expect(sources.underworld).toBe(release.inventory['assets-src/source-index.json'].revision);
  expect(sources.ironCity).toBe(release.indexed);
  for (const name of ['underworld', 'ironCity'] as const) {
    const pin = credits.previous.publicLinks[name];
    const links = media.split(sources.project + '/blob/' + sources[name] + '/').slice(1).map(s => s.split('"')[0]);
    expect(links.length).toBe(pin.references);
    expect(new Set(links).size).toBe(pin.unique);
  }
});

it('resolves every corrected credit, the standalone spoilers and all five print downloads', () => {
  expect(credits.volumes).toHaveLength(3);
  expect(credits.checks.downloads).toHaveLength(8);
  for (const row of credits.checks.downloads) {
    expect(file(row.path)).toEqual(row);
    expect(media).toContain('href="../' + row.path.slice('public/'.length) + '"');
    expect(media).toContain(row.sha256);
  }
  for (const row of credits.checks.creditCorrections) expect(file(row.path)).toEqual(row);
  for (const path of ['public/credits/media.html', 'public/credits/notices.txt', 'public/guides/wilderness/faq.txt',
    ...credits.checks.creditCorrections.map(row => row.path)]) {
    expect(text(path), path).not.toMatch(/github\.com\/automateyournetwork\/Network-Quest(?!-Source)/);
  }
  expect(media).toContain(sources.project + '/blob/' + sources.wilderness + '/assets-src/wilderness-source-index.json');
  const paths = media.split(sources.project + '/blob/' + sources.wilderness + '/').slice(1)
    .map(link => decodeURIComponent(link.split('"')[0]!));
  expect(paths).toHaveLength(556);
  expect(new Set(paths).size).toBe(472);
  expect(paths).toContain('assets-src/arcade/README.md');
  expect(media).toContain('Game source for all three worlds');
  expect(media).not.toMatch(/not been published|Local review edition|awaits publication/);
});

it('includes the cast, chapter text and Back navigation in the credited reader digest', () => {
  // The distribution selector is independent of the contents of the books.
  const inputs = [...pathsIn('src/manual'), ...pathsIn('manual'), 'src/ui/credits.ts']
    .filter(path => path !== 'src/manual/edition.ts');
  checkFiles(inputs, credits.checks.reader);
  expect(media).toContain(credits.checks.reader.sha256);
  for (const volume of credits.volumes) {
    const section = media.split('href="../' + volume.reader + '#colophon"')[1]?.split('</section>')[0];
    expect(section).toContain('<code>' + volume.editionSource + '</code>');
  }
});

it('binds all guide files and Wilderness exports to the credited edition', () => {
  checkFiles(pathsIn('public/guides'), credits.checks.guideFiles);
  checkFiles(pathsIn('public/assets/spec007'), credits.checks.wildernessFiles);
  expect(media).toContain(credits.checks.guideFiles.sha256);
  for (const path of ['images/volume3/frontispiece-a.png', 'images/runes.svg', 'images/regions/region-7.svg',
    'images/variants/echo-the-bat-ipv6.png', 'characters/W05.blend']) {
    expect(media).toContain('assets-src/spec007/' + path);
  }
  expect(media).not.toMatch(/wilderness\/(?:cover\.webp|answers\.pdf)|volume3\/frontispiece-[bc]\.png/);
});
