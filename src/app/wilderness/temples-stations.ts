// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { inspectNetworkFrame } from '../../domain/network/frame.ts';
import { isisCourt, runIsisTrial, type IsisResult } from '../../domain/network/isis.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { practiceButton } from './practice.ts';
import { glyphsOf, spaced, tablet, tabletRubbing } from './temples-practice.ts';

export { tablet };

export function fold(doc: Document, label: string, ...children: HTMLElement[]) {
  const details = doc.createElement('details'), summary = doc.createElement('summary');
  summary.textContent = label;
  details.append(summary,...children);
  return details;
}

// Read the actual T041 field view. The City inspector's offsets, wire
// order and FCS stay visible without inventing a switching observation.
export function frameView(doc: Document, reading: IsisResult) {
  const raw = reading.residual['frameHex'];
  if (typeof raw !== 'string' || reading.outcome !== 'observed') return null;
  const frame = inspectNetworkFrame(Uint8Array.from(raw.match(/../g)!, b => Number.parseInt(b,16)));
  if (frame.outcome !== 'accepted' || frame.protocol !== 'isis') return null;
  const shown = reading.events[0]!, hello = reading.events.find(e => e.type === 'hello.decoded')!;
  const glyphs = glyphsOf(reading);
  if (!glyphs) return null;
  const section = doc.createElement('section');
  section.setAttribute('aria-label','Frame inspection console');
  section.append(table(doc, 'Iron City · Frame fields · ' + shown['observer'] + ' ' + shown['interface'] + ' · 0 s',
    ['Field','Offset · bytes','Value'], frame.fields.map(f => [f.label,f.offset + ' · ' + f.frameOctets,f.value])),
    paragraph(doc, 'Separate Tablet LAN · First Level 1 Hello. The two bytes after the MAC addresses count '
      + frame.lengthBytes + ' bytes. The FE FE 03 logical link control (LLC) header leads straight to '
      + hello['pduBytes'] + ' bytes of IS-IS, starting with 83. No IPv4 EtherType (08 00) or IP header appears.'),
    fold(doc,'Inspect field offsets, payload and wire bytes',
      table(doc, 'Wire inspection', ['Layer 2','Captured value'], [
        ['Frame length',frame.bytes.length + ' bytes including FCS · untagged'],
        ['Checked FCS',frame.fcs], ['Outer padding',frame.paddingBytes + ' byte beyond Length'],
        ['Received capture',spaced(raw)],
      ]),table(doc,'Hello contents · first ' + hello['fixedBytes'] + ' bytes include the source ID ' + hello['sourceId'],
        ['Type','Length · bytes','Value carried by the TLV'],glyphs.map(g =>
          [String(g.code),String(g.length),(g.areas ?? g.protocols ?? g.addresses)!.join(', ')])),
      paragraph(doc,'Offsets start at zero. The preamble, start delimiter and interframe gap are outside this view. DSAP FE and SSAP FE select the two service access points. Control is 03.')));
  return section;
}

const explanations: Record<string,string> = {
  'first-area-octet-is-size': 'The 03 counts the next three bytes of the area address. Leave it off the address.',
  'supported-protocol-is-a-capability': 'CC means the sender supports IPv4. The Hello still sits directly inside LLC.',
  'interface-address-tlv': 'The four bytes belong to the sending interface. They identify neither a neighbour nor a destination.',
};

function practice(ctx: GateContext, opener: HTMLElement, reading: IsisResult, result?: IsisResult) {
  const { doc } = ctx;
  const glyphs = glyphsOf(reading);
  if (!glyphs || result?.outcome === 'authoring-error') {
    ctx.say('The carving could not be read. No result was recorded. Reopen the press.');
    ctx.close();
    return;
  }
  const parts: HTMLElement[] = [practiceButton(ctx, opener, 'W12', tabletRubbing)];
  const success = result?.outcome === 'accepted';
  if (result) parts.push(paragraph(doc,success
    ? 'Tablet complete · The area, supported protocol and interface all fit inside this one link-layer greeting.'
    : 'Check the rubbing. ' + explanations[result.reason!]));
  parts.push(paragraph(doc,'Isidora dusts the last three carvings with charcoal. “Read the type, count the length in bytes and lift just the value. Keep the little count inside the first value separate.”'),
    table(doc,'Tablet LAN · Sphinx · 0 s · Type, length and value (TLV)',
      ['Type · decimal','Length · bytes','Value · hex'],glyphs.map(g => [String(g.code),String(g.length),spaced(g.hex)])),
    paragraph(doc,'Type 1 carries area addresses. Type 129 lists supported protocols. CC stands for IPv4. Type 132 gives the sender’s IPv4 interface address. The fixed Hello header takes 27 bytes before these carvings.'));
  if (result) {
    parts.push(table(doc,'Inside the Hello', ['Type','Decoded value'], glyphs.map(g =>
      [String(g.code), (g.areas ?? g.protocols ?? g.addresses)!.join(', ')])),
    hallButton(doc,'Try again',() => practice(ctx,opener,reading)));
  }
  const wire = frameView(doc,reading);
  if (wire) parts.push(fold(doc,'Uncover the enclosing link fields',wire));
  desk(ctx,opener,'Tablet rubbing','W12 · Optional practice · No time limit',parts,result ? undefined : {
    prompt: 'Choose one impression from each bed. All three came from a single IS-IS Hello.',
    fields: [
      question('area','Type 1 · Which area address?', ['size','03.4900.01'], ['area','49.0001']),
      question('protocol','Type 129 · What does CC tell you?', ['ipv4','The sender supports IPv4'], ['header','An IPv4 header encloses the Hello']),
      question('address','Type 132 · Whose address is 192.0.2.12?', ['peer','A neighbour’s'], ['local','The sending interface’s']),
    ], sendLabel: 'Lift the rubbing',
    onSend(a) {
      const result = runIsisTrial('tablet', { frameHex: reading.residual['frameHex'] }, { type: 'read-tlvs', answer: [
        { code: 1, field: 'area-address', value: a['area'] === 'area' ? '49.0001' : '03.4900.01' },
        { code: 129, field: a['protocol'] === 'ipv4' ? 'supported-protocol' : 'ip-header', value: 'IPv4' },
        { code: 132, field: a['address'] === 'local' ? 'interface-address' : 'neighbor-address', value: '192.0.2.12' },
      ] });
      practice(ctx,opener,reading,result);
    },
  });
}

function election(ctx: GateContext, opener: HTMLElement, through = 0) {
  const { doc } = ctx;
  const changes = [{ timeS: 10, join: 'Cinder' },{ timeS: 20, join: 'Dune' },{ timeS: 30, leave: 'Cinder' }];
  const result = runIsisTrial('lan',{ changes },{ type: 'inspect', through });
  const { members } = isisCourt.topology;
  const captions = [
    'At L1, Brine and Ash tie at 64. Brine wins by MAC. At L2, Ash wins on priority.',
    'Cinder takes L1 from Brine with priority 95 despite a smaller MAC.',
    'Dune joins only L2. At priority 90, Dune ties Ash and takes over by MAC.',
    'Cinder leaves. Brine wins the new L1 election.',
  ];
  const labels = ['Bring in Cinder','Bring in Dune','Let Cinder leave','Rewind the sundial'];
  const i = through / 10;
  desk(ctx,opener,'DIS sundial','W12 · Separate Court LAN · Ash · ' + through + ' s',[
    paragraph(doc,'A Designated Intermediate System (DIS) speaks for this LAN at each level. Highest priority wins, then highest LAN address (SNPA, here the MAC). A better candidate preempts. There is no backup DIS.'),
    paragraph(doc,captions[i]!),
    hallButton(doc,labels[i]!,() => election(ctx,opener,changes[i]?.timeS ?? 0)),
    table(doc,'Elections · The DIS originates its pseudonode’s link-state packet', ['Time · level','DIS','Pseudonode ID'],
      result.events.filter(e => e.type === 'dis.elected').map(e =>
        [e.timeS + ' s · ' + e['level'],String(e['dis']),(e['pseudonode'] as { id: string }).id])),
    paragraph(doc,'The reflected pillar represents the LAN itself. It adds no physical router. Unset priorities default to 64.'),
    table(doc,'Court roster · priority by level', ['Router','MAC','L1 / L2'], Object.entries(members).map(([name,m]) =>
      [name,m.mac,(m.L1 ?? 'off') + ' / ' + m.L2])),
  ]);
}

export function station(ctx: GateContext, opener: HTMLElement, place: 'tray' | 'press' | 'dial' | 'chisel') {
  const { doc } = ctx;
  if (place === 'press') return practice(ctx,opener,tablet());
  if (place === 'dial') return election(ctx,opener);
  if (place === 'tray') {
    const wire = frameView(doc,tablet());
    if (!wire) return ctx.say('The link display is unavailable. Try the tray again.');
    return desk(ctx,opener,'Iron City tray','W12 · Layer 2 · Separate capture',[wire]);
  }
  const proposals = [...['default',63,64].map(cost => ({ style: 'narrow', cost })),
    ...[64,0xfffffe,0xffffff].map(cost => ({ style: 'wide', cost }))];
  const result = runIsisTrial('cost',{ proposals },{ type: 'inspect' });
  desk(ctx,opener,'Deep carving chisel','W12 · Optional metric bench',[
    paragraph(doc,'The narrow interface cost here defaults to 10 and stops at 63. DIS priority uses a separate scale. Compare the same cost of 64 in each style.'),
    table(doc,'Link costs · independent proposals', ['Style','Proposed','Result'],result.events.map(e =>
      [String(e['style']),String(e['proposal']) + (e['metricHex'] ? ' · ' + e['metricHex'] : ''),
        e['cost'] === null ? 'Refused' : e['result'] === 'eligible' ? 'Eligible · ' + e['cost'] : 'Excluded from normal SPF'])),
    paragraph(doc,'RFC 5305 · The wide neighbour metric in TLV 22 occupies three bytes. All ones excludes that link from normal shortest path first (SPF) calculations. No setting changes here.'),
  ]);
}
