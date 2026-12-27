// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import credits from '../../assets-src/spec007/credits.json';

const { expectedInventoryPaths, collectInventory, makeManifest, validateManifest, verifyInventory,
  verifyCreditedFiles, planClient, wildernessReaderFiles, wildernessMigration } = await import(new URL('../../tools/package-release.mjs', import.meta.url).href);
const paths = expectedInventoryPaths(true) as Record<'volumes' | 'faq' | 'pdf' | 'atlas' | 'bench' | 'illustrations', string[]>;
const all = Object.values(paths).flat();
const sha = 'e'.repeat(64);
const hashes = { client: sha, policy: sha, index: sha, schema: sha, npm: sha, composer: sha, recipe: sha,
  ledger: sha, migrations: [sha, sha], campaignMigrations: [sha, sha, sha, sha], wildernessSchema: sha, wildernessPolicy: sha, campaignPolicy: sha, campaignSchema: sha };
const web = { edition: 'commercial-web', launchGeneration: 1, migrations: Array(9).fill(sha) };
const manifest = (books: unknown) => makeManifest('1'.repeat(40), '/play/nested/game/', 'c'.repeat(40), hashes, books, true, web);
const filesIn = async (root: string) => (await readdir(root, { recursive: true, withFileTypes: true }))
  .filter(file => file.isFile()).map(file => join(file.parentPath, file.name).replaceAll('\\', '/').slice('public/'.length));

describe('EW-T208 · the ordinary campaign package', () => {
  it('lists exactly all three readers, each guide export and the six reused model paths', async () => {
    expect(paths.volumes).toEqual(credits.volumes.map(volume => volume.reader + 'index.html'));
    expect(paths.pdf.concat(paths.faq).sort()).toEqual(credits.checks.downloads.map(row => row.path.slice(7)).sort());
    expect(paths.bench).toHaveLength(18);
    expect(paths.atlas).toHaveLength(98);
    expect(paths.illustrations).toHaveLength(17);
    expect(new Set(all).size).toBe(144);
    expect(all.filter(p => p.startsWith('guides/')).sort()).toEqual((await filesIn('public/guides')).sort());
    const earlier = await Promise.all(['assets-src/spec001a/bench-plates.json', 'assets-src/spec002/guides/bench-plates.json']
      .map(async name => [...(await readFile(name, 'utf8')).matchAll(/"public\/(assets\/[^"]+\.glb)"/g)].map(m => m[1]!)));
    expect(paths.bench.filter(p => p.startsWith('assets/')).sort()).toEqual(earlier.flat().sort());
  });

  it('binds the extraction, three-volume identity, source status and issued service contract', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nq-3-guides-'));
    try {
      for (const name of all) {
        await mkdir(dirname(join(root, name)), { recursive: true });
        await writeFile(join(root, name), 'copy of ' + name);
      }
      const candidate = manifest(await collectInventory(root, new Map(), true));
      expect(candidate.releaseVersion).toMatch(/^spec007-3\.0\.0-/);
      expect(candidate.campaign.realms).toEqual(['spec001', 'spec002', 'spec007']);
      expect(candidate.database.campaignCurrent).toBe(6);
      expect(candidate.web).toEqual(web);
      expect(candidate.source).toEqual({ repository: credits.sources.project, earlierRelease: credits.sources.earlierRelease,
        index: 'credits/media.html#field-guides', status: 'source-included' });
      expect(await verifyInventory(root, candidate)).toBe(144);
      for (const change of [
        (m: typeof candidate) => { m.source.earlierRelease = m.codeRevision; },
        (m: typeof candidate) => { m.source.status = 'published'; },
        (m: typeof candidate) => { m.database.campaignCurrent = 5; },
        (m: typeof candidate) => { m.hashes.campaignMigrations.pop(); },
        (m: typeof candidate) => { m.web.migrations.pop(); },
        (m: typeof candidate) => { delete m.hashes.wildernessSchema; },
        (m: typeof candidate) => { m.campaign.realms.pop(); },
        (m: typeof candidate) => { delete m.inventory.illustrations; },
        (m: typeof candidate) => { m.inventory.illustrations.pop(); },
        (m: typeof candidate) => { m.inventory.pdf[4].path = 'guides/wilderness/answers.pdf'; },
        (m: typeof candidate) => { m.inventory.atlas[0].sha256 = sha; },
        (m: typeof candidate) => { m.inventory.faq[2] = m.inventory.faq[0]; },
        (m: typeof candidate) => { m.inventory.bench.pop(); },
      ]) {
        const changed = structuredClone(candidate);
        change(changed);
        expect(() => validateManifest(changed)).toThrow();
      }
      const foldout = join(root, 'guides/combined/iron-city-field-sheet.pdf');
      await writeFile(foldout, 'earlier sheet');
      await expect(verifyInventory(root, candidate)).rejects.toThrow('Digest mismatch');
      await rm(join(root, 'guides/wilderness/worksheets.pdf'));
      await expect(collectInventory(root, new Map(), true)).rejects.toThrow('Missing pdf');
      await rename(join(root, 'guides/wilderness'), join(root, 'moved'));
      await symlink('../moved', join(root, 'guides/wilderness'));
      await expect(collectInventory(root, new Map(), true)).rejects.toThrow('local');
    } finally { await rm(root, { recursive: true, force: true }); }
  });

  it('compares every packaged illustration, guide and Wilderness media byte to the credited sets', async () => {
    const files = [...await filesIn('public/guides'), ...await filesIn('public/assets/spec007')];
    const rows: { path: string; bytes: number; sha256: string }[] = [];
    for (const path of files) {
      const bytes = await readFile(join('public', path));
      rows.push({ path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
    }
    verifyCreditedFiles(rows, credits);
    expect(() => verifyCreditedFiles(rows.slice(1), credits)).toThrow('Credited distribution');
    rows.at(-1)!.sha256 = sha;
    expect(() => verifyCreditedFiles(rows, credits)).toThrow('Credited distribution');
  });

  it('admits only the four Vite entries and registered public media, even with a modified source list', async () => {
    const read = async (name: string) => JSON.parse(await readFile('assets-src/' + name + '.json', 'utf8'));
    const first = await read('manifest');
    const city = await read('spec002/asset-manifest');
    const wilderness = await read('spec007/inventory');
    const ref = (await read('rooms/R01-animation-parity')).exportStructure['R01.glb'];
    const entries = Object.fromEntries(['index.html', ...paths.volumes].map((name, i) =>
      [name, { isEntry: true, file: 'assets/book' + i + '-abcdefgh.js' }]));
    const plan = () => planClient(first, ref, entries, true, city, true, undefined, true, wilderness);
    const products = plan();
    for (const path of [...all, ...await filesIn('public/assets/spec007')]) expect(products.has(path), path).toBe(true);
    for (const path of ['guides/wilderness/cover.webp', 'guides/wilderness/answers.pdf']) expect(products.has(path)).toBe(false);
    entries['tests/e2e/index.html'] = entries['index.html']!;
    expect(plan).toThrow('Only the game and three reader entries');
    delete entries['tests/e2e/index.html'];
    for (const path of ['spec007/images/backups/photo.webp', 'spec007/props/../test.glb', 'spec007/images/session.sqlite', 'spec008/wrong.mp3']) {
      wilderness.additional.push({ export: 'public/assets/' + path });
      expect(plan).toThrow('Unapproved Wilderness media');
      wilderness.additional.pop();
    }
    delete entries['manual/wilderness/index.html'];
    expect(plan).toThrow('Missing Wilderness volume');
  });

  it('includes the private reader dependency chain without installing the local write fixture', async () => {
    const files = new Set<string>(wildernessReaderFiles);
    for (const name of ['server/src/SaveRepository.php', ...files]) {
      const text = await readFile(name, 'utf8');
      for (const hit of text.matchAll(/__DIR__\s*\.\s*'\/(Wilderness\w+\.php)'/g)) expect(files).toContain('server/src/' + hit[1]);
    }
    expect(files).toContain('server/src/Routes/Wilderness.php');
    expect(files).toContain('server/src/Operations/WildernessRecovery.php');
    expect(wildernessMigration).toBe('server/migrations/wilderness/006_issued.sql');
    expect([...files].join(' ')).not.toMatch(/WildernessLocalSchema|006_wilderness_choices/);
  });
});
