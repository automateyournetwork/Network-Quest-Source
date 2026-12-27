// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview, type PreviewServer } from 'vite';
import { tabTo } from './support/adventure-controls';

const basePath = '/arcade/play/network-quest/';
const entry = basePath + 'tests/e2e/support/wilderness/index.html';
const test = base.extend<{}, { guestEntry: string }>({
  // Serve only the built guest entry. Each worker owns its port, cache and output.
  guestEntry: [async ({}, use) => {
    const root = await mkdtemp(join(tmpdir(), 'nq-wilderness-'));
    const config = {
      configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'silent',
      cacheDir: join(root, 'cache'), build: { outDir: join(root, 'guest') },
      preview: { host: '127.0.0.1', port: 0, strictPort: true },
    } as const;
    let server: PreviewServer | undefined;
    try {
      await build(config);
      // The diagnostic omits publicDir. W05 still needs its real sprite in low detail.
      const sprites = 'assets/spec007/sprites';
      const destination = join(config.build.outDir, sprites);
      await mkdir(destination, { recursive: true });
      await copyFile(join('public', sprites, 'fibber.webp'), join(destination, 'fibber.webp'));
      server = await preview(config);
      const address = server.httpServer.address();
      if (!address || typeof address === 'string') throw new Error('Missing guest preview port');
      await use('http://127.0.0.1:' + address.port + entry);
    } finally {
      try { await server?.close(); }
      finally { await rm(root, { recursive: true, force: true }); }
    }
  }, { scope: 'worker' }],
  page: async ({ page, guestEntry }, use) => {
    const origin = new URL(guestEntry).origin;
    const faults: string[] = [];
    await page.context().route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      if (request.method() === 'GET' && url.origin === origin &&
        (url.pathname === entry || url.pathname.startsWith(basePath + 'assets/'))) return route.continue();
      faults.push('Unexpected request ' + request.method() + ' ' + url.pathname);
      return route.abort();
    });
    page.on('pageerror', error => faults.push(error.message));
    page.on('console', message => { if (message.type() === 'error') faults.push(message.text()); });
    page.on('response', response => {
      if (response.status() >= 400) faults.push(response.status() + ' ' + new URL(response.url()).pathname);
    });
    await page.goto(guestEntry);
    await expect(page.locator('.nq-guest-stage')).toHaveAttribute('data-room', 'W01');
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
    await use(page);
    expect(faults).toEqual([]);
  },
});

type Input = 'keyboard' | 'pointer';
type Name = string | RegExp;

// Navigate through the real tab order and native radio groups. No direct focus,
// synthetic activation or Playwright form setters on the keyboard path.
function controls(page: Page, input: Input) {
  const dialog = page.getByRole('dialog').filter({ visible: true });
  const stage = page.locator('.nq-guest-stage:visible');
  const caption = page.locator('.nq-shell-status:visible');
  const button = (name: Name) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const key = (value: string) => page.keyboard.press(value);
  async function activate(control: Locator) {
    if (input === 'pointer') return control.click();
    await tabTo(page, control);
    await expect(control).toBeInViewport();
    await key('Enter');
  }
  const press = (name: Name) => activate(button(name));
  const verb = (name: 'Walk' | 'Look' | 'Talk' | 'Use') => press(new RegExp('^' + name + '(?:$| ' + name[0] + '$)'));
  async function choose(group: string, name: Name) {
    const field = dialog.getByRole('group', { name: group, exact: true });
    const radio = field.getByRole('radio', { name, exact: typeof name === 'string' });
    if (input === 'pointer') await radio.click();
    else {
      const options = field.getByRole('radio');
      const checked = field.getByRole('radio', { checked: true });
      await tabTo(page, await checked.count() ? checked : options.first());
      const count = await options.count();
      for (let i = 1; i < count && !await radio.evaluate(el => el === document.activeElement); i++) {
        await key('ArrowRight');
      }
      await expect(radio).toBeFocused();
      await expect(radio).toBeInViewport();
      await key('Space');
    }
    await expect(radio).toBeChecked();
  }
  async function enter(name: string, value: string) {
    const field = dialog.getByRole('textbox', { name, exact: true });
    if (input === 'pointer') await field.click();
    else await tabTo(page, field);
    await page.keyboard.type(value);
    await expect(field).toHaveValue(value);
  }
  async function close(opener: Name, label = 'Back to room') {
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    if (input === 'keyboard') await key('Escape');
    else await press(label);
    await expect(dialog).toHaveCount(0);
    await expect(button(opener)).toBeFocused();
  }
  async function visit(room: 'W01' | 'W02' | 'W05') {
    await press('Game');
    await press(new RegExp('^' + room + ' ·'));
    await expect(stage).toHaveAttribute('data-room', room);
  }
  async function proofs(...expected: string[]) {
    await press('Evidence');
    await expect(dialog).toHaveAccessibleName('Evidence and captions');
    expect((await dialog.innerText()).match(/spec007:O\d\d/g) ?? []).toEqual(expected);
    await close('Evidence', 'Close Evidence and captions');
  }
  return { stage, dialog, caption, button, key, activate, press, verb, choose, enter, close, visit, proofs };
}

type Controls = ReturnType<typeof controls>;

async function handOver({ verb, press, choose, caption }: Controls) {
  await verb('Look');
  await press('Look at NQ letter');
  await expect(caption).toContainText('An unstamped example from 192.0.2.31/24');
  await verb('Use');
  await press('Use NQ letter');
  await choose('Sender IP', '192.0.2.31');
  await choose('Local gateway IP', '192.0.2.1');
  await press('Hand the letter to Gary');
  await expect(caption).toContainText('Only 30 bytes inside');
  await verb('Talk');
  await press('Talk to ARP Seal');
  await expect(caption).toContainText(/198\.51\.100\.7.*beach chair.*ARP stays on this link.*No request leaves/);
}

async function resolveHop({ verb, press, choose }: Controls, hop: string) {
  await verb('Use');
  await press('Use ARP Seal');
  await choose('Next hop on Gi0/1', hop);
  await press('Ask the Seal to resolve it');
}

async function dispatch({ press, choose }: Controls, ttl: '63' | '64') {
  await press('Use NQ letter');
  await choose('Arriving destination MAC', '02:00:00:00:10:01');
  await press('Next choice');
  await choose('Departing destination MAC', '02:00:00:00:30:02');
  await choose('Departing source MAC', '02:00:00:00:30:01');
  await press('Next choice');
  await choose('Departing source IP', '192.0.2.31');
  await choose('Departing destination IP', '198.51.100.7');
  await press('Next choice');
  await choose('Departing TTL', ttl);
  await press('Seal and send');
}

// Compare observed rows with the independent T008 letter, including capture order.
async function compareEnvelopes(dialog: Locator) {
  const table = dialog.getByRole('table', { name: 'Across this router' });
  await expect(table.getByRole('columnheader')).toHaveText(['Field', 'In · Gi0/0', 'Out · Gi0/1']);
  for (const [name, before, after] of [
    ['Destination MAC', '02:00:00:00:10:01', '02:00:00:00:30:02'],
    ['Source MAC', '02:00:00:00:10:31', '02:00:00:00:30:01'],
    ['FCS', 'b2 b9 48 2d', '32 1b 53 eb'],
    ['Source IP', '192.0.2.31', '192.0.2.31'],
    ['Destination IP', '198.51.100.7', '198.51.100.7'],
    ['TTL', '64', '63'], ['IP checksum', '8e74', '8f74'],
  ] as const) {
    const row = table.getByRole('row').filter({ has: dialog.page().getByRole('rowheader', { name, exact: true }) });
    await expect(row.getByRole('cell')).toHaveText([before, after]);
  }
}

async function hearWitnesses({ press, choose }: Controls) {
  await choose('Which /24 belongs in the ledger?', 'Static via 203.0.113.6 · AD 1');
  await choose('What settles their dispute?', 'Lowest AD for the same prefix');
  await press('Call the next witness');
  await choose('Which /25 paths stay?', 'Both .10 and .26');
  await choose('Which numbers matter?', 'Equal costs in one OSPF class');
  await choose('Same pair, unchanged table?', 'Keep the same path');
  await press('Call the next witness');
  await choose('Connected link for .6', '203.0.113.4/30');
  await choose('Choose neighbour and envelope', /^a6 · 203\.0\.113\.6 · Gi0\/0$/);
  await press('Take the first packet');
}

for (const input of ['keyboard', 'pointer'] as const) {
  test(input + ' · W01 · read the letter and verify a single local hop', async ({ page }) => {
    if (input === 'pointer') await page.setViewportSize({ width: 1440, height: 900 });
    const ui = controls(page, input);
    const { stage, caption, button, press, close, dialog, proofs } = ui;
    await expect(stage).toContainText('The Blank Atlas · Attempt 1');
    if (input === 'pointer') {
      await button('Look at NQ letter').click({ button: 'right' });
      await expect(stage).toContainText('Look at the NQ letter');
    }
    await handOver(ui);
    await press('Inspect attempt');
    await expect(dialog.getByRole('table', { name: 'Across this router' })).toHaveCount(0);
    await close('Inspect attempt');
    await proofs();
    await resolveHop(ui, '203.0.113.2');
    await expect(caption).toContainText('203.0.113.2 uses 02:00:00:00:30:02 on Gi0/1');
    await dispatch(ui, '63');
    await expect(dialog).toContainText(/O01 complete.*TTL fell to 63.*Remote delivery is unverified/);
    await compareEnvelopes(dialog);
    await press('Replay');
    await expect(dialog.getByRole('combobox', { name: 'Go to text step' })).toHaveValue('Step 1');
    await press('Next');
    await expect(dialog.getByRole('combobox', { name: 'Go to text step' })).toHaveValue('Step 2');
    await press('Skip to last');
    await compareEnvelopes(dialog);
    await close('Use NQ letter');
    await expect(stage).toContainText('O01 · One hop verified');
    await proofs('spec007:O01');
  });

  for (const scale of ['175', '200']) {
    test(input + ' · W02 · keep the full caption and fence reachable at ' + scale + '%', async ({ page }) => {
      const { stage, dialog, button, press, close, visit, verb, proofs } = controls(page, input);
      const sizes = scale === '175' ? [[1024, 600]] as const : [[568, 320], [640, 360], [844, 390]] as const;
      for (const [index, [width, height]] of sizes.entries()) {
        await page.setViewportSize({ width, height });
        if (!index) {
          await press('Sound and reading');
          const size = dialog.getByRole('combobox', { name: 'Text size' });
          if (input === 'keyboard') {
            await tabTo(page, size);
            await page.keyboard.type(scale);
          } else await size.selectOption(scale);
          await expect(size).toHaveValue(scale);
          await close('Sound and reading', 'Close Sound and reading');
        }
        await visit('W02');
        await verb('Use');
        await press('Read full caption');
        await expect(dialog).toContainText(/Use selected.*Herons and Badgers claimed the same land.*Help me move a fence/);
        await close('Read full caption');
        // The shallow-stage side strip used to reserve all but four pixels.
        await expect.poll(() => stage.evaluate(el => el.clientHeight)).toBeGreaterThan(100);
        await press('Use folding fence');
        await expect(dialog).toHaveAccessibleName('The folding fence');
        await close('Use folding fence');
        const fence = button('Use folding fence');
        await expect(fence).toBeInViewport({ ratio: 0.95 });
        expect(await fence.evaluate(el => {
          const rect = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
        })).toBe(true);
        await proofs();
      }
    });
  }

  test(input + ' · W02 · walk to the Valley, repair an overlap and test both bridge ends', async ({ page }) => {
    const { press, choose, enter, verb, close, stage, dialog, caption, proofs, visit } = controls(page, input);
    await press('Walk to the Valley');
    await expect(stage).toHaveAttribute('data-room', 'W02');
    await press('Look at Maskwell');
    await expect(dialog).toContainText('The Herons fence crosses the Badgers fence at 10.20.0.64/26');
    await close('Look at Maskwell');
    await proofs();
    await verb('Use');
    await press('Use folding fence');
    await press('Raise fences');
    await expect(dialog).toHaveAccessibleName('Maskwell stops the survey');
    await expect(dialog).toContainText('Move one whole plot');
    await expect(dialog).not.toContainText('O02 complete');
    await press('Try again');
    await press('Next plot');
    await press('Raise fences');
    await expect(stage).toContainText('Use the fallow quilt · Attempt 2');
    await expect(caption).toContainText('10.20.0.240/30');
    await press('Use fallow quilt');
    await enter('Unused prefixes, separated by commas or lines', '10.20.0.244/30, 10.20.0.248/29');
    await press('Lay the quilt');
    await press('Use cottage weathercock');
    await enter('Cottage address', '126');
    await enter('Directed broadcast', '127');
    await press('Ring the weathercock');
    await expect(caption).toContainText('The Badgers answer at 10.20.0.126. The whole farm hears 10.20.0.127.');
    await proofs();
    await press('Use footbridge');
    await choose('Which addresses can hold an endpoint?', '10.20.0.240 and 10.20.0.241');
    await choose('Directed broadcast on the /31', 'None');
    await press('Test the bridge');
    await expect(dialog).toContainText(/O02 complete.*both 10\.20\.0\.240 and 10\.20\.0\.241 with no directed broadcast/);
    const table = dialog.getByRole('table', { name: 'Maskwell’s survey of 10.20.0.0/24' });
    await expect(table.getByRole('rowheader')).toHaveText(['Badgers', 'Herons', 'Voles', 'Wrens', 'Bridge']);
    await expect(table.getByRole('row', { name: /^Herons/ })).toContainText('10.20.0.128/26');
    await expect(dialog).toContainText('10.20.0.127 · Badgers directed broadcast');
    await close('Use footbridge');
    await visit('W01');
    await expect(stage).toContainText('The Blank Atlas · Attempt 1');
    await press('Walk to the Valley');
    await expect(stage).toContainText('O02 complete · The four farms are home · Attempt 2');
    await proofs('spec007:O02');
  });

  test(input + ' · W05 · inspect the maps, challenge a wrong reason and prove six sends', async ({ page }) => {
    const ui = controls(page, input);
    const { press, choose, verb, close, stage, dialog, visit, proofs } = ui;
    await visit('W05');
    for (const [target, title, observation] of [
      ['Professor Ribbit · RIB', /^show ip route vrf HALL/, '198.51.100.0/24'],
      ['Fibber · FIB', /^show ip cef vrf HALL/, 'Gi0/1 · a10'],
      ['Adjacent Annie · Rack', /^Cached IPv4 adjacencies/, '02:00:00:05:00:1a'],
    ] as const) {
      await press('Look at ' + target);
      await expect(dialog).toContainText('Read only. No packet or reply is observed here.');
      await expect(dialog.getByRole('table', { name: title })).toContainText(observation);
      await close('Look at ' + target);
    }
    await proofs();
    await verb('Use');
    await press('Use Longshot’s desk');
    await hearWitnesses(ui);
    const left = 'OSPF /25 via 203.0.113.10', right = 'OSPF /25 via 203.0.113.26';
    const longest = 'The /25 is the longest installed match';
    await choose('Installed route and next hop', left);
    await choose('Why this route?', 'The lowest AD wins for this packet');
    await press('Predict and send');
    await expect(dialog).toContainText(/Objection.*wins by length among installed prefixes/);
    await expect(dialog).not.toContainText('O05 complete');
    await press('Retest at cost 21');
    await choose('Installed route and next hop', right);
    await choose('Why this route?', 'Lower OSPF cost for the same /25');
    await choose('Envelope from Annie’s rack', /^a26 · 203\.0\.113\.26 · Gi0\/3$/);
    await press('Predict and send');
    await expect(dialog).toContainText('This practice earns no tribunal proof.');
    await expect(dialog).toContainText('via 203.0.113.26 on Gi0/3');
    await press('Start a fresh hearing');
    await hearWitnesses(ui);

    // T012 asks for three destinations, a repeat and two dispatches for the second pair.
    const first = [left, longest, '192.0.2.31 → 198.51.100.7 · 198.51.100.0/25 via 203.0.113.10 on Gi0/1'] as const;
    const partner = [right, longest, '192.0.2.32 → 198.51.100.7 · 198.51.100.0/25 via 203.0.113.26 on Gi0/3'] as const;
    const sends = [
      first,
      ['Static /24 via 203.0.113.6', 'Outside the /25, still inside the /24',
        '192.0.2.31 → 198.51.100.200 · 198.51.100.0/24 via 203.0.113.6 on Gi0/0'],
      ['Static /0 via 203.0.113.14', 'Only the default matches',
        '203.0.113.26 → 192.0.2.99 · 0.0.0.0/0 via 203.0.113.14 on Gi0/2'],
      first, partner, partner,
    ] as const;
    for (const [index, [route, why, result]] of sends.entries()) {
      await choose('Installed route and next hop', route);
      await choose('Why this route?', why);
      await press('Predict and send');
      await expect(dialog).toContainText(result);
      await expect(dialog).toContainText('No reply or distant delivery was observed.');
      if (index < sends.length - 1) {
        await expect(dialog).not.toContainText('O05 complete');
        await press('Next packet');
      }
    }
    await expect(dialog).toContainText('O05 complete');
    await press('Inspect sent packets');
    const records = dialog.getByRole('combobox', { name: 'Dispatch' });
    await expect(records.getByRole('option')).toHaveCount(6);
    await press('Replay');
    await expect(dialog.getByRole('combobox', { name: 'Go to text step' })).toHaveValue('Step 1');
    await close('Use Longshot’s desk');
    await expect(stage).toContainText('The Routing Tribunal · Attempt 3');
    await expect(stage).toContainText('Six local sends verified');
    await proofs('spec007:O05');
  });
}

async function inspectField(dialog: Locator, table: string, field: string, value: string) {
  const label = dialog.page().getByRole('rowheader', { name: field, exact: true });
  const row = dialog.getByRole('table', { name: table, exact: true }).getByRole('row').filter({ has: label });
  await expect(row.getByRole('cell')).toHaveText(value);
}

async function checkAtlas({ press, dialog, close }: Controls, phase: 'empty' | 'resolved' | 'sent') {
  await press('Great Atlas');
  const report = dialog.getByRole('region', { name: 'I · Borderlands' });
  await expect(report).toContainText('W01 · The Outer Postern · You are here');
  await expect(report).toContainText(phase === 'sent' ? 'O01 verified' : 'Proof pending');
  // Reading labels sit inside the room list. Check each mark once, even after replay.
  const marks = report.getByText(/^Reading \d+ ·/);
  await expect(marks).toHaveCount(phase === 'empty' ? 0 : phase === 'resolved' ? 1 : 2);
  if (phase === 'empty') await expect(report).toContainText('No network marks yet.');
  else {
    await expect(marks.first()).toContainText('Gary · Attempt 2');
    await expect(report).toContainText('ARP neighbour on Gi0/1 to 203.0.113.2 · 02:00:00:00:30:02');
    await expect(report).toContainText('delivery and return unverified');
  }
  if (phase === 'sent') {
    await expect(marks.last()).toContainText('Gary · Attempt 2');
    await expect(report).toContainText('Local send from 192.0.2.31 toward 198.51.100.7 · TTL 63');
  } else await expect(report).not.toContainText('Local send');
  const text = await report.innerText();
  await press('Room list');
  expect(await report.innerText()).toBe(text);
  await close('Notebook');
}

for (const input of ['keyboard', 'pointer'] as const) {
  test(input + ' · W01 · explain a wrong next hop, retry and verify one fresh dispatch', async ({ page }) => {
    if (input === 'pointer') await page.setViewportSize({ width: 1440, height: 900 });
    const ui = controls(page, input);
    const { activate, button, caption, close, dialog, key, press, proofs, stage } = ui;
    const expand = (name: string) => activate(dialog.locator('summary').filter({ hasText: name }));
    const steps = dialog.getByRole('combobox', { name: 'Go to text step' });
    await handOver(ui);
    await resolveHop(ui, '198.51.100.7');
    await expect(dialog).toHaveAccessibleName('Attempt 1 · Outer Postern');
    await expect(dialog).toContainText('198.51.100.7? That host is beyond this link.');
    await expect(dialog).toContainText('The beach chair stays open. No ARP request left.');
    await expect(dialog).toContainText('198.51.100.0/24 route points to 203.0.113.2 on 203.0.113.0/30');
    await expand('Step history');
    const history = dialog.getByRole('table', { name: 'Steps through this observation' });
    await expect(history.getByRole('row').last()).toContainText('At the exit');
    await expect(history).not.toContainText(/ARP request|ARP reply|Off to the next hop/);
    await expand('ARP cache');
    await expect(dialog.getByRole('table', { name: 'ARP cache' })).toContainText('No entries at this step.');
    await press('Watch packet ride');
    await press('Replay packet ride from the start');
    await expect(button('Motion off. Use Step or Skip.')).toBeDisabled();
    await press('Skip to last available step');
    await expect(button('Step forward')).toBeDisabled();
    await press('Read text log');
    await expect(steps).toHaveValue('Step 13');
    await expect(button('Next')).toBeDisabled();
    await expect(dialog).not.toContainText(/O01 complete|02:00:00:00:30:02|32 1b 53 eb/);

    await press('Ask for a hint');
    const help = page.getByRole('dialog', { name: 'Field hints' });
    await expect(help).toContainText('The Seal’s next hop');
    await expect(button('Show answer')).toBeDisabled();
    await press('Show method');
    await expect(help).toContainText('which neighbour is one hop closer');
    await press('Show worked step');
    await expect(help).toContainText('Gary owns 203.0.113.1');
    await press('Show answer');
    await expect(button('Cancel')).toBeFocused();
    await expect(help).toContainText('Help history · 2');
    await press('Reveal answer');
    await expect(help).toContainText('choose 203.0.113.2 on Gi0/1');
    await expect(help).toContainText('Help history · 3');
    if (input === 'keyboard') await key('Escape');
    else await press('Back');
    await expect(button('Ask for a hint')).toBeFocused();
    await expect(steps).toHaveValue('Step 13');
    await close('Use ARP Seal');
    await expect(stage).toContainText('Check your attempt');
    await proofs();
    await press('Notebook');
    await expect(dialog.getByRole('listitem')).toHaveCount(4);
    await expect(dialog).toContainText('Seal · Attempt 1 · Prediction missed');
    await checkAtlas(ui, 'empty');

    await press('Inspect attempt');
    await press('Try again');
    await expect(stage).toContainText('The Blank Atlas · Attempt 2');
    await expect(caption).toContainText('Fresh letter, empty ARP cache. Earlier observations are stale');
    await expect(button('Inspect attempt')).toHaveCount(0);
    await press('Notebook');
    await expect(dialog).toContainText('Gary · Attempt 2 · Fresh attempt');
    await expand('Stale readings · 4');
    await expect(dialog).toContainText('Seal · Attempt 1 · Stale · Prediction missed');
    await expect(dialog).toContainText('No ARP request left');
    await checkAtlas(ui, 'empty');

    await handOver(ui);
    await resolveHop(ui, '203.0.113.2');
    await expect(caption).toContainText('An ARP reply! 203.0.113.2 uses 02:00:00:00:30:02 on Gi0/1');
    await press('Inspect attempt');
    await expect(dialog).toHaveAccessibleName('Attempt 2 · Outer Postern');
    await expect(steps).toHaveValue('Step 17');
    await expect(button('Next')).toBeDisabled();
    await press('Previous');
    await expand('ARP and Ethernet frame');
    await inspectField(dialog, 'ARP reply · Gi0/1', 'Sender MAC', '02:00:00:00:30:02');
    await press('Previous');
    await inspectField(dialog, 'ARP request · Gi0/1', 'Sender IP', '203.0.113.1');
    await inspectField(dialog, 'ARP request · Gi0/1', 'Target IP', '203.0.113.2');
    await close('Inspect attempt');
    await proofs();
    await press('Notebook');
    await checkAtlas(ui, 'resolved');

    await dispatch(ui, '63');
    await expect(dialog).toContainText(/O01 complete.*TTL fell to 63.*Remote delivery is unverified/);
    await compareEnvelopes(dialog);
    await expand('IP header and bytes');
    await inspectField(dialog, 'IPv4 header in wire order', 'Total length (bytes)', '30');
    await inspectField(dialog, 'IPv4 bytes', 'Payload', '9c 40 9c 41 00 0a 00 00 4e 51');
    await press('Replay');
    await press('Watch packet ride');
    await expect(dialog.getByRole('slider', { name: 'Packet ride step' })).toHaveValue('1');
    await press('Skip to last available step');
    await press('Read text log');
    await expect(steps).toHaveValue('Step 19');
    await compareEnvelopes(dialog);
    await close('Use NQ letter');
    await proofs('spec007:O01');
    await press('Notebook');
    await expect(dialog).toContainText('Gary · Attempt 2 · Proof · spec007:O01');
    await expect(dialog).toContainText('spec007:W01 · IPv4 · Profile spec007:postern-v1 · Configuration spec007:outer-postern');
    await expect(dialog).toContainText('Stale readings · 4');
    await press('Ask for a hint');
    await expect(help).toContainText('W01 · Attempt 2');
    await activate(help.getByText('Help history · 3'));
    await expect(help.getByRole('listitem')).toHaveText(['Answer', 'Worked step', 'Method'].map(
      level => 'W01 · Attempt 1 · The Seal’s next hop · ' + level));
    if (input === 'keyboard') await key('Escape');
    else await press('Back');
    await checkAtlas(ui, 'sent');
  });

  test(input + ' · W01 · check Postern refusals, filed crossings and return to the guest', async ({ page }) => {
    const { button, caption, close, dialog, enter, press, proofs, stage, visit } = controls(page, input);
    async function door() {
      await press('Game');
      await press('Postern door');
      await expect(dialog).toContainText('Sample records only. No save changes.');
    }
    async function tryRecord(label: string) {
      const record = dialog.getByRole('combobox', { name: 'City record' });
      if (input === 'keyboard') {
        await tabTo(page, record);
        await page.keyboard.type(label.toLowerCase());
      } else await record.selectOption({ label });
      await expect(record.locator('option:checked')).toHaveText(label);
      await press('Try the Postern');
    }
    async function notes(expected: string, write?: string) {
      await press('Notebook');
      await press('My notes');
      await expect(dialog.getByRole('textbox', { name: 'My field notes' })).toHaveValue(expected);
      if (write) await enter('My field notes', write);
      await close('Notebook');
    }

    await press('Look at NQ letter');
    const guestNote = 'Ask Gary about the unstamped letter.';
    await notes('', guestNote);
    await door();
    for (const [label, reason] of [
      ['O08 only', /no verified receipt.*Send it to the gateway at C12.*O08 stamp counts only once/],
      ['Unfiled', /File the receipt at the C12 handover desk/],
      ['IC-E3', /seals the Postern in both directions.*separate Dead Letter investigation from the title/],
    ] as const) {
      await tryRecord(label);
      await expect(dialog).toHaveAccessibleName('Postern closed');
      await expect(dialog).toContainText(reason);
      await expect(button('Cross to W01')).toHaveCount(0);
      await press('Choose another record');
    }
    for (const [record, origin, condition] of [
      ['IC-E1', 'The Spare Road', 'city span is restored'],
      ['IC-E2', 'The Last Courier', 'missing city span still needs work'],
    ] as const) {
      await tryRecord(record);
      await expect(dialog).toHaveAccessibleName('C12 · Wilderness Postern');
      await expect(dialog).toContainText(condition);
      await press('Cross to W01');
      await expect(stage).toContainText(origin + ' · Attempt 1');
      await press('Look at NQ letter');
      await expect(caption).toContainText('The filed C12 letter from 192.0.2.31/24');
      await notes('', origin);
      await proofs();
      if (record === 'IC-E1') {
        await door();
        await press('Check return after IC-E3');
        await expect(dialog).toContainText('IC-E3 seals the Postern in both directions');
        await expect(button('Return to C12')).toHaveCount(0);
        await press('Resume visitor fieldwork');
        await expect(stage).toContainText(origin);
        await notes(origin);
      } else {
        await visit('W05');
        await door();
        await expect(dialog).toContainText('The return road starts at the Outer Postern');
        await expect(button('Return to C12')).toHaveCount(0);
        await press('Visit W01');
        await expect(stage).toContainText(origin);
      }
      await door();
      await expect(dialog).toHaveAccessibleName(record + ' · Postern door');
      await press('Return to C12');
      await expect(dialog).toContainText('Safe arrival · spec002:C12.entry');
      await press('Resume guest fieldwork');
      await expect(button('Game')).toBeFocused();
      await expect(stage).toContainText('The Blank Atlas · Attempt 1');
      await expect(stage).toContainText('Use the NQ letter');
      await notes(guestNote);
      await proofs();
      if (record === 'IC-E1') await door();
    }
  });
}
