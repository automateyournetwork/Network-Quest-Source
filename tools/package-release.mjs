// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants, createReadStream, existsSync, readFileSync } from 'node:fs';
import { copyFile, link, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import Ajv2020 from 'ajv/dist/2020.js';

const project = fileURLToPath(new URL('..', import.meta.url));
const schemaFile = 'release/manifest.schema.json';
const recoveryCaseTool = 'tools/operations/recovery-case.py';
const recipeFiles = ['tools/package-release.mjs', 'tools/release-archive.py', recoveryCaseTool, schemaFile, 'release/INTEGRATION.md', 'release/game.htaccess'];
const checkSchema = new Ajv2020().compile(JSON.parse(readFileSync(path.join(project, schemaFile), 'utf8')));
const contracts = 'specs/001-physical-layer-underworld/contracts';
const mediaPath = /^public\/assets\/(?:audio|models|portraits|sprites|images|illustrations)\/(?:[\w.-]+\/)*[\w.-]+\.(?:glb|mp3|png|webp)$/;
const bundlePath = /^assets\/[A-Za-z0-9_-]+-[A-Za-z0-9_-]{8}\.(?:js|css|svg)$/;
const cityMediaPath = /^public\/assets\/spec002\/(?:[\w.-]+\/)*[\w.-]+\.(?:glb|mp3|png|webp)$/;
const cityManifestFile = 'assets-src/spec002/asset-manifest.json';
const cityRegisters = { plates: 'assets-src/spec002/guides/room-plates.json', bench: 'assets-src/spec002/guides/bench-plates.json' };
const cityRooms = Array.from({ length: 12 }, (_, i) => 'C' + String(i + 1).padStart(2, '0'));
const benchSpecimens = { PR026: ['C03', 'address-die'], PR067: ['C06', 'tag-press'], PR105: ['C09', 'bpdu-leaf'] };
const wildernessMediaPath = /^public\/assets\/spec007\/(?:audio|characters|images|props|rooms|sprites)\/(?:[\w-]+\/)*[\w-]+\.(?:glb|mp3|webp)$/;
const wildernessVolume = 'manual/wilderness/index.html';
const wildernessRooms = Array.from({ length: 24 }, (_, i) => 'W' + String(i + 1).padStart(2, '0'));
const openers = ['accord', 'controls', 'fieldcraft', 'first-steps', 'i-borderlands', 'ii-cartographers',
  'iii-forest', 'iv-sovereign', 'saving', 'v-highways', 'verdict', 'vi-hexadecimal', 'vii-edge'];
const physicalBench = ['R03-R04/PR021', 'PR043', 'R07-R08/PR061'];
const wildernessBench = ['ipv4-header-drum', 'ipv6-extension-chain', 'mpls-spindle'];
// Guide inventory paths are relative to the game path. Every group is a fixed set so a missing or misplaced file cannot pass.
export const inventoryGroups = ['volumes', 'faq', 'pdf', 'bench', 'atlas'];
const combinedGroups = [...inventoryGroups, 'illustrations'];
const groupsFor = inventory => Object.hasOwn(inventory, 'illustrations') ? combinedGroups : inventoryGroups;
const staticInventory = {
  volumes: ['manual/index.html', 'manual/iron-city/index.html'],
  faq: ['guides/network-quest-faq.txt', 'guides/iron-city-faq.txt'],
  pdf: ['guides/titans-field-sheet.pdf', 'guides/iron-city-field-sheet.pdf'],
};
export function expectedInventoryPaths(threeVolumes = false) {
  // Keep the exact legacy inventory (including its row order) verifiable.
  const paths = {
    ...structuredClone(staticInventory),
    bench: Object.entries(benchSpecimens).flatMap(([id, [room, still]]) => ['assets/spec002/props/' + room + '/' + id + '.glb', 'guides/iron-city/bench/' + still + '.webp']),
    atlas: cityRooms.flatMap(code => ['guides/iron-city/' + code + '-plate.webp', 'guides/iron-city/' + code + '-thumbnail.webp']),
  };
  if (!threeVolumes) return paths;
  paths.volumes.push(wildernessVolume);
  paths.faq.push('guides/wilderness/faq.txt');
  paths.pdf.push('guides/combined/iron-city-field-sheet.pdf', 'guides/wilderness/route-ticket.pdf', 'guides/wilderness/worksheets.pdf');
  for (const model of physicalBench) paths.bench.push('assets/models/' + model + '.glb', 'guides/bench/' + path.basename(model) + '.webp');
  for (const model of wildernessBench) paths.bench.push(...['glb', 'webp'].map(ext => 'guides/wilderness/bench/' + model + '.' + ext));
  for (let i = 1; i <= 12; i++) {
    const name = 'guides/rooms/R' + String(i).padStart(2, '0');
    paths.atlas.push(name + '.webp', name + '-thumb.webp');
  }
  for (const plate of ['combined/iron-city/C12', ...wildernessRooms.map(code => 'wilderness/' + code)]) {
    paths.atlas.push('guides/' + plate + '-plate.webp', 'guides/' + plate + '-thumbnail.webp');
  }
  paths.illustrations = ['guides/frontispiece.webp', 'guides/iron-city-canopy.png', 'guides/iron-city/cover.webp',
    'guides/wilderness/frontispiece.webp', ...openers.map(id => 'guides/wilderness/openers/' + id + '.webp')];
  return paths;
}

const gameRoute = /^\/(?:[A-Za-z0-9_-]+\/)+$/;
const projectPhp = [
  'AccountAccess', 'AccountDeletion', 'Application', 'Configuration', 'Database', 'DeletionLedger', 'DeletionReceipts', 'HttpRequest',
  'RecoveryAccountAccess', 'Router', 'SaveRepository', 'SaveValidator', 'Security', 'Sessions',
  'Identity/AuthTransactions', 'Identity/GitHub', 'Identity/Google', 'Identity/ProviderHttp',
  'Routes/Account', 'Routes/Auth', 'Routes/DeletionStatus', 'Routes/Preferences', 'Routes/Save',
  'Operations/Archive', 'Operations/Command', 'Operations/Jobs', 'Operations/PrivatePaths', 'Operations/RequestLog', 'Operations/Settings', 'Operations/Snapshot',
];
const migrations = ['001_game.sql', '002_delete_reauth.sql'].map(name => 'server/migrations/' + name);
const webMigrations = ['004_web_orders.sql', '005_web_checkout_branding.sql', '006_web_funding.sql',
  '007_web_launch_generation.sql', '008_web_catalog_verification.sql', '009_web_order_tax.sql', '010_web_sku_catalog.sql', '011_web_reverse_upgrade.sql', '012_web_wilderness.sql'].map(name => 'server/migrations/' + name);
const checkoutArt = {
  'assets/commerce/network-quest-logo.png': { bytes: 12605, sha256: 'b155f96efcd5fb8aebeaee3693aa8e82d3eebb8e7f28f4fbe5f17ad83376ce69' },
  'assets/commerce/physical-layer.jpg': { bytes: 339637, sha256: 'f92f05bd1193cdd7d2d28688e09aac2fff4d67dc91f152dce8faa8adce6745f0' },
};
// Campaign service parts (Level 2 account saves): bounded parts, choices, direct start, observation freshness, the EP02 save policy
// and its authored choice policy. They ship in every two-realm campaign archive and in no game-only archive.
// Game ledger versions 3 to 5 are installed by the operator, never by a request (see release/INTEGRATION.md).
export const campaignMigrations = ['003_campaign_parts.sql', '004_city_choices.sql', '005_city_observation_freshness.sql'].map(name => 'server/migrations/' + name);
export const campaignServiceFiles = ['server/src/CampaignChoicePolicy.php', 'server/src/CampaignSaveParts.php', 'server/src/CityRuns.php', 'server/src/EpisodeOneSavePolicy.php',
  'server/src/Routes/CityChoice.php', 'server/content/campaign-policy.generated.json', 'specs/002-data-link-iron-city/contracts/save-v2.schema.json'];
export const campaignGameLedger = 5;
// The commercial release carries the reader, writer and recovery code. Migration
// 006 preserves the first five checksums. Never include the local provisioning chain.
export const wildernessMigration = 'server/migrations/wilderness/006_issued.sql';
const wildernessLedger = 6;
export const wildernessReaderFiles = [
  ...['Records', 'ImageReader', 'Origins', 'Ledger', 'Trials', 'Readings', 'SavePolicy',
    'ChoiceService', 'JournalProjection', 'OperationService', 'ProofReceipt', 'Reference', 'Replay',
    'ReplayOverlay', 'ReplayService', 'Verdict'].map(part => 'server/src/Wilderness' + part + '.php'),
  'server/src/Routes/Wilderness.php', 'server/src/Operations/WildernessRecovery.php',
  'server/content/history/spec001-0.9.1.json', 'server/content/history/spec001-1.0.0.json',
  'server/content/wilderness-policy.generated.json', 'specs/007-network-endless-wilderness/contracts/campaign.schema.json',
];
const ledger = 'server/recovery/001_ledger.sql';
const serviceFiles = [
  ...projectPhp.map(name => 'server/src/' + name + '.php'), 'server/public/index.php', 'server/bin/backup.php', 'server/bin/restore.php',
  'server/config.example.json', 'server/content/save-policy.generated.json', 'server/composer.json', 'server/composer.lock',
  ...migrations, ledger, contracts + '/save.schema.json', contracts + '/game-api.openapi.yaml',
];

function digest(data) { return createHash('sha256').update(data).digest('hex'); }
async function hashFile(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
async function json(file) { return JSON.parse(await readFile(file, 'utf8')); }

// The two-realm campaign (Underworld + Iron City) is an opt-in identity. Game-only manifests keep the shipped spec001 name and digest.
export const campaignIdentity = { id: 'network-quest-underworld-iron-city', name: 'Network Quest', realms: ['spec001', 'spec002'], releasePrefix: 'spec002-2.0.0' };
export const threeRealmIdentity = { id: 'network-quest-underworld-iron-city-wilderness', name: 'Network Quest',
  realms: ['spec001', 'spec002', 'spec007'], releasePrefix: 'spec007-3.0.0' };
// codeRevision identifies the complete source checkout. Earlier audio and
// artwork can also be traced to their original independent editions.
const threeBookSources = {
  repository: 'https://github.com/automateyournetwork/Network-Quest-Source',
  earlierRelease: 'ab6c0b77e50e6a407f61ce87da97412df865d47e',
  index: 'credits/media.html#field-guides', status: 'source-included',
};
// Release identity folds in, in order, the optional campaign id and the optional Level 1 web-edition facts (Spec003).
// Manifests carrying neither keep the original digest.
function releaseVersion(revision, gamePath, hashes, campaign = undefined, web = undefined) {
  const inputs = [gamePath, Object.keys(hashes).sort().map(key => [key, hashes[key]])];
  if (campaign) inputs.push(campaign.id);
  if (web) inputs.push([web.edition, web.launchGeneration, web.migrations]);
  const build = digest(JSON.stringify(inputs));
  const prefix = campaign?.id === threeRealmIdentity.id ? threeRealmIdentity.releasePrefix
    : campaign ? campaignIdentity.releasePrefix : 'spec001-1.0.0';
  return prefix + '-' + revision.slice(0, 12) + '-' + build.slice(0, 12);
}
export function inventoryDigest(inventory) { return digest(JSON.stringify(groupsFor(inventory).map(group => [group, inventory[group].map(e => [e.path, e.sha256, e.bytes])]))); }
export function validateInventory(inventory, threeVolumes = Boolean(inventory?.illustrations)) {
  assert(inventory && typeof inventory === 'object' && !Array.isArray(inventory), 'Missing release inventory');
  const groups = threeVolumes ? combinedGroups : inventoryGroups;
  assert.deepEqual(Object.keys(inventory).sort(), [...groups].sort(), 'Unexpected inventory groups');
  const expected = expectedInventoryPaths(threeVolumes);
  for (const group of groups) {
    const rows = inventory[group];
    assert(Array.isArray(rows), 'Inventory group must be a list: ' + group);
    for (const row of rows) {
      assert.deepEqual(Object.keys(row).sort(), ['bytes', 'path', 'sha256'], 'Invalid inventory entry in ' + group);
      assert(/^[0-9a-f]{64}$/.test(row.sha256) && Number.isSafeInteger(row.bytes) && row.bytes > 0, 'Invalid inventory identity: ' + row.path);
    }
    const paths = rows.map(row => row.path);
    assert.equal(new Set(paths).size, paths.length, 'Duplicate inventory path in ' + group);
    assert.deepEqual([...paths].sort(), [...expected[group]].sort(), 'Inventory ' + group + ' is missing or misplaces a required file');
  }
}
// Fifth argument: the Iron City guide inventory, or (for the Level 1 web edition, Spec003) the web edition record.
// A record carrying `edition` is the web edition, so both callers' historical signatures keep working.
// Callers that need both pass the inventory as fifth argument and the web record as the seventh.
export function makeManifest(revision, gamePath, mediaRevision, hashes, inventory = undefined, campaign = false, web = undefined) {
  if (inventory && Object.hasOwn(inventory, 'edition') && !Object.hasOwn(inventory, 'rooms')) { web = inventory; inventory = undefined; }
  if (campaign) assert(inventory, 'A campaign release needs the guide inventory');
  if (inventory) hashes = { ...hashes, inventory: inventoryDigest(inventory) };
  const combined = Boolean(inventory?.illustrations);
  if (combined) assert(campaign, 'The three-volume edition requires a campaign');
  const identity = combined ? threeRealmIdentity : campaignIdentity;
  const named = campaign ? { id: identity.id, name: identity.name, realms: [...identity.realms] } : undefined;
  return {
    manifestVersion: web ? 2 : 1, episode: 'spec001', releaseVersion: releaseVersion(revision, gamePath, hashes, named, web), ...(named ? { campaign: named } : {}), codeRevision: revision, gamePath,
    ...(web ? { web } : {}),
    contentVersion: '1.0.0', api: { path: gamePath + 'api/v1', version: 1, contractVersion: '1.0.0' },
    save: { schema: 1, readContent: ['0.9.1', '1.0.0'], writeContent: ['1.0.0'] },
    database: { current: 2, migrateFrom: [0, 1], ledger: 1, ...(named ? { campaignCurrent: combined ? wildernessLedger : campaignGameLedger } : {}) },
    source: combined ? { ...threeBookSources } :
      { repository: 'https://github.com/automateyournetwork/Network-Quest-Source', mediaRevision, index: 'assets-src/source-index.json' }, hashes,
    ...(inventory ? { inventory } : {}),
  };
}
export function validateManifest(manifest) {
  assert(checkSchema(manifest), 'Invalid release manifest: ' + JSON.stringify(checkSchema.errors));
  assert.equal(manifest.api.path, manifest.gamePath + 'api/v1', 'API must be nested under the game');
  assert.equal(manifest.manifestVersion, manifest.web ? 2 : 1, 'Missing or unexpected web edition metadata');
  if (manifest.web) {
    const commercial = manifest.web.edition === 'commercial-web';
    assert.equal(manifest.web.launchGeneration, commercial ? 1 : 0, 'Incorrect launch generation');
  }
  assert.equal(manifest.releaseVersion, releaseVersion(manifest.codeRevision, manifest.gamePath, manifest.hashes, manifest.campaign, manifest.web), 'Release identity mismatch');
  const combined = manifest.campaign?.id === threeRealmIdentity.id;
  if (combined) assert.deepEqual(manifest.source, threeBookSources, 'Incorrect three-volume source provenance');
  else assert(manifest.source.mediaRevision, 'Missing media revision');
  if (combined) {
    assert(manifest.hashes.wildernessSchema && manifest.hashes.wildernessPolicy, 'Missing Wilderness rule bindings');
    if (manifest.web) assert.equal(manifest.web.migrations.length, webMigrations.length, 'Missing web migration');
  } else {
    assert(!('wildernessPolicy' in manifest.hashes || 'wildernessSchema' in manifest.hashes), 'Unexpected Wilderness bindings');
  }
  if (manifest.campaign) {
    const identity = combined ? threeRealmIdentity : campaignIdentity;
    assert.deepEqual(manifest.campaign, { id: identity.id, name: identity.name, realms: identity.realms }, 'Unknown campaign identity');
    assert(manifest.inventory, 'A campaign release needs the guide inventory');
    assert.equal(manifest.database.campaignCurrent, combined ? wildernessLedger : campaignGameLedger, 'A campaign release carries the campaign service ledger');
    assert(Array.isArray(manifest.hashes.campaignMigrations) && manifest.hashes.campaignMigrations.length === campaignMigrations.length + Number(combined)
      && manifest.hashes.campaignPolicy && manifest.hashes.campaignSchema, 'A campaign release carries the campaign service parts');
  } else {
    assert(!Object.hasOwn(manifest.database, 'campaignCurrent') && !['campaignMigrations', 'campaignPolicy', 'campaignSchema'].some(key => Object.hasOwn(manifest.hashes, key)),
      'Campaign service parts belong to a campaign release');
  }
  assert.equal(Object.hasOwn(manifest, 'inventory'), Object.hasOwn(manifest.hashes, 'inventory'), 'Inventory and its digest must appear together');
  if (manifest.inventory) {
    validateInventory(manifest.inventory, combined);
    assert.equal(manifest.hashes.inventory, inventoryDigest(manifest.inventory), 'Inventory digest mismatch');
  }
}
// Expected identities that the guide registers already pin: Iron City atlas plates, thumbnails, bench models and stills.
export function registeredDigests(plates, bench) {
  const known = new Map();
  const add = file => {
    assert(file && /^public\/(?:guides|assets)\//.test(file.path) && /^[0-9a-f]{64}$/.test(file.sha256) && file.bytes > 0, 'Unregistered guide file');
    known.set(file.path.slice('public/'.length), { sha256: file.sha256, bytes: file.bytes });
  };
  for (const room of plates.rooms) room.exports.forEach(add);
  for (const specimen of bench.specimens) { add(specimen.model); add(specimen.plate); }
  return known;
}
async function inventoryRow(root, group, name, registered) {
  safeRelative(name);
  const file = path.join(root, name);
  let info;
  try { info = await lstat(file); } catch { assert.fail('Missing ' + group + ' file ' + name); }
  assert(info.isFile() && !info.isSymbolicLink() && await realpath(file) === path.join(await realpath(root), name),
    'Inventory file must be regular and local: ' + name);
  const row = { path: name, sha256: await hashFile(file), bytes: info.size };
  const pinned = registered.get(name);
  if (pinned) assert.deepEqual({ sha256: row.sha256, bytes: row.bytes }, pinned, 'Register digest mismatch for ' + name);
  return row;
}
export async function collectInventory(gameRoot, registered = new Map(), threeVolumes = false) {
  const inventory = {};
  for (const [group, names] of Object.entries(expectedInventoryPaths(threeVolumes))) {
    inventory[group] = [];
    for (const name of names) inventory[group].push(await inventoryRow(gameRoot, group, name, registered));
  }
  validateInventory(inventory, threeVolumes);
  return inventory;
}
// Recompute every listed file beneath an extracted or staged game directory and compare with the manifest.
export async function verifyInventory(gameRoot, manifest, registered = new Map()) {
  validateManifest(manifest);
  assert(manifest.inventory, 'Manifest has no release inventory');
  const groups = groupsFor(manifest.inventory);
  for (const group of groups) {
    for (const row of manifest.inventory[group]) {
      assert.deepEqual(await inventoryRow(gameRoot, group, row.path, registered), row, 'Digest mismatch for ' + row.path);
    }
  }
  return groups.reduce((n, group) => n + manifest.inventory[group].length, 0);
}

function safeRelative(name) {
  assert(typeof name === 'string' && name && !/[\\\x00-\x1f]/.test(name)
    && name.split('/').every(segment => segment && !segment.startsWith('.')), 'Invalid relative package input');
}
export async function copyRegular(root, name, destination) {
  safeRelative(name);
  const file = path.join(root, name);
  assert.equal(await realpath(file), path.join(await realpath(root), name), 'Linked package input');
  assert((await lstat(file)).isFile(), 'Package input must be a regular file');
  await mkdir(path.dirname(destination), { recursive: true });
  await copyFile(file, destination, constants.COPYFILE_EXCL);
}
export function planClient(manifest, reference, vite, includesGuide = Object.hasOwn(vite, 'manual/index.html'), city = undefined, includesCheckoutArt = false, detail = undefined, includesCanopy = detail !== undefined, wilderness = undefined) {
  const files = new Map();
  function allowMedia(file) {
    safeRelative(file.path);
    assert(mediaPath.test(file.path) && !file.path.split('/').some(s => /^(backups?|sessions?|logs?|private-data|player-data|secrets)$/i.test(s)), 'Unapproved media path');
    assert(/^[0-9a-f]{64}$/.test(file.sha256) && Number.isSafeInteger(file.bytes) && file.bytes > 0, 'Missing media identity');
    const name = file.path.slice('public/'.length);
    if (files.has(name)) assert.deepEqual(files.get(name), { sha256: file.sha256, bytes: file.bytes }, 'Conflicting media bytes');
    files.set(name, { sha256: file.sha256, bytes: file.bytes });
  }
  for (const asset of [...manifest.assets, ...manifest.additionalRenditions]) for (const output of asset.exports) allowMedia(output.file);
  allowMedia({ ...reference, path: 'public/assets/models/R01.glb' });
  if (detail !== undefined) {
    assert.equal(detail.license, 'CC-BY-4.0');
    assert.deepEqual(detail.exports.map(file => file.path).sort(), [
      'public/assets/models/detail/apprentice.glb', 'public/assets/models/detail/lift.glb',
    ], 'Unexpected fitting exports');
    for (const record of detail.exports) allowMedia(record);
  }
  for (const name of ['credits/media.html', 'credits/notices.txt', 'index.html']) files.set(name, null);
  if (includesCheckoutArt) for (const [name, identity] of Object.entries(checkoutArt)) files.set(name, identity);
  assert(vite['index.html']?.isEntry, 'Missing production game shell');
  if (includesGuide) {
    // An unchanged in-development capture from T059. No city runtime or save data.
    if (includesCanopy) files.set('guides/iron-city-canopy.png', {
      sha256: 'a71fffd0af8276cad8f8f7b1c12653771f54eb1ba9bc16d333d18918e0b9aeb5', bytes: 704606,
    });
    assert(vite['manual/index.html']?.isEntry, 'Missing player manual');
    for (const name of ['manual/index.html', 'guides/network-quest-faq.txt', 'guides/frontispiece.webp', 'guides/titans-field-sheet.pdf']) files.set(name, null);
    for (const specimen of ['PR021', 'PR043', 'PR061']) files.set('guides/bench/' + specimen + '.webp', null);
    for (const asset of manifest.assets) {
      const room = /^spec001:ASSET-ARCH-(R[0-9]{2})$/.exec(asset.assetId)?.[1];
      if (room) {
        files.set('guides/rooms/' + room + '.webp', null);
        files.set('guides/rooms/' + room + '-thumb.webp', null);
      }
    }
  }
  if (city) {
    assert(includesGuide && vite['manual/iron-city/index.html']?.isEntry, 'Missing Iron City volume');
    const guideFiles = new Set([...staticInventory.pdf.slice(1), 'guides/iron-city/cover.webp', ...expectedInventoryPaths().bench, ...expectedInventoryPaths().atlas].map(name => 'public/' + name));
    for (const row of [...city.assets, ...city.additionalRenditions]) {
      const name = row.export;
      if (!name) continue;
      safeRelative(name);
      // Guide derivatives are registered as exports too; they must be one of the fixed Iron City guide files.
      if (name.startsWith('public/guides/')) { assert(guideFiles.has(name), 'Unapproved Iron City guide path'); continue; }
      assert(cityMediaPath.test(name) && !name.split('/').some(s => /^(backups?|sessions?|logs?|private-data|player-data|secrets)$/i.test(s)), 'Unapproved Iron City media path');
      files.set(name.slice('public/'.length), null);
    }
    for (const name of [...staticInventory.volumes, ...staticInventory.faq, ...staticInventory.pdf, 'guides/iron-city/cover.webp']) files.set(name, null);
    for (const name of [...expectedInventoryPaths().bench, ...expectedInventoryPaths().atlas]) files.set(name, null);
  }
  if (wilderness) {
    const paths = expectedInventoryPaths(true);
    assert(city && includesGuide && vite[wildernessVolume]?.isEntry, 'Missing Wilderness volume');
    assert.deepEqual(Object.keys(vite).filter(key => vite[key].isEntry).sort(), ['index.html', ...paths.volumes].sort(),
      'Only the game and three reader entries belong to this edition');
    // Every atlas, printable, inspection still and illustrated opening is a
    // fixed path. Bench models in the earlier games must already be registered.
    for (const name of Object.values(paths).flat()) {
      if (name.startsWith('assets/')) assert(files.has(name), 'Missing earlier bench model ' + name);
      else if (!files.has(name)) files.set(name, null);
    }
    // T166 includes planning records (including an answers PDF superseded by
    // WS01–06 in the FAQ). Only game media can enter via the media register.
    for (const row of [...wilderness.assets, ...wilderness.additional]) {
      const name = row.target ?? row.export;
      if (!name.startsWith('public/assets/')) continue;
      assert(wildernessMediaPath.test(name) && !name.split('/').some(s => /^(backups?|sessions?|logs?|private-data|player-data|secrets)$/i.test(s)),
        'Unapproved Wilderness media path');
      files.set(name.slice('public/'.length), null);
    }
  }
  for (const chunk of Object.values(vite)) {
    for (const name of [chunk.file, ...(chunk.css ?? []), ...(chunk.assets ?? [])]) {
      assert(bundlePath.test(name), 'Unapproved generated browser file');
      files.set(name, null);
    }
  }
  return files;
}
// Match the canonical T207 file-set digests. These cover all assets under
// guides/ (including supplements) and every registered Wilderness export.
export function verifyCreditedFiles(distribution, credits) {
  assert.equal(credits.sources.project, threeBookSources.repository);
  assert.equal(credits.sources.earlierRelease, threeBookSources.earlierRelease);
  for (const [prefix, field] of [['guides/', 'guideFiles'], ['assets/spec007/', 'wildernessFiles']]) {
    const rows = distribution.filter(row => row.path.startsWith(prefix))
      .map(row => ({ bytes: row.bytes, path: 'public/' + row.path, sha256: row.sha256 }))
      .sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
    assert.deepEqual({ files: rows.length, bytes: rows.reduce((sum, row) => sum + row.bytes, 0), sha256: digest(JSON.stringify(rows)) },
      credits.checks[field], 'Credited distribution mismatch in ' + prefix);
  }
}
async function tree(root, prefix = '') {
  const files = [];
  const entries = await readdir(path.join(root, prefix), { withFileTypes: true });
  for (const entry of entries.sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
    const name = prefix ? prefix + '/' + entry.name : entry.name;
    if (entry.isDirectory()) files.push(...await tree(root, name));
    else { assert(entry.isFile(), 'Unexpected non-regular file in build'); files.push(name); }
  }
  return files;
}
async function client(source, game, stage) {
  const dist = path.join(source, 'dist');
  const vite = await json(path.join(dist, '.vite/manifest.json'));
  const parity = await json(path.join(source, 'assets-src/rooms/R01-animation-parity.json'));
  const hasCity = existsSync(path.join(source, 'manual/iron-city/index.html'));
  const hasWilderness = existsSync(path.join(source, wildernessVolume));
  const detailPath = path.join(source, 'assets-src/spec004/detail.json');
  const detail = existsSync(detailPath) ? await json(detailPath) : undefined;
  if (detail) {
    assert.equal(detail.master, 'assets-src/spec004/Underworld.blend');
    // Check the historical credit, the pinned distribution mapping and the actual master independently.
    assert.equal(detail.masterSha256, '3fc94c2567cf6a088102257d6553a95039b23d587d3e111e971724ec52519c77');
    const mapBytes = await readFile(path.join(source, 'docs/source-derivatives.json'));
    assert.equal(digest(mapBytes), 'e6a9b49dc9916b33c122bb4e53256d597d65994840dabbec47793f7f429cae20');
    const revisions = JSON.parse(mapBytes.toString('utf8')).files.filter(row => row.path === detail.master);
    assert.equal(revisions.length, 1);
    assert.equal(revisions[0].original.sha256, detail.masterSha256);
    assert.equal(await hashFile(path.join(source, detail.master)), revisions[0].distributed.sha256, 'Wrong detail master');
  }
  const files = planClient(await json(path.join(source, 'assets-src/manifest.json')), parity.exportStructure['R01.glb'], vite,
    existsSync(path.join(source, 'manual/index.html')), hasCity ? await json(path.join(source, cityManifestFile)) : undefined,
    existsSync(path.join(source, 'specs/003-layer-one-monetization/checkout-art.md')), detail,
    existsSync(path.join(source, 'assets-src/spec004/canopy.json')),
    hasWilderness ? await json(path.join(source, 'assets-src/spec007/inventory.json')) : undefined);
  const actual = await tree(dist);
  assert.deepEqual(new Set(actual), new Set([...files.keys(), '.vite/manifest.json']), 'Unexpected or absent client distribution file');
  const distribution = [];
  const credited = [];
  for (const name of actual) {
    const file = path.join(dist, name);
    const hash = await hashFile(file);
    distribution.push([name, hash]);
    if (name === '.vite/manifest.json') {
      await mkdir(path.join(stage, 'metadata'), { recursive: true });
      await copyFile(file, path.join(stage, 'metadata/vite-manifest.json'));
      continue;
    }
    const expected = files.get(name);
    if (expected) { assert.equal(hash, expected.sha256, name); assert.equal((await lstat(file)).size, expected.bytes, name); }
    if (/^(?:credits|guides|assets\/spec00[27])\//.test(name)) assert.equal(hash, await hashFile(path.join(source, 'public', name)), name);
    if (hasWilderness && (name.startsWith('guides/') || name.startsWith('assets/spec007/'))) {
      credited.push({ path: name, sha256: hash, bytes: (await lstat(file)).size });
    }
    await copyRegular(dist, name, path.join(game, name));
  }
  if (hasWilderness) verifyCreditedFiles(credited, await json(path.join(source, 'assets-src/spec007/credits.json')));
  let inventory;
  if (hasCity) {
    const registered = registeredDigests(await json(path.join(source, cityRegisters.plates)), await json(path.join(source, cityRegisters.bench)));
    inventory = await collectInventory(game, registered, hasWilderness);
  }
  return { clientHash: digest(JSON.stringify(distribution)), inventory };
}
function run(program, args, cwd, env, capture = false) {
  return execFileSync(program, args, { cwd, env, encoding: 'utf8', stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'] })?.trim();
}
async function installService(source, stage, env, php, composer, installedWebMigrations, campaign = false) {
  const files = [...serviceFiles, ...installedWebMigrations];
  if (installedWebMigrations.length) files.push('server/src/StripeOrders.php', 'server/src/Routes/Commerce.php');
  if (campaign) files.push(...campaignMigrations, ...campaignServiceFiles);
  else if (existsSync(path.join(source, 'server/src/EpisodeOneSavePolicy.php'))) files.push('server/src/EpisodeOneSavePolicy.php');
  if (campaign && existsSync(path.join(source, 'server/src/WildernessRecords.php'))) files.push(...wildernessReaderFiles, wildernessMigration);
  for (const file of files) await copyRegular(source, file, path.join(stage, 'private', file));
  const server = path.join(stage, 'private/server');
  const args = composer ? [php, [composer]] : ['composer', []];
  // Composer installs into the package staging tree. Its enclosing Git checkout
  // may differ from the requested source (or be absent). The manifest records the
  // source revision. Pin the package version independently of that temporary path.
  const composerEnv = { ...env, COMPOSER_ROOT_VERSION: '1.0.0' };
  const invoke = (params, capture) => run(args[0], [...args[1], '--no-plugins', '--no-scripts', '--no-interaction', ...params], server, composerEnv, capture);
  assert.match(invoke(['--version'], true), /Composer version 2\.11\.3\b/, 'Use the documented Composer version');
  invoke(['install', '--prefer-dist', '--no-dev', '--no-progress']);
  invoke(['check-platform-reqs', '--no-dev']);
  const rootPackage = JSON.parse(run(php, ['-r', 'echo json_encode((require "vendor/composer/installed.php")["root"], JSON_THROW_ON_ERROR);'], server, composerEnv, true));
  assert.equal(rootPackage.pretty_version, '1.0.0');
  assert.equal(rootPackage.reference, null);
  const installed = await json(path.join(server, 'vendor/composer/installed.json'));
  const lock = await json(path.join(server, 'composer.lock'));
  const identities = list => list.map(p => [p.name,p.version,p.dist.reference]).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0);
  assert.equal(installed.dev, false);
  assert.deepEqual(identities(installed.packages), identities(lock.packages), 'Production dependency inventory mismatch');
}
async function publishFile(file, target) {
  try { await link(file, target); } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    assert.equal(await hashFile(file), await hashFile(target), 'Refusing to replace a different existing artifact');
  }
}
async function main() {
  const { values } = parseArgs({ options: { ref: { type: 'string', default: 'HEAD' }, out: { type: 'string', default: '.local/releases' },
    'game-base': { type: 'string', default: '/arcade/play/network-quest/' }, 'verify-inventory': { type: 'string' }, edition: { type: 'string', default: 'standard' }, help: { type: 'boolean' } } });
  if (values.help) { console.log('npm run package:release -- [--ref COMMIT] [--out DIRECTORY] [--game-base /nested/game/] [--edition standard|commercial-web] | --verify-inventory EXTRACTED_DIRECTORY'); return; }
  if (values['verify-inventory']) {
    const root = path.resolve(values['verify-inventory']);
    const gameDirectory = path.join(root, 'public', values['game-base'].slice(1));
    const count = await verifyInventory(gameDirectory, await json(path.join(gameDirectory, 'release.json')));
    console.log('Verified ' + count + ' inventory files beneath ' + gameDirectory);
    return;
  }
  assert(['standard', 'commercial-web'].includes(values.edition), 'Unknown web edition');
  const commercial = values.edition === 'commercial-web';
  const gamePath = values['game-base'];
  assert(gameRoute.test(gamePath) && gamePath.length <= 512, 'Invalid nested game path');
  const out = path.resolve(values.out);
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'nq-package-'));
  let publishing;
  try {
    const source = path.join(tmp, 'checkout');
    const stage = path.join(tmp, 'package');
    const game = path.join(stage, 'public', gamePath.slice(1));
    const env = { PATH: process.env.PATH, HOME: tmp, LC_ALL: 'C', TZ: 'UTC',
      npm_config_cache: process.env.npm_config_cache ?? path.join(os.homedir(), '.npm'),
      COMPOSER_HOME: path.join(tmp, 'composer-home'), COMPOSER_ALLOW_SUPERUSER: '1',
      VITE_GAME_BASE: gamePath, VITE_API_BASE: gamePath + 'api/v1' };
    for (const key of ['npm_config_offline', 'COMPOSER_CACHE_DIR', 'COMPOSER_DISABLE_NETWORK', 'SYSTEMROOT', 'TMPDIR']) {
      if (process.env[key]) env[key] = process.env[key];
    }
    const revision = run('git', ['rev-parse', '--verify', '--end-of-options', values.ref + '^{commit}'], project, env, true);
    assert(/^[0-9a-f]{40}$/.test(revision));
    run('git', ['clone', '--quiet', '--no-checkout', '--shared', project, source], tmp, env);
    run('git', ['checkout', '--quiet', '--detach', revision], source, env);
    const installedWebMigrations = webMigrations.filter(name => existsSync(path.join(source, name)));
    assert.deepEqual(installedWebMigrations, webMigrations.slice(0, installedWebMigrations.length), 'Commerce migration gap');
    if (commercial) {
      assert.equal(installedWebMigrations.length, webMigrations.length, 'Revision predates commercial cutover support');
      env.VITE_EPISODE_ONE_EDITION = 'web';
    }
    const checkedPackage = await json(path.join(source, 'package.json'));
    assert.equal(process.versions.node, checkedPackage.engines.node);
    assert.equal(run('npm', ['--version'], source, env, true), checkedPackage.engines.npm);
    run('npm', ['ci', '--ignore-scripts', '--no-fund', '--no-audit', '--prefer-offline'], source, env);
    run('npm', ['run', 'build'], source, env);
    const { clientHash, inventory } = await client(source, game, stage);
    await installService(source, stage, env, process.env.NQ_PHP_BIN ?? 'php', process.env.NQ_COMPOSER_PHAR, installedWebMigrations, Boolean(inventory));
    for (const name of ['LICENSE', 'LICENSE-ASSETS', 'NOTICE', 'assets-src/source-index.json', 'tools/fetch-sources.mjs',
      'docs/source-retrieval.md', 'docs/operations.md']) await copyRegular(source, name, path.join(stage, name));
    if (commercial) {
      const operatorDocs = ['specs/003-layer-one-monetization/quickstart.md', 'specs/003-layer-one-monetization/checkout-art.md',
        'docs/implementation/spec003/loops/007-launch-reset.md', 'docs/implementation/spec003/loops/008-order-lifecycle.md'];
      for (const name of operatorDocs) await copyRegular(source, name, path.join(stage, name));
    }
    for (const name of [schemaFile, 'tools/release-archive.py', recoveryCaseTool, 'release/INTEGRATION.md']) await copyRegular(project, name, path.join(stage, name));
    await copyRegular(project, 'release/game.htaccess', path.join(game, '.htaccess'));
    const depth = gamePath.split('/').filter(Boolean).length + 3;
    if (existsSync(path.join(source, 'assets-src/iron-city-source-index.json'))) {
      for (const item of ['assets-src/iron-city-source-index.json', 'docs/iron-city-sources.md']) {
        await copyRegular(source, item, path.join(stage, item));
      }
    }
    // The archive includes the two indexes and the derivative register.
    // Resolve other checkout-only references at this exact source revision.
    for (const name of ['docs/source-derivatives.json', 'docs/wilderness-copies.json', 'assets-src/wilderness-source-index.json']) {
      await copyRegular(source, name, path.join(stage, name));
    }
    for (const name of ['docs/source-retrieval.md', 'docs/iron-city-sources.md', 'docs/operations.md',
      'release/INTEGRATION.md', 'specs/003-layer-one-monetization/checkout-art.md']) {
      const local = path.join(stage, name);
      if (!existsSync(local)) continue;
      const body = await readFile(local, 'utf8');
      const portable = body.replace(/\]\(([^()\s]+)\)/g, (whole, href) => {
        if (href.startsWith('https://') || href.startsWith('#')) return whole;
        const [target, fragment] = href.split('#');
        const relative = path.posix.join(path.posix.dirname(name), target);
        safeRelative(relative);
        assert(existsSync(path.join(source, relative)), 'Missing checkout target ' + relative);
        if (existsSync(path.join(stage, relative))) return whole;
        return '](https://github.com/automateyournetwork/Network-Quest-Source/blob/' + revision + '/' + relative
          + (fragment ? '#' + fragment : '') + ')';
      });
      if (portable !== body) await writeFile(local, portable);
    }
    const front = `<?php\n// SPDX-License-Identifier: Apache-2.0\n// Fixed service entry. NQ_PACKAGE_ROOT is supplied only by the operator's SAPI configuration.\n$root = getenv('NQ_PACKAGE_ROOT') ?: dirname(__DIR__, ${depth});\nrequire $root . '/private/server/public/index.php';\n`;
    await mkdir(path.join(game, 'api/v1'), { recursive: true });
    await writeFile(path.join(game, 'api/v1/index.php'), front);
    const inputHash = name => hashFile(path.join(source, name));
    const saveSchema = contracts + '/save.schema.json';
    const policy = await json(path.join(source, 'server/content/save-policy.generated.json'));
    assert.deepEqual(policy.policies.map(p => p.contentVersion), ['1.0.0']);
    assert.equal((await json(path.join(source, 'content/spec001/world.json'))).contentVersion, '1.0.0');
    assert.equal((await json(path.join(source, 'src/state/migrations/spec001-0.9.1.json'))).contentVersion, '0.9.1');
    assert.equal((await json(path.join(source, saveSchema))).properties.saveSchemaVersion.const, 1);
    assert.match(await readFile(path.join(source, contracts, 'game-api.openapi.yaml'), 'utf8'), /^  version: 1\.0\.0$/m);
    const index = await json(path.join(source, 'assets-src/source-index.json'));
    const recipe = digest(JSON.stringify(await Promise.all(recipeFiles.map(async file => [file, await hashFile(path.join(project, file))]))));
    const hashes = { client: clientHash, policy: await inputHash('server/content/save-policy.generated.json'), schema: await inputHash(saveSchema),
      index: await inputHash('assets-src/source-index.json'), npm: await inputHash('package-lock.json'), composer: await inputHash('server/composer.lock'),
      recipe, migrations: await Promise.all(migrations.map(inputHash)), ledger: await inputHash(ledger) };
    if (inventory) {
      assert.equal((await json(path.join(source, 'specs/002-data-link-iron-city/contracts/save-v2.schema.json'))).properties.saveSchemaVersion.const, 2);
      const campaignPolicy = await json(path.join(source, 'server/content/campaign-policy.generated.json'));
      assert.equal(campaignPolicy.saveSchemaVersion, 2); assert.equal(campaignPolicy.contentVersion, '2.0.0');
      Object.assign(hashes, { campaignMigrations: await Promise.all(campaignMigrations.map(inputHash)),
        campaignPolicy: await inputHash('server/content/campaign-policy.generated.json'), campaignSchema: await inputHash('specs/002-data-link-iron-city/contracts/save-v2.schema.json') });
    }
    if (inventory?.illustrations) {
      hashes.campaignMigrations.push(await inputHash(wildernessMigration));
      hashes.wildernessSchema = await inputHash('specs/007-network-endless-wilderness/contracts/campaign.schema.json');
      hashes.wildernessPolicy = await inputHash('server/content/wilderness-policy.generated.json');
    }
    const web = installedWebMigrations.length ? { edition: values.edition, launchGeneration: commercial ? 1 : 0,
      migrations: await Promise.all(installedWebMigrations.map(inputHash)) } : undefined;
    const manifest = makeManifest(revision, gamePath, index.revision, hashes, inventory, Boolean(inventory), web);
    if (!inventory?.illustrations) assert.equal(index.repository, manifest.source.repository);
    validateManifest(manifest);
    await writeFile(path.join(game, 'release.json'), JSON.stringify(manifest, null, 2) + '\n');
    await mkdir(out, { recursive: true });
    publishing = await mkdtemp(path.join(out, '.nq-build-'));
    const basename = 'network-quest-' + manifest.releaseVersion + '.tar.gz';
    const archive = path.join(publishing, basename);
    run('python3', ['tools/release-archive.py', 'create', stage, archive], project, env);
    const sha256 = await hashFile(archive);
    await writeFile(archive + '.sha256', sha256 + '  ' + basename + '\n');
    await publishFile(archive, path.join(out, basename));
    await publishFile(archive + '.sha256', path.join(out, basename + '.sha256'));
    console.log(JSON.stringify({ artifact: path.join(out, basename), bytes: (await lstat(archive)).size, sha256, clientHash, revision,
      inventory: inventory ? Object.fromEntries(groupsFor(inventory).map(group => [group, inventory[group].length])) : undefined }));
  } finally {
    if (publishing) await rm(publishing, { recursive: true, force: true });
    await rm(tmp, { recursive: true, force: true });
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
