// Copyright 2026 John Capobianco and Network Quest contributors.
// Code: Apache-2.0. Original writing and artwork: CC BY 4.0.
import { ospfProfiles, runOspfSpf } from '../../domain/network/ospf';
import { ospf6Profiles, runOspf6Trial, spf6Start } from '../../domain/network/ipv6-routing-ospf';
import { bgpCouncil, runBgpTrial, treatyStart } from '../../domain/network/bgp';
import { expressVpnv4 } from '../../domain/network/mpls-vpn';
import { traceExpressLabels } from '../../domain/network/mpls-labels';
import { bookLink, node } from '../reference';
import './overlays.css';

type Point = readonly [number, number];
type Edge = { from: string; to: string; text: string; state?: 'path' | 'down' };
interface Sheet {
  room: string; title: string; note: string; points: Record<string, Point>; edges: Edge[];
  headings: string[]; rows: string[][];
}

const points = { A:[36,110], C:[165,170], B:[165,44], E:[325,170], D:[325,44] } as const;
const web = ospfProfiles.web;
function tree(failed: boolean) {
  const { routers, root, links } = web.topology;
  const active = Object.fromEntries(Object.entries(links).filter(([id]) => !failed || id !== web.tables.failure));
  const result = runOspfSpf({ routers, root, links: active });
  if (result.outcome !== 'observed') throw Error(result.reason);
  return result;
}

// B is a practice destination. Leave the player's prediction for D to the station.
function backbone(family: 'links' | 'IPv4' | 'IPv6', failed: boolean): Sheet {
  const ipv6 = family === 'IPv6';
  const physical = family === 'links';
  const { links } = ipv6 ? ospf6Profiles.spf.topology : web.topology;
  const failure = ipv6 ? ospf6Profiles.spf.topology.failure : web.tables.failure;
  const spf = tree(failed);
  let paths = spf.paths['B']!, cost = spf.costs['B']!;
  let destination = 'B', next = spf.firstHops['B']!.join(', ');
  if (ipv6) {
    const trial = runOspf6Trial('spf', spf6Start('Link-State'), { type:'compare', predictD:tree(true).paths['D']! });
    const event = trial.events.filter(e => e.type === 'spf.routes')[Number(failed)];
    if (!event || trial.outcome !== 'accepted') throw Error('The crystal backbone needs a synchronized reading.');
    const row = event.rows['B']!;
    paths = [...row.paths];
    cost = row.cost;
    destination = row.prefix;
    next = row.hops.map(h => h.via + ' on ' + h.interface).join(', ');
  }
  const edges = Object.entries(links).map(([edge, weight]): Edge => {
    const from = edge[0]!, to = edge[1]!;
    const down = failed && edge === failure;
    const used = !physical && paths.some(p => p.includes(edge) || p.includes(to + from));
    return { from, to, text: down ? '×' : String(weight), ...(down ? {state:'down'} : used ? {state:'path'} : {}) };
  });
  const phase = failed ? 'after C–B fails' : 'all links up';
  const room = ipv6 ? 'W22' : 'W09';
  if (physical) return { room, title:'Physical links · W09', points, edges,
    note:'After A and C agree on Area 0, the seven point-to-point links have the same cost in either direction. The A–C pair uses 10.9.10.0/30. Each number is a configured cost.',
    headings:['Link', 'Cost'], rows:edges.map(e => [e.from + '–' + e.to, e.text]) };
  return { room, title:family + ' · ' + room + ' · ' + phase, points, edges,
    note:(ipv6 ? 'OSPFv3 · crystal VRF. A link-local next hop needs its outgoing interface.' : 'OSPFv2 · Area 0 · default VRF. Start at A after the routers synchronize.') +
      ' Follow the thick line to B. Numbers are link costs.' + (failed ? ' The dashed link marked × is out of service.' : ''),
    headings:['Destination', 'Path from A', 'Cost', 'Next hop'],
    rows:paths.map(p => [destination, [...p].join(' → '), String(cost), next]) };
}

function border(): Sheet {
  const start = treatyStart();
  const reading = runBgpTrial('council', start, {type:'inspect', card:bgpCouncil.readOnlyCard});
  const best = reading.events.find(e => e.type === 'best.shown');
  if (!best) throw Error('Missing Parliament reading.');
  const points: Record<string, Point> = { A:[30,102] };
  const edges: Edge[] = [];
  const rows = start.paths.map((route, i) => {
    const path = route.asPath.map(String);
    let from = 'A';
    for (const [j, to] of path.entries()) {
      points[to] = j === path.length - 1 ? [341,102] : [112 + j * 112, i ? 166 : 39];
      edges.push({from, to, text:j === 0 ? route.id : ''});
      from = to;
    }
    return [route.id, route.neighbor ?? 'Local', path.join(' → '), String(route.localPref)];
  });
  return { room:'W14', title:'IPv4 · W14 · Autonomous systems', points, edges,
    note:'At A, read the two treaty offers for ' + String(best['prefix']) + ' from the nearest AS to the origin. The lines show advertised AS sequences. Neither offer proves packet delivery.',
    headings:['Offer', 'Neighbor', 'AS path', 'Local preference'], rows };
}

function express(vrf: keyof typeof expressVpnv4): Sheet {
  const route = expressVpnv4[vrf];
  const trace = traceExpressLabels(route.label);
  if (trace.outcome !== 'observed') throw Error('Missing Express reading.');
  const points: Record<string, Point> = {};
  const edges: Edge[] = [];
  const rows = trace.events.map((event, i) => {
    points[event.at] = [i === 0 || i === 3 ? 64 : 296, i < 2 ? 42 : 164];
    const stack = event.stack.map(shim => shim[0]).join(' / ');
    const following = trace.events[i + 1]?.at;
    if (following) edges.push({from:event.at, to:following, text:stack, state:'path'});
    return [event.at, stack || 'Empty', following ?? trace.egress.port];
  });
  return { room:'W18', title:'IPv4 · W18 · ' + vrf + ' VRF', points, edges,
    note:'Follow ' + trace.ingress.destination + ' from W to E. Both villages use ' + route.prefix +
      '. Switch VRFs and compare the service label and exit port. Read each stack from the top down.',
    headings:['Router', 'Outgoing stack', 'Next stop'], rows };
}

export function networkSheets(): Sheet[] {
  return [backbone('links', false), backbone('IPv4', false), backbone('IPv4', true),
    border(), express('RED'), express('BLUE'), backbone('IPv6', false), backbone('IPv6', true)];
}

function diagram(sheet: Sheet) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 380 210');
  svg.setAttribute('aria-hidden','true');
  function draw(name: 'line'|'text'|'rect', attributes: Record<string,number|string>, text = '') {
    const mark = document.createElementNS(svg.namespaceURI,name);
    for (const [key,value] of Object.entries(attributes)) mark.setAttribute(key,String(value));
    mark.textContent = text;
    svg.append(mark);
  }
  function label(text: string, x: number, y: number, fill: string, ink: string) {
    const width = Math.max(32, text.length * 10 + 9);
    draw('rect',{ x:x-width/2, y:y-14, width, height:28, rx:9, fill });
    draw('text',{ x, y:y+6, fill:ink, 'text-anchor':'middle' }, text);
  }
  for (const {from,to,text,state} of sheet.edges) {
    const [x1,y1] = sheet.points[from]!, [x2,y2] = sheet.points[to]!;
    draw('line',{ x1,y1,x2,y2, stroke:state === 'down' ? '#803a15' : '#215851',
      'stroke-width':state === 'path' ? 7 : 2, 'stroke-dasharray':state === 'down' ? '5 4' : 'none' });
    if (text) label(text,(x1+x2)/2,(y1+y2)/2,'#fff3cf','#522907');
  }
  for (const [id,[x,y]] of Object.entries(sheet.points)) label(id,x,y,'#183c37','#fff5d9');
  return svg;
}

export function routeOverlays() {
  const sheets = networkSheets();
  const menu = node('select', ...sheets.map(sheet => node('option',sheet.title)));
  menu.className = 'atlas-select';
  const box = node('div');
  function reading(sheet: Sheet, print = false) {
    const head = node('tr');
    for (const name of sheet.headings) {
      const th = node('th',name);
      th.scope = 'col';
      head.append(th);
    }
    const body = node('tbody');
    for (const [label,...cells] of sheet.rows) {
      const row = node('th',label!);
      row.scope = 'row';
      body.append(node('tr',row,...cells.map(cell => node('td',cell))));
    }
    const panel = node('div', node('table',node('caption',sheet.title), node('thead',head), body));
    panel.prepend(diagram(sheet));
    const stop = print ? sheet.room : bookLink('#atlas/' + sheet.room, sheet.room);
    return [node('p',stop,' · ',sheet.note), panel];
  }
  function update() {
    box.replaceChildren(...reading(sheets[menu.selectedIndex]!));
  }
  menu.addEventListener('change',update);
  update();
  const section = node('details',node('summary','Network overlays · inspect station readings'),
    node('p','A walking road can stay open when a link fails. These drawings use independent exercise snapshots. Changing the view leaves your campaign untouched.'),
    node('label','Network view ',menu),box);
  section.className = 'trail-overlays';
  // Closed details and a select cannot carry the comparisons onto paper.
  // Use the very same sheets and renderer without changing the screen choice.
  const paper = node('section', node('h3', 'Network overlays'),
    node('p', 'Compare station readings. A walking road can stay open when a link fails.'),
    ...sheets.map(sheet => node('div', ...reading(sheet, true))));
  paper.className = 'trail-paper-overlays';
  return node('div', section, paper);
}
