// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { createQuestJournal } from '../../state/wilderness/quest-journal.ts';
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { dispatchPanel } from './dispatch.ts';
import { proxyStation } from './postern-proxy.ts';
import { posternVisit, type CounterAction } from './postern-visit.ts';
import type { GuestContext, GuestEntry, GuestRoom } from './guest-room.ts';
import { advanceCounter, beginCounter, preparePostern, type Counter } from './postern-trial.ts';
import { archivePrompt, askAtCounter, inspectPostern, inspectSeal, markAtlasPage, nextHopPrompt, originPrompt, prepareEnvelope } from './postern-reader.ts';
import { posternArt } from './postern-art.ts';
import './W01.css';

export const room: GuestRoom = { id: 'W01', title: 'The Outer Postern', mount };

const guide = {
  gary: 'Gary checks the frame and routes the letter. Talk to him about his next hop.',
  letter: 'Look for the sender and gateway. Use the letter to hand it over and predict the new envelope.',
  seal: 'Talk about the distant host. Use the stamp on a local neighbour, then Look for the ARP cache.',
  proxy: 'Use the lab for Gary’s Proxy Imposter quest, padding comb or mask test on a separate link.',
};

/** Install only after the travel controller has admitted this destination.
 * The diagnostic's origin and frame cannot override a campaign dispatch. */
export function mountPostern(ctx: GuestContext, host: FieldworkHost) {
  return mount(ctx, host);
}

function mount(ctx: GuestContext, host?: FieldworkHost) {
  const quests = host && createQuestJournal(host, 'spec007:W01');
  const visit = quests && posternVisit(quests.field, host);
  if (host && !visit) { ctx.error(() => mount(ctx, host)); return; }
  const frame = !host && ctx.arrivingFrame && ctx.arrivingFrame.split(' ').map(octet => Number.parseInt(octet, 16));
  const prepare = (attempt: number) => preparePostern(attempt, undefined, frame ? Uint8Array.from(frame) : undefined);
  const origin = visit?.origin.kind ?? ctx.origin;
  const archive = visit?.origin.kind === 'dead-letter' ? visit.origin.letter : undefined;
  const atlas = visit?.origin.kind === 'direct';
  const dispatch = archive ? 'The Dead Letter' : origin === 'IC-E2' ? 'The Last Courier'
    : origin === 'IC-E1' ? 'The Spare Road' : 'The Blank Atlas';
  const first = visit?.state.trial ?? prepare(1);
  if (first.outcome === 'authoring-error') { ctx.error(() => mount(ctx, host)); return; }
  const { doc, stage } = ctx;
  let state = visit?.state ?? beginCounter(first);
  function advance(action: CounterAction) {
    return visit ? visit.advance(action) : advanceCounter(state, action);
  }
  let text: ReturnType<typeof roomView<keyof typeof guide>> | undefined;
  let envelopePage = 0;
  ctx.bindHints?.(() => ({ room: 'W01', envelopePage, ...(archive && { archive }),
    state: visit?.archiveError ? { ...state, phase: 'inspected' } : state }));
  const scene = doc.createElement('section');
  scene.className = 'nq-postern';
  scene.setAttribute('aria-label', 'Gary’s counter');
  const heading = doc.createElement('h2');
  const task = doc.createElement('p');
  const setting = doc.createElement('div');
  setting.className = 'nq-postern-setting';
  const belt = doc.createElement('div');
  belt.className = 'nq-postern-belt';
  const message = doc.createElement('div');
  message.className = 'nq-postern-title';
  message.append(heading, task);
  const limit = 'Remote delivery is unverified by this one-hop test.';
  let result = state.phase === 'proven'
    ? 'O01 already verified. Compare both envelopes from this attempt. ' + limit : '';
  function evidence(kind: GuestEntry['kind'], observer: string, caption: string) {
    const { configuration, profile, family, attempt } = state.trial.record.steps[0]!;
    const observed = state.maxIndex === null ? undefined : state.trial.record.steps[state.maxIndex];
    ctx.record({ kind, observer, configuration, profile, family, attempt, caption,
      ...(kind === 'proof' && { objective: 'spec007:O01' as const }) }, observed);
  }
  function inspect(opener: HTMLElement) {
    const record = visit && dispatchPanel(doc, visit.dispatchSource, 'W01');
    if (atlas && record) markAtlasPage(record, state);
    inspectPostern(ctx, opener, state, result, state.phase === 'failed' ? restart : undefined, record);
  }
  function refresh() {
    const { phase, trial, maxIndex } = state;
    scene.dataset['phase'] = phase;
    scene.dataset['chair'] = String(phase === 'refused' || state.errors.includes('nextHop'));
    scene.dataset['opened'] = String(maxIndex !== null);
    scene.dataset['sent'] = String(maxIndex === trial.sent);
    heading.textContent = dispatch + ' · Attempt ' + trial.attempt;
    task.textContent = {
      waiting: 'Look at the NQ letter',
      inspected: 'Use the NQ letter',
      opened: 'Talk to the ARP Seal',
      refused: 'Use the ARP Seal',
      resolved: 'Use the NQ letter again',
      failed: 'Check your attempt',
      proven: 'O01 · One hop verified',
    }[phase];
    log.hidden = maxIndex === null && phase !== 'failed';
    log.textContent = maxIndex === trial.sent ? 'Compare envelopes' : 'Inspect attempt';
    retry.hidden = phase !== 'failed';
  }
  function restart() {
    if (state.phase !== 'failed') return;
    const fresh = visit ? visit.retry()?.trial : prepare(state.trial.attempt + 1);
    if (!fresh || fresh.outcome === 'authoring-error') { ctx.error(restart); return; }
    ctx.close();
    state = visit?.state ?? beginCounter(fresh);
    envelopePage = 0;
    result = '';
    refresh();
    const line = 'Fresh letter, empty ARP cache. Earlier observations are stale and stay in Evidence. Look at the NQ letter.';
    evidence('retry', 'Gary', line);
    ctx.say(line);
    letter.focus();
  }
  function update(next: Counter | null, observer: string, line: string) {
    if (!next || next === state) return;
    state = next;
    refresh();
    result = line;
    const kind = next.phase === 'failed' ? 'failed' : next.phase === 'proven' ? 'proof' : 'observed';
    evidence(kind, observer, line);
    ctx.say(line);
  }
  function handOver(opener: HTMLButtonElement) {
    const { trial } = state, { letter: { header }, near } = trial;
    const stale = () => ctx.say('Gary can’t verify this dispatch. Check your expedition and return to the counter.');
    if (archive && visit && !visit.recordsSeparated) {
      const record = dispatchPanel(doc, visit.dispatchSource, 'W01');
      if (!record) return stale();
      askAtCounter(ctx, opener, 'The Postmistress’s filing desk', archivePrompt(answers => {
        const next = visit.separateRecords({ oldReceipt: answers['oldReceipt'] === 'none' ? '' : answers['oldReceipt']!,
          transmission: answers['transmission']! });
        ctx.close();
        if (!next) return stale();
        if (next.phase === 'failed') {
          update(next, 'Messenger', visit.archiveError === 'transmission'
            ? 'IC-E3 sealed the city at dispatch. Try the separate Wilderness test link.'
            : archive === 'copy' ? 'Keep the old stamp. It covers prior service only.'
            : 'Only the verdict survives. Leave the old receipt blank and use the supplied example.');
          inspect(opener);
          return;
        }
        handOver(opener);
      }), { kind: 'archive', dispatch: record });
      return;
    }
    const page = atlas && dispatchPanel(doc, visit.dispatchSource, 'W01');
    if (atlas && !page) return stale();
    askAtCounter(ctx, opener, atlas ? 'Atlas’s first hop' : 'The messenger’s register', originPrompt(state, answers => {
      const next = advance({ type: 'hand-over', sender: answers['sender']!, gateway: answers['gateway']! });
      ctx.close();
      if (!next) return stale();
      if (next.phase === 'failed') {
        update(next, 'Messenger', next.errors.includes('sender')
          ? `The sender was ${header.source}. Gary at ${near.address} receives the frame. The letter stays on the desk.`
          : `The sender needs the gateway on ${near.prefix}. Gary receives at ${near.address}. The frame has not crossed.`);
        inspect(opener);
        return;
      }
      const label = archive === 'copy' ? 'Old stamp set aside. ' : archive ? 'Old receipt left blank. ' : '';
      update(next, 'Gary', label + `Gary removes the Ethernet header and frame check sequence. “Only ${header.totalLength} bytes inside! Ask the Seal about ${header.destination}.”`);
    }, atlas ? 'atlas' : archive), page ? { kind: 'atlas', dispatch: page } : undefined);
  }
  function resolve(opener: HTMLButtonElement) {
    const { trial } = state;
    askAtCounter(ctx, opener, 'The Seal’s side of the river', nextHopPrompt(state, answers => {
      const nextHop = answers['nextHop']!;
      const next = advance({ type: 'resolve', nextHop });
      ctx.close();
      if (!next) return;
      if (next.phase === 'failed') {
        const reason = nextHop === trial.far.address ? 'That is Gary’s own interface.' : 'That host is beyond this link.';
        update(next, 'Seal', `${nextHop}? ${reason} The beach chair stays open. No ARP request left. Gary’s ${trial.route.prefix} route points to ${trial.route.immediate} on ${trial.far.prefix}.`);
        inspect(opener);
        return;
      }
      const { binding } = trial;
      const line = binding.type === 'arp.hit' ? 'The Seal finds a live entry.' : 'The Seal folds her chair. An ARP reply!';
      update(next, 'Gary', `${line} ${binding.ip} uses ${binding.mac} on ${binding.interface}. Annie brings fresh wax.`);
    }));
  }
  function write(opener: HTMLButtonElement) {
    const { trial } = state;
    prepareEnvelope(ctx, opener, state, prediction => {
      const next = advance({ type: 'dispatch', prediction });
      ctx.close();
      if (!next) {
        ctx.say('This attempt could not be verified. No proof was added. Check your expedition before trying again.');
        return;
      }
      const { firstFrame, lastFrame, forwarded: { header }, route, letter } = trial;
      const messages = {
        arrivingDestinationMac: `Gary accepted the old frame at ${firstFrame.dst}.`,
        departingDestinationMac: `The new frame addresses the local next hop at ${lastFrame.dst}.`,
        departingSourceMac: `Gary sent from his outgoing interface at ${lastFrame.src}.`,
        sourceIp: `No translation here. The source IP stays ${header.source}.`,
        destinationIp: `The IP destination stays ${header.destination}. ${route.immediate} is the next hop.`,
        ttl: `One hop took TTL from ${letter.header.ttl} to ${header.ttl}.`,
      };
      const errors = next.errors.flatMap(key => key in messages ? messages[key as keyof typeof messages] : []);
      const summary = next.phase === 'proven'
        ? `O01 complete. Both MACs changed, both IP addresses stayed put and TTL fell to ${header.ttl}.`
        : 'Check your prediction. ' + errors.join(' ');
      const where = archive || atlas ? ' on the isolated Wilderness link' : '';
      update(next, 'Gary', `${summary} Gary sent the frame${where} toward ${route.immediate} on ${route.entry.interface}. ${limit}`);
      inspect(opener);
    }, page => { envelopePage = page; }, !!archive || atlas);
  }
  function useCounter(opener: HTMLButtonElement) {
    switch (state.phase) {
      case 'waiting': ctx.say('Gary guards the seal with one enormous foot. “Look at the NQ letter first.”'); break;
      case 'inspected': handOver(opener); break;
      case 'opened': ctx.say('The old envelope is off. Talk to the ARP Seal before reaching for the wax.'); break;
      case 'refused': ctx.say('Annie needs a neighbour’s MAC. Use the ARP Seal to find one.'); break;
      case 'resolved': write(opener); break;
      case 'failed': case 'proven': inspect(opener); break;
    }
  }
  function walk(to: keyof typeof guide, line: string) {
    text?.visit(to, 'walk');
    scene.dataset['at'] = to;
    ctx.say(line);
  }
  const letter = ctx.target('NQ letter', (verb, opener) => {
    const { trial, phase } = state;
    if (verb === 'walk') walk('letter', 'You step up to the counter. The red wax smells faintly of cinnamon.');
    else if (verb === 'talk') ctx.say('“NQ,” says the letter. It is a very short message.');
    else if (verb === 'use') useCounter(opener);
    else if (phase === 'waiting' || phase === 'inspected') {
      const label = archive === 'copy' ? 'An archived C12 copy' : archive ? 'A supplied test letter'
        : frame || visit?.letter === 'original' ? 'The filed C12 letter' : 'An unstamped example';
      const line = `${label} from ${trial.letter.header.source}/24. Its destination ${trial.letter.header.destination} lies outside ${trial.near.prefix}, so the messenger needs Gary at ${trial.near.address}.`;
      if (phase === 'waiting') update(advance({ type: 'look' }), 'Messenger', line);
      else ctx.say(line);
    } else inspect(opener);
  });
  const gary = ctx.target('Gary the Gateway', (verb, opener) => {
    if (verb === 'walk') walk('gary', atlas ? 'You join Gary beside Atlas’s isolated test link. A pencil hangs from one antler.'
      : archive ? 'You join Gary on the Wilderness side. The Postmistress has laid out a test link beside him.'
      : 'You join Gary on the city side. Two giant footprints point in opposite directions.');
    else if (verb === 'use') useCounter(opener);
    else if (verb === 'look') {
      if (state.maxIndex !== null) inspect(opener);
      else ctx.say('A Galápagos tortoise with two nameplates. Gary faces the messenger on Gi0/0 and the road on Gi0/1.');
    } else if (state.maxIndex !== null) {
      const { route } = state.trial;
      ctx.say(`“My map says ${route.prefix} via ${route.immediate} on ${route.entry.interface}. A road to the next counter is all I can promise.”`);
    } else ctx.say('“The Lost took a road right off my map. Help me get this letter one hop closer. Look at it first.”');
  });
  const seal = ctx.target('ARP Seal', (verb, opener) => {
    const { trial, phase } = state;
    if (verb === 'walk') walk('seal', 'You step onto the river stones. The Seal slides over to give you room.');
    else if (verb === 'look' && visit && state.maxIndex !== null && state.maxIndex >= trial.learned) {
      inspectSeal(ctx, opener, state);
    } else if (verb === 'look') ctx.say(scene.dataset['chair'] === 'true'
      ? 'The Seal rests in her striped beach chair. No ARP request has crossed the water.'
      : 'A brass ARP stamp hangs from her flipper. It matches a neighbour’s IPv4 address to its local MAC.');
    else if (phase === 'opened' && verb === 'talk') {
      update(advance({ type: 'ask-remote' }), 'Seal',
        `“Find ${trial.letter.header.destination}?” The Seal unfolds her beach chair. “ARP stays on this link. That host is beyond it.” No request leaves.`);
    } else if (phase === 'refused' && verb === 'use') resolve(opener);
    else if (phase === 'proven' || phase === 'failed' || phase === 'resolved') inspect(opener);
    else ctx.say(phase === 'opened' ? 'She waits for a question. Talk to the ARP Seal about the far address.'
      : phase === 'refused' ? '“I can ask for the next hop on my own link. Use my stamp.”'
      : '“Gary checks the letter first. It’s in the union agreement.”');
  });
  gary.dataset['compact'] = 'Gary';
  letter.dataset['compact'] = 'NQ letter';
  seal.dataset['compact'] = 'ARP Seal';
  const log = doc.createElement('button'), retry = doc.createElement('button');
  log.type = retry.type = 'button';
  log.onclick = () => inspect(log);
  retry.textContent = 'Start a fresh attempt';
  retry.onclick = restart;
  belt.append(log, retry);
  if (ctx.canVisit?.('W02')) {
    const road = doc.createElement('button');
    road.type = 'button';
    road.textContent = 'Walk to the Valley';
    road.onclick = () => ctx.visit('W02');
    belt.append(road);
  }
  const landscape = doc.createElement('div');
  landscape.className = 'nq-postern-landscape';
  landscape.append(posternArt(doc));
  setting.append(gary, letter, seal);
  if (visit && quests) {
    const header = doc.createElement('header');
    const proxy = ctx.target('Proxy ARP lab · optional', (verb, opener) => {
      if (verb === 'walk') walk('proxy', 'You follow the Seal to two tiny ponds. A brass bridge spans them.');
      else if (verb === 'look') ctx.say('Two separate /24 links. Someone has put a /16 mask on the field host. Use the lab for the mask test or Gary’s padding comb.');
      else if (verb === 'talk') ctx.say('“Gary can answer for someone else,” says the Seal. “Look closely at the MAC.”');
      else proxyStation(ctx, opener, quests);
    });
    belt.append(proxy);
    header.append(message, belt);
    scene.append(landscape, header, setting);
    stage.append(scene);
    text = roomView('W01', landscape, { gary, letter, seal, proxy }, guide);
  } else {
    scene.append(landscape, message, setting, belt);
    stage.append(scene);
  }
  refresh();
  const historical = visit?.historical ? 'Historical exercise. No new city crossing. ' : '';
  ctx.say(historical + (result || (origin === 'IC-E2'
    ? 'The Seal’s last courier crossed Birch without a spare span. Check the next envelope at W05.'
    : origin === 'IC-E1' ? 'The Root Bailiff sent word of the restored span. Test the distant bridge at W06.'
    : archive ? (archive === 'copy' ? 'The Postmistress hands you an archived copy.' : 'No old receipt survives. Here is a supplied example.')
      + ' IC-E3 sealed the city. Test a fresh send on this isolated link.'
    : 'Atlas lends you an unstamped NQ letter. “Start my map with the sender and the first gateway.”')));
  return () => { visit?.dispose(); quests?.dispose(); text?.dispose(); };
}
