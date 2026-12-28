// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Exercise an actual extracted package. The loopback-only CLI server uses the service's
// explicit local transport. Apache/LiteSpeed rewrite, TLS and host policy need their own checks.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp, mkdir, rm, realpath, writeFile, readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, firefox } from 'playwright';
import { validateManifest, verifyInventory } from '../../tools/package-release.mjs';

const pkg = await realpath(process.argv[2]);
const gamePath = process.argv[3] ?? '/arcade/play/network-quest/';
assert(/^\/(?:[A-Za-z0-9_-]+\/)+$/.test(gamePath));
const publicRoot = path.join(pkg, 'public');
const game = path.join(publicRoot, gamePath);
const manifest = JSON.parse(await readFile(path.join(game, 'release.json'), 'utf8'));
validateManifest(manifest);
assert.equal(manifest.gamePath, gamePath);
const commercial = manifest.web?.edition === 'commercial-web';
const threeVolumes = manifest.campaign?.realms.includes('spec007');
const php = process.env.NQ_PHP_BIN ?? 'php';
const tmp = await realpath(await mkdtemp(path.join(os.tmpdir(), 'nq-release-smoke-')));
const rootList = JSON.stringify([publicRoot]);
const configFile = path.join(tmp, 'config.json');
const token = randomBytes(32).toString('hex');
const env = { PATH: process.env.PATH, HOME: tmp, NQ_ENVIRONMENT: 'local', NQ_GAME_BASE: gamePath, NQ_API_BASE: manifest.api.path,
  NQ_DEV_PROXY_TOKEN: token, NQ_DOCUMENT_ROOTS_JSON: rootList };
let server;
let browser;
async function stopPhp() {
  if (server && server.exitCode === null && !server.signalCode) {
    const done = once(server, 'exit');
    server.kill(); await done;
  }
  server = undefined;
}

async function guideResponses(home) {
  const count = await verifyInventory(game, manifest);
  const types = { html: 'text/html', txt: 'text/plain', pdf: 'application/pdf', png: 'image/png', webp: 'image/webp' };
  const rows = Object.values(manifest.inventory).flat();
  for (const row of rows) {
    const reply = await fetch(home + row.path, { redirect: 'error' });
    assert.equal(reply.status, 200, row.path);
    const bytes = Buffer.from(await reply.arrayBuffer());
    assert.equal(bytes.length, row.bytes, row.path);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), row.sha256, row.path);
    const extension = row.path.split('.').at(-1);
    if (types[extension]) assert.equal(reply.headers.get('content-type')?.split(';')[0], types[extension], row.path);
    if (extension === 'glb') assert.equal(bytes.subarray(0, 4).toString('ascii'), 'glTF', row.path);
    if (extension === 'pdf') assert.equal(bytes.subarray(0, 5).toString('ascii'), '%PDF-', row.path);
    if (row.path === 'guides/wilderness/faq.txt') {
      assert.deepEqual([...bytes.toString().matchAll(/^\[(WS\d\d)\] /gm)].map(match => match[1]), ['WS01', 'WS02', 'WS03', 'WS04', 'WS05', 'WS06']);
    }
  }
  assert.equal(count, 144);
  return count;
}

async function readBooks(engine, home) {
  const browser = await engine.launch(engine === chromium ? { headless: true, args: ['--mute-audio'] }
    : { headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 5 } });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const errors = [];
    page.setDefaultTimeout(10_000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (!response.ok()) errors.push(response.status() + ' ' + response.url()); });
    await page.route('**/*', route => {
      const request = route.request();
      if (request.method() === 'GET' && request.url().startsWith(home) && !request.url().startsWith(home + 'api/')) return route.continue();
      errors.push(request.method() + ' ' + request.url());
      return route.abort();
    });
    let bookmarks = 0;
    for (const [id, dir, letter, rooms] of [
      ['spec001', 'manual/', 'R', 12], ['spec002', 'manual/iron-city/', 'C', 12], ['spec007', 'manual/wilderness/', 'W', 24],
    ]) {
      const volume = home + dir;
      await page.goto(volume);
      await page.locator('#title-heading').waitFor();
      await page.locator('.frontispiece img').evaluate(image => image.decode());
      assert.equal(await page.locator('.masthead nav a').count(), 7);
      await page.goto(volume + '#controls');
      await page.locator('#heading-controls').waitFor();
      await page.goto(volume + '#bench');
      await page.locator('#heading-bench').waitFor();
      for (let i = 1; i <= rooms; i++) {
        const room = letter + String(i).padStart(2, '0');
        await page.goto(volume + '#atlas/' + room);
        const plate = letter === 'R' ? 'rooms/' + room + '.webp' : (letter === 'C' ?
          (room === 'C12' ? 'combined/' : '') + 'iron-city/' : 'wilderness/') + room + '-plate.webp';
        // Firefox can still be retiring the previous request immediately
        // after a hash change. Await the new picture and selection together.
        const selector = '#book img[src$="/guides/' + plate + '"]';
        await page.waitForFunction(({ value, selector }) => {
          const image = document.querySelector(selector);
          return image?.complete && image.naturalWidth > 0 && [...document.querySelectorAll('select')].some(s => s.value === value);
        }, { value: id + ':' + room, selector });
        await page.locator(selector).first().evaluate(image => image.decode());
        bookmarks++;
      }
      if (letter === 'C') {
        await page.locator('.atlas-exits a[href$="wilderness/#atlas/W01"]').press('Enter');
        await page.waitForURL(home + 'manual/wilderness/#atlas/W01');
        await page.locator('#book a[href$="iron-city/#atlas/C12"]').first().press('Enter');
        await page.waitForURL(volume + '#atlas/C12');
      }
      await page.goto(volume + '#colophon');
      const link = page.getByRole('link', { name: 'Sources for all three field guides', exact: true });
      assert.equal(await link.evaluate(anchor => anchor.href), home + manifest.source.index);
      const earlier = page.getByRole('link', { name: 'Published source for the two-realm edition', exact: true });
      assert.equal(await earlier.getAttribute('href'), manifest.source.repository + '/tree/' + manifest.source.earlierRelease);
    }
    await page.goto(home + manifest.source.index);
    await page.locator('#field-guides').waitFor();
    assert.equal(await page.locator('.book-credit').count(), 3);
    assert.deepEqual(errors, []);
    return { version: browser.version(), bookmarks };
  } finally { await browser.close(); }
}
try {
  const dirs = commercial ? ['game', 'ledger', 'archive', 'ledger-archive', 'restored'] : ['game', 'ledger'];
  for (const name of dirs) await mkdir(path.join(tmp, name), { mode: 0o700 });
  const socket = createServer();
  socket.listen(0, '127.0.0.1'); await once(socket, 'listening');
  const port = socket.address().port; await new Promise(resolve => socket.close(resolve));
  const local = 'http://127.0.0.1:' + port;
  const origin = 'https://127.0.0.1:' + port;
  const conf = { origin, gamePath, databasePath: path.join(tmp, 'game/data.sqlite'), ledgerFile: path.join(tmp,'ledger/deletions.sqlite'),
    rateKey: randomBytes(32).toString('base64url'), googleClientId: 'synthetic-local', googleClientSecret: 'synthetic-local',
    githubClientId: 'synthetic-local', githubClientSecret: 'synthetic-local',
    googleCallback: origin + manifest.api.path + '/auth/google/callback', githubCallback: origin + manifest.api.path + '/auth/github/callback',
    rollbackRoots: [path.join(tmp, 'game')], backupSeconds: 604800, restorationSeconds: 86400, retentionEvidence: 'local-disposable-package-smoke' };
  if (commercial) {
    conf.episodeOneLaunchGeneration = 1;
    conf.rollbackRoots.push(path.join(tmp, 'archive'));
  }
  await writeFile(configFile, JSON.stringify(conf), { mode: 0o600, flag: 'wx' });
  for (const file of [conf.ledgerFile, conf.ledgerFile + '.lock']) await writeFile(file, '', { mode: 0o600, flag: 'wx' });
  // Delegate API to the actual shipped front controller. All other paths use this PHP server's docroot.
  const router = path.join(tmp, 'router.php');
  await writeFile(router, `<?php
    $base = getenv('NQ_GAME_BASE');
    if (str_starts_with($_SERVER['REQUEST_URI'], $base . 'api/v1/')) {
      require $_SERVER['DOCUMENT_ROOT'] . $base . 'api/v1/index.php';
      return true;
    }
    // PHP's built-in server falls back to ancestor index.html for missing names.
    // A static game handoff only serves real files and directories in its docroot.
    $requested = realpath($_SERVER['DOCUMENT_ROOT'] . parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
    if ($requested === false || !str_starts_with($requested, $_SERVER['DOCUMENT_ROOT'] . '/')) {
      http_response_code(404); return true;
    }
    return false;
`);
  function api(suffix) {
    return fetch(local + manifest.api.path + suffix, { headers: { 'x-forwarded-proto': 'https', 'x-nq-dev-proxy': token } });
  }
  async function listen(configured) {
    server = spawn(php, ['-S', '127.0.0.1:' + port, '-t', publicRoot, router], {
      cwd: tmp, env: configured ? { ...env, NQ_CONFIG_FILE: configFile } : env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 100; attempt++) {
      try { if ((await fetch(local + gamePath + 'release.json')).ok) return; } catch { /* listener is starting */ }
      if (server.exitCode !== null) throw Error('PHP package fixture exited');
      await delay(25);
    }
    throw Error('PHP package fixture unavailable');
  }
  function setup(fragment) {
    const prelude = String.raw`require $argv[1].'/private/server/src/Application.php';
      $roots = json_decode(getenv('NQ_DOCUMENT_ROOTS_JSON'), true, flags: JSON_THROW_ON_ERROR);
      $cfg = NetworkQuest\Configuration::load($argv[2], $roots);
      $db = NetworkQuest\Database::open($cfg->databasePath, $roots);`;
    return execFileSync(php, ['-r', prelude + fragment, '--', pkg, configFile], { env, encoding: 'utf8' });
  }
  await listen(false);
  const unavailable = await api('/session');
  assert.equal(unavailable.status, 503); assert.match(unavailable.headers.get('cache-control'), /no-store/);
  await stopPhp();
  await listen(true);
  assert.equal((await api('/session')).status, 503);
  setup(String.raw`
    $db->migrate([1 => file_get_contents($argv[1].'/private/server/migrations/001_game.sql')]);
    NetworkQuest\DeletionLedger::initialize($cfg->ledgerFile, $roots, $cfg->rollbackRoots,
      new NetworkQuest\DeletionRetentionPolicy($cfg->backupSeconds,$cfg->restorationSeconds,$cfg->retentionEvidence));`);
  assert.equal((await api('/session')).status, 503);
  let versions = JSON.parse(setup(String.raw`
    $db->migrate();
    foreach (['Google\\Client', 'League\\OAuth2\\Client\\Provider\\GenericProvider', 'Opis\\JsonSchema\\Validator'] as $class)
      if (!class_exists($class)) exit(2);
    echo json_encode($db->readMigrationChecksums(), JSON_THROW_ON_ERROR);`));
  assert.deepEqual(versions, manifest.hashes.migrations.map((checksum,i) => ({ version: i + 1, checksum })));
  if (manifest.web) {
    const installed = JSON.parse(setup(String.raw`
      echo json_encode($db->connection()->query('SELECT checksum FROM web_commerce_migrations ORDER BY version')->fetchAll(PDO::FETCH_COLUMN), JSON_THROW_ON_ERROR);`));
    assert.deepEqual(installed, manifest.web.migrations);
    if (installed.length >= 2) for (const asset of ['network-quest-logo.png', 'physical-layer.jpg']) {
      assert.equal((await fetch(local + gamePath + 'assets/commerce/' + asset)).status, 200);
    }
  }
  if (commercial) {
    assert.equal((await api('/session')).status, 503, 'Generation-one service must fence the prelaunch database.');
    const settings = { databasePath: conf.databasePath, ledgerFile: conf.ledgerFile, rollbackRoots: conf.rollbackRoots,
      backupSeconds: conf.backupSeconds, restorationSeconds: conf.restorationSeconds, retentionEvidence: conf.retentionEvidence,
      archiveDir: path.join(tmp, 'archive'), ledgerArchiveDir: path.join(tmp, 'ledger-archive'), restoreDir: path.join(tmp, 'restored'),
      keyFile: path.join(tmp, 'game.key'), ledgerKeyFile: path.join(tmp, 'ledger.key') };
    const jobs = path.join(tmp, 'jobs.json');
    for (const name of [settings.keyFile, settings.ledgerKeyFile]) await writeFile(name, randomBytes(32), { mode: 0o600, flag: 'wx' });
    await writeFile(jobs, JSON.stringify(settings), { mode: 0o600, flag: 'wx' });
    function job(entry, ...args) {
      return JSON.parse(execFileSync(php, [path.join(pkg, 'private/server/bin', entry), jobs, ...args], { env, encoding: 'utf8' }));
    }
    assert.equal(job('backup.php', 'episode-one-plan').status, 'ready');
    job('backup.php', 'drain');
    const before = job('backup.php', 'game').archive;
    assert.equal(job('backup.php', 'episode-one-apply', before).status, 'applied');
    assert.equal(job('backup.php', 'episode-one-apply', before).status, 'already-applied');
    const after = job('backup.php', 'game').archive;
    assert.equal(job('restore.php', 'rollback', after, path.join(settings.restoreDir, 'checked.sqlite')).ok, true);
    job('backup.php', 'resume');
  }
  // Database::migrate() installs the Level 1 baseline. Enable the matching
  // campaign reader and writer only on this disposable package store.
  if (manifest.campaign) {
    if (threeVolumes) {
      conf.wildernessRollout = 'write';
      await writeFile(configFile, JSON.stringify(conf));
    }
    versions = JSON.parse(setup(String.raw`
      $steps = [];
      foreach (['001_game','002_delete_reauth','003_campaign_parts','004_city_choices',
          '005_city_observation_freshness'] as $i => $file) {
        $steps[$i + 1] = file_get_contents($argv[1].'/private/server/migrations/'.$file.'.sql');
      }
      if (($cfg->wildernessRollout ?? 'off') === 'write') {
        $steps[6] = file_get_contents($argv[1].'/private/server/migrations/wilderness/006_issued.sql');
      }
      $db->migrate($steps);
      echo json_encode($db->readMigrationChecksums(), JSON_THROW_ON_ERROR);`));
    assert.equal(versions.length, manifest.database.campaignCurrent);
    assert.deepEqual(versions, [...manifest.hashes.migrations, ...manifest.hashes.campaignMigrations]
      .map((checksum, i) => ({ version: i + 1, checksum })));
  }
  const session = await api('/session');
  assert.equal(session.status, 200); assert.match(session.headers.get('cache-control'), /no-store/);
  assert.equal((await session.json()).state, 'guest'); assert.match(session.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(session.headers.get('set-cookie'), /;\s*Secure(?:;|$)/i);
  assert.equal((await api('/save')).status, 401);
  for (const name of ['credits/media.html','credits/notices.txt','assets/models/R01.glb','assets/audio/ambience/r01.mp3','release.json']) {
    assert.equal((await fetch(local + gamePath + name)).status, 200, name);
  }
  for (const name of ['private/server/composer.lock', 'private/server/content/save-policy.generated.json', 'SHA256SUMS','assets-src/source-index.json','config.json']) {
    for (const prefix of ['/', gamePath]) assert.equal((await fetch(local + prefix + name)).status, 404, name);
  }
  const listing = execFileSync(process.execPath, ['tools/fetch-sources.mjs', '--list'], { cwd: pkg, env, encoding: 'utf8' });
  const index = JSON.parse(await readFile(path.join(pkg, 'assets-src/source-index.json'), 'utf8'));
  assert.equal(listing.trim().split('\n').length, index.files.length);
  const library = threeVolumes ? { responses: await guideResponses(local + gamePath),
    chromium: await readBooks(chromium, local + gamePath), firefox: await readBooks(firefox, local + gamePath) } : undefined;
  browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
  const page = await browser.newPage();
  await page.goto(local + gamePath);
  if (commercial && manifest.campaign) {
    if (threeVolumes) {
      await page.getByText(/^One account save holds your progress\./).waitFor();
      // Exercise the built import helper. A failed link left in the head can
      // trick a second import into opening the game without the room styles.
      let attempts = 0;
      await page.route('**/assets/journey-*.css', route => ++attempts === 1 ? route.abort() : route.continue());
      await page.getByRole('button', {name: 'Start Level 3 · The Endless Wilderness', exact: true}).click();
      await page.getByText(/The expedition register did not open/).waitFor();
      assert.equal(attempts, 1);
      await page.getByRole('button', {name: 'Retry', exact: true}).click();
      await page.getByRole('button', {name: 'Begin at the Outer Postern', exact: true}).click();
      await page.locator('.nq-guest-stage[data-room="W01"]').waitFor();
      assert.equal(attempts, 2);
      assert.equal(await page.locator('link[rel="stylesheet"][href*="/assets/journey-"]').evaluate(
        link => link.sheet.cssRules.length > 0), true);
      await page.reload();
    } else {
      await page.getByText('One save holds both levels. Sign in with the same account to continue.', {exact: true}).waitFor();
    }
    await page.getByRole('button', {name: 'Start Level 2 · Iron City', exact: true}).waitFor();
    assert.equal(await page.getByText(/progress saved before the web launch has been reset/i).count(), 0);
  } else if (commercial) {
    await page.getByText(/progress saved before the web launch has been reset/i).waitFor();
  }
  await page.getByRole('button', { name: 'New Adventure', exact: true }).click();
  await page.getByRole('heading', { name: 'The Arrival Lift', exact: true }).waitFor();
  console.log(JSON.stringify({ release: manifest.releaseVersion, client: manifest.hashes.client, chromium: browser.version(),
    staticGame: 'New Adventure to The Arrival Lift', sourceEntries: index.files.length, gameMigrations: versions.map(v => v.version),
    unconfigured: 503, uninitialized: 503, oneMigration: 503, configuredGuest: session.status, unauthenticatedSave: 401,
    privatePathsAbsent: 10, library }));
} finally {
  try { if (browser) await browser.close(); }
  finally { await stopPhp(); await rm(tmp, { recursive: true, force: true }); }
}
