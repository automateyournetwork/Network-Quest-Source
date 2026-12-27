// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing and graphic: CC-BY-4.0.
import { ospfProfiles, type OspfEvent, type OspfResult } from '../../domain/network/ospf.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';

const { links, routers, endpoints } = ospfProfiles.web.topology;
const edges = Object.entries(links);
const location: Record<string, [number,number]> = { A:[32,112], B:[198,32], C:[166,184], D:[390,56], E:[334,194] };
export const routeText = (path: string) => [...path].join(' → ');
type Installation = Extract<OspfEvent, { type: 'spf.installed' }>;
export function fold(doc: Document, label: string, ...children: HTMLElement[]) {
  const panel = doc.createElement('details'), summary = doc.createElement('summary');
  summary.textContent = label;
  panel.append(summary,...children);
  return panel;
}

export function adjacencyList(doc: Document, sample: OspfResult) {
  return table(doc, 'Point-to-point links · configured cost both ways', ['Router', 'Neighbours and costs', 'Unavailable'],
    routers.map(router => {
      const live: string[] = [], down: string[] = [];
      for (const [edge, cost] of edges) if (edge.includes(router)) {
        (sample.residual.activeLinks!.includes(edge) ? live : down).push(edge.replace(router,'') + ' · ' + cost);
      }
      return [router, live.join(', '), down.join(', ') || 'None'];
    }));
}

export function greeting(doc: Document, card: OspfResult) {
  const reading = card.events[0];
  if (reading?.type !== 'card.read') return paragraph(doc,'The original card is unavailable.');
  const row = reading.rows[0]!;
  const { A, C } = endpoints;
  return table(doc, reading.command + ' · ' + reading.observer + ' · IPv4 · VRF ' + reading.vrf + ' · 0 s',
    ['Interface', 'Address and area', 'Hello / dead · other checks'], [
      ['A · ' + row['interface'] + '\n' + row['neighborCount'] + ' neighbours', row['ip'] + '\nArea ' + row['area'],
        row['helloS'] + ' / ' + row['deadS'] + ' s · MTU ' + A.mtuB + ' bytes\nID ' + A.rid],
      ['C · ' + C.interface + '\nPeer settings', C.ip + '\nArea ' + C.area, C.helloS + ' / ' + C.deadS +
        ' s · MTU ' + C.mtuB + ' bytes\nID ' + C.rid],
    ]);
}

export function eventText(e: OspfEvent): string {
  switch (e.type) {
    case 'hello.rejected': return e.receiver + ' rejected the Hello. Local area ' + e.local + ', received ' + e.received + '.';
    case 'setting.changed': return e.field + ' set to ' + e.value;
    case 'neighbor.checkpoint': return e.state;
    case 'peer.checkpoint': return e.peer + ' · ' + e.state;
    case 'lsdb.synchronized': return 'Link-state database ' + e.revision + ' synchronized across ' + e.routers.join(', ');
    case 'spf.settle': return 'Settle ' + e.router + ' at ' + e.cost + '. ' + (Object.entries(e.changed)
      .map(([r,[n,...via]]) => r + ' ' + n + ' via ' + via.join(' and ')).join(', ') || 'No other labels change.');
    case 'spf.installed': return 'Revision ' + e.revision + ' installed · D costs ' + e.costs['D'] +
      ' by ' + e.paths['D']!.map(routeText).join(' and ');
    case 'link.down': return 'Lost both directions · ' + e.directions.map(routeText).join(' and ');
    case 'observation.stale': return 'Revision ' + e.revision + ' is stale.';
    case 'prediction.checked': return e.match ? 'Prediction confirmed.' : 'Check your prediction.';
    case 'spf.blocked': return 'This exercise needs A and C to reach Full before SPF.';
    case 'packet.rejected': return e.receiver + ' rejected ' + (e.packet === 'DD'
      ? 'a Database Description. Advertised MTU ' + e.advertisedB + ' exceeds ' + e.acceptedB + ' bytes.'
      : 'the Hello · ' + e.reason.replaceAll('-', ' '));
    case 'adjacency.skipped': return 'Neither is designated or backup. This pair stays at 2-Way.';
    case 'hello.one-way': return e.missing + ' was missing from the Hello.';
    default: return e.type;
  }
}

export function log(doc: Document, trial: OspfResult) {
  return table(doc, 'Virtual time · read in order within a second', ['Event', 'Time', 'Observation'],
    trial.events.map((e,i) => [String(i+1), e.atS + ' s',eventText(e)]));
}

export function routes(doc: Document, installed: Installation) {
  return table(doc, eventText(installed), ['Router', 'Cost · first hops', 'Paths from A'],
    Object.entries(installed.paths).map(([r,paths]) => [r, installed.costs[r] + ' · ' +
      (installed.firstHops[r]!.join(', ') || 'Root'), paths.map(routeText).join('\n')]));
}

// No graph answer is stored in the scene. An accepted edge is thick, the
// broken strand dashed and crossed out. Each mark has an adjacent text view.
function weave(doc: Document, trial: OspfResult, path?: string, step = 0) {
  const picture = doc.createElementNS('http://www.w3.org/2000/svg','svg');
  picture.setAttribute('viewBox','0 0 426 226');
  picture.setAttribute('aria-hidden','true');
  function add(tag: string, attrs: Record<string, string | number>, label = '') {
    const item = doc.createElementNS(picture.namespaceURI,tag);
    for (const [key,value] of Object.entries(attrs)) item.setAttribute(key,String(value));
    item.textContent = label;
    picture.append(item);
  }
  const marked = new Map<string,readonly string[]>();
  for (const e of trial.events) {
    if (e.type === 'link.down' || e.type === 'lsdb.synchronized') marked.clear();
    if (e.type === 'spf.settle') for (const [r,[,...via]] of Object.entries(e.changed)) marked.set(r,via);
  }
  for (const [edge, cost] of edges) {
    const a = edge[0]!, b = edge[1]!, [x1,y1] = location[a]!, [x2,y2] = location[b]!;
    const down = !trial.residual.activeLinks!.includes(edge);
    const used = path ? path.includes(edge) || path.includes(b+a) : marked.get(a)?.includes(b) || marked.get(b)?.includes(a);
    const x = (x1+x2)/2, y = (y1+y2)/2;
    add('line',{ x1,y1,x2,y2,'data-link':edge,'data-state':down ? 'down' : used ? 'thread' : 'live' });
    add('text',{x,y},down ? cost + '×' : String(cost));
  }
  for (const router of routers) {
    const [x,y] = location[router]!;
    if (path?.[step] === router) add('circle',{cx:x,cy:y,r:29,class:'nq-silk-hop'});
    add('circle',{cx:x,cy:y,r:21});
    add('text',{x,y},router);
  }
  return picture;
}

export function webDiagram(doc: Document, trial: OspfResult, ride = false) {
  const panel = doc.createElement('div'), figure = doc.createElement('div');
  panel.className = 'nq-web-map';
  figure.append(weave(doc,trial));
  panel.append(figure);
  const installed = trial.events.filter(e => e.type === 'spf.installed').at(-1);
  if (!ride || !installed) return panel;
  const status = paragraph(doc,'Follow one example packet per route. Each uses one path. No traffic split is assumed.');
  status.setAttribute('role','status');
  let selected = '', step = 0;
  function draw() {
    figure.replaceChildren(weave(doc,trial,selected,step));
    const hop = selected[step]!;
    status.textContent = 'At ' + hop + ' · ' + routeText(selected.slice(0,step+1)) + ' · Cost so far ' + installed!.costs[hop];
    next.disabled = step === selected.length - 1;
  }
  const next = hallButton(doc,'Next hop',() => {
    step++;
    draw();
    if (next.disabled) launchers.find(b => b.getAttribute('aria-pressed') === 'true')?.focus();
  });
  next.disabled = true;
  const launchers = installed.paths['D']!.map(path => hallButton(doc,'Fly ' + routeText(path),() => {
    selected = path;
    step = 0;
    launchers.forEach((b,i) => b.setAttribute('aria-pressed',String(installed.paths['D']![i] === path)));
    draw();
  }));
  panel.append(status,...launchers,next);
  return panel;
}
