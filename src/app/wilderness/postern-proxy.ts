// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { QuestJournal } from '../../state/wilderness/quest-journal.ts';
import { questButton } from './quest.ts';
import { proxyImposter } from './postern-quest.ts';
import { proxyLab, testProxyArp, type ProxyMode } from '../../domain/network/proxy-arp.ts';
import { appendAddressText } from '../../ui/wilderness/address-groups.ts';
import { createPacketConsole } from '../../ui/wilderness/console.ts';
import type { GuestContext } from './guest-room.ts';
import { paddingComb } from './postern-practice.ts';
import { practiceButton } from './practice.ts';

/** The separate lab keeps its predictions local. Only the side quest records completion. */
export function proxyStation(ctx: GuestContext, opener: HTMLButtonElement, quests: QuestJournal) {
  const { doc } = ctx;
  const { host, remote, gateway, ingressMac, egressMac, remoteMac, road } = proxyLab;
  const panel = createPacketConsole(doc, { title: 'Two links, one suspicious stamp' });
  panel.element.prepend(practiceButton(ctx, opener, 'W01', paddingComb), questButton(ctx, opener, quests, 'SQ02', proxyImposter));
  const report = doc.createElement('div');
  panel.element.append(report);
  function button(label: string, click: () => void) {
    const control = doc.createElement('button');
    control.type = 'button';
    control.textContent = label;
    control.onclick = click;
    report.append(control);
  }
  function paragraph(line: string) {
    const p = doc.createElement('p');
    appendAddressText(p, line, 'nq-log-address');
    report.append(p);
    return p;
  }
  function predict(mode: 'proxy' | 'repair') {
    report.replaceChildren();
    const repair = mode === 'repair';
    panel.setPrediction({
      prompt: (repair
        ? 'At 1 ms the field host changes from /16 to /24. Its old ARP entry is still in the cache. '
        : 'Practise away from the NQ letter. The field host wears a /16 mask on a /24 link. ') +
        `It wants to reach ${remote} from ${host}. Gary runs Proxy ARP. His gateway ${gateway} wears ${ingressMac} on Gi0/0. His other arm, Gi0/1, wears ${egressMac} and leads to ${road}. The remote host wears ${remoteMac}.`,
      fields: [
        { id: 'arpFor', label: 'Ask for whose IPv4 address?', choices: [remote, gateway].map(value => ({ value, label: value })) },
        { id: 'replyMac', label: 'MAC in the reply', choices: [remoteMac, ingressMac, egressMac].map(value => ({ value, label: value })) },
        { id: 'reason', label: 'How does it work?', choices: [
          { value: 'gateway-resolved-directly', label: 'The host asks its gateway directly' },
          { value: 'remote-host-on-link', label: 'The distant host shares this link' },
          { value: 'proxy-masks-wrong-prefix', label: 'A proxy hides a mask error' },
        ] },
      ],
      sendLabel: repair ? 'Test the corrected mask' : 'Send the test request',
      onSend: answers => run(mode, { arpFor: answers['arpFor']!, replyMac: answers['replyMac']!, reason: answers['reason']! }),
    });
    if (!repair) button('Inspect with Proxy ARP off', () => run('off'));
    if (panel.element.isConnected) panel.focus();
  }
  function run(mode: ProxyMode, prediction?: Parameters<typeof testProxyArp>[1]) {
    const result = testProxyArp(mode, prediction);
    if (result.outcome === 'authoring-error') { ctx.error(() => proxyStation(ctx, opener, quests)); return; }
    panel.setPrediction(null);
    report.replaceChildren();
    const { residual, frames, events } = result;
    const sent = events.find(event => event['type'] === 'arp.request')!;
    const lead = paragraph(`${result.outcome === 'accepted' ? 'Prediction confirmed.' : result.outcome === 'rejected' ? 'Check your prediction.' : 'Proxy ARP off.'} Field host · eth0 · ${host}/${residual.hostPrefix} · IPv4 · VRF default · ${residual.atMs} ms.`);
    paragraph(`The host chose ${sent['targetIp']} before checking its cache. It found no entry for that address and broadcast one request on this link.`);
    if (mode === 'off') paragraph('Gary declined to answer. No local reply arrived in the 1,000 ms test window.');
    else if (mode === 'proxy') {
      paragraph(`With /16, ${remote} looks local. Gary has a route out Gi0/1, so he answers for that host with his own Gi0/0 MAC, ${ingressMac}. This workaround masks the wrong prefix.`);
    } else {
      paragraph(`With /24, ${remote} falls outside the local link. The host ignores the old entry for it. Gary answers for ${gateway} directly, using his Gi0/0 MAC.`);
    }
    paragraph('No ARP broadcast crossed Gary. No data packet went out. Practice leaves O01 unchanged.');
    if (residual.hostArp.length) {
      paragraph('Field host cache · fictional 60,000 ms lifetime');
      for (const row of residual.hostArp) {
        paragraph(`${row.ip} → ${row.mac} · ${row.interface} · learned ${row.learnedMs} ms · expires ${row.expiresMs} ms`);
      }
    }
    const bytes = doc.createElement('details');
    const summary = doc.createElement('summary');
    summary.textContent = 'Inspect Ethernet frames';
    bytes.append(summary);
    for (const [i, frame] of frames.entries()) {
      const line = doc.createElement('p');
      line.textContent = (i ? 'Reply' : 'Request') + ' · ' + Array.from(frame.bytes, n => n.toString(16).padStart(2, '0')).join(' ');
      bytes.append(line);
    }
    report.append(bytes);
    if (mode !== 'off') button('Retry this test', () => predict(mode));
    if (mode === 'proxy') button('Correct the mask to /24', () => predict('repair'));
    if (mode !== 'proxy') button('Start with /16 and Proxy ARP on', () => predict('proxy'));
    lead.tabIndex = -1;
    lead.focus();
  }
  predict('proxy');
  ctx.open('Optional · Proxy ARP lab', panel.element, opener, () => panel.dispose());
}
