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
import { paths } from '../../../docs/evidence/spec007/review/hearing-paths.mjs';
import docket from '../../fixtures/spec007/T025/cases.json' with { type:'json' };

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

const arrivals={};
const watches={
  'watch-early':'early','watch-signed':'span','watch-planned':'both','watch-closed':'gap','watch-lost':'revoked',
};
// Additional native records exercise an ordinary re-entry at the
// Quartermaster without playing or signing a new hearing.
const records={
  span:'postern/Link-State/E1/core',
  courier:'returned/DUAL/E2/stations',
  copy:'archive/Link-State/E3/stations',
  example:'compact/DUAL/E4/core',
};
for(const {image,label} of paths()) {
  for(const [name,key] of Object.entries(records)) if(label===key) {
    const rows=image.episodes.spec007.activeRun.activeSegment.journal.evidence;
    if(name==='copy') Object.assign(rows.find(r=>r.stepId==='tunnel-v4').fields,
      {source:'MSS',udpBytes:1500,udpReceived:false,lead:'layer4-question'});
    if(name==='courier') Object.assign(rows.find(r=>r.stepId==='service').fields,{service:'absent-listener',line:null});
    arrivals[name]=image;
  }
  if (!label.startsWith('minimum/') || !label.endsWith('/E3/core')) continue;
  for (const sample of label.includes('/DUAL/')?['leak','static','unsigned','gap']:['both','dynamic','early','revoked','scenic']) {
    const fresh=structuredClone(image);
    const w=fresh.episodes.spec007, run=w.activeRun, s=run.activeSegment;
    run.safeState='stable-exploration';
    s.choices['spec007:EW-B2']=null;
    const skip=['spec007:O24','spec007:lead-great-crossing'];
    if (sample==='early') {
      const {walk,missing}=docket.cases.find(c=>c.id==='NW24.docket.inspect').initial;
      s.journal.mapRoomIds=[...new Set(walk)];
      skip.push(...missing);
    }
    if(sample==='unsigned') {
      s.choices['spec007:EW-B1']=null;
      skip.push('spec007:O09','spec007:O10','spec007:O11','spec007:O15','spec007:O22');
    }
    if(sample==='dynamic') {
      skip.push('spec007:X6');
      w.collection.itemIds=w.collection.itemIds.filter(id=>!id.endsWith('enchanted-measuring-tape'));
    }
    s.journal.evidence=s.journal.evidence.filter(row=>!skip.includes(row.subjectId));
    for (const id of skip) delete s.proofs[id];
    w.collection.itemIds=w.collection.itemIds.filter(id=>!id.endsWith('quartermasters-invitation'));
    fresh.outcomeHistory.pop();
    arrivals[sample]=fresh;
  }
}
for(const [sample,key] of Object.entries(watches)) arrivals[sample]=arrivals[key];
const root = await mkdtemp(join(tmpdir(), 'nq-harbor-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: "harbor", enforce: 'pre', transform(code, id) {
    if (id.endsWith('/harbor-browser-entry.mjs')) return 'const harborArrivals='+JSON.stringify(arrivals)+';\n'+code;
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/harbor-browser-entry.mjs';";
  } }] };

async function play(browser, url, width, height, scale, sample) {
  const engine = browser.browserType().name();
  const keyboard = width === 1280 && scale === 100, touch = width < 500;
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: touch,
    serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => { console.error(e.stack); errors.push(e.message); });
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
  const shot = async label => {
    if (process.argv[2]) await page.screenshot({ animations: 'disabled',
      path: join(process.argv[2], [engine, width, scale, sample, label].join('-') + '.png') });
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
  const report=()=>page.evaluate(()=>window.report());
  const leave=()=>touch?press('Back to room'):key('Escape');
  const select=async (name,value)=>{
    const field=dialog.locator('select[name="'+name+'"]');
    if (!keyboard) return field.selectOption(value);
    await tabTo(field);
    const initial=await field.evaluate((e,v)=>[...e.options].find(o=>!o.disabled && o.value===v).textContent[0],value);
    await key(initial.toLowerCase());
    await expect(field).toHaveValue(value);
  };
  const lines=async (...items)=>{
    for (const item of items) await expect(dialog.first()).toContainText(item);
    await fit(dialog.first());
  };
  const router=()=>press('Use Last Router');
  const send=async (prediction,settings={})=>{
    for (const [name,value] of Object.entries(settings)) await select(name,value);
    await select('prediction',prediction);
    await press('Send the letter');
    await lines('Prediction');
  };
  const reset=()=>press('Change the plan');
  const filing=async (risk,finding,retest)=>{
    for(const [id,value] of Object.entries({risk,finding,retest})) await select(id,value);
    await press('Prepare report for Atlas');
  };
  const names=['Hearing docket','Last Router','Count Downula','Seal and Nadia','Quartermaster','Ship · Future boundary'];
  try {
    await page.goto(url.href+'?'+sample);
    await expect(stage).toContainText('The Letter That Finally Arrived');
    const first=await report();
    if(Object.hasOwn(watches,sample)) {
      const quarter=()=>press('Use Quartermaster');
      const x7=async()=>{ await quarter(); await press('X7 · Investigate the silent kingdom'); };
      if(scale===200) {
        await press('Sound and reading');
        await dialog.getByRole('combobox',{name:'Text size'}).selectOption('200');
        await press('Text scene');
        await key('Escape');
      }
      await targets();
      await verb('Use');
      const planned=sample==='watch-planned',closure=sample==='watch-closed',early=sample==='watch-early';
      const title=planned?'The Master of Two Worlds':'The Responsible Closure';
      const review='Review '+title;
      if(planned || closure) {
        await router();
        if(planned) {
          await send('L');
          await reset();
          await send('L',{policy:'reject',summary:'restored',families:'both',style:'udp'});
        } else {
          await send('L',{policy:'reject'});
          await filing('gap','gap','gap');
        }
        await press(review);
        await key('Escape');
        await expect(button(review)).toBeFocused();
        await leave();
      }
      await x7();
      await lines('The Kingdom That Answers But Never Speaks','no Layer 3 credit');
      await shot('open');
      const loan=early||planned;
      await press(loan?'Use loan station':'Use harbor terminal');
      const second=early||closure;
      await press(second?'Second watch':'First watch');
      await press('Run ping');
      await lines('Echo Reply','Harbor','192.0.2.24');
      await expect(button('File a denial')).toHaveCount(0);
      await leave();
      await expect(button('Use Quartermaster')).toBeFocused();
      await x7();
      await lines('Echo Reply');
      await press('Read access list');
      await press('Check service record');
      await lines('show ip access-lists','51000','443',second?'no listener':'listener present','service failed');
      if(planned) {
        await scan();
        await dialog.locator('summary').filter({hasText:'Atlas comparison'}).click();
        await lines('HARBOR-IN','40241','40240','7 ms');
        await dialog.locator('summary').filter({hasText:'Atlas comparison'}).evaluate(e=>e.scrollIntoView({block:'center'}));
        await shot('comparison');
        await dialog.locator('summary').filter({hasText:'Atlas comparison'}).click();
      }
      if(scale===200) await button('File an absent listener').evaluate(e=>e.scrollIntoView({block:'center'}));
      await shot('records');
      const file=second?'File an absent listener':'File a denial';
      if(sample==='watch-lost') {
        await page.evaluate(()=>window.revoke());
        await press(file);
        await expect(page.locator('.nq-guest-line')).toContainText('No question filed');
        assert.deepEqual(await report(),first);
        return;
      }
      if(planned) {
        await press('Claim the service worked');
        await lines('Ping alone','Try again');
        await shot('failure');
        assert.deepEqual(await report(),first);
        await press('Try again');
        await press('Use loan station');
        await press('First watch');
        await press('Check service record');
        await press('Read access list');
        await press('Run ping');
        await lines('stale');
      }
      if(early) await scan();
      assert.deepEqual(await report(),first);
      await press(file);
      await lines('Filed with the Quartermaster','Layer 4 question',second?'no listener':'line 20');
      await shot('filed');
      if(first.verdict) {
        await press('Practice another watch');
        await press('Use loan station');
        await press('Second watch');
        await press('Run ping');
        await press('Read access list');
        await press('Check service record');
        await press('Test an absent listener');
        await lines('Practice complete','no listener','line 20');
        await shot('practice');
      }
      await leave();
      await expect(button('Use Quartermaster')).toBeFocused();
      const filed=await report();
      assert.equal(filed.service.length,1);
      const [row]=filed.service;
      assert.deepEqual(row.fields,{echoReply:true,lead:'layer4-question',service:second?'absent-listener':'denied',line:second?null:20});
      assert.deepEqual(filed,{...first,installs:1,proofs:{...first.proofs,'spec007:X7':row.id},service:[row]});
      await quarter();
      await lines('X7 · Ping received a reply',second?'no listener':'line 20','no Layer 3 credit');
      if(planned) await lines('UDP probe');
      if(first.verdict) await lines('Signed','The Spare Road','Who makes sure everything arrives?');
      await leave();
      if(planned || closure) {
        await router();
        if(planned) await lines('Attempt 2','Attempt 1 · stale','NAT64','Port Unreachable');
        else await lines('M timed out');
        await press(review);
        await expect(button('Back to preparation')).toBeFocused();
        const warning=page.getByRole('dialog',{name:'Sign '+title+'?',exact:true});
        await expect(warning).toContainText('guest memory only');
        await fit(warning);
        // The two buttons can share a tap location on narrow screens.
        // Allow a separate touch after reading the warning, never a double tap.
        if(touch) await page.waitForTimeout(600);
        await press('Sign '+title);
        await expect(warning).not.toBeVisible();
        await lines('O24',title);
        await shot('after-sign');
        await press('Continue');
        await lines(title,'X7 · Ping received a reply','Quartermaster’s Invitation','1, 3, 4, 3','future boundary');
        await leave();
        const done=await report();
        assert.equal(done.installs,2);
        assert.equal(done.verdict,planned?'spec007:EW-E3':'spec007:EW-E4');
        assert.equal(done.invitations,1);
        assert.deepEqual(done.proofs,filed.proofs);
      } else if(early) {
        await router();
        await send('L',{policy:'reject',summary:'restored'});
        await lines('Follow the docket','O07 at W07');
        await expect(button(/^Review The/)).toHaveCount(0);
        await leave();
      }
      const retained=await report();
      for(const exit of ['W23','W18']) {
        await page.evaluate(exit=>window.revisit(exit),exit);
        await quarter();
        await lines('X7 · Ping received a reply',second?'no listener':'line 20');
        await leave();
      }
      assert.deepEqual(await report(),retained);
      return;
    }
    if(Object.hasOwn(records,sample)) {
      assert.equal(first.invitations,1);
      if(scale===200) {
        await press('Sound and reading');
        await dialog.getByRole('combobox',{name:'Text size'}).selectOption('200');
        await press('Text scene');
        await key('Escape');
      }
      await targets();
      await press('Look at Quartermaster');
      await lines('Postern follow-up','Harbor log','1, 3, 4, 3','Who makes sure everything arrives?','future boundary');
      const original='Gateway received locally; onward route unknown.';
      if(sample==='example') {
        await expect(dialog).not.toContainText(original);
        await lines('Supplied example','Field test only','IC-E3','Report to Atlas','onward question stays open','IPv4 · not verified','IPv6 · not verified');
      } else {
        await lines(original,'192.0.2.31','198.51.100.7','M → G → L → H','H → L → R → G → M','IPv4 Protocol · 6, 17');
        if(sample==='copy') await lines('Archived copy','Field test only','IC-E3','IPv6 Next Header · 17, 60','X6 · MSS','X7','line 20','no Layer 3 credit');
        else await lines(sample==='span'?'The Spare Road':'The Last Courier','IPv6 · not verified');
        if(sample==='courier') await lines('X7','no listener');
      }
      await scan();
      await shot('postern');
      await dialog.getByRole('heading',{name:'Harbor log'}).evaluate(el=>el.scrollIntoView({block:'start'}));
      await shot('crossing');
      if(sample==='copy') {
        await dialog.getByRole('heading',{name:'Layer 4 questions'}).evaluate(el=>el.scrollIntoView({block:'start'}));
        await shot('questions');
      }
      await leave();
      await expect(button('Look at Quartermaster')).toBeFocused();
      assert.deepEqual(await report(),first);
      return;
    }
    assert.equal(first.invitations,0);
    assert.equal(first.verdict,null);
    if(sample==='scenic') {
      await expect(stage).toContainText('Hearing unavailable');
      await expect(button('Look at Last Router')).toHaveCount(0);
      await press('Check the visit again');
      await expect(stage).toContainText('Hearing unavailable');
      await page.evaluate(()=>window.resumeTrial());
      await press('Check the visit again');
      await expect(button('Look at Last Router')).toBeFocused();
      assert.deepEqual(await report(),first);
      return;
    }
    if(sample==='leak') {
      await checkToolbar(page,engine);
      await scan();
    }
    if(scale===200) {
      await press('Sound and reading');
      await dialog.getByRole('combobox',{name:'Text size'}).selectOption('200');
      await key('Escape');
    }
    if(['leak','both','dynamic','static'].includes(sample)) await shot('opening');
    if(sample==='both') {
      const mono=await page.addStyleTag({content:'html { filter: grayscale(1); }'});
      await shot('gray');
      await mono.evaluate(el=>el.remove());
    }
    if(await button('Read full caption').isVisible()) {
      await press('Read full caption');
      await lines('Quartermaster');
      await leave();
    } else await expect(page.locator('.nq-guest-line')).toContainText('Quartermaster');
    await expect(button('Look at Last Router')).toBeInViewport({ratio:.95});
    await targets();
    if(sample==='leak'||sample==='both') {
      await verb('Walk');
      for(const name of names) {
        await press('Walk to '+name);
        assert.equal(await stage.evaluate(scene=>{
          const buttons=[...scene.querySelectorAll('button')].map(b=>b.getBoundingClientRect());
          return ['apprentice','photon'].every(name=>{
            const r=scene.querySelector('.travellers .'+name).getBoundingClientRect();
            return r.width>1 && buttons.every(b=>b.left>=r.right||b.right<=r.left||b.top>=r.bottom||b.bottom<=r.top);
          });
        }),true,name+' under label');
      }
      await verb('Look');
    }
    await press('Look at Hearing docket');
    await lines('W18 or W23','Hearing open');
    if(sample==='early') { await lines('O07 at W07','Use the Atlas to reach W08','metric 16'); await shot('docket'); }
    if(sample==='unsigned') await lines('EW-B1 is unsigned');
    await expect(dialog.getByRole('combobox')).toHaveCount(0);
    await leave();
    if(sample==='leak'||sample==='dynamic') {
      await verb('Talk');
      await press('Talk to Count Downula');
      await press('Skip to last');
      await lines('Snuff! One candle fewer, one road further.');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to Hearing docket');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if(keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    await press('Use Ship · Future boundary');
    await lines('future boundary','The Great Crossing');
    await leave();
    await router();
    await lines('AS 64510','G–X','summary');
    const repair={policy:'reject',summary:'restored'};
    if(sample==='early'||sample==='unsigned') {
      await send('L',sample==='early'?repair:{accord:'Link-State',...repair});
      await lines('H → L → R → G → M','Follow the docket');
      await expect(button(/^Review The/)).toHaveCount(0);
      await leave();
      for(const exit of ['W18','W23']) await page.evaluate(exit=>window.revisit(exit),exit);
      assert.deepEqual(await report(),first);
      return;
    }
    let ending;
    if(sample==='leak'||sample==='gap') {
      if(keyboard) { await scan(); await shot('plan'); }
      const risk=sample;
      await press('Send the letter');
      await lines('Choose the hop');
      await expect(dialog.locator('select[name=prediction]')).toBeFocused();
      await send('L',risk==='gap'?{policy:'reject'}:{});
      await lines(...risk==='leak'?['via P','Invalid']:['M timed out','M → G → L → H']);
      await shot('failure');
      await filing(risk,risk==='gap'?'leak':'gap',risk);
      await lines('Check the report');
      await expect(button(/^Review The/)).toHaveCount(0);
      await filing(risk,risk,risk);
      ending='The Responsible Closure';
    } else if(sample==='static') {
      await send('L',{summary:'restored',route:'s24'});
      await lines('via P','longest');
      await reset();
      await send('L',{route:'s32',families:'native'});
      await lines('stale','350 ms','/32','unfiltered');
      ending='The Long Road Home';
    } else {
      if(sample==='both') {
        await select('summary','restored');
        await leave();
        await router();
        await expect(dialog.locator('select[name=summary]')).toHaveValue('restored');
        await send('L',{...repair,observers:'source'});
        await lines('M received','unknown');
        await expect(dialog).not.toContainText('H → L → R → G → M');
        await expect(button(/^Review The/)).toHaveCount(0);
        await reset();
        await send('L',{observers:'full',style:'udp',configuration:'drop'});
        await lines('denied probes 2 and 3');
        await expect(button(/^Review The/)).toHaveCount(0);
        await reset();
        await send('L',{families:'both',configuration:'filtered'});
        await lines('Port Unreachable 3/3','Port Unreachable 1/4','insufficient evidence','NAT64','H → L → R → G → M');
        await scan();
        await shot('witnesses');
        await leave();
        await press('Use Quartermaster');
        await lines('UDP probe','Port Unreachable','this trial only');
        await shot('probe');
        await leave();
        await press('Use Count Downula');
        await lines('Time Exceeded 11/0','Time Exceeded 3/0','Hop Limit','TTL');
        await dialog.locator('summary').filter({hasText:'Count Downula · IPv6 candles'}).click();
        await press('Skip to last');
        await expect(dialog.getByText(/Hop Limit 2 → 1/).filter({visible:true})).toBeVisible();
        await shot('candles');
        await leave();
        await press('Use Seal and Nadia');
        await lines('Gary','ARP','NDP','198.51.100.7','2001:db8:24::7');
        await dialog.locator('summary').filter({hasText:'Read IPv6 addresses'}).click();
        await lines('Expand ::');
        await shot('neighbors');
        await leave();
        await router();
        ending='The Master of Two Worlds';
      } else {
        await send('L',{...repair,families:'both'});
        await lines('Echo Reply 0/0','Echo Reply 129/0');
        if(sample==='dynamic') {
          await scan();
          await expect(button('Review The Master of Two Worlds')).toHaveCount(0);
          await lines('X6');
        }
        ending='The Living Wilderness';
      }
    }
    assert.deepEqual(await report(),first);
    const review='Review '+ending, sign='Sign '+ending, back='Back to preparation';
    const warning=page.getByRole('dialog',{name:sign+'?',exact:true});
    await press(review);
    await expect(button(back)).toBeFocused();
    await fit(warning);
    await expect(warning).toContainText('guest memory only');
    await expect(warning).toContainText('W09');
    if(sample==='static') await expect(warning).toContainText('unfiltered');
    await shot('warning');
    if(sample==='leak') {
      await scan();
      await key('Tab');
      await expect(button(sign)).toBeFocused();
      await button(sign).dispatchEvent('click',{detail:1});
      await button(sign).dispatchEvent('click',{detail:2});
      await button(sign).dispatchEvent('keydown',{key:'Enter',repeat:true});
      await expect(warning).toBeVisible();
    }
    await key('Escape');
    await expect(button(review)).toBeFocused();
    await press(review);
    await press(back);
    await expect(button(review)).toBeFocused();
    if(keyboard) {
      await page.keyboard.down('Enter');
      await expect(button(back)).toBeFocused();
      await key('Tab');
      await page.keyboard.down('Enter');
      await page.keyboard.up('Enter');
      await expect(warning).toBeVisible();
      await key('Escape');
    }
    assert.deepEqual(await report(),first);
    await press(review);
    if(sample==='revoked') await page.evaluate(()=>window.revoke());
    await press(sign);
    if(sample==='revoked') {
      await expect(page.locator('.nq-guest-line')).toContainText('No verdict');
      assert.deepEqual(await report(),first);
      return;
    }
    await lines('O24',ending);
    await press('Continue');
    await lines('Quartermaster’s Invitation','1, 3, 4, 3','missing','Who makes sure everything arrives?','future boundary');
    await lines('The Blank Atlas','Field test only','Postern follow-up','Harbor log');
    await expect(dialog).not.toContainText('Gateway received locally');
    await expect(dialog).not.toContainText('Port Unreachable');
    if(sample==='leak'||sample==='gap') {
      await lines('Report to Atlas','onward question stays open','IPv4 · not verified','IPv6 · not verified',
        sample==='leak'?'Filter the leaked':'Restore the summary');
    } else {
      await lines('IPv4 · verified','192.0.2.31','198.51.100.7','M → G → L → H','H → L → R → G → M');
      if(sample==='static') await lines('leak remains unfiltered');
      await lines('IPv6 · verified','2001:db8:1::31','2001:db8:24::7',
        sample==='both'?'IPv6 Next Header · 17, 60':'IPv6 Next Header · no card recorded');
    }
    if(ending==='The Responsible Closure') await lines('Atlas','unverified');
    if(sample==='leak'||sample==='both') await scan();
    await shot('debrief');
    await leave();
    const done=await report();
    assert.equal(done.installs,1);
    assert.equal(done.invitations,1);
    assert.equal(done.verdict,'spec007:EW-E'+({static:1,dynamic:2,both:3,leak:4,gap:4})[sample]);
    assert.deepEqual(done.proofs,first.proofs);
    assert.deepEqual(done.rows.at(-1).fields.received,[1,3,4,3]);
    assert.deepEqual(done.rows.at(-1).fields.missing,[2]);
    if(sample==='leak'||sample==='both') await shot('signed');
    await page.evaluate(()=>window.revisit('W18'));
    await router();
    await lines('O24',ending);
    await expect(button(/^Review The/)).toHaveCount(0);
    await leave();
    await press('Use Quartermaster');
    await lines('1, 3, 4, 3');
    await leave();
    assert.deepEqual(await report(),done);
  } finally {
    await page.evaluate(()=>window.unmountRoom?.());
    assert.equal(await page.locator('.nq-room-mode').count(),0);
    await ctx.close();
    assert.deepEqual(errors,[]);
  }
}
try {
  await build(config);
  const server=await preview(config);
  try {
    const url=new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html','http://127.0.0.1:'+server.httpServer.address().port);
    for(const engine of [chromium,firefox]) {
      const browser=await engine.launch(engine===chromium?{headless:true,args:['--mute-audio']}:
        {headless:true,firefoxUserPrefs:{'media.volume_scale':'0.0','media.autoplay.default':5}});
      try {
        for(const sample of [[1280,720,100,'leak'],[1440,900,100,'both'],[390,844,100,'static'],[320,640,200,'dynamic'],
          [1280,720,200,'early'],[1440,900,100,'unsigned'],[1440,900,100,'revoked'],[390,844,100,'gap'],[1440,900,100,'scenic'],
          [1280,720,100,'span'],[390,844,100,'courier'],[1440,900,100,'copy'],[320,640,200,'example'],
          [1280,720,100,'watch-planned'],[1440,900,100,'watch-signed'],[390,844,100,'watch-closed'],
          [320,640,200,'watch-early'],[1440,900,100,'watch-lost']]) {
          if(process.argv[3] && !process.argv.slice(3).includes(sample.at(-1))) continue;
          console.log(browser.browserType().name(),browser.version(),...sample);
          await play(browser,url,...sample);
        }
      } finally {await browser.close();}
    }
  } finally {await server.close();}
} finally {await rm(root,{recursive:true,force:true});}
