// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { bridgeReply, bridgeRows, dns64Start, galleryStart, nativeStart, runNat64Trial, sizesStart } from '../../domain/network/nat64.ts';
import { present } from './crystal-reader.ts';
import { addressPracticeButton } from './address-practice.ts';
import { followBinding } from './universes-practice.ts';
import type { GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { socket, trace } from './universes-records.ts';

export const labels={
  bridge:'Friendship bridge',jar:'prefix jar',well:'answer well',wheel:'binding wheel',
  crest:'crystal crest',train:'Sid’s train',arch:'Max’s arch',caliper:'MSS caliper',
};
export type Place=keyof typeof labels;
type Station=Exclude<Place,'bridge'>;
const samples={
  unsolicited:['Start from IPv4','An IPv4-only host tries first. There is no dynamic mapping for this incoming destination. The Press cannot open a conversation with an arbitrary IPv6 host here.'],
  expired:['Wait for expiry','At exactly 300,000 ms the last session expires. The dynamic binding disappears before the packet arrives.'],
  alternate:['Change the port','The Press uses port 50231 instead. The address filter lets this through, but another port means another session. Delivery alone cannot prove the original exchange.'],
  match:['Trace a reply','At 1,000 ms the server address and port, outside socket and UDP all match. A reply can refresh this session. This replica has no initiating request to file.'],
} as const;

export function station(ctx:GateContext,opener:HTMLElement,place:Station,look:boolean,ticket:(opener:HTMLElement)=>void) {
  const {doc}=ctx;
  const p=(words:string)=>paragraph(doc,words);
  function show(title:string,...body:HTMLElement[]) {
    present(ctx,opener,labels[place],'Optional view · '+title,body);
  }
  const inspect={type:'inspect'} as const;
  if(place==='wheel') {
    const {sessions}=bridgeRows('both');
    function receive(key:keyof typeof samples) {
      const packet=bridgeReply(key==='alternate'?'other-port':'server');
      const result=runNat64Trial('bridge',bridgeRows(key==='unsolicited'?'empty':'both'),{
        type:'receive',packet,atMs:key==='expired'?300000:1000,expectClient:sessions[1]!.src6,
      });
      show(samples[key][0],p(samples[key][1]),hallButton(doc,'Other returns',()=>station(ctx,opener,place,false,ticket)),
        ...trace(doc,result.events));
    }
    show('Natalie’s return lock',...look?[]:[addressPracticeButton(ctx,opener,'W23',followBinding)],
      p('Try a single incoming datagram on a copy of the wheel. A binding matches an outside socket to an inside socket. Check the remote address and port to identify the session.'),
      table(doc,'Live sample before expiry · UDP',['Binding / session','Inside','Outside','Remote'],
        sessions.map(s=>[s.binding+' / '+s.id,socket(s.src6),socket(s.src4),socket(s.dst4)])),
      p('The unsolicited test starts with an empty wheel. These samples cannot file O23.'),
      ...look?[]:(Object.keys(samples) as (keyof typeof samples)[]).map(key=>hallButton(doc,samples[key][0],()=>receive(key))));
    return;
  }
  if(place==='caliper') {
    function sizes(clamp:boolean) {
      const trial=runNat64Trial('sizes',sizesStart(clamp?'mss':'feedback'),inspect);
      show(clamp?'TCP maximum segment size':'Path MTU discovery (PMTUD)',
        ...look?[]:[hallButton(doc,'Investigate X6',()=>ticket(opener))],
        p('Mister MSS holds a TCP sample across the translator. Only fixed headers here. The IPv6 path fits 1,496 bytes and the IPv4 path fits 1,476. The link MTU and UDP traffic stay unchanged.'),
        p(clamp?'He caps the SYN offer of 1,440 and SYN-ACK offer of 1,460 at 1,436. That leaves room for 20 TCP header bytes and 20 IPv4 or 40 IPv6 header bytes.':
          'Each sender tries 1,440 data bytes. Echo brings back a warning in each direction. The translator adjusts the reported limit by the 20-byte difference in IP headers. This sample permits both warnings.'),
        p('This size comparison grants no X6 ticket. The separate tunnel still needs testing in both directions.'),
        ...look?[]:[hallButton(doc,clamp?'Compare feedback':'Clamp both offers',()=>sizes(!clamp))],
        ...trace(doc,trial.events));
    }
    sizes(false);
    return;
  }
  if(place==='jar') {
    const sample=runNat64Trial('dns',dns64Start('notation'),inspect);
    show('Notation only',p('Keep this specimen sealed. Only the lab’s network-specific 2001:db8:23:64::/96 is configured for the Press.'),
      ...trace(doc,sample.events));
    return;
  }
  if(place==='well') {
    const sample=runNat64Trial('native',nativeStart('tower'),inspect);
    show('Already fluent',p('The bucket bears a different name, tower.example. Under these default DNS64 rules a usable, non-excluded AAAA record comes back unchanged. The tower has a working native IPv6 path.'),
      ...look?[]:trace(doc,sample.events));
    return;
  }
  const panels={
    crest:['npt','Experimental NPTv6','The Border Guardian Phoenix wears a crystal crest. In this experimental IPv6-to-IPv6 view, a one-to-one rewrite takes 2001:db8:23::/48 to 2001:db8:24::/48 without port state. Adjusting the fourth group keeps the checksum neutral. Both ends still speak IPv6.'],
    train:['segments','SRv6 · segment view','Sid the caterpillar carries one segment identifier (SID) per carriage, encoded as an IPv6 address. Follow the active addresses in order. The Segment Routing Header stores the last one at index zero. This example uses a 64-bit locator and 16-bit function.'],
    arch:['fragment','Max the mammoth','Max tries two parcels at a 1,280-byte opening. An IPv4 router can fragment the 1,500-byte packet with Don’t Fragment clear. The IPv6 router drops the 1,281-byte packet and returns Packet Too Big. Only the IPv6 source can make those fragments.'],
  } as const;
  const [profile,title,text]=panels[place];
  const sample=runNat64Trial('gallery',galleryStart(profile),inspect);
  show(title,p(text),...trace(doc,sample.events));
}
