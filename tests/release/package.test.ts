// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const { validateManifest, makeManifest, planClient, copyRegular, expectedInventoryPaths, inventoryGroups, collectInventory, verifyInventory, registeredDigests, campaignIdentity, campaignMigrations, campaignServiceFiles, wildernessMigration, wildernessReaderFiles } = await import(new URL('../../tools/package-release.mjs', import.meta.url).href);
const revision = 'a'.repeat(40);
const sha = 'b'.repeat(64);
const hashes = { client: sha, policy: sha, index: sha, schema: sha, npm: sha, composer: sha, recipe: sha, migrations: [sha, sha], ledger: sha };
const campaignHashes = { ...hashes, campaignMigrations: [sha, sha, sha], campaignPolicy: sha, campaignSchema: sha };
const example = () => makeManifest(revision, '/nested/game/', 'c'.repeat(40), structuredClone(hashes));

describe('versioned game package', () => {
  it('declares the nested API and separate readable and writable snapshots', () => {
    const m = example();
    validateManifest(m);
    expect(m.api.path).toBe('/nested/game/api/v1');
    expect(m.save.readContent).toEqual(['0.9.1', '1.0.0']);
    expect(m.save.writeContent).toEqual(['1.0.0']);
    expect(m.database.current).toBe(2);
  });
  it('binds the commercial edition, launch generation and commerce migrations to the release', () => {
    const web = { edition: 'commercial-web', launchGeneration: 1, migrations: [sha, sha, sha, sha, sha, sha] };
    const manifest = makeManifest(revision, '/nested/game/', revision, hashes, web);
    validateManifest(manifest);
    const previousWeb = { ...web, migrations: web.migrations.slice(0, 4) };
    validateManifest(makeManifest(revision, '/nested/game/', revision, hashes, previousWeb));
    expect(manifest.manifestVersion).toBe(2);
    expect(manifest.releaseVersion).not.toBe(example().releaseVersion);
    expect(() => validateManifest({ ...manifest, web: { ...web, launchGeneration: 0 } })).toThrow();
    expect(() => validateManifest({ ...manifest, web: { ...web, migrations: [sha] } })).toThrow();
    expect(() => validateManifest({ ...manifest, web: undefined })).toThrow();
  });
  it.each([
    (m: ReturnType<typeof example>) => { m.api.path = '/different/api/v1'; },
    (m: ReturnType<typeof example>) => { m.api.version = 2; },
    (m: ReturnType<typeof example>) => { m.save.writeContent = ['0.9.1']; },
    (m: ReturnType<typeof example>) => { m.save.schema = 2; },
    (m: ReturnType<typeof example>) => { m.database.current = 1; },
    (m: ReturnType<typeof example>) => { m.codeRevision = 'HEAD'; },
    (m: ReturnType<typeof example>) => { m.releaseVersion = 'spec001-other'; },
    (m: ReturnType<typeof example>) => { m.gamePath = '/../../private/'; },
    (m: ReturnType<typeof example>) => { m.hashes.policy = 'missing'; },
  ])('rejects inconsistent contracts or source provenance', change => {
    const manifest = example(); change(manifest);
    expect(() => validateManifest(manifest)).toThrow();
  });
  const file = { path: 'public/assets/audio/music/title.mp3', sha256: sha, bytes: 256 };
  const media = { assets: [{ assetId: 'spec001:ASSET-ARCH-R01', exports: [] }, { assetId: 'spec001:ASSET-MUSIC-title', exports: [{ file }] }], additionalRenditions: [] };
  const reference = { bytes: 100, sha256: sha };
  const vite = { 'manual/index.html': { isEntry: true, file: 'assets/manual-AbC12345.js' }, 'index.html': { isEntry: true, file: 'assets/index-AbC12345.js', css: ['assets/index-X2233445.css'] } };
  it('ships only registered media, production entries, the player guides and the two credit registers', () => {
    const paths = [...planClient(media, reference, vite).keys()].sort();
    expect(paths).toEqual([
      'assets/audio/music/title.mp3', 'assets/index-AbC12345.js', 'assets/index-X2233445.css', 'assets/manual-AbC12345.js',
      'assets/models/R01.glb', 'credits/media.html', 'credits/notices.txt',
      'guides/bench/PR021.webp', 'guides/bench/PR043.webp', 'guides/bench/PR061.webp',
      'guides/frontispiece.webp', 'guides/network-quest-faq.txt', 'guides/rooms/R01-thumb.webp',
      'guides/rooms/R01.webp', 'guides/titans-field-sheet.pdf', 'index.html', 'manual/index.html',
    ]);
  });
  it('pins each optional model and rejects missing, duplicate or additional exports', () => {
    const apprentice = { ...reference, path: 'public/assets/models/detail/apprentice.glb' };
    const lift = { ...reference, path: 'public/assets/models/detail/lift.glb' };
    const plan = (exports: typeof lift[]) => planClient(media, reference, vite, true, undefined, false, { license: 'CC-BY-4.0', exports });
    const allowed = plan([lift, apprentice]);
    for (const item of [lift, apprentice]) expect(allowed.get(item.path.slice(7))).toEqual(reference);
    for (const rows of [[lift], [lift, lift], [lift, apprentice, file], [apprentice, { ...lift, sha256: '' }]]) {
      expect(() => plan(rows)).toThrow();
    }
  });
  it('checks the original Canopy capture separately from the room and character counts', async () => {
    const { createHash } = await import('node:crypto');
    const { readFile } = await import('node:fs/promises');
    const record = JSON.parse(await readFile('assets-src/spec004/canopy.json', 'utf8'));
    expect(record.path).toBe('public/guides/iron-city-canopy.png');
    const data = await readFile(record.path);
    const actual = { sha256: createHash('sha256').update(data).digest('hex'), bytes: data.length };
    expect(record).toMatchObject({ ...actual, license: 'CC-BY-4.0' });
    expect(planClient(media, reference, vite, true, undefined, false, undefined, true).get(record.path.slice(7))).toEqual(actual);
    expect(planClient(media, reference, vite, false, undefined, false, undefined, true).has(record.path.slice(7))).toBe(false);
  });
  it('supports earlier game-only checkouts and requires the manual when its source is present', () => {
    const gameOnly = { 'index.html': vite['index.html'] };
    expect(planClient(media, reference, gameOnly).has('manual/index.html')).toBe(false);
    expect(() => planClient(media, reference, gameOnly, true)).toThrow('Missing player manual');
  });
  it.each(['../.env', 'assets/../../private.sqlite', 'server/config.php', 'assets/auth.json', 'assets/.local/log.js', 'assets/website.html', 'assets/session.db-wal'])('rejects an untrusted production entry %s', file => {
    expect(() => planClient(media, reference, { ...vite, 'index.html': { isEntry: true, file } })).toThrow();
  });
  it('rejects private lookalikes even when placed in the source manifest', () => {
    for (const path of ['public/assets/audio/backups/players.mp3', 'public/assets/.env', 'public/assets/models/game.sqlite', 'public/assets/images/../session.png']) {
      expect(() => planClient({ ...media, assets: [{ exports: [{ file: { ...file, path } }] }] }, reference, vite)).toThrow();
    }
  });
  it('rejects symlinked source files and parent directories', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nq-package-test-'));
    try {
      await mkdir(join(root, 'input')); await mkdir(join(root, 'outside'));
      await writeFile(join(root, 'outside', 'label'), 'synthetic marker');
      await symlink('../outside', join(root, 'input', 'via'));
      await symlink('../outside/label', join(root, 'input', 'label'));
      for (const file of ['via/label', 'label']) await expect(copyRegular(join(root, 'input'), file, join(root, 'out'))).rejects.toThrow();
    } finally { await rm(root, { recursive: true, force: true }); }
  });
  it('recreates identical checksummed archives and detects extra or altered extracted files', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nq-archive-test-'));
    const run = (...args: string[]) => execFileSync('python3', ['tools/release-archive.py', ...args], { stdio: 'pipe' });
    try {
      const stage = join(root, 'candidate');
      await mkdir(stage); await writeFile(join(stage, 'file'), 'hello');
      run('create', stage, join(root, 'first.tar.gz'));
      run('verify', stage);
      run('create', stage, join(root, 'second.tar.gz'));
      expect(execFileSync('cmp', [join(root, 'first.tar.gz'), join(root, 'second.tar.gz')])).toHaveLength(0);
      await writeFile(join(stage, 'unexpected'), 'new');
      expect(() => run('verify', stage)).toThrow();
      await rm(join(stage, 'unexpected'));
      await writeFile(join(stage, 'file'), 'changed');
      expect(() => run('verify', stage)).toThrow();
    } finally { await rm(root, { recursive: true, force: true }); }
  });
});

type Expected = { volumes: string[]; faq: string[]; pdf: string[]; bench: string[]; atlas: string[] };
type Inventory = Record<string, { path: string; sha256: string; bytes: number }[]>;
const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
const allInventoryPaths = () => (Object.values(expectedInventoryPaths()) as string[][]).flat();
async function stageGame(root: string, skip: string[] = []) {
  for (const name of allInventoryPaths()) {
    if (skip.includes(name)) continue;
    await mkdir(dirname(join(root, name)), { recursive: true });
    await writeFile(join(root, name), 'synthetic ' + name);
  }
}
const cityManifest = async (root: string) => makeManifest(revision, '/nested/game/', 'c'.repeat(40), structuredClone(hashes), await collectInventory(root));

describe('two-realm campaign identity', () => {
  it('leaves game-only and inventory-only manifests on the shipped Spec001 name', () => {
    const plain = example();
    expect(plain.releaseVersion).toMatch(/^spec001-1\.0\.0-/);
    expect(plain).not.toHaveProperty('campaign');
    expect(makeManifest(revision, '/nested/game/', 'c'.repeat(40), structuredClone(hashes)).releaseVersion).toBe(plain.releaseVersion);
  });
  it('names the Underworld plus Iron City release spec002-2.0.0 with a campaign record that changes the identity', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nq-campaign-'));
    try {
      await stageGame(root);
      const inv = await collectInventory(root);
      const named = makeManifest(revision, '/nested/game/', 'c'.repeat(40), structuredClone(campaignHashes), inv, true);
      validateManifest(named);
      expect(named.releaseVersion).toMatch(/^spec002-2\.0\.0-aaaaaaaaaaaa-[0-9a-f]{12}$/);
      expect(named.campaign).toEqual({ id: campaignIdentity.id, name: 'Network Quest', realms: ['spec001', 'spec002'] });
      expect(named.episode).toBe('spec001');
      const unnamed = makeManifest(revision, '/nested/game/', 'c'.repeat(40), structuredClone(hashes), inv);
      expect(unnamed.releaseVersion).toMatch(/^spec001-1\.0\.0-/);
      expect(named.releaseVersion.split('-')[3]).not.toBe(unnamed.releaseVersion.split('-')[3]);
      for (const change of [
        (m: typeof named) => { m.campaign.id = 'other'; },
        (m: typeof named) => { m.campaign.realms = ['spec002']; },
        (m: typeof named) => { m.releaseVersion = unnamed.releaseVersion; },
        (m: typeof named) => { delete m.campaign; },
        (m: typeof named) => { delete (m.hashes as { campaignPolicy?: string }).campaignPolicy; },
        (m: typeof named) => { m.hashes.campaignMigrations = [sha, sha]; },
        (m: typeof named) => { m.database.campaignCurrent = 2; },
        (m: typeof named) => { delete (m.database as { campaignCurrent?: number }).campaignCurrent; },
      ]) { const copy = structuredClone(named); change(copy); expect(() => validateManifest(copy)).toThrow(); }
    } finally { await rm(root, { recursive: true, force: true }); }
  });
  it('ships the campaign service parts with every campaign release and in no game-only release', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nq-campaign-service-'));
    try {
      await stageGame(root);
      const inv = await collectInventory(root);
      const named = makeManifest(revision, '/nested/game/', 'c'.repeat(40), structuredClone(campaignHashes), inv, true);
      expect(named.database.campaignCurrent).toBe(5);
      expect(named.hashes.campaignMigrations).toHaveLength(3);
      expect(() => validateManifest({ ...example(), hashes: { ...hashes, campaignPolicy: sha } })).toThrow();
      expect(() => validateManifest({ ...example(), database: { ...example().database, campaignCurrent: 5 } })).toThrow();
    } finally { await rm(root, { recursive: true, force: true }); }
  });
  it('lists every private service file that the server source loads, so the archive runs without the source tree', async () => {
    const dir = new URL('../../', import.meta.url).pathname;
    const { readdir } = await import('node:fs/promises');
    const packaged = new Set([...campaignMigrations, ...campaignServiceFiles, wildernessMigration, ...wildernessReaderFiles]);
    expect(campaignMigrations.map((name: string) => name.slice('server/migrations/'.length))).toEqual(['003_campaign_parts.sql', '004_city_choices.sql', '005_city_observation_freshness.sql']);
    for (const name of packaged) expect(existsSync(join(dir, name)), name).toBe(true);
    const walk = async (d: string): Promise<string[]> => (await readdir(join(dir, d), { withFileTypes: true }))
      .flatMap(e => e.isDirectory() ? [d + '/' + e.name] : [d + '/' + e.name]).filter(f => f.endsWith('.php'));
    const sources = [...await walk('server/src'), ...await walk('server/src/Routes'), ...await walk('server/src/Identity'), ...await walk('server/src/Operations')];
    const missing: string[] = [];
    for (const file of sources) {
      const text = await readFile(join(dir, file), 'utf8');
      for (const m of text.matchAll(/__DIR__\s*\.\s*'(\/[^']+\.(?:php|json|sql))'/g)) {
        const base = file.split('/').slice(0, -1);
        for (const part of m[1]!.split('/').filter(Boolean)) { if (part === '..') base.pop(); else base.push(part); }
        const target = base.join('/');
        if (!target.startsWith('server/') && !target.startsWith('specs/')) continue;
        if (target.startsWith('server/vendor/')) continue;
        const shipped = packaged.has(target) || /^server\/src\/(?!Campaign|CityRuns|Routes\/CityChoice|EpisodeOne)/.test(target)
          || ['server/content/save-policy.generated.json', 'server/recovery/001_ledger.sql', 'specs/001-physical-layer-underworld/contracts/save.schema.json'].includes(target)
          || /^server\/migrations\/(?:00[12]_|0(?:0[4-9]|10)_web_)/.test(target);
        if (!shipped) missing.push(file + ' -> ' + target);
      }
    }
    expect(missing).toEqual([]);
  });
  it('refuses a campaign name without the guide inventory', () => {
    expect(() => makeManifest(revision, '/nested/game/', 'c'.repeat(40), structuredClone(campaignHashes), undefined, true)).toThrow();
  });
});

describe('both-volume release inventory', () => {
  const media = { assets: [{ assetId: 'spec001:ASSET-ARCH-R01', exports: [] }], additionalRenditions: [] };
  const reference = { bytes: 100, sha256: sha };
  const vite = { 'manual/index.html': { isEntry: true, file: 'assets/manual-AbC12345.js' }, 'index.html': { isEntry: true, file: 'assets/index-AbC12345.js' } };
  it('requires two volumes, two FAQs, two PDFs, three bench models with stills and 24 atlas exports', () => {
    const expected = expectedInventoryPaths() as Expected;
    expect(inventoryGroups).toEqual(['volumes', 'faq', 'pdf', 'bench', 'atlas']);
    expect(expected.volumes).toEqual(['manual/index.html', 'manual/iron-city/index.html']);
    expect(expected.faq).toEqual(['guides/network-quest-faq.txt', 'guides/iron-city-faq.txt']);
    expect(expected.pdf).toEqual(['guides/titans-field-sheet.pdf', 'guides/iron-city-field-sheet.pdf']);
    expect(expected.bench).toEqual([
      'assets/spec002/props/C03/PR026.glb', 'guides/iron-city/bench/address-die.webp',
      'assets/spec002/props/C06/PR067.glb', 'guides/iron-city/bench/tag-press.webp',
      'assets/spec002/props/C09/PR105.glb', 'guides/iron-city/bench/bpdu-leaf.webp',
    ]);
    expect(expected.atlas).toHaveLength(24);
    expect(expected.atlas.filter(name => name.endsWith('-plate.webp'))).toHaveLength(12);
    expect(expected.atlas.filter(name => name.endsWith('-thumbnail.webp'))).toHaveLength(12);
    expect(expected.atlas[0]).toBe('guides/iron-city/C01-plate.webp');
    expect(expected.atlas.at(-1)).toBe('guides/iron-city/C12-thumbnail.webp');
  });
  it('plans the Iron City volume, its registered media and the generated art beside the Underworld files', () => {
    const city = { assets: [{ export: 'public/assets/spec002/props/C03/PR026.glb' }, { export: 'public/assets/spec002/audio/score/title.mp3' }], additionalRenditions: [{ export: 'public/assets/spec002/characters/x/sheet.webp' }] };
    const cityVite = { ...vite, 'manual/iron-city/index.html': { isEntry: true, file: 'assets/ironCityGuide-AbC12345.js' }, 'src/app/x.ts': { file: 'assets/x-AbC12345.js', assets: ['assets/district-dyer-CsJ2aTGa.svg'] } };
    const paths = planClient(media, reference, cityVite, true, city);
    for (const name of allInventoryPaths()) expect(paths.has(name), name).toBe(true);
    for (const name of ['assets/spec002/audio/score/title.mp3', 'assets/spec002/characters/x/sheet.webp', 'assets/district-dyer-CsJ2aTGa.svg', 'guides/iron-city/cover.webp', 'guides/rooms/R01.webp']) expect(paths.has(name), name).toBe(true);
    expect(() => planClient(media, reference, vite, true, city)).toThrow('Missing Iron City volume');
    expect(() => planClient(media, reference, cityVite, true, { ...city, assets: [{ export: 'public/assets/spec002/props/../../../server/x.glb' }] })).toThrow();
    expect(() => planClient(media, reference, cityVite, true, { ...city, assets: [{ export: 'public/assets/spec002/backups/players.mp3' }] })).toThrow();
    expect(() => planClient(media, reference, cityVite, true, { ...city, assets: [{ export: 'public/assets/spec002/props/auth.json' }] })).toThrow();
  });
  it('records every required file with its digest and verifies a staged tree', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nq-inventory-test-'));
    try {
      await stageGame(root);
      const manifest = await cityManifest(root);
      validateManifest(manifest);
      expect(await verifyInventory(root, manifest)).toBe(allInventoryPaths().length);
      expect(allInventoryPaths()).toHaveLength(2 + 2 + 2 + 6 + 24);
      expect(manifest.inventory.atlas[0]).toEqual({ path: 'guides/iron-city/C01-plate.webp', sha256: sha256('synthetic guides/iron-city/C01-plate.webp'), bytes: 'synthetic guides/iron-city/C01-plate.webp'.length });
    } finally { await rm(root, { recursive: true, force: true }); }
  });
  it.each(['manual/iron-city/index.html', 'guides/iron-city-faq.txt', 'guides/iron-city-field-sheet.pdf', 'assets/spec002/props/C09/PR105.glb', 'guides/iron-city/bench/tag-press.webp', 'guides/iron-city/C12-thumbnail.webp'])('fails when %s is missing', async name => {
    const root = await mkdtemp(join(tmpdir(), 'nq-inventory-test-'));
    try {
      await stageGame(root, [name]);
      await expect(collectInventory(root)).rejects.toThrow('Missing');
      await stageGame(root);
      const manifest = await cityManifest(root);
      await rm(join(root, name));
      await expect(verifyInventory(root, manifest)).rejects.toThrow('Missing');
    } finally { await rm(root, { recursive: true, force: true }); }
  });
  it('fails when a file is misplaced, altered, truncated or replaced by a link', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nq-inventory-test-'));
    try {
      await stageGame(root);
      const manifest = await cityManifest(root);
      await writeFile(join(root, 'guides/iron-city/C01-plate.webp'), 'changed bytes!');
      await expect(verifyInventory(root, manifest)).rejects.toThrow();
      await writeFile(join(root, 'guides/iron-city/C01-plate.webp'), 'synthetic guides/iron-city/C01-plate.webp');
      expect(await verifyInventory(root, manifest)).toBe(allInventoryPaths().length);
      await rename(join(root, 'guides/iron-city/C02-plate.webp'), join(root, 'guides/C02-plate.webp'));
      await expect(verifyInventory(root, manifest)).rejects.toThrow('Missing');
      await rename(join(root, 'guides/C02-plate.webp'), join(root, 'guides/iron-city/C02-plate.webp'));
      await rm(join(root, 'guides/iron-city-faq.txt'));
      await symlink(join(root, 'guides/network-quest-faq.txt'), join(root, 'guides/iron-city-faq.txt'));
      await expect(verifyInventory(root, manifest)).rejects.toThrow();
    } finally { await rm(root, { recursive: true, force: true }); }
  });
  it('rejects a registered digest that the shipped file does not match', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nq-inventory-test-'));
    try {
      await stageGame(root);
      const registered = new Map([['guides/iron-city/bench/address-die.webp', { sha256: sha, bytes: 10 }]]);
      await expect(collectInventory(root, registered)).rejects.toThrow('Register digest mismatch');
      const manifest = await cityManifest(root);
      await expect(verifyInventory(root, manifest, registered)).rejects.toThrow('Register digest mismatch');
    } finally { await rm(root, { recursive: true, force: true }); }
  });
  it('rejects manifests that omit, reorder away, duplicate or tamper with the inventory', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nq-inventory-test-'));
    try {
      await stageGame(root);
      const good = await cityManifest(root);
      const bad: ((m: typeof good) => void)[] = [
        m => { delete (m as { inventory?: Inventory }).inventory; },
        m => { delete (m.hashes as { inventory?: string }).inventory; },
        m => { m.inventory.atlas.pop(); },
        m => { m.inventory.atlas.push({ ...m.inventory.atlas[0]! }); },
        m => { m.inventory.volumes.pop(); },
        m => { m.inventory.faq[1]!.path = 'guides/other-faq.txt'; },
        m => { m.inventory.pdf[1]!.path = 'iron-city-field-sheet.pdf'; },
        m => { m.inventory.bench[0]!.path = 'assets/props/PR026.glb'; },
        m => { m.inventory.bench[1]!.sha256 = sha; },
        m => { m.inventory.atlas[3]!.bytes += 1; },
        m => { (m.inventory as Inventory)['extra'] = []; },
      ];
      for (const change of bad) {
        const manifest = structuredClone(good); change(manifest);
        expect(() => validateManifest(manifest)).toThrow();
      }
      expect(() => validateManifest(structuredClone(good))).not.toThrow();
    } finally { await rm(root, { recursive: true, force: true }); }
  });
  it('keeps game-only manifests valid and rejects a lone inventory digest', () => {
    const gameOnly = example();
    expect(gameOnly).not.toHaveProperty('inventory');
    validateManifest(gameOnly);
    expect(() => validateManifest({ ...gameOnly, hashes: { ...gameOnly.hashes, inventory: sha } })).toThrow();
  });
  it('matches the checked-in atlas, bench and sheet registers and files to the planned nested paths', async () => {
    const read = async (name: string) => JSON.parse(await readFile(name, 'utf8'));
    const registered = registeredDigests(await read('assets-src/spec002/guides/room-plates.json'), await read('assets-src/spec002/guides/bench-plates.json')) as Map<string, { sha256: string; bytes: number }>;
    const expected = expectedInventoryPaths() as Expected;
    for (const name of [...expected.atlas, ...expected.bench]) expect(registered.has(name), name).toBe(true);
    expect(registered.size).toBe(30);
    // The build copies public/ unchanged, so each checked-in file is the shipped file.
    for (const name of [...expected.atlas, ...expected.bench]) {
      const data = await readFile(join('public', name));
      expect(sha256(data), name).toBe(registered.get(name)!.sha256);
      expect(data.length, name).toBe(registered.get(name)!.bytes);
    }
    for (const name of [...expected.faq, ...expected.pdf]) expect((await readFile(join('public', name))).length, name).toBeGreaterThan(1000);
  });
});
