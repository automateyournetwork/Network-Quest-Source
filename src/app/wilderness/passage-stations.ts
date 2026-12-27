// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { locatorStart, messengerProbeStart, overheadStart, rolesStart, runTunnelTrial, shortcutStart,
  type TunnelEvent, type TunnelResult } from '../../domain/network/tunnel.ts';
import { desk, question, replay, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { mindTheRoof } from './passage-practice.ts';
import { practiceButton } from './practice.ts';

function shortcutLine(e:TunnelEvent) {
  switch (e.type) {
    case 'registration.request': return e['sender'] + ' → H · Register ' + e['tunnel'] + ' at ' + e['nbma'] + '.';
    case 'registration.stored': return 'H stores ' + e['tunnel'] + ' → ' + e['nbma'] + '.';
    case 'registration.reply': return 'H → ' + e['to'] + ' · Registration ' + e['status'] + '.';
    case 'registration.checked': return 'H has ' + e['hubRows'] + ' registrations. A has no direct binding yet.';
    case 'route.selected': return 'A · Route to ' + e['destination'] + ' via tunnel address ' + e['nextHop'] + '.';
    case 'resolution.request': return 'A → H · Where is ' + e['target'] + '?';
    case 'resolution.reply': return 'H → A · ' + e['target'] + ' is at ' + e['nbma'] + '.';
    case 'shortcut.cached': return 'A caches ' + e['target'] + ' → ' + e['nbma'] + '.';
    default: return 'Data · ' + (e['path'] as string[]).join(' → ') + '. Outer pair ' + (e['outer'] as string[]).join(' → ') + '.';
  }
}

export function station(ctx:GateContext, opener:HTMLElement, place:'piston'|'ipsum'|'wheel'|'lizzie',
  ticket:(opener:HTMLElement)=>void) {
  const { doc } = ctx;
  const p = (s:string) => paragraph(doc,s);
  const retry = () => station(ctx,opener,place,ticket);
  const again = () => hallButton(doc,'Practise again',retry);
  const heading = 'W17 · Optional · IPv4 · Layer 3 · 0 ms · No campaign proof';
  function read(result:TunnelResult) {
    if (result.outcome === 'accepted' || result.outcome === 'rejected') return true;
    ctx.error(retry);
    return false;
  }
  if (place === 'piston') {
    const title = 'Mind the roof';
    desk(ctx,opener,title,heading,[
      hallButton(doc,'Investigate X6',()=>ticket(opener)),
      practiceButton(ctx,opener,'W17',mindTheRoof),
      p('The piston compares two DF letters against the same GRE gauge. The path allows 1500 IP bytes. The outer header takes 20, the GRE lining 4. ICMP is allowed.'),
    ],{ prompt:'A 128-byte packet fits. Predict the result for the second packet.',
      fields:[question('large','Larger inner IPv4 packet in bytes','1476','1477'),
        question('result','What reaches the sender?', ['delivered','Test succeeds'],['3/4 mtu 1476','ICMP 3/4 · MTU 1476'],['silent','No result'])],
      sendLabel:'Lower the piston',onSend(a) {
        const start = messengerProbeStart('permit',Number(a['large']));
        const test = runTunnelTrial('messenger',start,{ type:'predict',large:a['result'] as 'delivered'|'3/4 mtu 1476'|'silent' });
        if (!read(test)) return;
        const seen = test.events.at(-1)!;
        desk(ctx,opener,title,test.outcome === 'accepted' ? 'Prediction matched' : 'Check the gauge',[
          table(doc,heading,['Inner bytes','Requested outer bytes','Observed result'],start.probes.map((n,i) =>
            [String(n),String(n+24),String(seen[i ? 'large':'small'])])),
          p(test.residual.learnedIpMtu ? 'The larger packet never left west. ICMP reports Fragmentation Needed. The sender learned the GRE ceiling.'
            : 'Both passed. A delivery alone gives no ICMP measurement of the upper limit.'),
          p('This practice uses a clear return path. The Messenger ticket has its own investigation.'),again()]);
      } });
  } else if (place === 'ipsum') {
    const title = 'Ipsum’s armour fitting';
    const sample = runTunnelTrial('roles',rolesStart(),{ type:'compare',gre:'plain',esp:'confidentiality-and-integrity-selected',
      ah:'integrity-no-confidentiality',nat:'breaks-AH-address-coverage',ike:'control',initialUdp:500,afterNatUdp:4500 });
    if (!read(sample)) return;
    const [gre,esp,ah,nat,ike] = sample.events;
    desk(ctx,opener,title,heading,[
      p('The IPsec pangolin lays out four role cards. These are separate examples. His old tunnel exhibit measures field sizes only.'),
      table(doc,'Signal box · Synthetic roles',['Card','Identifier','Selected role'],[
        ['Plain GRE','IP protocol ' + gre!['protocol'],'Carriage. The song is readable.'],
        ['ESP','IP protocol ' + esp!['protocol'],'This example selects confidentiality and integrity.'],
        ['AH','IP protocol ' + ah!['protocol'],'Integrity without confidentiality. Covers addresses and excludes mutable TTL.'],
        ['IKEv2','UDP ' + ike!['initialUdp'] + ' → ' + ike!['afterNatUdp'],'Control. This example switches on NAT detection. It can also start on 4500.'],
      ]),
      p('Here NAT changes the source from ' + nat!['sourceBefore'] + ' to ' + nat!['sourceAfter'] + '. The changed address no longer matches AH coverage.'),
      p('Padding concertina · The fixed widths are outer IPv4 20, SPI 4, sequence 4, IV 16, Pad Length 1, Next Header 1 and integrity value 12. Add 0–15 bytes to align the inner packet plus two trailer bytes to 16.'),
    ],{ prompt:'Test a proposed inner MTU with its fixed-header TCP MSS. Each pair leaves 40 bytes for inner IPv4 and TCP.',
      fields:[question('pair','MTU / MSS in bytes',['1427','1427 / 1387'],['1438','1438 / 1398'],['1439','1439 / 1399'])],
      sendLabel:'Measure the padding',onSend(a) {
        const proposedMtu = Number(a['pair']);
        const test = runTunnelTrial('overhead',overheadStart(),{ type:'account',proposedMtu,proposedMss:proposedMtu-40,overheadRange:[58,73] });
        if (!read(test)) return;
        const [,chart,limits,proposal] = test.events;
        const samples = chart!['rows'] as number[][];
        desk(ctx,opener,title,test.outcome === 'accepted' ? 'Fits this 1500-byte path' : 'Exceeds this 1500-byte path',[
          p('Inner ' + proposedMtu + ' · padding ' + proposal!['pad'] + ' · outer ' + proposal!['outerIp'] + ' IP bytes.'),
          p('Added bytes ' + (limits!['overhead'] as number[]).join('–') + '. Allowing maximum overhead gives a conservative MTU / MSS of '
            + (limits!['conservative'] as number[]).join(' / ') + '. With minimum padding the tight fit is ' + (limits!['tight'] as number[]).join(' / ') + '.'),
          p('Legacy ESP tunnel illustration · AES-CBC-128 and HMAC-SHA1-96 field widths only. Excludes GRE, extra padding, UDP, IP options and link headers.'),
          again(),table(doc,'IP bytes · minimum padding only',['Inner','Pad','Added','Outer'],samples.map(row => row.map(String))),
        ]);
      } });
  } else if (place === 'wheel') {
    const title = 'The registration wheel';
    desk(ctx,opener,title,heading,[
      p('Two DMVPN spokes register with hub H using NHRP. A wants to reach 10.32.0.8 via B’s tunnel address. A asks the hub for the underlying network address (NBMA).'),
      table(doc,'Reachable spokes · empty caches at start',['Spoke','Tunnel IPv4','NBMA'],[
        ['A','10.17.0.2','198.51.100.2'],['B','10.17.0.3','198.51.100.3'],
      ]),
    ],{ prompt:'The hub can answer authoritatively. Both spokes have a route through the other’s tunnel address.',
      fields:[question('first','Register first','A','B'),question('mapping','Reply for B','198.51.100.2','198.51.100.3'),
        question('path','Data after successful resolution',['hub','A → H → B'],['direct','A → B'])],
      sendLabel:'Turn the wheel',onSend(a) {
        const test = runTunnelTrial('shortcut',shortcutStart(),{ type:'trace',registrationOrder:a['first'] === 'A' ? ['A','B']:['B','A'],
          expectedResolution:a['mapping']!,predictDataPath:a['path'] === 'hub' ? ['A','H','B']:['A','B'] });
        if (!read(test)) return;
        const lines = test.events.map(shortcutLine);
        desk(ctx,opener,title,test.outcome === 'accepted' ? 'Direct path matched' : 'Check the resolution and path',[
          p(lines.at(-1)!),p('Registration filled the hub. Only resolution filled A’s direct cache. This example omits redirects, aging and negotiation.'),
          replay(doc,lines,'Full NHRP trace'),again()]);
      } });
  } else {
    const title = 'Lizzie’s sign';
    desk(ctx,opener,title,heading,[p('A gecko clings to a sign for the LISP endpoint identifier (EID) 10.18.0.7. Her map already points 10.18.0.0/24 to the egress routing locator (RLOC) 203.0.113.2.')],
      { prompt:'The ingress locator is 203.0.113.1. Which address goes on the outside of the parcel?',
        fields:[question('locator','Outer destination','10.18.0.7','203.0.113.1','203.0.113.2')],sendLabel:'Turn the sign',onSend(a) {
          const test = runTunnelTrial('locator',locatorStart(),{ type:'map',outerDestination:a['locator']! });
          if (!read(test)) return;
          const labels = test.events.at(-1)!;
          desk(ctx,opener,title,test.outcome === 'accepted' ? 'Egress locator matched' : 'Check the outer label',[
            table(doc,'One pre-resolved LISP mapping',['Envelope','Source','Destination'],
              ['outer','inner'].map(key => [key === 'outer' ? 'Outer RLOC':'Inner EID',...labels[key] as string[]])),
            p('The egress locator guides the outside packet. The endpoint identifier stays inside.'),again()]);
        } });
  }
}
