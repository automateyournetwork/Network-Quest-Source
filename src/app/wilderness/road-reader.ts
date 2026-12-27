// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { roadRoutes, type StaticEvent } from '../../domain/network/static.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { dispatchPanel } from './dispatch.ts';
import { desk, question, replay, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import type { RoadAction, RoadVisit } from './road-visit.ts';

type State = RoadVisit['state'];
const drafts = new WeakMap<State, Map<string, string>>();
const time = (at: number) => at.toLocaleString('en-US') + ' ms';
const corrections: Record<string, string> = {
  'adjacent-peer-does-not-test-far-span': 'The Bailiff leaves a gap in his report. Biff still hears the adjacent peer. Compare Gary’s primary-only timeout with the courier’s loss beyond that peer.',
  'shared-probe-created-false-recovery': 'The probe rode Spare. Its reply brought Track 1 up and sent the courier back to the broken span. Keep the probe on Primary while the /24 moves.',
  'backup-success-is-not-primary-recovery': 'The courier came back by Spare. The probe sent along Primary still timed out. Repair that road and watch its own test.',
  'primary-reply-pending': 'The planks are back, but the new probe is still out. Track 1 remains down. Check which road carried the 2,400 ms request.',
  'report-disagrees-with-paths': 'Trace the courier’s three outward paths. Even a Primary request gets its reply via Spare. Compare Grove’s /24 against the gap in the /16.',
};

export function roadCaption({ phase, reason }: State) {
  if (phase === 'failed') return 'Check your prediction. ' + (corrections[reason!] ?? 'Review the route changes before retrying.');
  return {
    pin: 'A sign carved in granite points across the river. “My directions are impeccable,” says Sir Static. “Someone must have eaten the road.”',
    cut: '60 ms · The courier’s echo went out via Primary and came back via Spare. Ready to break just the far span?',
    detector: 'The Root Bailiff unfolds a city map. “Our spare span held. Can you tell me what happened beyond Gary’s neighbour?”',
    attach: 'The sign hasn’t budged. An untracked route can stay installed when its next hop still answers. Attach Track 1 to the primary /24.',
    repair: '2,200 ms · Primary times out again. At 2,240 ms the courier gets a reply over Spare. Sir Static reaches for the all-clear flag.',
    wait: '3,019 ms · The bridge is mended. Gary sent the new test at 3,000 ms. No reply yet.',
    remove: '3,020 ms · The probe returns. Primary takes over. At 3,120 ms the courier gets a reply. A round shadow peeks out from under the summary stone.',
    restore: 'Without Null0, Gary uses the default. Upland sends the packet back by its /16. TTL falls 3 → 2 → 1 → 0. Gary returns ICMP Time Exceeded.',
    report: 'The Black Hole wipes a crumb off his lip. “You sent it to me. What exactly did you expect me to do?” Read both destinations before ruling.',
    proven: 'O06 verified. Sir Static kneels. “I owe you an apology, Keeper of the Gaps.” The Black Hole offers him half a biscuit.',
  }[phase];
}

const packets: Record<string, string> = {
  letter: 'Courier test', second: 'Second pair', probe: 'IP SLA probe', covered: 'Grove test', hole: 'Gap test · 10.20.1.1',
};
function describe(e: StaticEvent): string {
  const packet = packets[String(e['packet'])], row = String(e['row']);
  const path = Array.isArray(e['path']) ? e['path'].join(' → ') : '';
  switch (e.type) {
    case 'outbound': return packet + ' out · ' + path + ' via ' + e['via'] + ' on ' + e['interface'] + ' · TTL ' + e['ttl'];
    case 'reply': return packet + ' reply to ' + e['sequence'] + ' ms · ' + path + ' · TTL ' + e['ttl'];
    case 'sla.reply': return 'IP SLA 1 received an echo reply.';
    case 'sla.timeout': return 'IP SLA 1 timed out waiting for the echo sent at ' + e['sequence'] + ' ms.';
    case 'bridge.cut': return 'Far span down · local link ' + e['localLink'] + ' · single-hop BFD ' + e['singleHopBfd'];
    case 'bridge.repaired': return 'Far span repaired · Track 1 still ' + e['track1'];
    case 'drop': return packet + ' lost at the far bridge.';
    case 'track.changed': return 'Track 1 ' + e['state'];
    case 'retained': return 'Keep ' + row + (row === 'U' ? ' · next hop still up, no tracking' : ' · primary still down');
    case 'card': return 'Gary · show ip route · installed static rows ' + e['rows'];
    case 'compare': return e['sla'] ? 'Probe reply via Spare, bridge down.' : 'BFD up, far probe timed out.';
    case 'observation.chosen': return 'Bailiff’s exhibit · primary-only echo timeout at ' + e['evidenceAt'] + ' ms.';
    case 'attached': return 'Track 1 attached · tracked primary ineligible.';
    case 'install': return 'Install ' + row;
    case 'withdraw': return 'Withdraw ' + row;
    case 'forward': return packet + ' · ' + e['router'] + ' uses ' + row + ' via ' + e['via'] + ' · TTL ' + e['ttlIn'] + ' → ' + e['ttlOut'];
    case 'expire': return packet + ' expires at ' + e['router'] + ' · TTL 1 → 0. No onward send.';
    case 'icmp.error': return 'ICMP 11/0 · Time Exceeded · ' + path;
    case 'discard': return packet + ' · Null0 discard. No egress or neighbour lookup.';
    case 'submission.accepted': return 'Road report verified.';
    case 'submission.rejected': return corrections[String(e['reason'])] ?? 'Report incomplete.';
    default: return e.type;
  }
}
export const lines = (events: readonly StaticEvent[]) => events.map(e => time(e.at) + ' · ' + describe(e));

function fold(doc: Document, label: string, ...content: HTMLElement[]) {
  const group = doc.createElement('details'), heading = doc.createElement('summary');
  heading.textContent = label;
  group.append(heading, ...content);
  return group;
}

export function routeCard(doc: Document, events: readonly StaticEvent[]) {
  const card = events.filter(e => e.type === 'card').at(-1)!;
  const ids = card['rows'] as (keyof typeof roadRoutes)[];
  return table(doc, 'Gary · show ip route · static · IPv4 · VRF default · ' + time(card.at),
    ['Installed row', 'Prefix · AD / metric', 'Configured next hop and interface'], ids.map(id => {
      const r = roadRoutes[id];
      return [id + (r.track ? ' · Track 1' : ''), r.prefix + ' · ' + r.ad + ' / ' + r.metric,
        [r.via, r.interface].filter(Boolean).join(' · ')];
    }));
}

function map(doc: Document) {
  return fold(doc, 'Read the map and route key', table(doc, 'Gary’s neighbours · IPv4 · metric 0 for these static routes',
    ['Exit', 'Neighbour', 'Beyond the link'], [
      ['Gi0/1', 'Primary · 203.0.113.2', 'Far bridge to the harbor · AD 1'],
      ['Gi0/2', 'Spare · 203.0.113.18', 'Causeway to the harbor · AD 10'],
      ['Gi0/3', 'Grove · 203.0.113.6', 'Child network 10.20.0.0/24'],
      ['Gi0/4', 'Upland · 203.0.113.10', 'Default route. Upland routes 10.20.0.0/16 back to Gary.'],
    ]),
    paragraph(doc, 'Cisco profile · The lowest administrative distance (AD) wins among eligible candidates here for the same network. For a packet, the longest matching installed prefix wins.'),
    paragraph(doc, 'U and T are the untracked and tracked versions of the primary network route. B10 floats at AD 10. H is a host /32. C is the child /24. N discards the summary’s gaps. D is the default /0.'),
    paragraph(doc, 'H and C specify both the next hop and the interface. For a next hop alone, Gary resolves the interface from the connected link.'),
    paragraph(doc, 'Tracked plan · ip route 198.51.100.0 255.255.255.0 203.0.113.2 track 1'),
    paragraph(doc, 'Backup · ip route 198.51.100.0 255.255.255.0 203.0.113.18 10'));
}

function questions(phase: State['phase'], act: (a: RoadAction) => void): Prediction | undefined {
  switch (phase) {
    case 'pin': return {
      prompt: 'Keep the probe on Primary even when the harbor /24 changes. Both methods work here.',
      fields: [question('pin', 'How will Gary reach the responder?',
        ['host','Use an untracked /32 via Gi0/1 and 203.0.113.2 for all traffic to the responder'],
        ['policy','Direct Gary’s local echo via 203.0.113.2 with Null0 fallback. Add no host route.'])],
      sendLabel: 'Test the intact road', onSend: a => act({ phase, pin: a['pin'] === 'host' ? 'host' : 'policy' }),
    };
    case 'detector': return {
      prompt: 'The Spare Road · Choose an observation for the Root Bailiff.',
      fields: [question('detector', 'Which signal detected this distant failure?',
        ['single-hop-bfd','Biff’s single-hop BFD session'], ['primary-echo','The primary-only echo timeout'])],
      sendLabel: 'Send the observation', onSend: a => act({ phase,
        observation: a['detector'] === 'primary-echo' ? 'primary-echo' : 'single-hop-bfd' }),
    };
    case 'attach': return {
      prompt: 'Track 1 follows Gary’s echo. When down, it withdraws the tracked primary.',
      fields: [question('share', 'When the spare takes over, what should happen to the probe?',
        ['yes','Share the /24. A reply on either road will prove Primary is back.'],
        ['no','Keep the separate path. Test just Primary while the courier uses Spare.'])],
      sendLabel: 'Attach Track 1', onSend: a => act({ phase, share: a['share'] === 'yes' }),
    };
    case 'repair': return {
      prompt: 'Read the flag before you mend the span.',
      fields: [question('primary', 'What does this detour prove?', ['unverified','Spare works. Primary remains unverified.'],
        ['recovered','Primary has recovered.'])],
      sendLabel: 'Repair the bridge', onSend: a => act({ phase, primary: a['primary']! }),
    };
    case 'wait': return {
      prompt: 'The bridge crew wave. Sir Static looks at his sign.',
      fields: [question('installed', 'Which /24 is installed while the reply is pending?',
        ['T','Tracked Primary · AD 1'], ['B10','Spare · AD 10'])],
      sendLabel: 'Wait for the probe', onSend: a => act({ phase, installed: a['installed']! }),
    };
    case 'report': return {
      prompt: 'Follow the courier’s outward requests. Then account for the two summary tests with Null0 in place.',
      fields: [question('before','Before the cut', 'Primary', 'Spare'), question('detour','With tracking during the cut', 'Primary', 'Spare'),
        question('restored','After the successful retest', 'Spare', 'Primary'),
        question('child','10.20.0.254', ['discard','Discard'], ['deliver','Deliver to Grove']),
        question('unused','10.20.1.1', ['discard','Discard at Null0'], ['deliver','Deliver to Grove'])],
      sendLabel: 'File the road report', onSend: a => act({ phase, before: a['before']!, detour: a['detour']!,
        restored: a['restored']!, child: a['child']!, unused: a['unused']! }),
    };
  }
}

export function openRoad(ctx: GateContext, opener: HTMLElement, visit: RoadVisit, refresh: () => void,
  look = false, ticketOpen = false, retired?: State) {
  const { doc } = ctx, { state, spareRoad } = visit;
  const { phase, attempt, events, fields } = state;
  const advance = (action: RoadAction | 'retry') => {
    if (visit.state !== state) return;
    if (!(action === 'retry' ? visit.retry(state) : visit.advance(action, state))) {
      ctx.close();
      ctx.say('This rehearsal could not be verified. No proof was added. Return to the Stone Road for a fresh reading.');
      return;
    }
    refresh();
    if (action === 'retry') {
      ctx.close();
      ctx.say('The crew resets the bridge. Earlier readings are stale. Use the drawbridge to begin again.');
      return;
    }
    ctx.say(roadCaption(visit.state));
    openRoad(ctx, opener, visit, refresh, false, ticketOpen, retired);
  };
  const parts: HTMLElement[] = [paragraph(doc, roadCaption(state))];
  const say = (text: string) => parts.push(paragraph(doc, text));
  if (phase === 'pin' || phase === 'proven') {
    const letter = dispatchPanel(doc, visit.dispatchSource, 'W06');
    if (letter) parts.push(letter);
  }
  if (phase === 'pin') {
    say('Gary sends an IP SLA echo from 192.0.2.1 to 198.51.100.254 each second. A reply takes 20 ms. After 200 ms he calls a timeout.');
    say('Test the courier pair 192.0.2.31 → 198.51.100.7 with ICMP. Leave the UDP letter sealed. A reply tests IP reachability only.');
  }
  if (phase === 'detector' || phase === 'attach') say('120 ms · The courier test drops at the far span. At 1,200 ms the primary-only probe times out. The neighbour still answers. Single-hop BFD stays up. Row U remains installed.');
  if (phase === 'wait') say('2,400 ms · The courier still uses Spare. Its reply arrives at 2,420 ms.');
  if (phase === 'remove') say('“He ate the villages!” Sir Static points at the Black Hole. Lift the summary’s discard on the rehearsal map. Follow a packet to unused 10.20.1.1 with three hops left.');
  if (phase === 'restore') say('The lost packet tried to leave forever. Give the Black Hole his stone back. Test an inhabited subnet and a gap.');
  if (phase === 'report') {
    if (ticketOpen) say('Filing O06 retires unfinished X8 readings. You can review them and start fresh at the wheel.');
    say('3,220 ms · Grove answers from 10.20.0.254. The longer /24 wins. At 3,300 ms the /16 catches 10.20.1.1. Null0 discards without sending it on.');
    if (spareRoad) say('The Root Bailiff asks for the before, detour and restored paths from this rehearsal.');
  }
  if (fields) {
    say('Primary ' + fields['primary'] + ' · monitor ' + fields['probe'] + ' timed out while the local link stayed '
      + fields['local'] + '. Backup ' + fields['backup'] + ' carried the detour. After Primary returned, the courier reply arrived at '
      + time(Number(fields['recoveryMs'])) + '.');
    say('The Lost erased the ink. The Black Hole guarded the unused space. His ' + fields['summary']
      + ' stone stops the default loop while the longer /24 still takes parcels to Grove.');
    if (spareRoad) say('The Root Bailiff’s three paths describe an ICMP rehearsal. The letter stayed sealed here. The harbor has its own delivery and reply tests.');
    if (!events.length) say('Retained field report · Individual probe choices and packet traces stay with the original visit.');
  }
  if (!look) {
    if (phase === 'cut') parts.push(hallButton(doc, 'Break the distant bridge', () => advance({ phase })));
    if (phase === 'remove') parts.push(hallButton(doc, 'Lift the Null0 stone', () => advance({ phase })));
    if (phase === 'restore') parts.push(hallButton(doc, 'Restore Null0 and test both addresses', () => advance({ phase })));
    if (phase === 'failed') parts.push(hallButton(doc, 'Start a fresh attempt', () => advance('retry')));
  }
  parts.push(map(doc));
  if (events.length) {
    parts.push(fold(doc, 'Show installed routes', routeCard(doc, events)));
    const log = lines(events);
    parts.push(replay(doc, log, 'Read all steps in order'));
  }
  if (retired) say('When X8 was filed, the earlier road rehearsal became stale.');
  const previous = retired ? [...retired.stale, ...(retired.events.length ? [retired] : [])] : [];
  for (const old of [...previous, ...state.stale]) {
    const label = previous.includes(old) ? 'Before X8 · ' : '';
    parts.push(fold(doc, label + 'Attempt ' + old.attempt + ' · stale', ...lines(old.events).map(line => paragraph(doc, line))));
  }
  const prompt = look ? undefined : questions(phase, advance);
  if (prompt && !drafts.has(state)) drafts.set(state, new Map());
  desk(ctx, opener, 'The Road That Never Changes', 'W06 · Attempt ' + attempt + ' · Virtual time', parts, prompt, drafts.get(state));
}
