// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Temporary, muted, loopback-only build. Each tab uses a fresh guest image.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import book from '../../../content/spec007/practices.json' with { type:'json' };
import discoveries from '../../../content/spec007/discoveries.json' with { type:'json' };
import { paths as hearings } from '../../../docs/evidence/spec007/review/hearing-paths.mjs';

const routes = {
  W17: [
    [['1477 bytes'], 'Too tall', '1501 IP bytes'],
    [['1476 bytes','Delivered'], 'Stopped at west', 'Fragmentation Needed'],
    [['1476 bytes','ICMP 3/4 · MTU 1476','ICMP reaches the sender'], 'Look at the filter', 'west-return'],
    [['1476 bytes','ICMP 3/4 · MTU 1476','No reply'], 'The return filter', 'sender learns no new limit'],
  ],
  W18: [
    [['402 above 160'], 'The top tag matters', 'Pine expects 160'],
    [['160 above 402','160 above 240'], 'Leave the service tag', 'keeps 402 underneath'],
    [['160 above 402','240 above 402','3 above 402'], 'The unprinted tag', 'never appears on the trunk'],
    [['160 above 402','240 above 402','No labels'], 'One pop too many', 'Both use 10.1.1.10'],
    [['160 above 402','240 above 402','402 alone'], 'BLUE gets the trunk', '10.1.1.10 on E-blue'],
  ],
  W19: [
    [['Three hidden groups'], 'Count the visible zero', 'nine groups'],
    [['Two hidden groups','2001:db8::ff00:0042:8329'], 'Two extra zeros', 'valid input'],
    [['Two hidden groups','2001:db8::ff00:42:8328'], 'A different address', 'changes one bit'],
    [['Two hidden groups','2001:db8::ff00:42:8329'], 'A single sash', 'All 128 bits match'],
  ],
  W20: [
    [['fe80::1'], 'Two candidates', 'Add %eth1'],
    [['fe80::1%eth1','fe80::1%eth1'], 'Back at the ferry', 'zone 1'],
    [['fe80::1%eth1','FE80:0:0:0:0:0:0:0001%1'], 'R.west found', '%eth0 and %1'],
    [['fe80::1%eth1','fe80::1%eth0'], 'R.west found', 'without the zone'],
  ],
};
const drafts = {
  W17: [['Use Gregory', [], 'input[name=mtu]', '1444'],
    ['Use piston', ['Investigate X6'], 'input[name=remedy][value=MSS]']],
  W18: [['Use Montgomery', [], 'input[name=RED][value="64496:111"]'],
    ['Use Veronica', ['Borrow at W18','Compare the bridge'], 'input[name=intervention][value=west]']],
  W19: [['Use rune gate', [], 'input[name=answer]', '2001:db8::ff00:42:']],
  W20: [['Use Effie’s ferry', [], 'input[name=result][value=drop]']],
};
const signed = {};
for (const { label, image } of hearings()) {
  if (label === 'postern/Link-State/E3/core' || label === 'returned/DUAL/E4/core') signed[label.split('/')[1]] = image;
}
async function play(browser, url, room, width, height, scale, accord, verdict = null) {
  const keyboard = width === 1280, touch = width < 500;
  const tag = [browser.browserType().name(),room,width,scale,accord ?? 'unsigned',verdict].filter(Boolean).join('-');
  const context = await browser.newContext({ viewport:{ width, height }, serviceWorkers:'block',
    hasTouch:touch, reducedMotion:'reduce' });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(9000);
  page.on('pageerror', error => errors.push(error.message));
  await context.route('**/*', route => {
    if (route.request().method() === 'GET' && new URL(route.request().url()).origin === url.origin) return route.continue();
    errors.push('Unexpected request');
    return route.abort();
  });
  const shot = async suffix => {
    if (process.argv[2]) await page.screenshot({ path:join(process.argv[2], tag + '-' + suffix + '.png'), animations:'disabled' });
  };
  const item = book.rooms[room], paths = routes[room];
  const local = discoveries.discoveries.filter(d => d.roomId === item.roomId);
  const finds = width === 1440 || keyboard && accord ? local : [];
  const quest = room === 'W17' && width === 1440;
  const scene = page.locator('.nq-guest-stage'), dialog = page.locator('.nq-guest-reader[open]');
  const sheet = dialog.locator('.nq-practice');
  const button = (name, scope = page) => scope.getByRole('button', { name, exact:typeof name === 'string' });
  const station = button(item.entry, scene);
  const press = async name => {
    const target = typeof name === 'string' || name instanceof RegExp ? button(name) : name;
    if (touch) return target.tap();
    if (!keyboard) return target.click();
    for (let i = 0; i < 65; i++) {
      if (await target.evaluate(b => document.activeElement === b)) return page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
    }
    throw Error('Tab missed ' + name);
  };
  const inspect = async () => {
    await expect(sheet).toHaveAttribute('data-practice', item.id);
    await expect(dialog.locator('.nq-find,.nq-quest,form')).toHaveCount(0);
    await expect(dialog.locator('h2')).toBeFocused();
    await expect(sheet).toHaveAttribute('data-prop', item.propId);
    await expect(sheet).toContainText(item.prop);
    await expect(button('Back to room')).toBeVisible();
    await expect(button('Retry practice')).toBeVisible();
    assert.deepEqual(await dialog.evaluate(el => {
      const frame = el.getBoundingClientRect();
      return [...el.querySelectorAll('h2,button,.nq-practice :is(li,p,h3,summary,[role=img])'), el].filter(b => {
        // Inline address spans have no client box. Measure every wrapped
        // fragment against both the containing paragraph and the dialog.
        const block = b.matches('[role=img]') ? b.parentElement.getBoundingClientRect() : frame;
        return [...b.getClientRects()].some(r =>
          r.left < Math.max(frame.left,block.left) - 1 || r.right > Math.min(frame.right,block.right) + 1) ||
          b.clientWidth > 0 && b.scrollWidth > b.clientWidth + 1 ||
          b.matches('button,summary') && Math.min(b.offsetHeight,b.offsetWidth) < 44;
      }).map(b => b.textContent);
    }), [], tag);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.deepEqual(await sheet.locator('button[aria-description]').evaluateAll(buttons => {
      const errors = [];
      for (const b of buttons) {
        if (b.textContent !== b.getAttribute('aria-label')) errors.push('label');
        const parts = b.querySelector('[aria-hidden=true]');
        for (const text of parts.childNodes) {
          if (text.nodeType !== Node.TEXT_NODE) continue;
          const range = document.createRange();
          range.selectNodeContents(text);
          if (new Set([...range.getClientRects()].map(r => r.top)).size > 1) errors.push(text.data);
        }
      }
      return errors;
    }), [], tag);
  };
  const audit = async () => {
    const report = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(report.violations.map(v => [v.id, v.nodes[0].target]), []);
  };
  const launch = async viaScene => {
    if (viaScene) {
      await press(/^Scene/);
      await press(button(item.entry, page.locator('.nq-shell-objects')));
    } else await press(station);
    const open = button('Practice · ' + item.title);
    assert.ok(await open.evaluate(b => Math.min(b.offsetHeight,b.offsetWidth) >= 44 && b.scrollWidth <= b.clientWidth + 1));
    if (room === 'W19') await expect(button(local[0].trigger.action)).toBeVisible();
    if (room === 'W17') await expect(button('Investigate X6')).toBeVisible();
    await press(open);
    await inspect();
    await expect(sheet).toContainText(item.prompt);
  };
  const leave = async () => {
    if (touch) await press('Back to room');
    else await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(station).toBeFocused();
  };
  const snapshot = () => page.evaluate(() => window.report());
  async function fieldwork(resume) {
    for (const [open, start, selection, value] of drafts[room]) {
      await press(open);
      if (!resume || open === 'Use piston') for (const step of start) await press(step);
      const field = dialog.locator(selection);
      if (value) {
        if (resume) await expect(field).toHaveValue(value);
        else await field.fill(value);
      } else if (resume) await expect(field).toBeChecked();
      else await field.check();
      await page.keyboard.press('Escape');
    }
  }
  try {
    await page.goto(url.href + (accord ? '?accord=' + accord : '') + (verdict ? '&signed' : '') + '#' + room);
    await expect(scene).toHaveAttribute('data-room', room);
    if (scale === 200 || keyboard) {
      await press('Sound and reading');
      if (scale === 200) await page.getByLabel('Text size').selectOption('200');
      if (scale === 200 && room === 'W20') {
        await page.keyboard.press('Escape');
        // The guest frame measures the expanded caption on resize. Check
        // that it becomes readable at both large-text sizes.
        const read = button('Read full caption');
        await expect(read).toBeVisible();
        await press(read);
        await expect(dialog).toContainText('shell parcel');
        await expect(dialog).toContainText('test the crossing');
        await page.keyboard.press('Escape');
        await press('Sound and reading');
      }
      await press('Text scene');
      await page.keyboard.press('Escape');
      await expect(scene.getByRole('table', { name:'Station guide' })).toBeVisible();
    }
    if (width === 1440) {
      await press(/^Use(?:$| U$)/);
      await fieldwork(false);
    }
    for (const find of finds) {
      const { verb, action } = find.trigger;
      await press(verb);
      await press(({ Use:'Use ', Look:'Look at ', Talk:'Talk to ' })[verb] + (find.station || find.target));
      await press(action);
      await expect(dialog).toContainText(find.fact);
      await page.keyboard.press('Escape');
    }
    if (quest) {
      await press('Talk');
      await press('Talk to Lizzie');
      await press("Side quest · Lizzie's Teleport");
      await press('Exit router');
      await press('Same exit');
      await expect(dialog).toContainText('Side quest complete');
      await page.keyboard.press('Escape');
    }
    await press(/^Use(?:$| U$)/);
    if (width === 1440) await shot('room');
    const initial = await snapshot(), before = await scene.innerText();
    assert.equal(initial.room, item.roomId);
    assert.equal(initial.accord, accord);
    assert.equal(initial.verdict, verdict ? 'spec007:EW-' + verdict : null);
    assert.equal(initial.proof, !!verdict);
    assert.equal(initial.tenant, false);
    assert.equal(initial.messenger, verdict === 'E3');
    const portal = room === 'W19' || room === 'W20';
    assert.equal(initial.passage, !!verdict || portal);
    assert.equal(initial.installs, (verdict ? 0 : (accord ? 4 : 2) + Number(portal)) + finds.length + Number(quest));
    assert.deepEqual(initial.finds, finds.map(f => f.id));
    assert.deepEqual(initial.quests, quest ? ['spec007:SQ16'] : []);
    await launch(keyboard);
    const prompt = await sheet.innerText();
    if (keyboard) await audit();
    if (room === 'W19' || room === 'W20') {
      const guide = sheet.locator('summary');
      await expect(guide).toHaveText('Read eight hextets');
      await press(guide);
      await expect(sheet.locator('details p')).toContainText(room === 'W19'
        ? '2001:0db8:0000:0000:0000:ff00:0042:8329' : 'fe80:0000:0000:0000:0000:0000:0000:0001');
      await press(guide);
      assert.equal(await sheet.innerText(), prompt);
    }
    if (scale === 200 || width === 1440) await shot('prompt');
    if (width === 1440) await press(paths.at(-1)[0][0]);
    await leave();
    assert.deepEqual(await snapshot(), initial);
    await launch(false);
    for (const [index,[steps,title,why]] of paths.entries()) {
      if (index) await press('Retry practice');
      await inspect();
      assert.equal(await sheet.innerText(), prompt);
      for (const step of steps) {
        await press(step);
        await inspect();
        if (room === 'W19' && step === 'Two hidden groups') {
          await expect(sheet.locator('li')).toHaveText(['2001','0db8','0000','0000','0000','ff00','0042','8329']);
          await expect(button('2001:db8::ff00:0042:8329')).toHaveAccessibleDescription(/double colon f f 0 0, 0 0 4 2, 8 3 2 9/);
          await expect(button('2001:db8::ff00:42:8329')).toHaveAccessibleDescription(/double colon f f 0 0, 4 2, 8 3 2 9/);
          if (index === 1 && scale === 200) {
            await shot('groups');
            await button('2001:db8::ff00:42:8328').scrollIntoViewIfNeeded();
            await shot('choices');
          }
        }
        if (room === 'W20' && await button('fe80::1%eth0').count()) {
          await expect(button('fe80::1%eth0')).toHaveAccessibleDescription(/double colon 1 · zone eth0/);
          await expect(button('FE80:0:0:0:0:0:0:0001%1')).toHaveAccessibleDescription(/0 0 0 1 · zone 1/);
        }
      }
      await expect(sheet.locator('h3')).toHaveText(item.prop + ' · ' + title);
      await expect(sheet).toContainText(why);
      await expect(sheet.getByRole('button')).toHaveCount(1);
      assert.deepEqual(await snapshot(), initial);
      if (index === 0 && keyboard) await shot('feedback');
    }
    if (keyboard) await audit();
    if (!verdict && scale === 100) await shot('result');
    await leave();
    assert.equal(await scene.innerText(), before);
    assert.deepEqual(await snapshot(), initial);
    if (width === 1440) await fieldwork(true);
    await press('Compendium');
    for (const find of finds) {
      const group = dialog.locator('[data-compendium="' + find.compendiumId + '"]');
      if (!await group.evaluate(d => d.open)) await press(group.locator(':scope > summary'));
      await expect(group.locator('[data-discovery="' + find.id + '"]')).toContainText(find.fact);
    }
    if (!finds.length && !verdict) await expect(dialog).toContainText('No finds yet');
    await page.keyboard.press('Escape');
    assert.deepEqual(await snapshot(), initial);
    assert.deepEqual(errors, []);
    console.log(tag, paths.length, 'routes passed');
  } catch (error) {
    await shot('failure');
    console.error(tag, errors, (await page.locator('body').innerText()).slice(-550));
    throw error;
  } finally { await context.close(); }
}

const root = await mkdtemp(join(tmpdir(), 'nq-highway-practices-'));
const config = { configFile:'tests/e2e/support/wilderness/vite.config.ts', logLevel:'error',
  cacheDir:join(root, 'cache'), build:{ outDir:join(root, 'game') }, preview:{ host:'127.0.0.1', port:0 },
  plugins:[{ name:'highway-practices', enforce:'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/highway-practices-entry.mjs';";
    if (id.endsWith('/tests/app/wilderness/highway-practices-entry.mjs')) return 'window.signedVisits = ' + JSON.stringify(signed) + ';\n' + code;
  } }] };
try {
  await build(config);
  const server = await preview(config);
  try {
    const url = new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html',
      'http://127.0.0.1:' + server.httpServer.address().port);
    for (const engine of [firefox, chromium]) {
      const browser = await engine.launch(engine === chromium ? { headless:true, args:['--mute-audio'] }
        : { headless:true, firefoxUserPrefs:{ 'media.volume_scale':'0.0', 'media.autoplay.default':5 } });
      try {
        console.log(engine.name(), browser.version());
        for (const sample of [[1440,900,100,'Link-State'], [1280,720,100,null], [1280,720,100,'Link-State'],
          [1280,720,100,'DUAL'], [390,844,100,'DUAL'], [320,640,200,'Link-State'], [1280,720,200,null],
          [1280,720,100,'Link-State','E3'], [1280,720,100,'DUAL','E4']]) {
          for (const room of Object.keys(routes)) await play(browser, url, room, ...sample);
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive:true, force:true }); }
