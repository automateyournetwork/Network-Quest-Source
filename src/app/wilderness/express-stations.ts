// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { evanStart, perryStart, runMplsTrial, shimStart, sidStart, tenantStart, vexStart,
  type LabelEvent, type MplsResult, type OverlayEvent } from '../../domain/network/mpls.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { lastTag } from './express-practice.ts';
import { desk, question, replay, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { practiceButton } from './practice.ts';

type Bench = { title:string; clue:string; fields:Prediction['fields']; run:(a:Readonly<Record<string,string>>)=>MplsResult };
const mac = evanStart().mac;
const benches = {
  claw:{
    title:'Last tag before home',
    clue:'Ridge sees 240 / 0 / 0 / 62 above 401 / 0 / 1 / 63. Every four-byte shim holds label (20 bits), traffic class (3), bottom flag S (1) and TTL (8). E advertised implicit null 3. In this uniform model, the decremented top TTL passes to the exposed label.',
    fields:[question('stack','What does Ridge send?',['empty','No label'],['pop','401 / 0 / 1 / 61'],['null','3 / 0 / 1 / 61'])],
    run:a=>runMplsTrial('shim',shimStart(),{ type:'predict',stack:a['stack']==='empty'?[]:[[a['stack']==='pop'?401:3,0,1,61]] }),
  },
  sid:{
    title:'Sid’s block ladder',
    clue:'Pine starts at 18000. Receiving node Ridge advertises the Cisco default segment routing global block 16000–23999. Add Ridge’s node SID index 1 to the receiving base. LDP distributes labels. RSVP-TE supports reservations. SR-MPLS uses segment labels.',
    fields:[question('roles','Distribution, reservation, segment routing',['path','LDP, RSVP-TE, SR-MPLS'],['swap','RSVP-TE, LDP, SR-MPLS']),
      question('label','Pine’s outgoing label for Ridge','18001','16001','16000')],
    run:a=>runMplsTrial('sid',sidStart(),{ type:'predict',methods:a['roles']==='path'?['LDP','RSVP-TE','SR-MPLS']:['RSVP-TE','LDP','SR-MPLS'],label:a['label']! }),
  },
  vex:{
    title:'Vex’s baggage cradle',
    clue:'IPv4 with Don’t Fragment set. Wrap 1500 IP bytes in untagged Ethernet (14), VXLAN (8), UDP (8) and outer IPv4 (20). The side hatch reveals the I flag, set for a valid 24-bit VXLAN network identifier (VNI). The destination port stamp reads 4789.',
    fields:[question('mtu','Choose an underlay IP MTU in bytes','1549','1550'),
      question('delivered','Will E receive the frame?',['yes','Yes'],['no','No']),
      question('port','UDP destination','4789','500'),question('bits','VNI width in bits','12','24')],
    run:a=>runMplsTrial('vex',vexStart(Number(a['mtu'])),{ type:'predict',delivered:a['delivered']==='yes',
      udpDestination:Number(a['port']),vniBits:Number(a['bits']) }),
  },
  evan:{
    title:'Evan’s arrivals trumpet',
    clue:'Two imported EVPN type 2 cards from E in MAC-VRF RED-50. Both list '+mac+' with label 1 carrying VNI 10050. One has a 32-bit binding for 10.50.0.20. The other has zero IP bits. Neither card imports an IP route here.',
    fields:[question('route','Choose a card',['ip','32 IP bits'],['mac','Zero IP bits']),
      question('ip','IP binding on that card',['none','None'],'10.50.0.20'),question('vni','Learn this MAC on VNI','10051','10050')],
    run:a=>runMplsTrial('evan',a['route']==='mac'?evanStart(null):evanStart(),{ type:'read-route',mac,
      ip:a['ip']==='none'?null:a['ip']!,vni:Number(a['vni']) }),
  },
  perry:{
    title:'Perry’s false-bottom jumper',
    clue:'Two Ethernet pseudowires cross very different cores. Then compare two local frames. One goes to a known MAC on the east port. The other goes to the routed interface BVI50 for 10.60.0.20. All four customer TTLs start at 64.',
    fields:[question('wire','L2TPv3/IP and AToM/MPLS carry',['IP','Routed customer packets'],['L2','Layer 2 frames']),
      question('local','Local forwarding in order',['bridge','Bridge, then BVI50'],['bvi','BVI50, then bridge'])],
    run:a=>{
      const role = a['wire']==='L2'?'L2':'IP';
      return runMplsTrial('perry',perryStart(),{ type:'classify',roles:a['local']==='bridge'?
        [role,role,'bridge','BVI50']:[role,role,'BVI50','bridge'] });
    },
  },
  bridget:{
    title:'Bridget’s bascule',
    clue:'Local exercise only. Integrated routing and bridging (IRB) connects a bridge domain to a routed interface. On the bridge sample VLAN 50 uses W 10050 and E 10051. On the routed sample both use 10050, but W lacks the RED association advertised by E on 50050. Compare the TTLs.',
    fields:[question('service','Which sample?',['bridge','Bridge only'],['route','Bridge and route']),
      question('edit','Which repair?',['east','E VLAN 50 → 10050'],['west','W VLAN 50 → 10051'],['vrf','W RED → 50050'])],
    run:a=>runMplsTrial('tenant',tenantStart(a['service']==='bridge'?'bridge':'bridge-and-route'),{
      type:'repair',steps:['measure','edit','retest'],edit:a['edit']==='vrf'?{ node:'W',vni:50050,layer:3,vrf:'RED' }
        :a['edit']==='east'?{ node:'E',vni:10050,layer:2,vlan:50 }:{ node:'W',vni:10051,layer:2,vlan:50 },
    }),
  },
} satisfies Record<string,Bench>;

function reading(e:OverlayEvent|LabelEvent):string {
  switch (e.type) {
    case 'entry.decoded': return 'Ridge · '+e['shimOctets']+' bytes per shim. Top first · '+(e['stack'] as number[][]).map(x=>x.join(' / ')).join(' → ')+'.';
    case 'null.signaled': return 'E signals implicit null '+e['advertised']+'. Explicit null uses 0 for IPv4 and 2 for IPv6.';
    case 'transport.popped': return 'Ridge exposes the service label · '+e['stack']+' · transmitted shim '+e['bytesHex']+'.';
    case 'ldp.mapped': return 'LDP distributes the label mapping to a forwarding equivalence class.';
    case 'rsvp.reserved': return 'RSVP-TE reserves the engineered path.';
    case 'sid.mapped': return 'SR-MPLS · '+e['node']+' · '+e['base']+' + '+e['index']+' = '+e['label']+'.';
    case 'vxlan.fields': return 'W · UDP destination '+e['udpDestination']+' · '+e['vniBits']+'-bit VNI '+e['vni']+' · VXLAN '+e['headerHex']+'.';
    case 'vxlan.measured': return 'Wire +'+e['overhead']+' bytes · IP MTU '+e['minimumIpMtu']+' bytes · outer frame '+e['outerFrameNoFcs']+' bytes before FCS.';
    case 'vxlan.carried': return 'E received the frame with all '+e['innerIp']+' inner IP bytes.';
    case 'vxlan.refused': return 'W needs '+e['required']+' IP bytes. Only '+e['available']+' available. No fragments.';
    case 'mac.learned': return 'W learns '+e['mac']+' via E on VNI '+e['vni']+'.';
    case 'binding.shown': return 'Type 2 includes a binding for '+e['ip']+'.';
    case 'binding.absent': return 'MAC only · zero IP bits.';
    case 'frame.carried': return e['via']+' carries a Layer 2 frame. Customer TTL '+e['customerTtl']+'.';
    case 'frame.bridged': return 'Bridge group '+e['group']+' uses the '+e['port']+' port. TTL '+e['ttl']+'.';
    case 'packet.routed': return e['interface']+' routes to '+e['destination']+'. TTL '+e['ttl']+'.';
    case 'underlay.ping': return 'Underlay ping W → E → W succeeds.';
    case 'bridge.dropped': return 'E sees VNI '+e['received']+', expects '+e['mapped']+' and drops the frame.';
    case 'bridge.delivered': return 'E bridges VLAN '+e['vlan']+' on VNI '+e['vni']+'. TTL '+e['ttl']+'.';
    case 'route.unusable': return 'W lacks RED for VNI '+e['remoteLabel2']+'.';
    case 'mapping.changed': case 'mapping.unchanged': return e['node']+' · Layer '+e['layer']+' mapping '+(e.type==='mapping.changed'?'changed to ':'remains ')+e['vni']+'.';
    case 'readings.stale': return 'Earlier readings stale. Test again.';
    case 'route.encapsulated': return 'W routes in RED on VNI '+e['l3Vni']+'. TTL '+e['ttl']+'.';
    case 'route.delivered': return 'E routes to '+e['destination']+'. TTL '+e['ttl']+'.';
    default: return 'The exercise could not be verified.';
  }
}

export function station(ctx:GateContext,opener:HTMLElement,place:keyof typeof benches,look:boolean) {
  const { doc } = ctx, bench = benches[place];
  const heading = 'W18 · Optional · IPv4 and MPLS · base · 0 ms · No credit';
  const show = () => {
    const parts: HTMLElement[] = [paragraph(doc,bench.clue)];
    if (place === 'claw' && !look) parts.unshift(practiceButton(ctx,opener,'W18',lastTag));
    const prompt:Prediction = { prompt:'Predict before testing.',fields:bench.fields,sendLabel:'Test the prediction',onSend:a=>{
      const result = bench.run(a);
      const lines = result.events.map(reading);
      const response = result.outcome==='accepted'?'Prediction matched.':result.outcome==='rejected'?
        'Check your prediction against these observations.':'Exercise unavailable. No attempt counted.';
      desk(ctx,opener,bench.title,heading,[paragraph(doc,response),hallButton(doc,'Practise again',show),
        table(doc,'Observed steps',['Order','Result'],lines.map((line,i)=>[String(i+1),line])),replay(doc,lines,'Read the full trace')]);
    } };
    desk(ctx,opener,bench.title,heading,parts,look?undefined:prompt);
  };
  show();
}
