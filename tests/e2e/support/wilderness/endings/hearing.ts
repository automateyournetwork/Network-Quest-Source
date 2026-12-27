// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, type Page } from '@playwright/test';
import { controls, sign, type Accord } from './fieldwork';

export const endings = {
  E1: 'The Long Road Home',
  E2: 'The Living Wilderness',
  E3: 'The Master of Two Worlds',
  E4: 'The Responsible Closure',
} as const;
export type Ending = keyof typeof endings;
const effects: Record<Ending, string> = {
  E1: 'tracked static path',
  E2: 'backbone recovered',
  E3: 'both round trips and the translation',
  E4: 'withholding delivery certification',
};

/** Test identical repairs before and after filing O07. The leak and return
 * gap require distinct reports, even though either can justify EW-E4. */
export async function hearing(page: Page, accord: Accord, ending: Ending, early = false) {
  const { sheet, button, press, select } = controls(page);
  const closure = ending === 'E4', leak = closure && accord === 'Link-State';
  const risk = leak ? 'leak' : 'gap';
  const staticRoute = ending === 'E1';
  await expect(sheet).toContainText('Signed ' + accord + ' Accord.');
  await expect(sheet.locator('select[name="accord"]')).toHaveCount(0);
  const plan = {
    policy: staticRoute || leak ? 'observe' : 'reject', summary: closure ? 'withdrawn' : 'restored',
    route: staticRoute ? 's32' : 'dynamic', families: ending === 'E3' ? 'both' : 'ipv4',
    observers: 'full', style: 'echo', configuration: 'clear', prediction: leak ? 'P' : 'L',
  };
  for (const [field, value] of Object.entries(plan)) await select(field, value);
  await press('Send the letter');
  await expect(sheet).toContainText('Your prediction matched.');
  if (closure) {
    await expect(sheet).toContainText(leak ? 'via P' : 'M timed out');
    await select('risk', risk);
    await select('finding', leak ? 'gap' : 'leak');
    await select('retest', risk);
    await press('Prepare report for Atlas');
    await expect(sheet).toContainText('Check the report.');
    await expect(button(/^Review The /)).toHaveCount(0);
    for (const field of ['risk', 'finding', 'retest']) await select(field, risk);
    await press('Prepare report for Atlas');
    await expect(sheet).toContainText('Atlas has a draft.');
  } else {
    await expect(sheet).toContainText('M → G → L → H');
    await expect(sheet).toContainText('H → L → R → G → M');
    if (staticRoute) {
      await expect(sheet).toContainText('198.51.100.7/32');
      await expect(sheet).toContainText('leak remains unfiltered');
    } else await expect(sheet).toContainText('The border rejected the leak.');
    if (ending === 'E3') await expect(sheet).toContainText('same binding');
  }
  if (early) {
    await expect(sheet).toContainText('Follow the docket');
    await expect(button(/^(Review|Sign) The /)).toHaveCount(0);
    await expect(sheet).not.toContainText('Quartermaster’s Invitation');
    return;
  }

  const title = endings[ending];
  const offers = ending === 'E3' ? [endings.E2, endings.E3] : [title];
  const actions = button(/^Review The /);
  await expect(actions).toHaveCount(offers.length);
  for (const option of offers) await expect(button('Review ' + option)).toBeEnabled();
  await sign(page, 'Review ' + title, 'Sign ' + title, [
    effects[ending], 'hearing will close', 'will close for this run', ...Object.values(endings).filter(name => name !== title),
    ...(staticRoute ? ['leak remains unfiltered'] : []),
  ]);
  await expect(sheet).toContainText('Hearing closed');
  await expect(sheet).toContainText('O24');
  await expect(button(/^(Sign|Review) The /)).toHaveCount(0);
}

export async function dispatchRecord(page: Page, origin: string, accord: Accord, ending: Ending) {
  const { sheet } = controls(page);
  const letter = sheet.locator('.nq-dispatch');
  await expect(letter.locator('h3').first()).toHaveText(origin + ' · ' + accord + ' Accord · ' + endings[ending]);
  await letter.getByText('Dispatch record', { exact: true }).press('Enter');
  const text = await letter.innerText();
  const path = ' · Out M → G → L → H · Reply H → L → R → G → M';
  expect(text.includes('IPv4' + path)).toBe(ending !== 'E4');
  expect(text.includes('IPv6' + path)).toBe(ending === 'E3');
  expect(text.includes('NAT64 in both directions')).toBe(ending === 'E3');
  if (ending === 'E1') expect(text).toMatch(/tracked route .* floating backup .* leak remains unfiltered/);
  if (ending === 'E2' || ending === 'E3') expect(text).toContain(accord === 'DUAL'
    ? 'EIGRP switched to a feasible successor' : 'OSPF recalculated the shortest paths');
  if (ending === 'E4') expect(text).toContain(accord === 'Link-State'
    ? 'G chose the leaked /25. Delivery remains unverified. Filter the leak and test both ways.'
    : 'H received the letter. The return remains unverified. Restore the missing summary at L and test both ways.');
  return { text, record: await letter.locator('details[open]').first().innerText() };
}
