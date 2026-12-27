// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { maskStation, runRipTrial } from '../../domain/network/rip.ts';
import type { QuestPage } from './quest.ts';

/** The grate controls RIP output to hosts. Both transit directions remain active. */
export function passivePond(): QuestPage | null {
  function check(value: string[]): QuestPage | null {
    const trial = runRipTrial('villages', maskStation(), { type: 'predict', field: 'passive-R-export', value });
    const news = trial.events.find(e => e.type === 'update.sent' && e['direction'] === 'RL');
    const exported = trial.events.find(e => e.type === 'answer.checked')?.['correct'];
    if (!news || !trial.residual['connectedUnchanged'] || !Array.isArray(exported) || exported.length !== 1) return null;
    const report = [
      news.t + ' s · R sends ' + exported[0] + ' from ' + news['source'] + ' to ' + news['destination'] + ' over the transit link.',
      'Passive stops updates out toward hosts. Their subnet stays connected and can still be advertised to the other router.',
    ];
    if (trial.outcome === 'rejected') return { heading: 'The reed catches a copy',
      lines: value.length ? ['L already has 172.16.1.0/24 on its own bank.', ...report] : report };
    if (trial.outcome !== 'accepted') return null;
    const walks = trial.events.filter(e => e.type === 'route.walk');
    if (walks.length !== 2 || !walks.every(e => e['delivered'] === true)) return null;
    const follow = (first: number): QuestPage => {
      const trip = (i: number) => walks[i]!['source'] + ' → ' + walks[i]!['destination'] + ' · Route reaches the far pond.';
      return { heading: 'One boat across', lines: [trip(first), 'Send the lantern boat back. A route in one direction only gets half the crew home.'],
        actions: { 'Check the return': () => ({ complete: true, heading: 'Quiet on both banks', lines: [
          trip(first), trip(1 - first), 'The routers still trade both /24s. The host links stay quiet. These route walks check network paths only.',
          'The prince tiptoes off in his slippers. Behind him, a tadpole snores loud enough to shake the grate.',
        ] }) } };
    };
    return { heading: 'Send out the lantern boat', lines: [...report, 'Check the two routes. Pick either pond to start.'],
      actions: { 'Leave from L': () => follow(0), 'Leave from R': () => follow(1) } };
  }
  function grate(passive: boolean): QuestPage | null {
    const sample = maskStation();
    sample.config.passiveHost = passive;
    const trial = runRipTrial('villages', sample, { type: 'predict', field: 'host-facing-output', value: false });
    const banks = trial.events.filter(e => e.type.startsWith('host.'));
    if (banks.length !== 2 || !banks.every(e => e['connected'] === true)) return null;
    const report = banks.map(e => e['observer'] + ' · ' + e['interface'] + ' · Connected · '
      + (e.type === 'host.silent' ? 'RIP silent toward hosts' : 'RIP output enabled toward hosts'));
    if (trial.outcome === 'rejected') return { heading: 'Two small splashes', lines: [...report,
      'The open grates allow announcements toward the hosts. Try passive mode on both host interfaces.',
    ] };
    if (trial.outcome !== 'accepted') return null;
    return { heading: 'Listen on the crossing', lines: [...report,
      'Both transit interfaces are still active. R advertises its connected pond across the crossing with its mask. Which route should L learn from R?',
    ], actions: {
      'No route': () => check([]),
      'R’s pond · 172.16.2.0/24': () => check(['172.16.2.0/24']),
      'L’s pond · 172.16.1.0/24': () => check(['172.16.1.0/24']),
    } };
  }
  return { heading: 'Set the reed grates', lines: [
    'W08 · Separate working RIPv2 map. L has 172.16.1.0/24. R has 172.16.2.0/24. The routers exchange routes across 10.0.0.0/30. Summaries are off and the settings match.',
    'RIP output is enabled toward both ponds. A passive host interface can keep the update horn quiet there. Leave the crossing open.',
  ], actions: {
    'Lower both grates · Passive': () => grate(true),
    'Lift both grates · Output enabled': () => grate(false),
  } };
}
