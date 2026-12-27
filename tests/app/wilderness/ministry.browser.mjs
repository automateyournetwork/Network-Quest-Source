// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { measureFrame } from '../../../docs/evidence/spec007/review/frame-geometry.mjs';
import opening from '../../../docs/evidence/spec007/review/opening-frame.json' with { type:'json' };

// Like W21 the full room title can wrap at 1280. Keep all ten
// controls and the rail exactly where they are on the opening frame.
async function checkToolbar(page,engine) {
  const prior = page.viewportSize();
  const measured = await measureFrame(page);
  for (const [width,height] of [[1280,720],[1440,900],[390,844],[320,640]]) {
    const expected = structuredClone(opening.engines[engine][width]);
    if (width === 1280 && measured[width].stage[3] === 574) {
      expected.chrome = [3,3,1274,65];
      expected.stage = [3,68,1274,574];
    }
    assert.deepEqual(measured[width], expected, engine + ' frame at ' + width);
    await page.setViewportSize({width,height});
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const hits = await page.locator('.nq-game-toolbar:visible button:visible').evaluateAll(controls => controls.filter(b => {
      const {left,top,width,height} = b.getBoundingClientRect();
      return b.contains(document.elementFromPoint(left+width/2,top+height/2));
    }).length);
    assert.equal(hits,10);
  }
  await page.setViewportSize(prior);
  console.log(engine,'stage heights',Object.values(measured).map(v => v.stage[3]));
}

const root = await mkdtemp(join(tmpdir(), 'nq-ministry-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'ministry', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/ministry-browser-entry.mjs';";
  } }] };

async function play(browser, url, width, height, scale) {
  const engine = browser.browserType().name();
  const keyboard = width === 1280 && scale === 100, touch = width < 500;
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: touch,
    serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
  page.setDefaultTimeout(10000);
  await ctx.route('**/*', r => {
    if (r.request().url().startsWith(url.origin + '/') && r.request().method() === 'GET') return r.continue();
    errors.push('Unexpected request');
    return r.abort();
  });
  const stage = page.locator('.nq-guest-stage');
  const dialog = page.getByRole('dialog').filter({ visible: true });
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const key = value => page.keyboard.press(value);
  const tabTo = async target => {
    for (let i = 0; i < 52; i++) {
      if (await target.evaluate(e => document.activeElement === e)) return;
      await key('Tab');
    }
    throw Error('Tab missed ' + target);
  };
  const press = async name => {
    const target = button(name);
    if (touch) return target.tap();
    if (!keyboard) return target.click();
    await tabTo(target);
    await key('Enter');
  };
  const verb = name => press(new RegExp('^' + name + '(?:$| ' + name[0] + '$)'));
  async function choose(name, value) {
    const target = dialog.locator('input[name="' + name + '"][value="' + value + '"]');
    if (touch) await target.locator('..').tap();
    else if (!keyboard) await target.click();
    else {
      const choices = dialog.locator('input[name="' + name + '"]');
      const checked = choices.and(dialog.locator(':checked'));
      await tabTo(await checked.count() ? checked : choices.first());
      for (let j = 0; j < await choices.count() && !await target.evaluate(r => r === document.activeElement); j++) {
        await key('ArrowRight');
      }
      await key('Space');
    }
    await expect(target).toBeChecked();
  }
  const shot = async label => {
    if (process.argv[2]) await page.screenshot({ animations: 'disabled',
      path: join(process.argv[2], [engine, width, scale, label].join('-') + '.png') });
  };
  async function fit(container) {
    const over = await container.evaluate(e => Math.max(e.scrollWidth - e.clientWidth, document.documentElement.scrollWidth - innerWidth));
    assert.ok(over <= 1, 'Horizontal overflow ' + over + ' at ' + width);
  }
  async function scan() {
    const report = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(report.violations.map(v => [v.id, v.nodes[0].target]), []);
  }
  async function targets() {
    await fit(stage);
    const results = await stage.locator('button.nq-guest-target:visible').evaluateAll(async controls => {
      const bad = [];
      for (const b of controls) {
        b.scrollIntoView({ block: 'center' });
        await new Promise(requestAnimationFrame);
        const { x, y, width, height } = b.getBoundingClientRect();
        if (!b.contains(document.elementFromPoint(x + width / 2, y + height / 2)) || width < 44 || height < 44) bad.push(b.innerText);
      }
      return [controls.length, bad];
    });
    assert.deepEqual(results, [6, []]);
  }
  async function travellers() {
    const covered = await stage.evaluate(scene => {
      const buttons = [...scene.querySelectorAll('button')].map(b => b.getBoundingClientRect());
      const hidden = [];
      const label = scene.querySelector('[data-place=polly]').getBoundingClientRect();
      if (scene.querySelector('.polly-perch').getBoundingClientRect().bottom > label.top ||
        scene.querySelector('.feather').getBoundingClientRect().top < label.bottom) hidden.push('Polly or Quill obscured');
      for (const name of ['apprentice','photon']) {
        const r = scene.querySelector('.travellers .' + name).getBoundingClientRect();
        if (r.width < 1 || buttons.some(b => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top)) {
          hidden.push([name, scene.querySelector('.nq-ministry').dataset.stop]);
        }
      }
      return hidden;
    });
    assert.deepEqual(covered,[], 'Walk stop under a label');
  }
  const report = () => page.evaluate(() => window.report());
  const leave = () => touch ? press('Back to room') : key('Escape');

  const open = () => press('Use library');
  const accord = width === 390 ? null : keyboard || scale === 200 && !touch ? 'Link-State' : 'DUAL';
  const installs = accord ? 4 : 2;
  const dual = accord === 'DUAL', source = dual ? 'EIGRP' : 'OSPF', tag = dual ? 88 : 77;
  async function empty() {
    const result = await report();
    assert.equal(result.installs,installs);
    assert.equal(result.proof,undefined);
    assert.deepEqual(result.rows,[]);
  }
  async function select(pairs) {
    for (const [key,value] of Object.entries(pairs)) await choose(key,value);
  }
  async function practice() {
    await press('Use passport office');
    await press('Move a rule');
    await select({move:'none',predict:'permit'});
    await press('Stamp the passports');
    await expect(dialog).toContainText('Check your prediction');
    await expect(dialog).toContainText('No reply');
    await press('Try again');
    await select({move:touch ? 'deny' : 'permit',predict:'permit'});
    await press('Stamp the passports');
    await expect(dialog).toContainText('Prediction matched');
    await expect(dialog).toContainText('203.0.113.21');
    await expect(dialog).toContainText('Bell');
    await shot('office');
    await fit(dialog);
    if (keyboard) {
      await scan();
      await press('Other exercises');
      await press('Compare two lists');
      await select({pair:'expanded-high',standard:'source',extended:'full'});
      await press('Check six travellers');
      await expect(dialog).toContainText('Prediction matched');
      await expect(dialog).toContainText('2699');
      await press('Other exercises');
      await press('Place the filters');
      await select({standard:'Library',extended:'Gate'});
      await press('Check both branches');
      await expect(dialog).toContainText('Prediction matched');
      await press('Other exercises');
      await press('Sort list numbers');
      await select({'99':'standard','200':'outside','2000':'extended'});
      await press('Sort the slips');
      await expect(dialog).toContainText('Prediction matched');
    }
    await leave();
    await press('Use villages');
    await press('Open BLUE');
    await expect(dialog).toContainText('Bell');
    await leave();
    await press('Use Quill');
    await select({same:'both',asymmetric:'loose',default:'neither',absent:'neither'});
    await press('Test four tables');
    await expect(dialog).toContainText('Prediction matched');
    await expect(dialog).toContainText('Hill');
    await leave();
    await press('Use Polly');
    await select({chosen:'198.51.100.3',other:'198.51.100.2'});
    await press('Follow both packets');
    await expect(dialog).toContainText('Prediction matched');
    await expect(dialog).toContainText('Canal');
    await fit(dialog);
    await leave();
    await press('Use Rita');
    if (!accord) await press('Practise Link-State');
    await select({source,mark:'yes',deny:'none',offer:'no'});
    await press('Turn the pulley');
    await expect(dialog).toContainText('Check your prediction');
    await expect(dialog).toContainText('offered');
    await press('Try again');
    await select({source,mark:'yes',deny:tag,offer:'no'});
    await press('Turn the pulley');
    await expect(dialog).toContainText('Prediction matched');
    await expect(dialog).toContainText('suppressed');
    await leave();
    await empty();
  }
  async function proposals(wrong) {
    await open();
    await press('Read both requests');
    await expect(dialog).toContainText('10.1.1.10');
    await expect(dialog.getByRole('img',{name:/IPv4 octets/}).first()).toBeVisible();
    await choose('tables','separate');
    if (keyboard && !wrong) {
      await expect(dialog).toContainText('Attempt 1 · stale');
      await leave();
      await expect(button('Use library')).toBeFocused();
      await open();
      await expect(dialog.locator('input[name=tables][value=separate]')).toBeChecked();
      await shot('plan');
      await scan();
    }
    await select({imports:'both',acl:'permit-first',form:dual ? 'numbered':'named',first:dual ? 'BLUE':'RED',
      replies:'both',key:'globals'});
    await press('Send both requests');
    await empty();
    for (const term of ['203.0.113.20','203.0.113.21','show ip nat translations','show ip access-lists',
      'Rose','Bell','192.0.2.50','implicit deny']) await expect(dialog).toContainText(term);
    await fit(dialog);
    if (keyboard && !wrong) {
      await shot('replies');
      await scan();
      const step = dialog.getByText('Follow the packets',{exact:true}).first();
      await tabTo(step);
      await key('Enter');
      await press('Next reading');
      await press('Skip to last');
      await press('Replay');
      await leave();
      await expect(stage).toContainText('2 replies');
      await shot('walk');
      await open();
    }
    await select({same:'both',asymmetric:'loose',source:wrong ? 'EIGRP' : source,mark:'yes',deny:tag});
    await press('Check the return policy');
    await expect(dialog).toContainText(source+' · tag '+tag);
    await expect(dialog).toContainText('Hill');
    await fit(dialog);
    await empty();
  }
  try {
    const target = new URL(url.href);
    if (accord) target.searchParams.set('accord',accord);
    await page.goto(target.href);
    await expect(stage).toContainText('The Two Villages With the Same Address');
    assert.equal((await report()).accord,accord);
    if (keyboard) {
      await checkToolbar(page,engine);
      await scan();
      for (const [label,words] of [['Inventory','passport'],['Notebook','library'],['Compendium','VRF'],
        ['Party','Photon'],['Scene','Look at library'],['Evidence','library']]) {
        await press(new RegExp('^' + label));
        await expect(dialog).toContainText(words);
        await leave();
      }
    }
    if (scale === 200) {
      await press('Sound and reading');
      await dialog.getByRole('combobox',{name:'Text size'}).selectOption('200');
      await key('Escape');
    }
    await shot('opening');
    await expect(button('Look at library')).toBeInViewport({ratio:.95});
    await targets();
    if (width===320) {
      await press('Read full caption');
      await expect(dialog).toContainText('Use the library.');
      await leave();
    }
    if (width >= 1280 && scale === 100) {
      await travellers();
      await verb('Walk');
      for (const name of ['library','villages','passport office','Quill','Polly','Rita']) {
        await press('Walk to ' + name);
        await travellers();
      }
      await verb('Look');
    }
    await press('Look at library');
    await expect(dialog).toContainText('192.0.2.50');
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await leave();
    if (keyboard || width === 320) {
      await verb('Talk');
      await press('Talk to library');
      await press('Skip to last');
      await expect(dialog).toContainText('Veronica');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to Rita');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    if (keyboard || !accord) await practice();
    if (!accord) {
      await open();
      await expect(dialog).toContainText('W09');
      await expect(dialog.getByRole('radio')).toHaveCount(0);
      await leave();
      await empty();
    } else {
      if (keyboard) {
        await proposals(true);
        await expect(dialog).toContainText('Check your prediction');
        await shot('failure');
        await press('Start a fresh attempt');
        await expect(stage).toContainText('Attempt 2');
      }
      await proposals(false);
      const retired = width === 1280 && scale === 200;
      if (retired) await page.evaluate(() => window.retire());
      await press('File both returns');
      if (retired) {
        await expect(dialog).toHaveCount(0);
        await empty();
      } else {
        await expect(dialog).toContainText('O15 verified');
        await fit(dialog);
        if (keyboard) await scan();
        if (touch) await dialog.getByText(/Retained report|Filed report/).scrollIntoViewIfNeeded();
        await shot('proof');
        const result = await report();
        assert.equal(result.installs,installs + 1);
        assert.equal(result.accord,accord);
        assert.equal(result.proof,result.rows[0].id);
        assert.equal(result.rows[0].attempt,keyboard ? 2 : 1);
        assert.deepEqual(result.rows[0].fields,{redistribute:source,tag,acl:'permit-first',asymmetric:[false,true],
          returnBy:['protocol','insideGlobal','outsideGlobal'],replies:dual ? ['BLUE','RED'] : ['RED','BLUE']});
        await leave();
        await expect(button('Use library')).toBeFocused();
        if (width === 320) await press('Picture scene');
        await expect(stage.locator('.seal')).toBeVisible();
        if (width >= 1280) await shot('settled');
        await page.evaluate(() => window.revisit());
        await expect(stage).toContainText('O15 verified');
        await open();
        await expect(dialog).toContainText('Retained');
        await expect(dialog.getByRole('radio')).toHaveCount(0);
        await leave();
        assert.deepEqual(await report(),result);
      }
    }
    await page.evaluate(() => window.unmountRoom());
    assert.equal(await page.locator('.nq-room-mode').count(), 0);
    assert.deepEqual(errors, []);
    console.log(engine, browser.version(), width, height, scale, 'passed');
  } finally { await ctx.close(); }
}
try {
  await build(config);
  const server = await preview(config);
  try {
    const url = new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html',
      'http://127.0.0.1:' + server.httpServer.address().port);
    for (const engine of [chromium, firefox]) {
      const browser = await engine.launch(engine === chromium ? { headless: true, args: ['--mute-audio'] }
        : { headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 5 } });
      try {
        for (const sample of [[1280,720,100], [1440,900,100], [1280,720,200], [390,844,100], [320,640,200]]) {
          await play(browser, url, ...sample);
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
