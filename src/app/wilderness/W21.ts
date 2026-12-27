// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { dhcpv6ListenUdp, lanternRecording, lanternTeaching, runLanternTrial, solicitedNode,
  type LanternEvent } from '../../domain/network/ndp.ts';
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { addressPracticeButton } from './address-practice.ts';
import type { GuestContext, GuestVerb } from './guest-room.ts';
import { unfinishedSleeve } from './lantern-practice.ts';
import { lanternReader } from './lantern-reader.ts';
import { pendulum, trialForm, trialNames, type LanternExercise } from './lantern-trials.ts';
import { showTrace, type LanternRun } from './lantern-trace.ts';
import { lanternVisit, type LanternVisit } from './lantern-visit.ts';
import './W21.css';

export { lanternJoined } from './lantern-visit.ts';
export const lanternTools = {
  inventory: 'The tusk projector reads the last 24 bits of N’s address. Look at the listening shoal to see it work.',
  notebook: 'Use the friendship dock for O21. Look at any station to reopen this visit’s Lantern notebook.',
  compendium: 'Nadia watches IPv6 neighbours. Raymond advertises the router. Slaac tests a tentative address before using it.',
  party: 'The Seal still handles local IPv4 neighbours. Nadia handles IPv6. Their joint ability, Compare Neighbours, is at the friendship dock after O21.',
};

export const lanternPlaces = {
  shoal: ['Listening shoal', 'Nadia the Narwhal', 'Which fish hear the question?', 'membership'],
  shell: ['Answer shell', 'Nadia the Narwhal', 'Whose shell opens?', 'cache'],
  buoy: ['Router question buoy', 'Raymond the RA anglerfish', 'Ask the router or wait for it?', 'guard'],
  canopy: ['Angler’s announcement canopy', 'Raymond the RA anglerfish', 'Read the router flags.', 'flags'],
  sewing: ['Autonomous sewing frame', 'Slaac the Self-Dressing Sloth', 'Fit the prefix to H’s thread.', 'flags'],
  mirror: ['Duplicate fitting mirror', 'Slaac the Self-Dressing Sloth', 'Who else wears that address?', 'dad'],
  dock: ['Friendship dock', 'The ARP Seal and Nadia', 'Teach the Seal.', 'teach'],
} as const;
export type LanternPlace = keyof typeof lanternPlaces;
export type LanternTargets = Readonly<Record<LanternPlace, HTMLButtonElement>>;
export interface W21Context extends Pick<GuestContext, 'doc' | 'stage' | 'say' | 'open' | 'close'> {
  target(place: LanternPlace, label: string, act: (verb: GuestVerb, opener: HTMLButtonElement) => void): HTMLButtonElement;
}
export interface LanternScene {
  visit?(place: LanternPlace, verb: GuestVerb): void;
  dispatch?(event: LanternEvent): void;
  dispose?(): void;
}
export interface W21Options {
  scene?(host: HTMLElement, targets: LanternTargets): LanternScene | void;
  talk?(ctx: W21Context, place: LanternPlace, opener: HTMLButtonElement): void;
  observe?(run: Readonly<LanternRun>, event: LanternEvent): void;
}

/** The isolated G3 guest has no fieldwork host. */
export function mountW21(ctx: W21Context, options: W21Options = {}) {
  return mount(ctx, options);
}

/** After an admitted arrival, reuse the reference controls and scene. */
export function mountLanterns(ctx: GuestContext, host: FieldworkHost, options: W21Options = {}) {
  const visit = lanternVisit(host);
  if (!visit) { ctx.error(() => mountLanterns(ctx, host, options)); return; }
  ctx.bindHints?.(() => ({ room: 'W21', attempt: visit.attempt }));
  return mount({ ...ctx, target(_place, label, act) {
    const pin = ctx.target(label, act);
    pin.textContent = label;
    return pin;
  } }, options, visit).dispose;
}

function mount(ctx: W21Context, options: W21Options, visit?: LanternVisit) {
  const reader = lanternReader(ctx.doc);
  const { tag, button, fold, rows, eventView, capture } = reader;
  const route = tag('section', '', 'w21-room');
  route.setAttribute('aria-label', 'Nadia’s lanterns · lan21');
  const stage = tag('div', '', 'w21-stage');
  stage.setAttribute('aria-hidden', 'true');
  const header = tag('div', '', 'w21-title'), task = tag('h2', 'Teach the Seal');
  header.append(tag('span', 'VI · Hexadecimal Dominion'), task);
  const map = tag('div', '', 'w21-map');
  const runs: LanternRun[] = [];
  const drafts = new Map<LanternExercise, HTMLFormElement>();
  let joined = visit?.joined ?? false, disposed = false;
  const studied = new Set<LanternPlace>();
  const shown = new WeakMap<LanternRun, number>();

  function update() {
    route.dataset['joined'] = String(joined);
    task.textContent = visit?.proof ? 'O21 · Compare Neighbours' : joined && !visit ? 'Compare Neighbours' : 'Teach the Seal';
  }
  function unavailable() {
    ctx.close();
    ctx.say('The dock could not verify this trial. No proof was added. Check your expedition and return to the dock.');
    return false;
  }

  function play(run: LanternRun, opener: HTMLElement) {
    if (disposed) return;
    function present(event: LanternEvent) {
      if (disposed) return;
      if (event.type === 'friends.joined' && !visit && !joined) {
        joined = true;
        update();
        ctx.say('Nadia joins the Seal. Compare Neighbours is ready at the dock.');
      }
      scene?.dispatch?.(event);
      if (run.step > (shown.get(run) ?? -1)) {
        shown.set(run, run.step);
        route.dataset['seen'] = event.type === 'frame.observed' ? event.frame : event.type;
      }
      options.observe?.(run, event);
    }
    const finish = visit && run.exercise === 'teach' && run.result.outcome === 'accepted' ? () => {
      if (disposed || !visit.finish(run.result)) return unavailable();
      joined = true;
      update();
      ctx.say('O21 complete. Nadia and the Seal can Compare Neighbours. Use the friendship dock.');
      return true;
    } : undefined;
    const contents = showTrace(reader, run, present, () => predict(run.exercise, opener), finish);
    ctx.open(trialNames[run.exercise] + ' · Trace', contents, opener);
    present(run.result.events[run.step]!);
  }

  function predict(exercise: LanternExercise, opener: HTMLElement) {
    if (disposed) return;
    const teaching = exercise === 'teach' ? visit : undefined;
    if (teaching) {
      if (teaching.proof) return compare(opener);
      const pending = runs.find(run => run.exercise === 'teach' && run.result.outcome === 'accepted');
      if (pending) return play(pending, opener);
    }
    // Remember a draft on Escape, but always bind its next return to the
    // current opener. Each attempted prediction owns a fresh host state.
    const old = drafts.get(exercise);
    const attempt = teaching?.attempt ?? runs.filter(run => run.exercise === exercise).length + 1;
    const form = trialForm(reader, exercise, attempt, (trial, choices) => {
      if (disposed || drafts.get(exercise) !== form) return;
      const result = teaching ? teaching.predict(...trial) : runLanternTrial(...trial);
      if (!result) { unavailable(); return; }
      drafts.delete(exercise);
      const run = { exercise, result, choices, step: 0, completed: false, attempt };
      runs.push(run);
      play(run, opener);
    });
    if (old) {
      for (const select of form.querySelectorAll('select')) {
        const previous = old.elements.namedItem(select.name);
        if (previous instanceof HTMLSelectElement) {
          select.value = previous.value;
          select.dispatchEvent(new Event('change'));
        }
      }
    }
    drafts.set(exercise, form);
    ctx.open(trialNames[exercise] + ' · Trial ' + attempt, form, opener);
  }

  function log(opener: HTMLElement) {
    const leaf = tag('div', '', 'w21-sheet');
    leaf.append(tag('p', 'H watches one local link, lan21. Each prediction starts fresh. The recordings last until this visit ends.'));
    if (!runs.length) leaf.append(tag('p', visit?.proof ? 'No trials on this visit. Use the dock to review O21.'
      : 'No trials yet. Use the friendship dock to teach the Seal.'));
    const list = tag('div', '', 'w21-actions');
    for (const run of runs.slice().reverse()) {
      const stale = visit && runs.some(later => later.exercise === run.exercise && later.attempt > run.attempt);
      list.append(button(trialNames[run.exercise] + ' · Trial ' + run.attempt + ' · Step ' + (run.step + 1)
        + (stale ? ' · Stale' : ''), () => play(run, opener)));
    }
    leaf.append(list);
    ctx.open('Lantern notebook', leaf, opener);
  }

  function compare(opener: HTMLElement) {
    const sheet = tag('div', '', 'w21-sheet w21-comparison');
    const proof = visit?.proof;
    sheet.append(tag('p', proof ? 'O21 verified · Trial ' + proof.attempt + ' · H on lan21'
      : 'Nadia remembers the comparison. Teach the Seal again for this expedition’s O21.'),
      tag('p', 'The Seal asks by broadcast ARP. Nadia asks the solicited-node group. Only N owns the full target. Both replies are local. Delivery beyond this link is unverified.'),
      reader.compare());
    if (proof) {
      const f = proof.fields;
      sheet.append(tag('h3', 'Filed observation'), rows({
        'Solicited-node group': f['group'], 'Ethernet destination': f['mac'], 'Neighbour’s reply': f['reply'],
        'Duplicate Address Detection (DAD)': f['dad'], 'SLAAC address': f['slaac'], 'DHCPv6 signal': f['dhcpv6'],
        'Default router from the RA': f['defaultRouter'],
      }));
    }
    sheet.append(button('Lantern notebook', () => log(opener)));
    ctx.open('Compare Neighbours', sheet, opener);
  }

  function see(place: LanternPlace, opener: HTMLElement) {
    if (place === 'dock' && visit?.proof) return compare(opener);
    const [label, speaker, question, exercise] = lanternPlaces[place];
    const sheet = tag('div', '', 'w21-sheet');
    const nav = tag('div', '', 'w21-actions');
    if (visit && joined && place === 'dock') nav.append(button('Compare Neighbours', () => compare(opener)));
    nav.append(button(exercise === 'teach' ? 'Teach the Seal' : 'Try ' + trialNames[exercise], () => predict(exercise, opener)));
    if (place === 'mirror') nav.append(addressPracticeButton(ctx, opener, 'W21', unfinishedSleeve));
    nav.append(button('Lantern notebook', () => log(opener)));
    if (place !== 'dock') nav.append(button('Go to the dock', () => {
      ctx.close();
      targets.dock.focus();
      activate('dock', 'look', targets.dock);
    }));
    sheet.append(tag('h3', speaker + ' · ' + question), nav);
    const initial = lanternTeaching('periodic');
    const mapping = solicitedNode(initial.target)!;
    switch (place) {
      case 'shoal':
        sheet.append(tag('p', 'The last 24 bits of N’s address fit the tusk projector. Add them to ff02::1:ff00:0/104. A fish with the same ending hears the call too.'),
          rows({ target: mapping.target, low24Hex: mapping.low24Hex, group: mapping.group }),
          tag('p', 'The Ethernet press keeps 33:33 at the front and takes the last 32 bits of the group.'),
          rows({ low32Hex: mapping.low32Hex, mac: mapping.mac }), capture('ns.lookup'),
          fold('Who listens?', tag('p', 'MLD records IPv6 interest. IGMP does this for IPv4. A switch can watch each family’s reports to select outgoing ports.')));
        break;
      case 'shell': {
        const card = runLanternTrial(pendulum, { type: 'look', command: 'show ipv6 neighbors' });
        sheet.append(tag('p', 'Only the owner of the full target opens this shell. Compare the destination and S flag with the duplicate fitting mirror.'),
          capture('na.answer'), capture('ns.probe'), tag('h3', 'Neighbour tide pendulum · separate cache sample'),
          tag('p', 'A STALE mapping can still send. H then waits for confirmation before probing. This card is read only.'),
          ...card.events.map(eventView));
        break;
      }
      case 'buoy':
        sheet.append(tag('p', 'H can send a Router Solicitation or wait for a periodic Router Advertisement. Inspect either recording without changing H’s tables.'),
          fold('Ask the router', ...lanternRecording('solicited').map(eventView)),
          fold('Wait for the router', ...lanternRecording('periodic').map(eventView)),
          fold('Jetty grille · short hop sample', tag('p', 'The grille leaves this hop check to H even on pD. Check the outer hop limit against 255.'),
            capture('ra.shortHop')));
        break;
      case 'canopy':
        sheet.append(tag('p', 'M signals managed DHCPv6 addresses. With M clear, O signals other information. Neither changes the prefix’s A flag. No lease is issued in this trial.'),
          rows({ 'DHCPv6 listeners · UDP': dhcpv6ListenUdp }), capture('ra.011.1800'),
          tag('p', 'H gets a default router from an RA with positive router lifetime. Compare an earlier default when the lifetime drops to zero.'),
          capture('ra.011.0'));
        break;
      case 'sewing':
        sheet.append(tag('p', 'H already has a link-local address. With A set, H can sew this /64 prefix to its 64-bit thread using SLAAC. The result must pass a duplicate check.'),
          rows({ prefix: '2001:db8:21::/64', thread: '0000 0000 0000 0010', tentative: '2001:db8:21::10' }),
          tag('p', 'L controls the on-link list. Here it is clear while A is set.'), capture('ra.noLink'));
        break;
      case 'mirror':
        sheet.append(tag('p', 'Duplicate Address Detection (DAD) tests the unfinished sleeve before H wears it. Compare the source address and link option with an ordinary lookup.'),
          capture('ns.dad'), capture('ns.lookup'), tag('p', 'If another host owns the address, it can answer all nodes. H must leave the duplicate unassigned.'),
          capture('na.duplicate'));
        break;
      case 'dock': {
        const last = runs.slice().reverse().find(run => run.exercise === 'teach' && run.completed);
        sheet.append(tag('p', 'Help our host H find the link address of neighbour N. The Seal works in IPv4 and Nadia in IPv6. Find who hears each call and which neighbour replies. The other trials are optional.'),
          tag('p', 'Look at the Listening shoal for a clue. Use the Friendship dock to predict, then step through H’s observations.'),
          rows({ 'N · IPv4': initial.ipv4Peer, 'N · IPv6': initial.target }));
        const legend = tag('ul', '', 'w21-legend');
        const acquired = last && 'neighbors' in last.result.residual && 'arp' in last.result.residual ? last.result.residual : null;
        const entry = acquired?.neighbors.find(row => row.ip === initial.target);
        for (const line of [
          'Pennant · route source · ' + (acquired ? 'Router Advertisement' : 'No observation'),
          'Faceted socket · installed · ' + (acquired ? 'Default via ' + acquired.defaultRouters[0]!.via : 'No observation'),
          'Open shell · reply observed · ' + (acquired ? 'ARP reply and Neighbor Advertisement' : 'No observation'),
          'Local cache · ' + (entry ? entry.ip + ' · ' + entry.mac + ' · ' + entry.state : 'No observation'),
        ]) legend.append(tag('li', line));
        sheet.append(tag('h3', last ? 'Completed trial ' + last.attempt : 'Dock legend'), legend);
        if (acquired) {
          const router = reader.expansion(acquired.defaultRouters[0]!.via, 'the default router');
          if (router) sheet.append(router);
        }
        if (joined) sheet.append(tag('h3', 'Compare Neighbours'), reader.compare());
        else sheet.append(fold('The Seal’s IPv4 field sample', capture('arp.ask'), capture('arp.answer')));
        break;
      }
    }
    ctx.open(label, sheet, opener);
  }

  function activate(place: LanternPlace, verb: GuestVerb, opener: HTMLButtonElement) {
    if (disposed) return;
    const [label, speaker, question, exercise] = lanternPlaces[place];
    route.dataset['place'] = place;
    scene?.visit?.(place, verb);
    if (verb === 'walk') ctx.say(label + ' · ' + (visit?.proof && place === 'dock' ? 'Compare Neighbours.' : question));
    else if (verb === 'talk') {
      if (options.talk) options.talk(ctx, place, opener);
      else ctx.say(speaker + ' · ' + question);
    } else if (verb === 'use') predict(exercise, opener);
    else {
      studied.add(place);
      targets[place].dataset['read'] = 'true';
      see(place, opener);
    }
  }

  function marker(place: LanternPlace) {
    const label = lanternPlaces[place][0];
    const item = ctx.target(place, label, (verb, opener) => activate(place, verb, opener));
    item.classList.add('w21-pin');
    item.dataset['place'] = place;
    map.append(item);
    return [place, item];
  }
  const places = Object.keys(lanternPlaces) as LanternPlace[];
  const targets = Object.fromEntries(places.map(marker)) as LanternTargets;
  route.append(stage, header, map);
  ctx.stage.append(route);
  const scene = options.scene?.(stage, targets);
  if (visit) update();
  ctx.say(visit?.proof ? 'O21 complete. Use the friendship dock to Compare Neighbours.'
    : joined ? 'Nadia remembers you. Look at the dock to compare, or use it to earn a fresh O21.'
    : 'Help Nadia. Look at the Listening shoal, then use the Friendship dock.');
  return {
    targets, stage, log,
    get joined() { return joined; },
    get visits() { return Array.from(studied); },
    get history(): readonly Readonly<LanternRun>[] { return runs.slice(); },
    dispose() {
      if (disposed) return;
      disposed = true;
      visit?.dispose();
      scene?.dispose?.();
      route.remove();
      drafts.clear();
    },
  };
}
