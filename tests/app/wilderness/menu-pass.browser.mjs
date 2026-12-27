// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// OC-K. One isolated, unentitled, ordinary web build. No server, provider or room writes.
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, firefox } from 'playwright';
import { expect } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { openGame } from '../../e2e/support/wilderness/game.ts';

process.env.VITE_EPISODE_ONE_EDITION = 'web';
const engine = process.argv[2] ?? 'chromium';
if (!['chromium', 'firefox'].includes(engine)) throw Error('Choose chromium or firefox.');
await mkdir('.local/oc-k', { recursive: true });
const folder = await mkdtemp('.local/oc-k/' + engine + '-');
const widths = [1280, 1440, 390, 320].filter(w => !process.argv[3] || process.argv[3].split(',').includes(String(w)));
if (!widths.length) throw Error('Expected a comma-separated list of 1280, 1440, 390 or 320.');
const browser = engine === 'chromium'
  ? await chromium.launch({ headless: true, args: ['--mute-audio'] })
  : await firefox.launch({ headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0' } });
const report = { engine, version: browser.version(), cases: [] };
const commands = ['Walk', 'Look', 'Talk', 'Use', 'Inventory', 'Notebook', 'Compendium', 'Party', 'Scene', 'Evidence'];
const header = ['Sound and reading', 'Guides', 'Game'];
const captures = (process.env.NQ_MENU_CAPTURE ?? 'stage,Game,Notebook,Party,Settings').split(',');
console.log(engine, report.version, folder);

async function check(width, level) {
  const height = {1280:720, 1440:900, 390:844, 320:640}[width];
  const room = ['R01','C01','W01'][level-1];
  const tag = room + '-' + width;
  const entry = { room, width, height, text: width === 320 ? 2 : 1, views: [], errors: [] };
  report.cases.push(entry);
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const audit = await openGame(page);
  const button = (name, host = page) => host.getByRole('button', { name, exact: typeof name === 'string' });
  const press = key => page.keyboard.press(key);
  const close = () => press('Escape');
  const top = page.locator('.nq-game-chrome:visible');
  const rail = page.locator('.nq-game-toolbar:visible');
  const enter = async key => { await key.focus(); await press('Enter'); };
  function verify(ok, message) {
    if (!ok) { entry.errors.push(message); console.error(tag, message); }
  }
  const selected = () => page.evaluate(() => {
    const el = document.activeElement;
    return el.getAttribute('aria-label') ?? el.innerText?.replace(/\s+/g,' ').slice(0,48);
  });
  const panel = () => page.locator('dialog[open]:not(:has(dialog[open])),.nq-window-active[role="dialog"]:not(:has(dialog[open]))').last();
  async function capture(name) {
    if (width === 1280) {
      const scan = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
      const findings = scan.violations.map(issue => ({ id: issue.id, nodes: issue.nodes.map(n => n.target) }));
      (entry.scans ??= []).push({ name, findings, unscored: scan.incomplete.map(issue => issue.id) });
      verify(!findings.length, name + ' axe ' + JSON.stringify(findings).slice(0,280));
    }
    if (captures.includes(name)) await page.screenshot({ path: folder + '/' + tag + '-' + name + '.png' });
  }
  async function frame(name) {
    const geometry = await page.evaluate(() => {
      const nodes = selector => [...document.querySelectorAll(selector)].filter(b => b.checkVisibility());
      const buttons = nodes('.nq-game-chrome button,.nq-game-toolbar button').map(b => {
        const r = b.getBoundingClientRect();
        return { name: b.getAttribute('aria-label') || (b.querySelector('span') || b).innerText.trim(),
          shape: [r.x,r.y,r.width,r.height].map(Math.round), key: b.querySelector('kbd')?.dataset.key ?? b.querySelector('kbd')?.textContent,
          art: !!b.querySelector('svg'), font: getComputedStyle(b).fontFamily,
          selected: b.getAttribute('aria-pressed') === 'true', line: getComputedStyle(b.querySelector('span') || b).textDecorationLine };
      });
      const stage = nodes('.nq-game-stage')[0];
      return { buttons, width: innerWidth, height: innerHeight, stage: stage?.clientHeight,
        overflow: document.documentElement.scrollWidth-innerWidth, screen: !!document.fullscreenElement };
    });
    entry[name] = geometry;
    verify(geometry.overflow <= 1, name + ' page width +' + geometry.overflow);
    verify(geometry.buttons.map(b => b.name).join() === [...header, ...commands].join(),
      name + ' order ' + geometry.buttons.map(b => b.name));
    verify(geometry.buttons.filter(b => b.selected).length === 1, name + ' selection');
    verify(geometry.buttons.find(b => b.selected)?.line === 'underline', name + ' selected underline');
    verify(geometry.buttons.slice(3,10).map(b => b.key).join('') === 'WLTUINC', name + ' keycaps');
    verify(geometry.buttons.every(b => b.art), name + ' command artwork');
    verify(geometry.buttons.every(b => b.shape[2] >= 44 && b.shape[3] >= 44), name + ' target size');
    if (width >= 1280) verify(geometry.stage > .75*geometry.height, name + ' room ' + geometry.stage + ' of ' + geometry.height);
    if (name === 'stage' && width !== 320 && level > 1) {
      const baseline = report.cases.find(c => c.width === width && c.room === 'R01').stage;
      const sameRow = g => g.buttons.map(b => [b.name,b.shape,b.font]);
      verify(JSON.stringify(sameRow(geometry)) === JSON.stringify(sameRow(baseline)), 'different button layout');
    }
  }
  // Axe cannot establish contrast on the metal gradients. Sample under the
  // centre of each label with the letters and their shadows temporarily clear.
  async function contrast() {
    const samples = await page.evaluate(() => [...document.querySelectorAll(
      '.nq-game-chrome button,.nq-game-toolbar button'
    )].filter(b => b.checkVisibility()).map(b => {
      const label = b.querySelector('span') || b;
      const text = [...label.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
      const range = document.createRange();
      range.selectNode(text);
      const {x,y,width,height} = range.getBoundingClientRect();
      return {name:text.textContent, rgb:getComputedStyle(label).color.match(/\d+/g).slice(0,3).map(Number),
        at:[Math.floor(x+width/2),Math.floor(y+height/2)]};
    }));
    const mask = await page.addStyleTag({ content:
      ':is(.nq-game-toolbar,.nq-game-chrome) :is(button,button span) { color:transparent!important; text-shadow:none!important; }' });
    const capture = await page.screenshot();
    await mask.evaluate(style => style.remove());
    const pixels = await page.evaluate(async ({encoded, samples}) => {
      const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
      const picture = await createImageBitmap(new Blob([bytes],{type:'image/png'}));
      const canvas = document.createElement('canvas');
      canvas.width = picture.width;
      canvas.height = picture.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(picture,0,0);
      return samples.map(({at}) => [...ctx.getImageData(...at,1,1).data].slice(0,3));
    }, {encoded:capture.toString('base64'),samples});
    function luminance(rgb) {
      return rgb.reduce((sum,value,i) => {
        const s = value / 255;
        return sum + [.2126,.7152,.0722][i]*(s <= .04045 ? s/12.92 : ((s+.055)/1.055)**2.4);
      },0);
    }
    entry.contrast = samples.map(({name,rgb},i) => {
      const a = luminance(rgb), b = luminance(pixels[i]);
      const ratio = (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      verify(ratio >= 4.5, name + ' sample ' + ratio);
      return { name, rgb, behind:pixels[i], ratio:Number(ratio.toFixed(2)) };
    });
  }
  // A single letter can wrap onto a line of its own without ever overflowing
  // the panel. Exercise the title as well as the in-room version of the bar.
  async function checkHeader(name) {
    const bar = panel().locator(':scope > .nq-window-bar');
    await bar.waitFor();
    const result = await bar.evaluate(el => {
      const title = el.querySelector('h2');
      const close = el.querySelector('button');
      const bounds = close.getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(title);
      const rects = [...text.getClientRects()];
      const hit = document.elementFromPoint(bounds.x + bounds.width/2, bounds.y + bounds.height/2);
      return {
        title: title.textContent, lines: new Set(rects.map(r => Math.round(r.top))).size,
        visible: rects.every(r => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight),
        close: [bounds.width, bounds.height], reachable: close.contains(hit)
      };
    });
    (entry.headings ??= []).push({ name, ...result });
    verify(result.lines === 1 && result.visible, name + ' heading split or clipped');
    verify(result.reachable && result.close.every(n => n >= 44), name + ' close target');
  }
  async function view(name) {
    const pane = panel();
    await pane.waitFor();
    const info = await pane.evaluate(d => ({
      title: d.getAttribute('aria-label'), heading: d.querySelector('h2, h3')?.innerText,
      overflow: d.scrollWidth - d.clientWidth, height: d.clientHeight, contentHeight: d.scrollHeight,
      active: d.contains(document.activeElement), scroll: d.scrollTop,
      left: d.getBoundingClientRect().left, right: d.getBoundingClientRect().right - innerWidth
    }));
    entry.views.push({name,...info});
    verify(info.active, name + ' entered without focus');
    if (name === 'Controls' || name === 'Evidence') await checkHeader(name);
    if (['Settings','Game','Notebook guides','Fullscreen Game'].includes(name))
      verify(info.scroll <= 1, name + ' opened ' + info.scroll + ' px down');
    verify(info.overflow <= 1 && info.left >= -1 && info.right <= 1, name + ' overflows ' + JSON.stringify(info));
    if (['Party','Settings','Controls','Credits','Sound and reading'].includes(name)) verify(info.title === name, name + ' opens ' + info.title);
    if (name === 'Settings') {
      await expect(pane.getByRole('slider', { name:'Text size', exact:true })).toHaveValue(String(entry.text));
      if (level === 3) await expect(pane.getByRole('slider', { name:'Ambience volume', exact:true })).toBeVisible();
      const preferences = pane.locator('.nq-presentation-settings');
      await expect(preferences.getByRole('slider')).toHaveCount(4);
      await expect(preferences.getByRole('checkbox', { name:'Show sound captions' })).toBeVisible();
      await expect(preferences.getByRole('combobox', { name:'Reduced motion' })).toBeVisible();
      await expect(preferences).toContainText('reading preferences Music volume');
      await expect(preferences).toContainText('Show sound captions Reduced motion');
    }
    if (name === 'Game') {
      // This sweep begins each world independently. The Blank Atlas has
      // both earlier levels available and no service receipt at C12.
      const direction = ['Walk through', 'Take the',
        'Play Level 1 starts at the lift (R01). Play Level 2 starts at Customs (C01). Both keep your expedition.'][level - 1];
      await expect(pane.locator('.nq-game-chapter')).toContainText(room + ' ' + direction);
    }
    if (name === 'Controls') {
      await expect(pane.locator('dt')).toHaveText(['Walk W','Look L','Talk T','Use U']);
      for (const phrase of ['Walk W. Move', 'Look L. Examine', 'Talk T. Choose', 'Use U. Work']) {
        await expect(pane.locator('dl')).toContainText(phrase);
      }
    }
    if (['Game','Guides','Notebook guides'].includes(name)) {
      const books = pane.locator('[data-volume]');
      await expect(books).toHaveCount(3);
      await expect(books.first()).toContainText(room);
      // Screen readers can read this whole menu on entry. Visual gaps
      // alone leave room codes joined to headings and links to each other.
      for (const book of await books.all()) {
        const lines = await book.locator('h2, h3, a, p').allTextContents();
        await expect(book).toContainText(lines.join(' '));
      }
      await expect(books.first().locator('h3')).toHaveText(new RegExp(' ' + room + '$'));
      await expect(pane.getByRole('link',{name:'Open this room in the field guide'})).toHaveAttribute('target','_blank');
    }
    await capture(name);
    // Start on each edge, then let the browser and the game's Tab handler wrap it.
    const stops = await pane.evaluateHandle(d => {
      const all = [...d.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]')].filter(
        b => b.tabIndex >= 0 && !b.matches(':disabled') && !b.closest('[hidden],[inert]') && b.checkVisibility({ visibilityProperty:true }));
      return { first: all[0], last: all.at(-1) };
    });
    for (const reverse of [true,false]) {
      await stops.evaluate(({first,last},back) => (back ? first : last).focus(), reverse);
      await press(reverse ? 'Shift+Tab' : 'Tab');
      const outcome = await pane.evaluate((d,{back,refs}) => {
        const el = document.activeElement;
        const r = el.getBoundingClientRect();
        const visible = r.bottom > 0 && r.top < innerHeight && r.left < innerWidth && r.right > 0;
        return { trapped:d.contains(el), wrapped:el === (back ? refs.last : refs.first), visible, name:el.textContent.slice(0,40) };
      },{back:reverse,refs:stops});
      verify(outcome.trapped && outcome.wrapped && outcome.visible, name + ' ' + (reverse ? 'reverse' : 'forward') + ' ' + JSON.stringify(outcome));
    }
    await stops.dispose();
  }
  async function tabRow(host, names) {
    await button(new RegExp('^' + names[0] + '\\b'),host).focus();
    for (const [i, name] of names.entries()) {
      if (i) await press('Tab');
      const b = button(new RegExp('^'+name+'\\b'),host);
      await expect(b).toBeFocused();
      const visible = await b.evaluate(el => {
        const r = el.getBoundingClientRect();
        const center = document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        return el.contains(center) && r.left >= -1 && r.top >= -1 && r.right <= innerWidth+1 && r.bottom <= innerHeight+1;
      });
      verify(visible, name + ' clipped during tab traversal');
    }
  }
  try {
    await button('New Adventure').waitFor();
    if (width === 320) {
      await enter(button('Sound and reading'));
      await page.getByRole('slider', { name: 'Text size', exact:true }).fill('2');
      await close();
      await enter(button('Controls'));
      await checkHeader('Title controls');
      await close();
      await expect(button('Controls')).toBeFocused();
    }
    const start = button(['New Adventure', /^Start Level 2/, /^Start Level 3/][level-1]);
    await expect(start).toBeEnabled();
    await enter(start);
    if (level !== 1) await enter(button(/^Begin at/));
    await rail.waitFor({timeout:16000});
    await page.locator('.nq-game-location:visible').filter({ hasText: /Lift|Customs|Postern/ }).first().waitFor();
    await page.waitForTimeout(700);
    if (level === 3) await page.locator('.nq-region-card').waitFor({state:'detached'});
    await frame('stage');
    await capture('stage');
    if (width === 1280) await contrast();
    await tabRow(top,header);
    await tabRow(rail,commands);
    for (const verb of commands.slice(0,4)) {
      const key = button(new RegExp('^' + verb + '\\b'),rail);
      await key.press(verb[0].toLowerCase());
      await expect(key).toHaveAttribute('aria-pressed','true');
    }
    for (const name of [...header, 'Settings','Controls','Credits', ...commands.slice(4)]) {
      const child = ['Settings','Controls','Credits'].includes(name);
      const opener = child ? button('Game',top) : button(new RegExp('^'+name+'\\b'),header.includes(name) ? top : rail);
      if (['Inventory','Notebook','Compendium'].includes(name)) await opener.press(name[0].toLowerCase());
      else await enter(opener);
      if (child) await enter(button(name,panel()));
      await view(name);
      if (name === 'Notebook') {
        await enter(button('Guides',panel()));
        await view('Notebook guides');
        await close();
        await expect(button('Guides',panel())).toBeFocused();
      }
      await close();
      if (name === 'Settings') await expect(button(name,panel())).toBeFocused();
      if (child && await panel().count()) {
        await expect(button(name,panel())).toBeFocused();
        await close();
      }
      await expect(opener).toBeFocused();
    }
    if (level === 1) {
      const inventory = button(/^Inventory/,rail);
      await enter(inventory);
      await enter(button('Game',panel()));
      await enter(button('Return to title'));
      const resume = button(/^Resume Level 1/);
      await expect(resume).toBeFocused();
      await press('Enter');
      await expect(panel()).toHaveAttribute('aria-label','Inventory');
      await close();
      verify(await inventory.evaluate(el => el === document.activeElement),'after parked inventory focused ' + await selected());
    }
    if (width === 1440) {
      const supported = await page.evaluate(async () => {
        if (!document.fullscreenEnabled) return false;
        try { await document.documentElement.requestFullscreen(); return !!document.fullscreenElement; } catch { return false; }
      });
      if (supported) {
        await frame('full');
        await enter(button('Game',top));
        await view('Fullscreen Game');
        await enter(button('Close Game menu',panel()));
        await expect(button('Game',top)).toBeFocused();
        await enter(button('Game',top));
        await close();
        // Some browsers reserve the first Escape to leave full screen. A
        // second Escape is legitimate only when the browser took the first.
        if (await panel().count()) {
          await page.waitForFunction(() => !document.fullscreenElement);
          entry.browserTookEscape = true;
          await close();
        }
        await expect(button('Game',top)).toBeFocused();
        await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
      } else entry.fullscreenUnavailable = true;
    }
  } catch (error) {
    verify(false,error.message.slice(0,800));
    await page.screenshot({ path:folder + '/' + tag + '-error.png' }).catch(()=>{});
  } finally {
    verify(audit.errors.length === 0, 'blocked traffic or errors ' + audit.errors.join(','));
    verify(audit.traffic.every(name => name === 'api/v1/session'), 'unexpected API requests');
    await context.close();
    console.log(tag, entry.views.length, 'views,', entry.errors.length, 'issues');
  }
}
try {
  for (const width of widths) for (const level of [1,2,3]) await check(width,level);
} finally {
  await browser.close();
  await writeFile(folder + '/results.json', JSON.stringify(report,null,2)+'\n');
  if (report.cases.some(c => c.errors.length)) process.exitCode = 1;
}
