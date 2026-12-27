// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { forkStart, maskStation, ripTransport, runRipTrial, type RipAction, type RipResult } from '../../domain/network/rip.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { danceCard, paths, updates } from './masquerade-reader.ts';
import { foldingTable } from './masquerade-practice.ts';
import { practiceButton } from './practice.ts';

const modes = {
  summy: 'Manual summary', components: 'Separate invitations', auto: 'Automatic summary', fallback: 'Admit the broad route',
  pond: 'Close the grate', enabled: 'Lift the grate',
  horn: 'Native RIPv2', compatibility: 'Compatibility broadcast', version: 'Version 1 receiver',
  roulette: 'Send both left', right: 'Send both right',
};
type Mode = keyof typeof modes;
type Station = 'summy' | 'pond' | 'horn' | 'roulette';
const controls: Record<Station, Mode[]> = {
  summy: ['summy','components','auto','fallback'], pond: ['pond','enabled'],
  horn: ['horn','compatibility','version'], roulette: ['roulette','right'],
};
const titles = {
  summy: 'Summy’s workbench', pond: 'The Passive Pond', horn: 'The invitation horn', roulette: 'The middle lord’s roulette',
};
type Guess = Extract<RipAction, { type: 'predict' }>;
type Exercise = { prompt: string; choices: [string,string][]; grade(value: string): Guess; explain: string };
const yesNo: [string,string][] = [['yes','Yes'], ['no','No']];
const prefixes: Record<string, string[]> = {
  manual: ['172.16.2.0/23'], components: ['172.16.2.0/24','172.16.3.0/24'], major: ['172.16.0.0/16'],
  right: ['172.16.2.0/24'], removed: [],
};
function exercise(mode: Mode): Exercise {
  switch (mode) {
    case 'summy':
    case 'components': return {
      prompt: 'Summy adds 172.16.3.0/24 beside R’s 172.16.2.0/24. ' + (mode === 'summy'
        ? 'Fold these into one exact announcement at R’s boundary.' : 'Leave the two announcements unfolded.'),
      choices: ['major','manual','components'].map(key => [key, prefixes[key]!.join(' and ')]),
      grade: value => ({ type: 'predict', field: 'R-export', value: prefixes[value]! }),
      explain: 'The two /24s are adjacent and aligned. The manual /23 covers exactly those two. A /16 would also cover the other village.',
    };
    case 'auto':
    case 'fallback': return {
      prompt: 'Original villages · Each router receives a 172.16.0.0/16 summary and ' + (mode === 'auto'
        ? 'filters it out.' : 'admits it this time.') + ' There is no default route. Can both guests reach the opposite village?',
      choices: yesNo,
      grade: value => ({ type: 'predict', field: 'bidirectional', value: value === 'yes' }),
      explain: mode === 'auto' ? 'Our local rule rejects the remote /16. Without another match each journey stops at home.'
        : 'Each guest crosses using the admitted /16. At the far end the connected /24 wins by longest match. The missing /24 in the update alone cannot prove a drop.',
    };
    case 'pond': return {
      prompt: 'Both host interfaces are passive. What does R advertise over the active transit link toward L?',
      choices: [['removed','Nothing'], ['right','172.16.2.0/24'], ['major','172.16.0.0/16']],
      grade: value => ({ type: 'predict', field: 'passive-R-export', value: prefixes[value]! }),
      explain: 'Passive keeps announcements off the host link. Its subnet stays connected and R still advertises it to L.',
    };
    case 'enabled': return {
      prompt: 'Lift the grate. With passive mode off, can the routers send updates toward the hosts?',
      choices: yesNo,
      grade: value => ({ type: 'predict', field: 'host-facing-output', value: value === 'yes' }),
      explain: 'The host interfaces can now send routing announcements. The village networks stay connected in either mode.',
    };
    case 'horn':
    case 'compatibility': return {
      prompt: 'Which destination hears the horn in ' + (mode === 'horn' ? 'native RIPv2?' : 'explicit broadcast compatibility mode?'),
      choices: [[ripTransport.villages.broadcast,'255.255.255.255 · Broadcast'], [ripTransport.villages.nativeV2,'224.0.0.9 · Multicast']],
      grade: value => ({ type: 'predict', field: 'v2-destination', value }),
      explain: 'Native RIPv2 multicasts to 224.0.0.9 here. Compatibility mode can send a version 2 update by broadcast instead.',
    };
    case 'version': return {
      prompt: 'R accepts only version 1. L sends version 2 with a mask and a matching setting. What does R report?',
      choices: [['none','Accepted'], ['version-disabled','Version refused'], ['authentication-mismatch','Authentication mismatch']],
      grade: value => ({ type: 'predict', field: 'LR-refusal', value }),
      explain: 'R refuses the version before evaluating the match. A matching setting cannot enable a version.',
    };
    case 'roulette':
    case 'right': return {
      prompt: 'Three-router variant · M learns two equal /16s. This wheel sends both guests ' + (mode === 'right' ? 'right' : 'left')
        + '. Each edge knows only its own village. Which village is unreachable from M?',
      choices: [['none','Neither'],['L','L · 172.16.1.0/24'],['R','R · 172.16.2.0/24'],['both','Both']],
      grade: value => ({ type: 'predict', field: 'unreachable-village', value }),
      explain: 'The two equal summaries hide the difference between the estates. The wheel uses a fixed tie choice for this trial.',
    };
  }
}

function predict(mode: Mode, action: Guess) {
  if (mode === 'roulette' || mode === 'right') {
    const side = mode === 'right' ? 'R' : 'L';
    return runRipTrial('fork', forkStart(side, side), action);
  }
  const start = maskStation(mode === 'summy' ? 'manual-R' : mode === 'auto' || mode === 'fallback' ? 'auto' : 'none');
  if (mode === 'version') start.config.receiveOnly.R = 1;
  if (mode === 'compatibility') start.config.compatibility = true;
  if (mode === 'enabled') start.config.passiveHost = false;
  const profile = mode === 'summy' || mode === 'components' ? 'summy' : mode === 'fallback' ? 'fallback' : 'villages';
  return runRipTrial(profile, start, action);
}

function observations(doc: Document, station: Station, trial: RipResult) {
  if (station === 'roulette') {
    const installed = trial.events.filter(e => e.type === 'update.installed').at(-1)!;
    const choices = installed['paths'] as { via: string; metric: number }[];
    return [table(doc, 'M · Equal summaries at ' + installed.t + ' s', ['Prefix','Next hop','Metric'],
      choices.map(row => [String(installed['prefix']), row.via, String(row.metric)])), paths(doc, trial)];
  }
  const rows = [updates(doc, trial)];
  if (station === 'pond') rows.unshift(table(doc, 'Host-facing interfaces', ['Router','Connected subnet','RIP announcements'],
    trial.events.filter(e => e.type.startsWith('host.')).map(e =>
      [String(e['observer']), String(e['interface']), e.type === 'host.silent' ? 'Silent' : 'Output enabled'])));
  if (station === 'summy') rows.push(paths(doc, trial));
  return rows;
}

// Each optional station owns an isolated trial. None receives a campaign handle.
export function station(ctx: GateContext, opener: HTMLElement, place: Station | 'card') {
  const { doc } = ctx;
  if (place === 'card') {
    const trial = runRipTrial('villages', maskStation(), { type: 'inspect' });
    desk(ctx, opener, 'An empty arrow', 'Dance card · RFC 2453 §4.4', trial.outcome === 'observed'
      ? [paragraph(doc, 'Lift the paper arrow. A next hop of 0.0.0.0 points back to the router that sent this update. It is a next-hop field, distinct from a default route.'),
        danceCard(doc, trial.events), updates(doc, trial)] : [paragraph(doc, 'The dance card could not be read.')]);
    return;
  }
  const activity = place, title = titles[place], heading = 'Untimed practice · No objective credit';
  const pages = controls[place];
  function show(mode: Mode) {
    const { prompt, choices, grade, explain } = exercise(mode);
    function menu() {
      return pages.filter(id => id !== mode).map(id => hallButton(doc, modes[id], () => show(id)));
    }
    const extras = place === 'summy' ? [practiceButton(ctx, opener, 'W08', foldingTable)] : [];
    desk(ctx, opener, title, heading, [...extras, paragraph(doc, modes[mode]), ...menu()], {
      prompt, fields: [question('prediction','Your choice', ...choices)], sendLabel: 'Check the invitation',
      onSend(a) {
        const trial = predict(mode, grade(a['prediction']!));
        const ok = trial.outcome === 'accepted', graded = ok || trial.outcome === 'rejected';
        const line = graded ? ok ? 'Prediction confirmed.' : 'Check your prediction.' : 'The invitation could not be read.';
        desk(ctx, opener, title, heading, [paragraph(doc, modes[mode] + ' · ' + line),
          ...(graded ? [paragraph(doc, explain), ...observations(doc, activity, trial)] : []),
          hallButton(doc, 'Try again', () => show(mode)), ...menu()]);
      },
    });
  }
  show(place);
}
