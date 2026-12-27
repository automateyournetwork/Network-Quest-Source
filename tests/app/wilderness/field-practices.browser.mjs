// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Play the last four in an unfinished expedition, then retrace all 24
// stations with a signed hearing. Serve only a temporary loopback build.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import book from '../../../content/spec007/practices.json' with { type:'json' };
import finds from '../../../content/spec007/discoveries.json' with { type:'json' };
import freight from '../../fixtures/spec007/T021/cases.json' with { type:'json' };
import { paths } from '../../../docs/evidence/spec007/review/hearing-paths.mjs';
import { practise } from '../../../docs/evidence/spec007/review/play-practices.mjs';

const short = 'Gi0/1 · fe80::2', long = 'Gi0/1 · FE80:0:0:0:0:0:0:2', ferry = 'Gi0/2 · fe80::2';
const routes = {
  W21:[
    [['Wear it at 1199 ms'],'Still tentative','one millisecond'],
    [['Wait through 1200 ms','Wear the duplicate'],'Another host answered','ff02::1'],
    [['Wait through 1200 ms','Leave it unassigned'],'A sleeve set aside','leave that address unassigned'],
  ],
  W22:[
    [['Omit the exit'],'Two possible links','Gi0/1 and Gi0/2'],
    [[short,short],'Back to Spire','Gi0/1 → Spire'],
    [[long,short],'Back to Spire','/64 beats the default'],
    [[long,ferry],'Ferry takes the second letter','Gi0/2 → Ferry'],
    [[short,ferry],'Ferry takes the second letter','no receipt yet'],
  ],
  W23:[
    [['b17 · port 40017'],'A different client','2001:db8:23:1::11'],
    [['b23 · port 40023','Require NAT64'],'A native road is open','198.51.100.7 → 192.0.2.10'],
    [['b23 · port 40023','Try native IPv6'],'No native IPv6 address','synthesized address'],
    [['b23 · port 40023','Take native IPv4'],'Two replies, one translator','needed no binding'],
  ],
  W24:[
    [['Hop two is down'],'A star is a timeout','Port Unreachable'],
    [['Insufficient evidence','A rule denied the probe'],'No denial on file','ICMPv6 type 129'],
    [['Insufficient evidence','Insufficient evidence','Read the filter log'],'Two confirmed drops','2 denials · probes 2 and 3'],
  ],
};
const saved = {};
for (const {label,image} of paths()) {
  if (['postern/Link-State/E3/core','returned/DUAL/E4/core'].includes(label)) saved[label.split('/')[1]] = image;
}
const pass = freight.cases.find(c => c.id === 'NW18.express.through').action;
const root = await mkdtemp(join(tmpdir(),'nq-field-practices-'));
const config = { configFile:'tests/e2e/support/wilderness/vite.config.ts', logLevel:'error',
  cacheDir:join(root,'cache'), build:{ outDir:join(root,'game') }, preview:{ host:'127.0.0.1', port:0 },
  plugins:[{ name:'field-practices', enforce:'pre', transform(code,id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/field-practices-entry.mjs';";
    if (id.endsWith('/field-practices-entry.mjs')) return 'window.freight=' + JSON.stringify(pass) +
      ';window.arrivals=' + JSON.stringify(saved) + ';\n' + code;
  } }] };

async function run(browser, url, width, height, scale, accord, signed = false) {
  const engine = browser.browserType(), keyboard = width === 1280 && !signed, touch = width < 500;
  const tag = [engine.name(),width,scale,accord ?? 'unsigned',signed ? 'signed' : 'early'].join('-');
  const context = await browser.newContext({ viewport:{ width,height }, serviceWorkers:'block', reducedMotion:'reduce', hasTouch:touch });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.stack));
  page.setDefaultTimeout(7000);
  await context.route(/^https?:/, route => {
    if (route.request().method() === 'GET' && new URL(route.request().url()).origin === url.origin) return route.continue();
    errors.push('Unexpected request');
    return route.abort();
  });
  const scene = page.locator('.nq-guest-stage'), dialog = page.locator('.nq-guest-reader[open]');
  const sheet = dialog.locator('.nq-practice');
  const button = (name, scope = page) => scope.getByRole('button', { name, exact:typeof name === 'string' });
  const click = name => button(name).click();
  const back = () => page.keyboard.press('Escape');
  const image = () => page.evaluate(() => window.report(true));
  const unchanged = async expected => {
    const check = await page.evaluate(() => window.report(false));
    assert.ok(expected.raw === check.raw, 'Serialized campaign drift');
    assert.deepEqual(check, expected);
  };
  const shot = async suffix => {
    if (process.argv[2]) await page.screenshot({ path:join(process.argv[2],tag+'-'+suffix+'.png'), animations:'disabled' });
  };
  const press = async name => {
    const target = typeof name === 'string' || name instanceof RegExp ? button(name) : name;
    if (touch) return target.tap();
    if (!keyboard) return target.click();
    for (let i = 0; i < 72; i++) {
      if (await target.evaluate(b => document.activeElement === b)) return page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
    }
    throw Error('Tab missed ' + name);
  };
  async function walk(room) {
    await click('Game');
    await click('Walk or use the Atlas');
    await click(new RegExp('^Walk to ' + room));
    await expect(scene).toHaveAttribute('data-room', room);
  }
  async function art(room) {
    if (room === 'W21') {
      await expect(scene.locator('.w21-room')).toHaveAttribute('data-art','ready',{ timeout:15000 });
      await expect(scene.locator('.w21-pin')).toHaveCount(7);
      await expect(scene.locator('.w21-contact')).toHaveCount(18);
    } else if (room === 'W05') await expect(scene.locator('.nq-hall-render')).toHaveAttribute('data-mode','ready',{ timeout:15000 });
    else return;
    await expect(scene.locator('canvas')).toHaveCount(1);
    if (width >= 1280) {
      const targets = scene.locator(room === 'W21' ? '.w21-pin,.w21-contact' : 'button[data-station]');
      assert.deepEqual(await targets.evaluateAll(items => items.filter(item => {
        if (!item.getClientRects().length) return false;
        const {x,y,width,height} = item.getBoundingClientRect();
        return !item.closest('button').contains(document.elementFromPoint(x+width/2,y+height/2));
      }).map(item => item.dataset.model ?? item.textContent)), []);
    }
  }
  async function inspect(item, focus = dialog.locator('h2')) {
    await expect(focus).toBeFocused();
    await expect(sheet).toHaveAttribute('data-practice', item.id);
    await expect(sheet).toHaveAttribute('data-prop', item.propId);
    await expect(button('Back to room')).toBeVisible();
    await expect(button('Retry practice')).toBeVisible();
    await expect(dialog.locator('form,.nq-find,.nq-quest')).toHaveCount(0);
    assert.deepEqual(await dialog.evaluate(el => {
      const frame = el.getBoundingClientRect();
      return [...el.querySelectorAll('h2,button,.nq-practice :is(li,p,h3,summary,[role=img])'),el].filter(b => {
        if (!b.getClientRects().length) return false;
        const box = b.matches('[role=img]') ? b.parentElement.getBoundingClientRect() : frame;
        return [...b.getClientRects()].some(r => r.left < Math.max(frame.left,box.left) - 1 ||
          r.right > Math.min(frame.right,box.right) + 1) ||
          b.clientWidth > 0 && b.scrollWidth > b.clientWidth + 1 ||
          b.matches('button') && Math.min(b.offsetHeight,b.offsetWidth) < 44;
      }).map(b => b.textContent);
    }), []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width);
  }
  async function audit() {
    const report = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(report.violations.map(v => [v.id,v.nodes[0].target]), []);
  }
  async function draft(room, resume = false) {
    await click('Use');
    if (room === 'W24') {
      if (!resume) {
        await click('Use Last Router');
        for (const [name,value] of Object.entries({policy:'reject',summary:'restored',style:'udp',configuration:'filtered',prediction:'L'}))
          await dialog.locator('select[name='+name+']').selectOption(value);
        await click('Send the letter');
        await back();
      }
      await click('Use Count Downula');
      await expect(dialog).toContainText('filtered');
      await expect(dialog).toContainText('H answered Port Unreachable');
      const copy = await dialog.innerText();
      await back();
      return copy;
    }
    const fields = {
      W21:[['Friendship dock','select[name=other]','fan'],['Duplicate fitting mirror','select[name=state]','tentative']],
      W22:[['Osprey’s globe','input[name=defaultPort][value="Gi0/1"]','Gi0/1']],
      W23:[['Friendship bridge','input[name=address]','2001:db8:23:64::c6']],
    };
    for (const [name,selector,value] of fields[room]) {
      await click('Use ' + name);
      const field = dialog.locator(selector);
      if (resume) {
        if (room === 'W22') await expect(field).toBeChecked();
        else await expect(field).toHaveValue(value);
      } else if (room === 'W22') await field.check();
      else if (room === 'W21') await field.selectOption(value);
      else await field.fill(value);
      await back();
    }
  }
  async function early(room) {
    const item = book.rooms[room], cases = routes[room], target = button(item.entry, scene);
    await art(room);
    const find = finds.discoveries.find(d => d.roomId === item.roomId);
    if (width === 1440) {
      await click(find.trigger.verb);
      await click(({Look:'Look at ',Talk:'Talk to ',Use:'Use '})[find.trigger.verb] + find.station);
      await click(find.trigger.action);
      await expect(dialog).toContainText(find.fact);
      await back();
    }
    const savedDraft = width === 1440 && await draft(room);
    const text = keyboard || scale === 200;
    if (text) {
      await press('Sound and reading');
      if (scale === 200) await page.getByLabel('Text size').selectOption('200');
      await press('Text scene');
      await back();
      await expect(scene.getByRole('table',{ name:'Station guide' })).toBeVisible();
      await expect(scene.locator('canvas')).toHaveCount(0);
    }
    await press(item.entry.split(' ')[0]);
    if (width === 1440 || keyboard && !accord) await shot(room + '-room');
    const start = await image();
    assert.equal(start.accord,accord);
    assert.equal(start.room,item.roomId);
    assert.equal(start.verdict,null);
    assert.equal(start.heard,0);
    if (width === 1440) assert.ok(start.finds.includes(find.id));
    assert.ok(!start.completed.includes('spec007:O'+room.slice(1)));
    const open = async (list, projected = false) => {
      if (list) {
        await press(/^Scene/);
        await press(button(item.entry,page.locator('.nq-shell-objects')));
      } else if (projected) await target.locator('.w21-contact[data-model=duplicate_fitting_mirror]').click();
      else await press(target);
      const practice = button('Practice · ' + item.title);
      assert.ok(await practice.evaluate(b => b.offsetHeight >= 44 && b.scrollWidth <= b.clientWidth + 1));
      await press(practice);
      await inspect(item);
      await expect(sheet).toContainText(item.prompt);
    };
    const exit = async () => {
      if (touch) await press('Back to room');
      else await back();
      await expect(dialog).toHaveCount(0);
      await expect(target).toBeFocused();
      await unchanged(start);
    };
    await open(keyboard,room === 'W21' && width === 1440);
    const prompt = await sheet.innerText();
    if (keyboard) await audit();
    if (room === 'W22') {
      await expect(button(short)).toHaveAccessibleDescription(/double colon 2/);
      await expect(button(long)).toHaveAccessibleDescription(/F E 8 0, 0, 0, 0, 0, 0, 0, 2/);
      for (const label of [short,long]) {
        const runs = await button(label).locator('[aria-hidden=true]').evaluate(span => {
          const parts = [...span.childNodes].filter(n => n.nodeType === Node.TEXT_NODE);
          return parts.map(n => {
            const range = new Range();
            range.selectNodeContents(n);
            return [n.textContent, range.getClientRects().length];
          });
        });
        assert.deepEqual(runs,label.split(' · ')[1].split(/(?<=:)(?!:)/).map(part => [part,1]));
      }
      await press(sheet.locator('summary'));
      await expect(sheet.locator('details')).toContainText('fe80:0000:0000:0000:0000:0000:0000:0002');
      await inspect(item,sheet.locator('summary'));
      await press(sheet.locator('summary'));
      if (scale === 200) {
        await button(long).scrollIntoViewIfNeeded();
        await shot(room + '-choices');
      }
    }
    if (width === 1440 || keyboard && !accord) await shot(room + '-prompt');
    if (width === 1440) await press(cases.at(-1)[0][0]);
    await exit();
    const before = await scene.innerText();
    await open(false);
    for (const [index,[steps,heading,why]] of cases.entries()) {
      if (index) await press('Retry practice');
      assert.equal(await sheet.innerText(),prompt);
      for (const step of steps) {
        await press(step);
        await inspect(item);
      }
      await expect(sheet.locator('h3')).toHaveText(item.prop + ' · ' + heading);
      await expect(sheet).toContainText(why);
      await expect(sheet.getByRole('button')).toHaveCount(1);
      await unchanged(start);
      if (keyboard && !index && !accord) await shot(room + '-feedback');
    }
    if (keyboard) await audit();
    if (width !== 320) await shot(room + '-result');
    await exit();
    assert.equal(await scene.innerText(),before);
    if (text) await press('Picture scene');
    await art(room);
    if (width === 1440) assert.equal(await draft(room,true),savedDraft);
    await unchanged(start);
    console.log(tag, room, cases.length, 'routes passed');
  }
  try {
    const target = new URL(url);
    if (accord) target.searchParams.set('accord',accord);
    if (signed) target.searchParams.set('signed','1');
    await page.goto(target.href);
    await expect(scene).toHaveAttribute('data-room',signed ? 'W24' : 'W21',{ timeout:15000 });
    if (signed) {
      const seen = new Set();
      for (const n of [24,23,22,21,20,19,17,18,17,15,16,14,13,12,11,9,10,9,8,7,5,6,5,4,3,2,1]) {
        const room = 'W' + String(n).padStart(2,'0');
        if (seen.size) await walk(room);
        if (seen.has(room)) continue;
        seen.add(room);
        await art(room);
        if (room === 'W05' || room === 'W21') await shot(room+'-signed');
        const before = await image();
        assert.equal(before.accord,accord);
        assert.equal(before.verdict,accord === 'DUAL' ? 'spec007:EW-E4' : 'spec007:EW-E3');
        assert.ok(before.heard > 0);
        await practise({ page,engine,width,room,test:root });
        if (room === 'W21') {
          await click('Use');
          await click('Use Friendship dock');
          await expect(dialog).toContainText('O21 verified');
          await expect(dialog).toContainText('Filed observation');
          await back();
        }
        await unchanged(before);
        await art(room);
      }
      assert.equal(seen.size,24);
      console.log(tag, 'all 24 signed revisits passed');
    } else {
      for (const room of Object.keys(routes)) {
        if (room !== 'W21') await walk(room);
        await early(room);
        if (room === 'W23') {
          await click('Use');
          await click('Use Friendship bridge');
          await dialog.locator('input[name=address]').fill('2001:db8:23:64::c633:6407');
          await click('Weave address');
          await dialog.locator('input[name=return][value=b23]').check();
          await click('Send from Village');
          await dialog.locator('input[name=path][value=native-ipv4]').check();
          await click('Try the Quay');
          await click('File O23');
          if (await dialog.count()) await back();
          await expect(scene).toContainText('O23 verified');
        }
      }
    }
    assert.deepEqual(errors,[]);
  } catch (error) {
    await shot('failure');
    console.error(tag, errors, (await page.locator('body').innerText()).slice(-900));
    throw error;
  } finally { await context.close(); }
}

try {
  await build(config);
  const server = await preview(config);
  try {
    const url = new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html',
      'http://127.0.0.1:' + server.httpServer.address().port);
    for (const engine of [chromium,firefox]) {
      const browser = await engine.launch(engine === chromium ? { headless:true,args:['--mute-audio'] } :
        { headless:true,firefoxUserPrefs:{ 'media.volume_scale':'0.0','media.autoplay.default':5 } });
      try {
        console.log(engine.name(),browser.version());
        for (const sample of [[1440,900,100,'Link-State'],[1280,720,100,null],[390,844,100,'DUAL'],
          [320,640,200,'Link-State'],[1280,720,100,engine === chromium ? 'Link-State' : 'DUAL',true]]) {
          await run(browser,url,...sample);
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root,{ recursive:true,force:true }); }
