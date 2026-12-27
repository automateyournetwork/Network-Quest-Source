// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { resolve, sep } from 'node:path';
import { staticBuild } from './candidate-root';
import { expect, test, type OutcomeJourney } from './outcome-journey';
import { closeFrame } from './adventure-controls';
import stable from '../../fixtures/spec002/tree-stable.json' with { type: 'json' };
import changes from '../../fixtures/spec002/tree-events.json' with { type: 'json' };

export const customs = 'Threshold Customs';
export const canopy = 'Spanning Tree Canopy';
export const hall = 'Hall of Echoes';
export const road = 'Wilderness Postern';
const exchange = 'Brass Address Exchange';
const quay = 'The Seal’s Quay';
const court = 'The Root Court';
const bridge = 'Tagbridge';
const peer = '00:00:5e:00:53:0b';
const quayGateway = '00:00:5e:00:53:01';

export const jobs = {
  'span-works': { crew: 'Span Works', order: 'Install the replacement span', sheet: 'Signed work order',
    quest: 'spec002:QUEST-span-work-order', service: 'The Quiet Crown', verdict: 'IC-E1' },
  'courier-escort': { crew: 'Courier Escort', order: 'Retest the surviving path', sheet: 'Signed quay receipt',
    quest: 'spec002:QUEST-courier-receipt', service: 'One Good Branch', verdict: 'IC-E2' },
} as const;
export type Charter = keyof typeof jobs;
export type Jack = 'C3' | 'C4';
export const other = (charter: Charter) => jobs[charter === 'span-works' ? 'courier-escort' : 'span-works'];

// Only the built client is served by Playwright. The same disposable HTTPS
// origin runs PHP with its own account and empty SQLite store, including on
// guest journeys. Keep an audit of mutations without retaining player data.
export async function serveCity(j: OutcomeJourney) {
  await j.local.enableCampaignWrites();
  const build = staticBuild, mutations: string[] = [];
  let crossed: 'IC-E1' | 'IC-E2' | undefined;
  await j.context.route('**/*', route => {
    const request = route.request(), url = request.url();
    if (!url.startsWith(j.local.url)) return route.abort();
    const path = new URL(url).pathname.slice(new URL(j.local.url).pathname.length);
    if (path.startsWith('api/v1/')) {
      if (request.method() !== 'GET') mutations.push(request.method() + ' ' + path);
      if (path === 'api/v1/city/choice' && crossed) {
        const command = request.postDataJSON();
        const proof = JSON.parse(command.proof);
        const verdict = proof.episodes.spec002.activeRun.choices['IC-B2'];
        verdict.option = crossed;
        verdict.caveatIds = crossed === 'IC-E2' ? ['spec002:FACT-unavailable-span'] : [];
        crossed = undefined;
        return route.continue({ postData: JSON.stringify({ ...command, proof: JSON.stringify(proof) }) });
      }
      return route.continue();
    }
    const file = resolve(build, path || 'index.html');
    return file.startsWith(build + sep) ? route.fulfill({ path: file }) : route.abort();
  });
  return { mutations, substituteOnce(option: 'IC-E1' | 'IC-E2') { crossed = option; } };
}

export function cityControls(j: Pick<OutcomeJourney, 'page' | 'click'>, onRoom?: (place: string) => Promise<void>) {
  const { page } = j;
  const city = page.locator('.nq-city-visit');
  const panel = city.locator('dialog[open]');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const enter = (name: string) => button(name).press('Enter');
  const key = (value: string) => page.keyboard.press(value);
  const pick = (name: string, value: string) => panel.getByRole('combobox', { name, exact: true }).selectOption(value);
  const close = async () => { await key('Escape'); await expect(panel).toHaveCount(0); };
  const use = async (n: string) => { await key('u'); await key(n); await expect(panel).toBeVisible(); };
  const view = async (place: string) => {
    await expect(city.locator('h1')).toHaveText(place);
    await onRoom?.(place);
  };
  const walk = async (...rooms: string[]) => {
    for (const room of rooms) {
      if (await button('Exits').isVisible()) await enter('Exits');
      await enter('Walk to ' + room);
      await view(room);
    }
  };
  async function cross() {
    await closeFrame(page, control => control.press('Enter'));
    await j.click('Walk');
    await j.click('Walk to ' + customs);
    await view(customs);
  }

  async function letter() {
    await city.getByRole('combobox', { name: 'Bench connection' }).selectOption('repaired');
    await enter('Use selected connection');
    await key('u'); await key('3'); await key('l'); await key('4');
    await walk('Frame Foundry');
    await expect(button('Walk to ' + exchange)).toBeDisabled();
    for (const die of ['nicked twin', 'intact letter']) {
      await use('3');
      await enter('Send ' + die);
      await close();
    }
    await key('l'); await key('5');
    for (const fact of ['O01 earned', '64 92 59 1c', 'f2 a2 5e 6b']) await expect(panel).toContainText(fact);
    await close();
    await walk(exchange);
    await use('4');
    for (const [ports, direction] of [['p2 and p5', 'A to B'], ['p1 only', 'B to A'], ['p2 only', 'A to B']]) {
      await enter('Predict ' + ports);
      await enter('Send ' + direction);
      await expect(panel.getByRole('status', { name: 'Prediction result' })).toContainText('Correct prediction');
    }
    await close();
    await use('6');
    await pick('Slide in a plate', 'ageing');
    for (let i = 0; i < 3; i++) await enter('Step register');
    await enter('Destination row expired');
    await expect(panel).toContainText('Recorded');
    await close();
    await expect(button('Walk to ' + quay)).toBeDisabled();
    await use('5');
    await enter('Inspect reply');
    await expect(panel).toContainText(peer);
    await close();
  }

  async function districts(span: boolean) {
    await walk(quay);
    await use('5');
    for (const local of [true, false]) {
      await pick('Letter', local ? 'peer' : 'remote');
      await pick('Trial', local ? 'hit' : 'miss');
      await enter('Load letter');
      if (!local) {
        await pick('Request Ethernet destination', 'ff:ff:ff:ff:ff:ff');
        await pick('ARP target IPv4', '192.0.2.1');
        await enter('Send request');
        await enter('Listen for reply');
        await expect(panel).toContainText(quayGateway);
      }
      await pick('Envelope destination MAC', local ? peer : quayGateway);
      await pick('Packet destination IPv4', local ? '192.0.2.20' : '198.51.100.7');
      await enter('Stamp and send');
      await pick('Who received the IPv4 letter?', local ? 'peer' : 'gateway');
      await enter('File receipt');
      if (local) await enter('Next letter');
    }
    await expect(panel).toContainText('stamp earned');
    await expect(panel).toContainText('Onward route unknown');
    await close();
    await walk(exchange, 'District Dyers');
    await use('5');
    await enter(span ? 'Swap assignments' : 'Move lead');
    await enter('Send letter');
    await expect(panel).toContainText((span ? 'west-desk' : 'west-office') + ' → VLAN 20');
    await pick('East desk', '1');
    await pick('East office', '0');
    await enter('File swatch');
    await expect(panel).toContainText(/swatch filed/i);
    await close();
    await walk(bridge);
    await expect(button('Tag Loom')).toHaveAccessibleDescription('Optional practice. No story credit.');
    await expect(button('Walk to ' + court)).toHaveAccessibleDescription('Via Bailiff’s ramp');
    await use('5');
    await enter('Read west');
    await enter('Read east');
    await enter('Send letter');
    await expect(panel).toContainText('Desk 1 · Office 0 · Registry 0');
    await panel.getByRole('textbox', { name: 'Span VID' }).fill('20');
    await pick('Native pair', '99');
    await pick('East desk', 'plain');
    await enter('File crossing');
    await expect(panel).toContainText('O04 stamped');
    await close();
  }

  async function tree() {
    await walk(court);
    await expect(button('Leaf Choir')).toHaveAccessibleDescription('Optional practice. No story credit.');
    for (const leaf of ['Alder', 'Birch', 'Cedar']) {
      await expect(button('Talk to ' + leaf)).toHaveAccessibleDescription(/^Bridge ID \d+\//);
    }
    await use('5');
    for (const [name, field] of [['Alder', 'priority'], ['Birch', 'mac']] as const) {
      if (name === 'Birch') await enter('Hear without Alder');
      await pick('Root bridge', name);
      await pick('Deciding field', field);
      await enter('Set the weights');
    }
    await expect(panel).toContainText('Both hearings recorded');
    await close();
    await expect(button('Talk to Alder')).toHaveAccessibleDescription(/^Offline · Bridge ID \d+\//);
    await walk(canopy);
    await expect(button('Review Span Works')).toHaveCount(0);
    await expect(button('Review Courier Escort')).toHaveCount(0);
    await key('f');
    const { linkLoss } = changes;
    for (const [id, end] of Object.entries(stable.settledTree.ends)) await pick(id, end.role + ' / ' + end.state);
    await pick('Cedar’s way out', linkLoss.settled.rootPorts.C);
    await pick('New role and state', linkLoss.settled.ends.C2.join(' / '));
    await pick('Why is C2 quiet?', 'reports');
    await pick('Total root cost', String(linkLoss.settled.rootCosts.C));
    await enter('Set prediction');
    await expect(panel).toHaveCount(0);
    await key('p');
    const table = panel.getByRole('table');
    const rows = table.locator('tbody tr');
    for (let step = 0; step <= linkLoss.reply.step; step++) {
      if (step) await panel.getByRole('button', { name: 'Step', exact: true }).press('Enter');
      await expect(rows).toHaveCount(6);
      const ends = step < linkLoss.advance.step ? linkLoss.paused.ends : linkLoss.settled.ends;
      for (const [id, original] of Object.entries(stable.settledTree.ends)) {
        const row = rows.filter({ has: page.getByRole('rowheader', { name: new RegExp(id + '$') }) });
        const pair = step ? ends[id as keyof typeof ends] : [original.role, original.state];
        await expect(row).toContainText(pair[0] ? 'Up' : 'Down');
        for (const part of pair) if (part) await expect(row).toContainText(part);
      }
      await expect(panel).toContainText(step < linkLoss.reply.step ? 'No confirmed reply' : 'Reply confirmed');
    }
    await close();
    await key('f');
    await pick('What confirms return?', 'reply');
    await enter('File the reply');
    for (const { crew } of Object.values(jobs)) await expect(button('Review ' + crew)).toBeEnabled();
  }

  async function lessons(charter: Charter) {
    await test.step('O01–O02 · compare the twins and learn the reply', letter);
    await test.step('O03–O04 · stamp the gateway letter and cross the trunk', () => districts(charter === 'span-works'));
    await test.step('O05 · elect Alder, lose A2–C1, file the fresh return', tree);
  }

  async function commission(charter: Charter) {
    const span = charter === 'span-works', job = jobs[charter];
    for (const { crew } of Object.values(jobs)) await expect(button('Review ' + crew)).toHaveCount(0);
    await walk(court);
    await expect(city.locator('.city-job')).toHaveCount(span ? 1 : 0);
    await walk(bridge, quay);
    await expect(city.locator('.city-job')).toHaveCount(span ? 0 : 1);
    if (span) await walk(bridge, court);
    await key('6');
    if (span) {
      await pick('Alder terminal', 'A2');
      await pick('Cedar terminal', 'C1');
      await enter('Seal the work order');
      await expect(panel).toContainText('Sealed work order');
      await expect(panel).toContainText('Alder A2 to Cedar C1');
    } else {
      await enter('Send ARP request');
      await enter('Read ARP reply');
      await expect(panel).toContainText(quayGateway);
      await panel.getByRole('textbox', { name: 'Gateway MAC' }).fill(quayGateway);
      await enter('Escort the letter');
      await enter('Follow to Birch');
      await enter('Follow to Alder');
      await expect(panel).toContainText('No return from a far host');
      await pick('What can the Seal certify?', 'gateway');
      await enter('Collect signed receipt');
      await expect(panel).toContainText(job.sheet);
      await expect(panel).toContainText('Onward delivery unknown');
    }
    await close();
    // Signing hides the job handle. Wait for Escape to return focus to the station before walking.
    await expect(city.locator('.city-instrument')).toBeFocused();
    if (!span) await walk(bridge, court);
    await walk(canopy, hall);
    await use('5');
    await expect(button(other(charter).sheet)).toHaveCount(0);
    for (const label of ['Port ledger', 'Address tracing sheet', job.sheet]) {
      await expect(button('Bind hearing docket')).toHaveCount(0);
      await enter(label);
      await enter('Set in press');
    }
    await enter('Bind hearing docket');
    await expect(panel).toContainText('O06 · Hearing docket bound');
    await close();
  }

  async function incident(charter: Charter, pin: Jack | null) {
    await expect(button('Inspect order · ' + other(charter).order)).toHaveCount(0);
    await enter('Inspect order · ' + jobs[charter].order);
    await key('5');
    await key('t');
    await expect(panel).toContainText('C5 saw 1 copy');
    await expect(panel).toContainText('No confirmed reply');
    for (const { service } of Object.values(jobs)) await expect(button('Review ' + service)).toHaveCount(0);
    if (!pin) {
      await key('4');
      return;
    }
    await key(pin === 'C3' ? 'a' : 'b');
    await key('t');
    await expect(panel).toContainText('Reply confirmed at ' + pin);
    await expect(panel).toContainText('C5 saw 0 copies');
    await expect(panel).toContainText(pin + ' → C2 · B2 → B1 · A1 → A3');
    await expect(panel).toContainText('A3 → A1 · B1 → B2 · C2 → ' + pin);
    await key('3');
    if (charter === 'span-works') {
      for (const action of ['Fit A2–C1', 'Test restored span', 'Rehearse link loss', 'Step to convergence', 'Send rehearsal request']) {
        await expect(button('Review The Quiet Crown')).toHaveCount(0);
        await enter(action);
      }
      await expect(panel).toContainText('Rehearsal reply at ' + pin);
      await expect(panel).toContainText('C5 received zero copies on both trials');
    } else await expect(button('Fit A2–C1')).toHaveCount(0);
    await expect(button('Review ' + jobs[charter].service)).toBeEnabled();
    await expect(button('Review ' + other(charter).service)).toHaveCount(0);
  }
  return { city, panel, button, enter, key, close, use, view, walk, cross, letter, lessons, commission, incident };
}
