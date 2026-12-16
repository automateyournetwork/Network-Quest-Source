// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Run in a private checkout with pinned Node. Uses disposable headless profiles and an ephemeral loopback port.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { chromium, firefox, expect } from '@playwright/test';

const server = await createServer({
  configFile: false, appType: 'custom', logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false },
});
try {
  const { topology, portStates, initial, exchangeCapture, id } = await server.ssrLoadModule('/tests/fixtures/spec002/exchange.ts');
  const { configured } = await server.ssrLoadModule('/tests/fixtures/spec002/tagbridge.ts');
  const { createForwardingDatabase } = await server.ssrLoadModule('/src/domain/forwarding-database.ts');
  const deck = JSON.parse(await readFile('tests/fixtures/spec002/mac-learning.json', 'utf8'));
  const opening = deck.cases.find(c => c.id === 'opening');
  const scenario = { profileId: deck.profileId, caseId: opening.id, attempt: 1, configurationRevision: 1,
    topology: topology(opening.ports), bridges: [{ database: initial(opening), states: portStates(opening.ports) }] };
  const trunks = configured('native-mismatch');
  const nativeScenario = { profileId: 'spec002:C06-tagbridge-v1', caseId: 'native-mismatch', attempt: 1, configurationRevision: 4,
    topology: trunks, bridges: trunks.devices.filter(d => d.kind === 'bridge').map(bridge => ({
      database: createForwardingDatabase(bridge.id, 0, 10),
      states: Object.fromEntries(trunks.vlans.map(vlan => [vlan.id, Object.fromEntries(bridge.ports.map(p => [p.id, 'forwarding']))])),
    })) };
  const { A, B } = deck.profile.addressLabels;
  const forward = exchangeCapture(A, B, null);
  const reverse = exchangeCapture(B, A, null);
  const marked = exchangeCapture(B, A, 10);
  marked.writeUInt16BE(0xb00a, 14);
  const { crc32 } = await import('node:zlib');
  marked.writeUInt32LE(crc32(marked.subarray(0, -4)), marked.length - 4);
  const frames = [
    ['Send A to B', id('p1'), [...forward], 'included'],
    ['Send B to A', id('p2'), [...reverse], 'included'],
    ['Send marked copy', id('p5'), [...marked], 'included'],
    ['Send corrupt copy', id('p1'), [...exchangeCapture(A, B, null, false)], 'included'],
    ['Send omitted capture', id('p1'), [...forward.subarray(0, -4)], 'omitted'],
    ['Send missing ingress', id('missing'), [...forward], 'included'],
  ];
  server.middlewares.use('/t027-console', (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><title>Isolated frame inspection</title><main><h1>Brass Address Exchange</h1></main>
<script type="module">
import { createLinkInspector } from '/src/ui/link-inspector.ts';
import { replayLinkTrace } from '/src/domain/link-trace.ts';
const scenario = ${JSON.stringify(scenario)};
const actions = [];
const sends = ${JSON.stringify(frames)}.map(([label, ingressPortId, bytes, captureFcs]) => ({
  label, send() {
    const tick = actions.length + 1;
    const action = { kind: 'receive', stepId: 'send-' + tick, tick, ingressPortId, capture: Uint8Array.from(bytes), captureFcs };
    const trace = replayLinkTrace(scenario, [...actions, action]);
    if (trace.kind === 'link-trace') actions.push(action);
    return trace;
  }
}));
sends.push({label: 'Send empty exercise', send: () => replayLinkTrace(scenario, [])});
sends.push({label: 'Send across native mismatch', send: () => replayLinkTrace(${JSON.stringify(nativeScenario)}, [
  {kind:'receive',stepId:'west-send',tick:0,ingressPortId:'spec002:west-registry',capture:Uint8Array.from(${JSON.stringify([...forward])}),captureFcs:'included'},
  {kind:'receive-copy',stepId:'east-receipt',tick:1,fromStepId:'west-send',egressPortId:'spec002:west-span'},
])});
createLinkInspector(document.querySelector('main'), {
  predictions: [{label: 'Predict p2 only', portIds: ['spec002:p2']}, {label: 'Predict flood', portIds: ['spec002:p5', 'spec002:p2']}, {label: 'Predict no ports', portIds: []}],
  sends,
});
</script></html>`);
  });
  await server.listen();
  const port = server.httpServer.address().port;
  for (const [engine, opts] of [[chromium, {args: ['--mute-audio']}], [firefox, {firefoxUserPrefs: {'media.volume_scale': '0.0'}}]]) {
    const browser = await engine.launch({headless: true, ...opts});
    try {
      const page = await browser.newPage({reducedMotion: 'reduce', viewport: {width: 390, height: 844}});
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto('http://127.0.0.1:' + port + '/t027-console');
      async function tabTo(target) {
        await expect(target).toBeVisible();
        for (let i=0; i<36; i++) {
          if (await target.evaluate(el => el === el.ownerDocument.activeElement)) return;
          await page.keyboard.press('Tab');
        }
        throw new Error('Control unavailable by Tab: ' + target);
      }
      async function activate(target) { await tabTo(target); await page.keyboard.press('Enter'); }
      const press = name => activate(page.getByRole('button', {name, exact:true}));
      const receipt = page.getByRole('region', {name:'Latest frame observation',exact:true});
      const status = page.getByRole('status', {name:'Prediction result',exact:true});
      const row = (scope, label) => scope.getByRole('row').filter({has:page.getByRole('rowheader',{name:label,exact:true})}).getByRole('cell');
      async function checkTransmission(destination, ports) {
        await expect(row(receipt,'Destination MAC')).toHaveText(destination);
        const egress = receipt.getByRole('list',{name:'Egress ports',exact:true});
        await expect(egress.getByRole('listitem')).toHaveCount(ports.length);
        for (const output of ports) await expect(egress.getByText(output,{exact:true})).toBeVisible();
      }
      await press('Predict p2 only');
      await press('Send A to B');
      await checkTransmission(B,['p2','p5']);
      await expect(status.getByText('Incorrect prediction',{exact:true})).toBeVisible();
      await expect(status).toContainText(/unknown|unlearned/i);
      const excluded = receipt.getByRole('table',{name:'Excluded ports'});
      for (const [p, reason] of [['p1','Receiving port'],['p3','Outside this VLAN'],['p4','Port is discarding']]) {
        await expect(row(excluded,p)).toHaveText(reason);
      }
      await press('Send B to A');
      await checkTransmission(A,['p1']);
      await press('Predict p2 only');
      await press('Send A to B');
      await checkTransmission(B,['p2']);
      await expect(status.getByText('Correct prediction',{exact:true})).toBeVisible();
      const select = page.getByRole('combobox',{name:'Inspect an observation'});
      await tabTo(select);
      await page.keyboard.press('1');
      await page.keyboard.press('Tab');
      const older = page.getByRole('region',{name:'Earlier frame observation'});
      await expect(row(older,'Virtual tick')).toHaveText('1');
      await expect(older.getByRole('list',{name:'Egress ports'}).getByRole('listitem')).toHaveCount(2);
      await expect(status.getByText('Correct prediction',{exact:true})).toBeVisible();
      await press('Send marked copy');
      await expect(row(receipt,'Wire VID')).toHaveText('10');
      await expect(row(receipt,'Priority (PCP)')).toHaveText('5');
      await expect(row(receipt,'Drop eligible (DEI)')).toHaveText('1');
      await expect(row(receipt,'Classified VLAN')).toHaveText('10');
      await activate(receipt.getByText('Inspect field offsets, payload and wire bytes',{exact:true}));
      const wire = receipt.getByRole('table',{name:'Wire inspection'});
      await expect(row(wire,'Payload bytes')).toHaveText(marked.subarray(18,58).toString('hex').match(/../g).join(' '));
      await expect(row(wire,'NQ payload marker')).toHaveText('4E 51 at offset 46');
      await expect(row(wire,'Received capture')).toHaveText(marked.toString('hex').match(/../g).join(' '));
      await expect(receipt.getByRole('table',{name:'Frame fields'}).getByRole('row')).toHaveCount(8);
      await press('Predict no ports');
      await press('Send corrupt copy');
      await checkTransmission(B,[]);
      await expect(status.getByText('Correct prediction',{exact:true})).toBeVisible();
      await expect(receipt).toContainText('receiver drops the frame before learning');
      await press('Send omitted capture');
      await expect(row(receipt,'Frame check sequence (FCS)')).toContainText('Omitted');
      await press('Predict no ports');
      await press('Send missing ingress');
      await expect(status).toContainText('Exercise unavailable');
      await expect(receipt).toHaveCount(0);
      await press('Send empty exercise');
      await expect(status).toHaveText('The send supplied no frame observation.');
      await expect(receipt).toHaveCount(0);
      await press('Send across native mismatch');
      await expect(row(receipt,'Classified VLAN')).toHaveText('10');
      await expect(row(receipt,'Ingress')).toHaveText('east-span');
      await expect(receipt).toContainText('The received frame is untagged.');
      await expect(receipt).toContainText('native VLAN 10');
      await tabTo(select);
      await page.keyboard.press('1');
      await page.keyboard.press('Tab');
      await expect(row(older,'Classified VLAN')).toHaveText('99');
      await expect(older).toContainText('The received frame is untagged.');
      await page.reload();
      await press('Predict flood');
      await press('Send A to B');
      await checkTransmission(B,['p2','p5']);
      await expect(status.getByText('Correct prediction',{exact:true})).toBeVisible();
      assert.deepEqual(errors, []);
      console.log(engine.name(),browser.version(),'passed keyboard prediction, cold/reply/warm, history, fields, bytes, exclusions, drop and invalid inputs.');
    } finally { await browser.close(); }
  }
} finally { await server.close(); }
