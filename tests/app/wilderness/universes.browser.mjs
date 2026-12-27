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

const root = await mkdtemp(join(tmpdir(), 'nq-universes-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: "universes", enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/universes-browser-entry.mjs';";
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
    assert.deepEqual(covered,[], 'Walk stop under a label ' + await stage.locator('.nq-universes').getAttribute('data-stop'));
  }
  const report = () => page.evaluate(() => window.report());
  const leave = () => touch ? press('Back to room') : key('Escape');
  const open = () => press('Use Friendship bridge');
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
  const names=['Friendship bridge','prefix jar','answer well','binding wheel','crystal crest','Sid’s train','Max’s arch','MSS caliper'];
  async function stations() {
    for (const [place,words] of [
      ['prefix jar',['64:ff9b::/96','non-global']],['answer well',['tower.example.','2001:db8:22:3::a','native IPv6']],
      ['crystal crest',['Border Guardian Phoenix','Experimental NPTv6','one-to-one','port state','2001:db8:24:f::7']],
      ['Sid’s train',['SRv6','Segments Left','2001:db8:23:2:b::']],
      ['Max’s arch',['IPv4 router','IPv6 source','Packet Too Big','offset']],
      ['MSS caliper',['PMTUD','1,476','1,496','Mister MSS','UDP']],
    ]) {
      await press('Use '+place);
      for (const line of words) await expect(dialog).toContainText(line);
      await fit(dialog);
      if (place==='MSS caliper') {
        await press('Clamp both offers');
        for (const line of ['1,436','both ways','TCP']) await expect(dialog).toContainText(line);
        if (keyboard) { await scan(); await shot('mss'); }
      }
      await leave();
    }
    for (const [choice,detail] of [['Start from IPv4','missing binding'],['Wait for expiry','300,000'],
      ['Change the port','s23alt'],['Trace a reply','s23']]) {
      await press('Use binding wheel');
      await press(choice);
      await expect(dialog).toContainText(detail);
      await fit(dialog);
      if (keyboard && choice==='Change the port') { await scan(); await shot('session'); }
      await leave();
    }
  }
  try {
    const target = new URL(url.href);
    if (accord) target.searchParams.set('accord',accord);
    await page.goto(target.href);
    await expect(stage).toContainText('The Impossible Friendship');
    const first = await report();
    assert.equal(first.accord,accord);
    assert.ok(first.passage);
    assert.deepEqual(first.rows,[]);
    if (keyboard && accord) {
      await checkToolbar(page,engine);
      await scan();
      for (const [label,words] of [['Inventory','molds'],['Notebook','O23'],['Compendium','Janus'],
        ['Party','Photon'],['Scene','Look at Friendship bridge'],['Evidence','Janus']]) {
        await press(new RegExp('^' + label));
        await expect(dialog).toContainText(words);
        await leave();
      }
    }
    if (scale===200) {
      await press('Sound and reading');
      await dialog.getByRole('combobox',{name:'Text size'}).selectOption('200');
      await key('Escape');
    }
    await shot('opening');
    if (width===1440) {
      const mono=await page.addStyleTag({content:'html { filter: grayscale(1); }'});
      await shot('gray');
      await mono.evaluate(el=>el.remove());
    }
    if (await button('Read full caption').isVisible()) {
      await press('Read full caption');
      await expect(dialog).toContainText('Janus');
      await fit(dialog);
      await leave();
    } else {
      const line=page.locator('.nq-guest-line');
      await expect(line).toContainText('Janus');
      assert.equal(await line.evaluate(e=>e.scrollHeight<=e.clientHeight+1),true);
    }
    await expect(button('Look at Friendship bridge')).toBeInViewport({ratio:.95});
    await targets();
    if (width>=1280 && scale===100 && accord) {
      await travellers();
      await verb('Walk');
      for (const name of names) {
        await press('Walk to '+name);
        await travellers();
      }
      await shot('walk');
      await verb('Look');
    }
    await press('Look at Friendship bridge');
    await expect(dialog).toContainText('198.51.100.7');
    await expect(dialog.getByRole('textbox')).toHaveCount(0);
    await leave();
    if (keyboard || width===320) {
      await verb('Talk');
      await press('Talk to Friendship bridge');
      await press('Skip to last');
      await expect(dialog).toContainText('postcard');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to prefix jar');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    if (keyboard || width===320) await stations();
    assert.deepEqual(await report(),first);
    await open();
    await fit(dialog);
    const synth='2001:db8:23:64::c633:6407';
    const value=width===320?'2001:db8:23:64::198.51.100.7':synth;
    const send=async()=>{
      await fill('address',value);
      await press('Weave address');
      await expect(dialog).toContainText(synth);
      await fit(dialog);
    };
    await fill('address',value);
    if (keyboard) {
      await scan();
      await shot('dns');
      await leave();
      await expect(button('Use Friendship bridge')).toBeFocused();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await open();
      await expect(dialog.getByRole('textbox')).toHaveValue(value);
      await leave();
      await press('Picture scene');
      await open();
      await expect(dialog.getByRole('textbox')).toHaveValue(value);
    }
    await press('Weave address');
    await expect(dialog).toContainText(synth);
    if (keyboard && accord) {
      await choose('return','new');
      await press('Send from Village');
      await expect(dialog).toContainText('original binding');
      await scan();
      await shot('failure');
      await press('Retry the crossing');
      await expect(dialog).toContainText('Attempt 1 · stale');
      await expect(dialog.getByRole('textbox')).toHaveValue('');
      await send();
    }
    if (width>=1280 && scale===100) { await scan(); await shot('exchange'); }
    await choose('return','b23');
    await press('Send from Village');
    await expect(dialog).toContainText('1,000 ms');
    await expect(dialog).toContainText('40023');
    await expect(dialog).toContainText('50023');
    await fit(dialog);
    if (keyboard) {
      const trace=dialog.locator('summary').filter({hasText:/Attempt [12] · NAT64/}).first();
      await tabTo(trace);
      await key('Enter');
      await expect(dialog.getByText(/checksum 4250/).filter({visible:true}).first()).toBeVisible();
      const expansion=dialog.locator('summary').filter({hasText:'Read IPv6 addresses'}).first();
      await tabTo(expansion);
      await key('Enter');
      await expect(dialog.getByText(/Expand ::/).filter({visible:true}).first()).toBeVisible();
      await scan();
      await leave();
      await expect(stage.locator('.joined:visible')).toHaveCount(2);
      await shot('joined');
      await open();
    }
    assert.deepEqual(await report(),first);
    await choose('path','native-ipv4');
    await press('Try the Quay');
    await expect(dialog).toContainText('192.0.2.10');
    assert.deepEqual(await report(),first);
    await fit(dialog);
    if (width>=1280 && scale===100) { await scan(); await shot('review'); }
    const retire=width===1280 && scale===200;
    if (retire) await page.evaluate(()=>window.retire());
    await press('File O23');
    if (retire) {
      await expect(dialog).toHaveCount(0);
      await expect(page.locator('.nq-guest-line')).toContainText('No proof was added');
      assert.deepEqual(await report(),first);
    } else {
      await expect(dialog).toContainText('O23 verified');
      await fit(dialog);
      await leave();
      await expect(button('Use Friendship bridge')).toBeFocused();
      const done=await report();
      assert.equal(done.installs,first.installs+1);
      assert.equal(done.rows.length,2);
      const [wire,proof]=done.rows;
      assert.equal(proof.id,done.core);
      assert.deepEqual(proof.basisIds,[wire.id]);
      assert.equal(proof.attempt,keyboard && accord?2:1);
      assert.equal(wire.attempt,proof.attempt);
      assert.deepEqual(wire.fields,{binding:'b23',session:'s23',src:['192.0.2.64',40023],dst:['198.51.100.7',50230]});
      assert.deepEqual(proof.fields,{synth,binding:'b23',session:'s23',request:['2001:db8:23:1::10',50023],
        replyAtMs:1000,receivedBy:['2001:db8:23:1::10',50023],native:'direct'});
      await expect(stage).toContainText('O23 verified');
      if (width>=1280) {
        await expect(stage.locator('.native-cab')).toBeVisible();
        await shot('verified');
      }
      await page.evaluate(()=>window.revisit());
      await open();
      await expect(dialog).toContainText('Retained report');
      await expect(dialog).toContainText(synth);
      await expect(dialog.getByRole('radio')).toHaveCount(0);
      await shot('revisit');
      await leave();
      assert.deepEqual(await report(),done);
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
