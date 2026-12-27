// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import world from '../../content/spec001/world.json';
import lift from '../../content/spec001/rooms/R01.json';
import edition from '../../assets-src/spec001a/room-plates.json';
import bench from '../../assets-src/spec001a/bench-plates.json';
import cityPlates from '../../assets-src/spec002/guides/room-plates.json';
import cityBench from '../../assets-src/spec002/guides/bench-plates.json';
import cityWorld from '../../content/spec002/world.json';
import cityProps from '../../assets-src/spec002/props/C01-C03.json';
import cityProps2 from '../../assets-src/spec002/props/C04-C06.json';
import cityProps3 from '../../assets-src/spec002/props/C07-C09.json';
import cityProps4 from '../../assets-src/spec002/props/C10-C12.json';
import cityLayers from '../../assets-src/spec002/images/scene-layers.json';
import cityManifest from '../../assets-src/spec002/asset-manifest.json';
import sourceIndex from '../../assets-src/source-index.json';
import { distributionSize, distributionHash } from '../../tools/distribution-sources.ts';
import editionSources from '../../src/manual/edition-sources.json';
import credits from '../../assets-src/spec007/credits.json';
import spec001Manifest from '../../assets-src/manifest.json';
import { readdirSync } from 'node:fs';
import detail from '../../assets-src/spec004/detail.json';
import { fittings } from '../../src/presentation/model-detail';

const digest = async (file: string) => createHash('sha256').update(await readFile(file)).digest('hex');

it('ships a thumbnail and a full camera render from the current Blender source for every mapped room', async () => {
  expect(edition.generator.sha256).toBe(await digest('assets-src/spec001a/render-atlas.py'));
  expect(edition.rooms.map(room => room.room)).toEqual(world.rooms.map(room => room.id));
  for (const room of edition.rooms) {
    const code = room.room.split(':')[1]!;
    const sources = [`assets-src/rooms/${code}.blend`, `content/spec001/presentation/${code}.json`];
    if (code === 'R01') {
      sources.push('content/spec001/rooms/R01.json', ...lift.mediaBindings
        .filter(asset => ['character-placement', 'background', 'midground', 'foreground'].includes(asset.use))
        .map(asset => asset.exportPath));
      sources.push('assets-src/spec004/detail.json', 'assets-src/spec004/Underworld.blend',
        ...fittings.map(fitting => fitting.exportPath));
      expect(room.sources).toContainEqual({ path: detail.master, sha256: detail.masterSha256 });
      for (const { path, sha256 } of detail.exports) expect(room.sources).toContainEqual({ path, sha256 });
    }
    expect(room.sources.map(file => file.path).sort()).toEqual(sources.sort());
    expect(room.exports.map(file => file.path)).toEqual([`public/guides/rooms/${code}.webp`, `public/guides/rooms/${code}-thumb.webp`]);
    for (const file of [...room.sources, ...room.exports]) {
      expect(await digest(file.path), file.path).toBe(distributionHash(file.path, file.sha256));
    }
  }
});

it('ships each inspection plate with its current game model, camera and editable source', async () => {
  expect(bench.specimens.map(item => item.id)).toEqual(['PR021', 'PR043', 'PR061']);
  for (const file of [bench.generator, bench.viewer]) expect(await digest(file.path)).toBe(distributionHash(file.path, file.sha256));
  for (const item of bench.specimens) {
    const room = JSON.parse(await readFile('content/spec001/rooms/' + item.room + '.json', 'utf8'));
    expect(room.mediaBindings).toContainEqual(expect.objectContaining({
      assetId: 'spec001:ASSET-' + item.id, use: 'prop-placement', exportPath: item.model.path,
    }));
    expect(item.plate.path).toBe('public/guides/bench/' + item.id + '.webp');
    for (const file of [item.source, item.model, item.plate]) expect(await digest(file.path)).toBe(distributionHash(file.path, file.sha256));
  }
});

// T138 · Iron City guide art provenance and credits.
type Record256 = { path: string; bytes: number; sha256: string };
const bytesOf = async (file: Record256) => {
  const data = await readFile(file.path);
  expect(data.length, file.path).toBe(distributionSize(file.path, file.bytes));
  expect(createHash('sha256').update(data).digest('hex'), file.path).toBe(distributionHash(file.path, file.sha256));
};
const text = (file: string) => readFile(file, 'utf8');
const shaOf = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');

it('keeps every digest in the Iron City plate register current, including style and renderer inputs', async () => {
  // A stale stylesheet digest hid in this list until T138. Any listed input that changes needs
  // node assets-src/spec002/guides/render-atlas.mjs <fresh dir> and a comparison with the register.
  expect(cityPlates.inputs.length).toBeGreaterThan(50);
  for (const file of cityPlates.inputs) await bytesOf(file);
  for (const file of cityBench.inputs) await bytesOf(file);
  // The bench register must name the plate register as it is now.
  expect(cityBench.inputs).toContainEqual(expect.objectContaining({
    path: 'assets-src/spec002/guides/room-plates.json',
    sha256: shaOf(await readFile('assets-src/spec002/guides/room-plates.json')),
  }));
});

it('matches all twelve plates, twelve thumbnails and each placed model to the registered room, prop, layer and cast files', async () => {
  const props = new Map([...cityProps.assets, ...cityProps2.assets, ...cityProps3.assets, ...cityProps4.assets].map(a => [a.assetId, a]));
  const layers = new Map(cityLayers.assets.map(a => [a.assetId, a]));
  const roster = new Map<string, { source: string; sourceSha256: string; export: string; exportSha256: string }>();
  for (const file of readdirSync('assets-src/spec002/characters').filter(name => /^roster-.*\.json$/.test(name))) {
    for (const row of JSON.parse(await text('assets-src/spec002/characters/' + file)).characters) roster.set(row.assetId, row);
  }
  const old = new Map(spec001Manifest.assets.map(a => [a.assetId, a]));
  const plates: string[] = [], thumbnails: string[] = [];
  expect(cityPlates.rooms.map(r => r.roomId)).toEqual(cityWorld.rooms.map(r => r.id));
  expect(cityPlates.rooms).toHaveLength(12);
  for (const room of cityPlates.rooms) {
    const code = room.roomId.slice(-3);
    // Room model: the placed GLB and its Blender source equal the scene-layer camera register.
    const camera = cityLayers.cameras.find(entry => entry.assetId === room.camera.assetId)!;
    expect([camera.roomId, camera.camera, camera.source, camera.model, camera.survey]).toEqual(
      [room.roomId, room.camera.name, room.camera.source, room.camera.model, room.camera.survey]);
    expect(cityManifest.assets).toContainEqual(expect.objectContaining({
      assetId: room.camera.assetId, source: room.camera.source.path, export: room.camera.model.path }));
    for (const file of [room.camera.source, room.camera.model, room.camera.survey]) await bytesOf(file);
    for (const prop of room.props) {
      const record = props.get(prop.assetId)!;
      expect([record.source, record.export, record.sourceSha256, record.exportSha256], prop.assetId).toEqual(
        [prop.source.path, prop.model.path, prop.source.sha256, prop.model.sha256]);
      await bytesOf(prop.source); await bytesOf(prop.model);
    }
    for (const layer of room.layers) {
      const record = layers.get(layer.assetId)!;
      expect([record.original.sha256, record.output.sha256, record.output.path], layer.assetId).toEqual(
        [layer.original.sha256, layer.painting.sha256, layer.painting.path]);
      await bytesOf(layer.original); await bytesOf(layer.painting);
    }
    for (const actor of room.cast) {
      const row = roster.get(actor.assetId);
      if (row) expect([row.source, row.sourceSha256, row.export, row.exportSha256], actor.assetId).toEqual(
        [actor.source.path, actor.source.sha256, actor.model.path, actor.model.sha256]);
      else {
        const entry = old.get(actor.assetId)!;
        expect(entry, actor.assetId).toBeTruthy();
        expect([entry.sources[0]!.file.sha256, entry.exports[0]!.file.sha256]).toEqual([actor.source.sha256, actor.model.sha256]);
      }
      await bytesOf(actor.source); await bytesOf(actor.model);
    }
    expect(room.exports.map(file => file.path)).toEqual([
      `public/guides/iron-city/${code}-plate.webp`, `public/guides/iron-city/${code}-thumbnail.webp`]);
    for (const file of room.exports) await bytesOf(file);
    plates.push(room.exports[0]!.sha256); thumbnails.push(room.exports[1]!.sha256);
  }
  expect(new Set(plates).size).toBe(12);
  expect(new Set(thumbnails).size).toBe(12);
});

it('ties the three bench stills to the placed models in the plate register and the shipped game', async () => {
  expect(cityBench.specimens.map(item => item.id)).toEqual(['PR026', 'PR067', 'PR105']);
  const placed = new Map(cityPlates.rooms.flatMap(room => room.props.map(prop => [prop.assetId, prop] as const)));
  for (const item of cityBench.specimens) {
    const prop = placed.get(item.assetId)!;
    expect([item.source, item.model]).toEqual([prop.source, prop.model]);
    expect(item.plate.path).toMatch(/^public\/guides\/iron-city\/bench\/[a-z-]+\.webp$/);
    for (const file of [item.source, item.model, item.plate]) await bytesOf(file);
  }
});

it('keeps the printable field sheet tied to its vector source and two letter-landscape pages', async () => {
  // Pinned from docs/evidence/spec002/T134/source.sha256. A regenerated pair (uv run
  // assets-src/spec002/guides/render-field-sheet.py) must be re-pinned here with a new review.
  expect(await digest('assets-src/spec002/guides/render-field-sheet.py')).toBe('1b539b947428e55bf489dcb5d0e3953319195b17ae331b1406cc05b4f6234c84');
  const pdf = await readFile('public/guides/iron-city-field-sheet.pdf');
  expect(shaOf(pdf)).toBe('b985eaa3788d66fe9261f590f9bd4b6313c17858b23edd6ef12106f237390d7f');
  const body = pdf.toString('latin1');
  expect(body.match(/\/Type \/Page\b(?!s)/g)).toHaveLength(2);
  expect(body).toMatch(/\/MediaBox \[ ?0 0 792 612 ?\]/);
  const source = await text('assets-src/spec002/guides/render-field-sheet.py');
  expect(source).toContain('Base build 3469dcc');
  expect(source).toContain('CC BY 4.0');
});

it('retains the original Underworld pin and links each source in the independently issued edition', async () => {
  const revision = sourceIndex.revision;
  expect(revision).toBe(editionSources.underworld);
  expect(credits.previous.originalUnderworld).toBe('1d8dc07ca4f5c74926f32c47e0e99ad9df04720e');
  expect(credits.previous.originalRetrievalGuide).toBe('138511d0fa0f7887149e9d2470bdb36b2259cfb8');
  const media = await text('public/credits/media.html');
  // The retrieval instructions were authored after the immutable media tree they name.
  // Only the guide may use its own pin. All media links must still match the index.
  const guide = 'blob/' + editionSources.ironCity + '/docs/source-retrieval.md';
  expect(media.split(guide)).toHaveLength(2);
  const split = media.indexOf('<h2 id="iron-city">');
  expect(split).toBeGreaterThan(0);
  const pins = new Set(media.slice(0, split).replace(guide, '').match(/blob\/[0-9a-f]{40}/g));
  expect([...pins]).toEqual(['blob/' + editionSources.underworld]);
  expect(await text('docs/source-retrieval.md')).toContain(revision);
  const reference = await text('src/manual/reference.ts');
  expect(reference).toContain('sources.underworld');
  expect(reference).toContain("'Edition & credits'");
});

it('ties each published Iron City path to its public commit and index', async () => {
  const reference = await text('src/manual/reference.ts');
  const pin = editionSources.ironCity;
  expect(credits.previous.originalIronCity).toBe('0d69a63dd98c3831106d2b7f394b9ff1c25ba2af');
  const { execFileSync } = await import('node:child_process');
  for (const revision of [pin, sourceIndex.revision, editionSources.wilderness]) {
    expect(execFileSync('git', ['cat-file', '-t', revision], { encoding: 'utf8' }).trim()).toBe('commit');
  }
  const index = JSON.parse(await text('assets-src/iron-city-source-index.json'));
  expect(index.revision).toBe('54ac99c3bbdd04642dccc01cc2d462df77c6e9da');
  execFileSync('git', ['merge-base', '--is-ancestor', pin, index.revision]);
  const media = (await text('public/credits/media.html')).split('<h2 id="iron-city">')[1]!;
  const links = [...media.matchAll(/blob\/([0-9a-f]{40})\/(assets-src\/spec002\/[^"]+)/g)];
  const expected = [...cityManifest.assets, ...cityManifest.additionalRenditions].map(row => row.source);
  expect(links.map(link => decodeURIComponent(link[2]!)).sort()).toEqual(expected.sort());
  const paths = new Set(index.files.map((row: { path: string }) => row.path));
  for (const [,revision,path] of links) {
    expect(revision).toBe(editionSources.ironCity);
    expect(paths.has(decodeURIComponent(path!))).toBe(true);
  }
  expect(reference).toContain('sources.ironCity');
});

it('credits both volumes to the project under the registered code, asset and third-party terms', async () => {
  const reference = await text('src/manual/reference.ts');
  for (const phrase of ['© 2026 John Capobianco and Network Quest contributors', 'Apache-2.0', 'CC BY 4.0',
    'Third-party works retain their own terms', 'credits/media.html', 'credits/notices.txt',
    'Published source for the two-realm edition', 'The frontispiece of Volume II shows a detail of the Spanning Tree Canopy',
    'Photon and the Titan return from Volume I']) {
    expect(reference.replace('Game and guides ©', '©'), phrase).toContain(phrase.replace('© ', '').replace(/^2026/, '2026'));
  }
  expect(await text('assets-src/spec002/guides/render-field-sheet.py')).toContain('Network Quest contributors');
  expect(await text('public/guides/iron-city-faq.txt')).toContain('Creative Commons Attribution 4.0 International');
  expect(await text('public/guides/network-quest-faq.txt')).toContain('Credits and version history');
  expect(cityPlates.license).toBe('CC-BY-4.0');
  expect(cityBench.license).toBe('CC-BY-4.0');
  for (const file of [...cityPlates.notices, 'NOTICE', 'LICENSE', 'THIRD_PARTY_NOTICES.md']) {
    expect((await readFile(file)).length, file).toBeGreaterThan(0);
  }
  expect(await text('LICENSE-ASSETS')).toMatch(/Attribution 4\.0/);
});
