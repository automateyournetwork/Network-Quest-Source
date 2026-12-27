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

const root = await mkdtemp(join(tmpdir(), 'nq-crystal-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: "crystal", enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/crystal-browser-entry.mjs';";
  } }] };

async function play(browser, url, width, height, scale, accord) {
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
      path: join(process.argv[2], [engine, width, scale, accord ?? 'unsigned', label].join('-') + '.png') });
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
    assert.deepEqual(results, [8, []]);
  }
  async function travellers() {
    const covered = await stage.evaluate(scene => {
      const buttons = [...scene.querySelectorAll('button')].map(b => b.getBoundingClientRect());
      const hidden = [];
      for (const name of ['apprentice','photon']) {
        const r = scene.querySelector('.travellers .' + name).getBoundingClientRect();
        if (r.width < 1 || buttons.some(b => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top)) {
          hidden.push(name);
        }
      }
      return hidden;
    });
    assert.deepEqual(covered,[], 'Walk stop under a label ' + await stage.locator('.nq-crystal').getAttribute('data-stop'));
  }
  const report = () => page.evaluate(() => window.report());
  const leave = () => touch ? press('Back to room') : key('Escape');
  const open = () => press('Use Osprey’s globe');
  async function card(label,title,expected) {
    const summary = dialog.locator('summary').filter({hasText:label});
    await tabTo(summary);
    await key('Enter');
    const panel = dialog.getByRole('table',{name:title});
    await expect(panel).toBeVisible();
    for (const value of expected) await expect(panel).toContainText(value);
    await panel.scrollIntoViewIfNeeded();
    await shot(label.includes('cleats')?'routes':'full');
    await fit(dialog);
    await key('Enter');
    await expect(panel).toBeHidden();
  }
  async function fill(name,value) {
    const input = dialog.locator('input[name="' + name + '"]');
    if (keyboard) {
      await tabTo(input);
      await key('ControlOrMeta+a');
      await page.keyboard.type(value);
    } else {
      if (touch) await input.tap();
      await input.fill(value);
    }
  }
  async function routes() {
    await choose('defaultPort','Gi0/1');
    await choose('specificPort','Gi0/2');
    await press('Test both routes');
    await expect(dialog).toContainText('show ipv6 route');
    await fit(dialog);
  }
  async function stations() {
    await press('Use twin cleats');
    await choose('defaultPort','none');
    await choose('specificPort','Gi0/2');
    await press('Test both routes');
    await expect(dialog).toContainText('Name an exit');
    await press('Practise again');
    await routes();
    await leave();
    for (const [place,words] of [
      ['identity cube',['32-bit','128-bit']],['RIPng reeds',['ff02::9','521','metric 2']],
      ['IS-IS shard',['TLV 236','TLV 237','MT ID 2']],['MP-BGP lens',['16 bytes','32 bytes','withdraw']],
    ]) {
      await press('Use '+place);
      for (const line of words) await expect(dialog).toContainText(line);
      await fit(dialog);
      await leave();
    }
    await press('Use path lattice');
    await press('Compare SPF');
    await choose('paths','before');
    await press('Rebuild with SPF');
    await expect(dialog).toContainText('failed link');
    await press('Practise again');
    await choose('paths','both');
    await press('Rebuild with SPF');
    await expect(dialog).toContainText('ACED');
    await leave();
    await press('Use path lattice');
    await press('Compare DUAL');
    await choose('backup','Z');
    await choose('reason','equal-is-safe');
    await press('Rebuild with DUAL');
    await expect(dialog).toContainText('strictly below');
    await press('Practise again');
    await choose('backup','Y');
    await choose('reason','reported-below-fd');
    await press('Rebuild with DUAL');
    await expect(dialog).toContainText('fe80::2');
    if (keyboard) { await scan(); await shot('comparison'); }
    await leave();
    await press('Use MTU prism');
    for (const [name,line] of [['Exact fit','1,280'],['Hop Limit 1','Time Exceeded'],['Source fragments','offset'],
      ['Extension chain','Hop-by-Hop'],['Small feedback','1,279']]) {
      await press(name);
      await expect(dialog).toContainText(line);
      await fit(dialog);
      await press('Other samples');
    }
    await leave();
  }

  try {
    const target = new URL(url.href);
    if (accord) target.searchParams.set('accord',accord);
    await page.goto(target.href);
    await expect(stage).toContainText('The Great Recalculation');
    const first = await report();
    assert.equal(first.accord,accord);
    assert.ok(first.passage);
    assert.deepEqual(first.rows,[]);
    if (keyboard && accord) {
      await checkToolbar(page,engine);
      await scan();
      for (const [label,words] of [['Inventory','cleats'],['Notebook','O22'],['Compendium','Osprey'],
        ['Party','Photon'],['Scene','Look at Osprey’s globe'],['Evidence','Osprey']]) {
        await press(new RegExp('^' + label));
        await expect(dialog).toContainText(words);
        await leave();
      }
    }
    if (scale===200) {
      await press('Sound and reading');
      await dialog.getByRole('combobox',{name:'Text size'}).selectOption('200');
      await key('Escape');
      // Both 200% layouts need Read. The frame measures the caption on resize.
      await expect(button('Read full caption')).toBeVisible();
    }
    await shot('opening');
    if (width===1440) {
      const mono=await page.addStyleTag({content:'html { filter: grayscale(1); }'});
      await shot('gray');
      await mono.evaluate(el=>el.remove());
    }
    if (await button('Read full caption').isVisible()) {
      await press('Read full caption');
      await expect(dialog).toContainText('Osprey');
      await expect(dialog).toContainText('send the stranded letter.');
      await fit(dialog);
      if (scale===200) await shot('caption');
      await leave();
    } else {
      const line=page.locator('.nq-guest-line');
      await expect(line).toContainText('Osprey');
      assert.equal(await line.evaluate(e=>e.scrollHeight<=e.clientHeight+1),true);
    }
    await expect(button('Look at Osprey’s globe')).toBeInViewport({ratio:.95});
    await targets();
    if (width>=1280 && scale===100 && accord) {
      await travellers();
      await verb('Walk');
      for (const name of ['Osprey’s globe','twin cleats','identity cube','path lattice','RIPng reeds','IS-IS shard','MP-BGP lens','MTU prism']) {
        await press('Walk to '+name);
        await travellers();
      }
      await shot('walk');
      await verb('Look');
    }
    await press('Look at Osprey’s globe');
    await expect(dialog).toContainText('fe80::2');
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await leave();
    if ((keyboard || width===320) && accord) {
      await verb('Talk');
      await press('Talk to Osprey’s globe');
      await press('Skip to last');
      await expect(dialog).toContainText('feathers');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to identity cube');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    if (keyboard || width===320) await stations();
    await open();
    await fit(dialog);
    if (!accord) {
      await expect(dialog).toContainText('W09');
      await expect(dialog.getByRole('radio')).toHaveCount(0);
      await scan();
      await shot('hold');
      await leave();
      assert.deepEqual(await report(),first);
    } else {
      if (keyboard) {
        await scan();
        await shot('exits');
        const expansion=dialog.locator('summary').filter({hasText:'Expand :: · Next hop'}).first();
        await tabTo(expansion);
        await key('Enter');
        await expect(dialog.getByText(/IPv6 hextets/).filter({visible:true}).first()).toBeVisible();
      }
      await routes();
      const routerID = accord==='DUAL'?'192.0.2.23':'198.51.100.5';
      if (keyboard) {
        await card('Attempt 1 · Twin cleats',/show ipv6 route/,['::/0','Gi0/1','2001:db8:22:f::/64','Gi0/2']);
        await fill('routerID','192.0.2.22');
        await choose('source','fe80::a');
        await press('Form the adjacency');
        await expect(dialog).toContainText('Mirror already');
        await scan();
        await shot('failure');
        await press('Retry the calculation');
        await expect(dialog).toContainText('Attempt 1 · stale');
        await routes();
      }
      await fill('routerID',routerID);
      await choose('source','fe80::a');
      if (keyboard) {
        await leave();
        await expect(button('Use Osprey’s globe')).toBeFocused();
        await press('Sound and reading');
        await press('Text scene');
        await key('Escape');
        await open();
        await expect(dialog.getByRole('textbox')).toHaveValue(routerID);
        await expect(dialog.locator('input[name=source]:checked')).toHaveValue('fe80::a');
        await leave();
        await press('Picture scene');
        await open();
        await expect(dialog.getByRole('textbox')).toHaveValue(routerID);
        await shot('identity');
      }
      await press('Form the adjacency');
      await expect(dialog).toContainText('show ospfv3 neighbor');
      await expect(dialog).toContainText('Full');
      await fit(dialog);
      if (keyboard) await card('Attempt 2 · Neighbour skywalk',/show ospfv3 neighbor/,['192.0.2.22','Full','fe80::b','Gi0/3']);
      if (width>=1280 && scale===100) { await scan(); await shot('graph'); }
      if (accord==='DUAL') {
        await choose('backup','Y');
        await choose('reason','reported-below-fd');
        await press('Rebuild with DUAL');
        await expect(dialog).toContainText('Passive');
      } else {
        await choose('paths','both');
        await press('Rebuild with SPF');
        await expect(dialog).toContainText('ACED');
      }
      await fit(dialog);
      await choose('predict','drop-and-ptb');
      await press('Send 1,281 bytes');
      await expect(dialog).toContainText('Packet Too Big');
      await expect(dialog).toContainText('Hop Limit 2 → 1');
      await expect(dialog).toContainText('type 2 code 0');
      await expect(dialog).toContainText('1,500 → 1,280');
      assert.deepEqual(await report(),first);
      await fit(dialog);
      if (width>=1280 && scale===100) { await scan(); await shot('drop'); }
      await choose('split',accord==='DUAL'?'balanced':'fit');
      await press('Retest from S');
      await expect(dialog).toContainText('1,233');
      await expect(dialog).toContainText(routerID);
      await fit(dialog);
      if (width>=1280 && scale===100) { await scan(); await shot('review'); }
      const retire=width===1280 && scale===200;
      if (retire) await page.evaluate(()=>window.retire());
      await press('File O22');
      if (retire) {
        await expect(dialog).toHaveCount(0);
        await expect(page.locator('.nq-guest-line')).toContainText('No proof was added');
        assert.deepEqual(await report(),first);
      } else {
        await expect(dialog).toContainText('O22 verified');
        await fit(dialog);
        await leave();
        await expect(button('Use Osprey’s globe')).toBeFocused();
        const done=await report();
        assert.equal(done.installs,first.installs+1);
        assert.equal(done.rows.length,1);
        assert.equal(done.rows[0].id,done.core);
        assert.equal(done.rows[0].attempt,keyboard?2:1);
        assert.deepEqual(done.rows[0].fields,{routerId:routerID,port:'Gi0/1',defaultVia:'fe80::2',ospfv3Peer:'Full',
          linkLocal:'fe80::a',backbone:accord==='DUAL'?'EIGRP for IPv6':'OSPFv3',
          after:accord==='DUAL'?['Y']:['ABD','ACED'],tooBig:[2,0]});
        await expect(stage).toContainText('O22 verified');
        if (width>=1280) {
          await expect(stage.locator('.delivered')).toBeVisible();
          await shot('verified');
        }
        await page.evaluate(()=>window.revisit());
        await open();
        await expect(dialog).toContainText('Retained report');
        await expect(dialog).toContainText(routerID);
        await expect(dialog.getByRole('radio')).toHaveCount(0);
        await shot('revisit');
        await leave();
        assert.deepEqual(await report(),done);
      }
    }
    await page.evaluate(()=>window.unmountRoom());
    assert.equal(await page.locator('.nq-room-mode').count(),0);
    assert.deepEqual(errors,[]);
    console.log(engine,browser.version(),width,height,scale,accord,'passed');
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
        for (const sample of [[1280,720,100,'DUAL'], [1440,900,100,'Link-State'], [1280,720,200,'Link-State'],
          [390,844,100,'DUAL'], [320,640,200,'Link-State'], [1280,720,100,null]]) {
          await play(browser, url, ...sample);
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
