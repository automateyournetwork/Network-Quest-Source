// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { ripTransport, type MaskEdit, type RipEvent, type RipResult } from '../../domain/network/rip.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import type { MasqueradeAction, MasqueradeVisit } from './masquerade-visit.ts';

type State = MasqueradeVisit['state'];
type Entry = { address: string; mask?: string; nextHop?: string; tag?: number; metric: number };
type Learned = { prefix: string; via: string; metric: number; timeoutAt: number };
const drafts = new WeakMap<State['observations'], Map<string, string>>();
const { transit, nativeV2, udpDestination, transitAddress } = ripTransport.villages;
const labels = { v2: 'Send and receive RIPv2', 'no-auto': 'Disable automatic summary', 'match-LR': 'Match L to R' };
const reasons: Record<string, string> = {
  'own-major-filter': 'Local /16 filter',
  'authentication-mismatch': 'Authentication mismatch',
  'version-disabled': 'Version refused',
};
const walks = { 'L-to-R': 'Walk L to R', 'R-to-L': 'Walk R to L' };
type Direction = keyof typeof walks;

function fold(doc: Document, label: string, ...content: HTMLElement[]) {
  const details = doc.createElement('details'), summary = doc.createElement('summary');
  summary.textContent = label;
  details.append(summary, ...content);
  return details;
}

function map(doc: Document) {
  return fold(doc, 'Read the ballroom map and rules',
    table(doc, 'Two villages on either side of ' + transit, ['Router', 'Local network', 'Transit address'], [
      ['L · left', '172.16.1.0/24', transitAddress.L], ['R · right', '172.16.2.0/24', transitAddress.R],
    ]),
    paragraph(doc, 'These are discontiguous subnets. They belong to 172.16.0.0/16 but a different network separates them. Each router needs a route to the other village. Both links work. There is no default route.'),
    paragraph(doc, 'Each virtual time starts a clean board with one Routing Information Protocol (RIP) update from each side. Both routers here filter a received summary of their own major network. Summy can show what happens without that local rule.'),
    paragraph(doc, 'L ↔ R · One transit hop. A local village starts at metric 1. Crossing to its neighbour adds one. RIP uses UDP ' + udpDestination + '. The transit interfaces have split horizon off. The host interfaces are passive. Only the transit link carries these announcements. The walks test route choices on healthy links. They cannot verify an application.'),
    paragraph(doc, 'Historical MD5 exhibit · The simulation supplies only a match or mismatch for each direction. RFC 1058, RFC 2453 and RFC 4822.'));
}

const latest = (trial: RipResult) => trial.events.filter(e => e.t === trial.residual['t']);
export function updates(doc: Document, trial: RipResult) {
  const events = latest(trial), sends = events.filter(e => e.type === 'update.sent');
  const first = sends[0]!;
  const delivery = first['destination'] === nativeV2 ? 'Multicast' : 'Broadcast';
  return table(doc, first.t + ' s · RIPv' + first['version'] + ' · ' + delivery + ' ' + first['destination'],
    ['Update', 'Network and mask', 'Receiver'], sends.map(send => {
      const reply = events.find(e => e['update'] === send['id'])!;
      const entries = (send['entries'] as Entry[]).map(entry => entry.address + '\n' + (entry.mask ?? 'No mask'));
      const learned = (reply['learned'] as Learned[]).map(row => row.prefix + ' via ' + row.via);
      return [send['id'] + ' · ' + String(send['direction']).split('').join(' → '), entries.join('\n'),
        reply['observer'] + ' · ' + (reply['reason'] ? reasons[String(reply['reason'])] : learned.join('\n'))];
    }));
}

export function paths(doc: Document, trial: RipResult, check?: readonly Direction[]) {
  const rows = latest(trial).filter(e => e.type === 'route.walk').filter(e => !check ||
    check.includes((e['routers'] as string[])[0] === 'L' ? 'L-to-R' : 'R-to-L'));
  return table(doc, 'Route walks · ' + trial.residual['t'] + ' s', ['Hosts', 'Routers and selected prefixes', 'Result'],
    rows.map(e => {
      const routers = e['routers'] as string[], selected = e['selected'] as string[];
      return [e['source'] + ' → ' + e['destination'], routers.map((r, i) => r + ' · ' + (selected[i] ?? 'No match')).join('\n'),
        e['delivered'] ? 'Delivered' : e['reason'] === 'wrong-side-no-route' ? 'Wrong side · No route' : 'No route'];
    }));
}

function database(doc: Document, trial: RipResult) {
  const cards = latest(trial).filter(e => e.type === 'card.read'), first = cards[0]!;
  return fold(doc, 'Read the learned routes · ' + first.t + ' s', table(doc, first['command'] + ' · L and R · ' + first.t
    + ' s · VRF ' + first['vrf'] + ' · IPv4', ['Router', 'Prefix and metric', 'Next hop and timer'], cards.flatMap(e => {
    const rows = e['row'] as Learned[];
    return rows.length ? rows.map(row => [String(e['observer']), row.prefix + ' · ' + row.metric,
      row.via + ' · Timeout at ' + row.timeoutAt + ' s']) : [[String(e['observer']), 'No learned route', '—']];
  })));
}

export function danceCard(doc: Document, events: readonly RipEvent[]) {
  return table(doc, 'Invitation fields · sent by each router', ['From', 'Network and metric', 'Suggested next hop and tag'],
    events.filter(e => e.type === 'update.sent').flatMap(e => (e['entries'] as Entry[]).map(entry =>
      [String(e['source']), entry.address + ' · ' + entry.metric, entry.nextHop + ' · ' + entry.tag])));
}

function failure(trial: RipResult) {
  if (trial.reason === 'recheck-refusal') return 'Check your diagnosis. At 60 s R rejected the update from L. Both masks arrived, but the authentication settings disagreed in that direction.';
  const config = trial.residual['config'] as { version: number; summary: string };
  if (config.version === 1) return 'RIPv1 carries no mask. Change both routers to RIPv2 so the villages can send their own network boundaries.';
  return config.summary === 'auto' ? 'Automatic summary hides both /24s. Send them separately to avoid the local /16 filter.'
    : 'The dance is still one way. R needs to accept L’s invitation to learn the way back. Match L to R before sending.';
}

export function maskCaption({ phase, result, check }: State) {
  switch (phase) {
    case 'ready': return '“A dance for two villages,” sighs Prince Ripley II. “So far, just me and a very punctual moth.” Use the prince.';
    case 'classful': return 'RIPv1 sends the same major address both ways with no mask. Each router filters the remote /16. Neither learns the other village’s route.';
    case 'auto': return 'RIPv2 carries a mask. Automatic summary still folds both villages into the same /16, which the local filter refuses.';
    case 'stage': return 'One way only. L learns the path to R. R refuses L’s update and has no route back. Find the refusal and prepare a fresh pair of invitations.';
    case 'walk': return check.length === 2 ? 'Both walks checked. Compare their results, then file them with the prince.'
      : 'The invitations have gone out. Test the path from each village. A working outward route alone cannot bring the guests home.';
    case 'failed': return failure(result!);
    case 'proven': return 'O08 verified · Both villages can reach the dance and get home. The moth bows. The stairs to W09 rise from the floor.';
  }
}

function diagnose(act: (action: MasqueradeAction) => void): Prediction {
  return {
    prompt: 'Which invitation failed at 60 s? Predict the repair by setting the panel above, then send both invitations.',
    fields: [
      question('identify','Mark the refused update', ['t60.LR','L → R · t60.LR'], ['t60.RL','R → L · t60.RL']),
      question('diagnosis','What stopped it?', ['missing-mask','Missing mask'], ['authentication-mismatch','Authentication mismatch'],
        ['own-major-filter','Local /16 filter']),
    ],
    sendLabel: 'Retest the invitations',
    onSend: a => act({ type: 'retest', identify: a['identify']!, diagnosis: a['diagnosis']! }),
  };
}

export function openMasquerade(ctx: GateContext, opener: HTMLElement, visit: MasqueradeVisit, refresh: () => void, look: boolean) {
  const { doc } = ctx, { state } = visit;
  const { phase, fields, attempt, observations, check } = state;
  const content: HTMLElement[] = [paragraph(doc, maskCaption(state))];
  let current = state;
  function act(action: MasqueradeAction, onEdit?: () => void) {
    if (current !== visit.state) return;
    if (!visit.advance(action, current)) {
      ctx.close();
      ctx.say('The invitation could not be verified. No proof was added. Return to the ballroom for a fresh reading.');
      return;
    }
    // The same board stays mounted during edits. Keep focus, scroll position
    // and the player's diagnosis until the invitations actually go out.
    if (onEdit) {
      current = visit.state;
      onEdit();
      return;
    }
    refresh();
    if (action === 'retry') ctx.close();
    ctx.say(maskCaption(visit.state));
    if (action !== 'retry') openMasquerade(ctx, opener, visit, refresh, false);
  }
  const button = (label: string, action: MasqueradeAction) => {
    if (!look) content.push(hallButton(doc, label, () => act(action)));
  };
  if (phase === 'ready') {
    content.push(paragraph(doc, 'Two villages, 172.16.1.0/24 and 172.16.2.0/24, sit across the narrow ' + transit
      + ' crossing. The Lost erased their routes. Find out what the routers tell each other.'));
    button('Unfold the ballroom', 'unfold');
  }
  const trial = observations.at(-1);
  if (trial) {
    content.push(updates(doc, trial));
    if (trial.residual['t'] !== 90 || check.length) content.push(paths(doc, trial, trial.residual['t'] === 90 ? check : undefined));
    content.push(database(doc, trial));
  }
  if (phase === 'classful') button('Try RIPv2 with automatic summary','summary');
  if (phase === 'auto') button('Try the separate masks','masks');
  if (phase === 'stage') {
    content.push(paragraph(doc, 'Repair panel · Start from RIPv1, automatic summary and a mismatched L → R setting for version 2. R → L already matches. Switch any setting on or off. Nothing sends until the retest.'));
    const staged = () => 'Staged · ' + (current.edits.map(e => labels[e]).join(' · ') || 'No changes');
    const note = paragraph(doc, staged());
    note.setAttribute('role', 'status');
    for (const edit of Object.keys(labels) as MaskEdit[]) {
      if (look) continue;
      const toggle = hallButton(doc, labels[edit], () => act(edit, () => {
        toggle.setAttribute('aria-pressed', String(current.edits.includes(edit)));
        note.textContent = staged();
      }));
      toggle.className = 'nq-mask-edit';
      toggle.setAttribute('aria-pressed', String(current.edits.includes(edit)));
      content.push(toggle);
    }
    content.push(note);
  }
  if (phase === 'walk') {
    for (const way of Object.keys(walks) as Direction[]) if (!check.includes(way)) button(walks[way], way);
    if (check.length === 2) button('File both walks','file');
  }
  if (phase === 'failed') button('Start a fresh attempt', 'retry');
  if (fields) content.push(paragraph(doc, (trial ? 'Field report' : 'Retained report') + ' · RIPv' + fields['version']
    + ' · Authentication mismatch diagnosed. Automatic summary off. Both learned routes verified · '
    + (fields['routes'] as readonly string[]).join(' and ') + '.'));
  for (const past of observations.slice(0,-1)) content.push(fold(doc, 'Review ' + past.residual['t'] + ' s',
    updates(doc, past), paths(doc, past), database(doc, past)));
  content.push(map(doc));
  for (const old of state.stale) content.push(fold(doc, 'Attempt ' + old.attempt + ' · stale',
    paragraph(doc, failure(old.result!)), updates(doc, old.result!), paths(doc, old.result!)));
  const prediction = !look && phase === 'stage' ? diagnose(act) : undefined;
  if (prediction && !drafts.has(observations)) drafts.set(observations, new Map());
  desk(ctx, opener, 'The Missing Masks', 'W08 · Attempt ' + attempt + ' · Virtual time',
    content, prediction, drafts.get(observations));
}
