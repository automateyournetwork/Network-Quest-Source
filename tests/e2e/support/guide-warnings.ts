// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, type Page } from '@playwright/test';
import { tabTo } from './adventure-controls';
import { jobs, type Charter } from './iron-city-endings';

// IC-B1 / IC-B2. The closure pairs come from the reviewed story contract.
// Compare the entire printed papers separately, including the identity notice.
// No order text or conditions are imported from the game.
export const shutdown = 'The Closed Postern';
export const retirement = 'Retire this run and replay from C01';
const back = 'Back to preparation';
export const replay = 'Replay Iron City';

type Action = 'IC-B1' | 'IC-B2' | 'replay';
interface Order {
  action: Action;
  charter: Charter;
  ending: string | null;
  account: boolean;
}

const fold = (s: string) => s.replaceAll('·', '|').replaceAll('’', "'").replaceAll('–', '-').replace(/\s+/g, ' ').trim();

// Read through Guides in the same session as the signature. The popup
// must point to the correct room without disturbing the active run.
export async function readWalkthrough(page: Page, room: 'C09' | 'C11' | 'C12') {
  const opener = page.getByRole('button', { name: 'Guides', exact: true });
  await opener.press('Enter');
  const guides = page.getByRole('dialog', { name: 'Player guides', exact: true });
  const lookup = '[I' + room + '] ' + room;
  await expect(guides).toContainText(lookup);
  const link = guides.getByRole('link', { name: 'ASCII walkthrough (spoilers)' });
  await tabTo(page, link);
  const [tab] = await Promise.all([page.context().waitForEvent('page'), page.keyboard.press('Enter')]);
  await expect(tab).toHaveURL(new URL('guides/iron-city-faq.txt', page.url()).href);
  const body = tab.locator('body');
  await expect(body).toContainText(lookup);
  const copy = await body.innerText();
  await tab.close();
  await page.bringToFront();
  await expect(link).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  return copy;
}

function printedOrder(copy: string, { action, charter, ending, account }: Order) {
  const { crew, verdict, service } = jobs[charter];
  const isolation = ending === shutdown;
  const dispatch = action === 'IC-B1', retire = action === 'replay';
  const section = dispatch ? 'DISPATCH' : retire ? 'REPLAY'
    : charter === 'span-works' ? isolation ? 'SPAN3' : 'SPAN1' : isolation ? 'COURIER3' : 'COURIER2';
  const pages = copy.split(/\n(?=\[)/);
  const read = (code: string) => {
    const page = pages.find(s => s.startsWith('[' + code + '] '));
    if (!page) throw Error('Missing FAQ section ' + code);
    return page;
  };
  const paper = read(section);
  const opener = retire ? replay : 'Review ' + (dispatch ? crew : ending);
  const title = retire ? replay + '?' : dispatch ? crew : 'Sign ' + ending + '?';
  const submit = retire ? retirement : dispatch ? 'Confirm ' + crew : 'Sign ' + ending;
  const block = (page: string, start: string) => {
    const offset = page.indexOf('\n  ' + start + '\n');
    if (offset < 0) throw Error('Missing printed warning line ' + start);
    return fold(page.slice(offset).split('\n\n')[0]!);
  };
  const identity = account ? 'Account-backed adventure' : 'Guest';
  const notice = block(retire ? paper : read('DISPATCH'), identity).slice(identity.length + 1);
  const text = block(paper, title)
    .replace('<crew>', crew).replace('<count>', ending ? '8' : '5')
    .replace('<verdict>', ending ? (isolation ? 'IC-E3' : verdict) + ' | ' + ending : 'no signed verdict');
  expect(fold(paper)).toContain(back + ' ' + submit);
  if (!retire) expect(fold(paper)).toContain(opener);
  if (dispatch) {
    expect(text).toContain(charter === 'span-works' ? 'Root Court (C07)' : "Seal's Quay (C04)");
    expect(text).toContain(charter === 'span-works' ? 'One Good Branch will close' : 'The Quiet Crown will close');
  } else if (!retire) {
    expect(text).toContain(crew + ' | ');
    expect(text).toContain(isolation ? 'pursue ' + service : 'rules out ' + shutdown);
    expect(text).toContain(isolation ? 'without local service' : charter === 'span-works' ? 'verified failover' : 'out of service');
  }
  expect(text).toContain('C01');
  const signer = account ? 'Signed in as Synthetic T050 player (github). ' : '';
  // The verdict alone adds an interaction hint after the printed consequences.
  // Require the exact consequences and hint in the announced reading order.
  const settings = action === 'IC-B2'
    ? ' To change settings without signing, choose Back to preparation, then Close, or press Escape twice. '
      + 'Adjust Sound and reading or Scene, then reopen the Messenger station (6) and review the order again.'
    : '';
  return { title, submit, opener, terms: text + ' ' + signer + notice + settings };
}

/** A keyboard reader can inspect the scrollable paper before confirming.
 * End, Tab and a held activation key must leave the original decision open.
 * Exercise both ways out and return to the exact opener each time. */
export async function reviewOrder(page: Page, faq: string, order: Order) {
  const { title, opener, submit, terms } = printedOrder(faq, order);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const launch = button(opener);
  const warning = page.getByRole('dialog', { name: opener, exact: true });
  const region = warning.getByRole('region');
  const key = (value: string) => page.keyboard.press(value);
  const cancel = async (how: string) => {
    await key(how);
    await expect(warning).toBeHidden();
    await expect(launch).toBeFocused();
  };
  // The unsigned replay has a long paper and two fixed handles. Use
  // a narrow guest view on both charters to exercise real scrolling.
  const original = order.action === 'replay' && !order.ending && !order.account ? page.viewportSize() : null;
  if (original) await page.setViewportSize({ width: 320, height: 700 });
  await launch.press('Enter');
  await expect(button(back)).toBeFocused();
  await expect(warning.getByRole('heading')).toHaveText(title);
  await expect(warning.getByRole('button')).toHaveText([back, submit]);
  const copy = await region.innerText();
  expect(fold(copy)).toBe(terms);
  await expect(warning).toHaveAccessibleDescription(copy);
  await expect(region).toHaveAccessibleName(/replay terms/i);
  await key('Shift+Tab');
  await expect(region).toBeFocused();
  if (original) {
    expect(await region.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(2);
    // Reverse immediately. Waiting for the native scroll animation can
    // mask a swallowed key near the end of a previous movement.
    for (const edge of ['End', 'Home', 'End', 'Home']) {
      await key(edge);
      const distance = await region.evaluate((el, to) => to === 'Home' ? el.scrollTop
        : el.scrollHeight - el.clientHeight - el.scrollTop, edge);
      expect(Math.abs(distance), 'Distance from ' + edge).toBeLessThan(2);
    }
    await expect(region).toBeFocused();
  } else {
    await key('End');
    await expect.poll(() => region.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThan(2);
  }
  await key('Tab');
  await expect(button(back)).toBeFocused();
  await cancel('Enter');
  await launch.focus();
  await page.keyboard.down('Enter');
  try {
    await expect(button(back)).toBeFocused();
    await key('Tab');
    await expect(button(submit)).toBeFocused();
    await page.keyboard.down('Enter');
    await expect(button(submit)).toBeFocused();
  } finally {
    await page.keyboard.up('Enter');
  }
  await cancel('Escape');
  if (original) await page.setViewportSize(original);
}
