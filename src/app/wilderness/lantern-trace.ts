// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { LanternEvent, LanternResult } from '../../domain/network/ndp.ts';
import type { LanternReader } from './lantern-reader.ts';
import type { LanternExercise } from './lantern-trials.ts';

export interface LanternRun {
  readonly exercise: LanternExercise;
  readonly attempt: number;
  readonly choices: HTMLElement;
  readonly result: LanternResult;
  step: number;
  completed: boolean;
}

const correction: Record<string, string> = {
  'arp-is-ipv4-only': 'Compare the Seal’s IPv4 request with Nadia’s ICMPv6 solicitation on this link.',
  'lookup-needs-target-group': 'Take N’s last three bytes to the listening shoal. Check which group they fit.',
  'take-low-32-of-group': 'The Ethernet press takes four bytes from the group. Check the two fixed teeth first.',
  'inspect-solicited-NA': 'Open the answer shell. Read the IPv6 destination and the solicited flag in the ordinary reply.',
  'wait-for-DAD': 'Compare the tentative address with the moment the final wait ends.',
  'dhcpv6-has-no-router-lifetime-here': 'Find the router lifetime in the advertisement. DHCPv6 never supplies that lifetime here.',
  'M-takes-precedence-over-O': 'When M is set, O adds no new requirement.',
  'O-alone-signals-other-information': 'With M clear, O signals other information. It offers no address lease.',
  'M-does-not-cancel-A': 'A is a separate prefix flag. M does not cancel it.',
  'L-alone-does-not-enable-slaac': 'L marks an on-link prefix. Inspect A separately for address formation.',
  'inspect-A': 'Inspect A in the prefix option to see whether H can form an address.',
  'inspect-M-and-O': 'Check M first, then O if M is clear.',
  'other-information-does-not-install-a-default': 'Find the lifetime for the default router in the RA.',
  'check-router-lifetime': 'Read the router lifetime separately from both prefix lifetimes.',
  'zero-removes-default': 'Zero withdraws this default. The prefix has a separate lifetime.',
  'test-still-running': 'The address must wait until the full duplicate check finishes.',
  'address-already-in-use': 'Another host claimed the same full address. H must leave it unassigned.',
  'unopposed-after-final-wait': 'The final wait passed without a competing claim for that full address.',
  'trusted-address-cannot-authorize-port': 'Trust belongs to the ingress port. A familiar address on its own grants nothing.',
  'check-host-and-switch-separately': 'Compare the switch decision with H’s own checks.',
  'reports-have-distinct-families': 'Compare the IPv6 listener report and its IPv4 counterpart.',
  'igmp-cannot-filter-ipv6': 'Check the IPv6 switch table and include the router port. IGMP cannot filter IPv6.',
  'mld-cannot-filter-ipv4': 'Check the IPv4 switch table and include the router port. MLD cannot filter IPv4.',
  'stale-is-usable': 'STALE still holds a usable address. Check when the local send occurred.',
  'last-wait-not-over': 'After the third probe, allow time for an answer before removing the mapping.',
  'check-confirmation-and-timers': 'Compare incoming confirmation with the next probe deadline. The last probe has a wait too.',
};

export function showTrace(reader: LanternReader, run: LanternRun, visit: (event: LanternEvent) => void, retry: () => void,
  finish?: () => boolean) {
  const { tag, button, eventView, rows, fold } = reader;
  const { events, outcome, residual } = run.result;
  const last = events.length - 1;
  const paper = tag('div', '', 'w21-sheet');
  const heading = tag('p');
  heading.setAttribute('role', 'status');
  const controls = tag('div', '', 'w21-actions');
  const evidence = tag('div');
  const previous = button('Previous', () => go(run.step - 1));
  const next = button('Next observation', () => go(run.step + 1));
  const skip = button('Skip to verdict', () => go(last));
  const replay = button('Replay', () => go(0));
  const fresh = button('Try again', retry);
  controls.append(previous, next, skip, replay, fresh);
  paper.append(heading, controls, evidence, fold('Your prediction', run.choices));
  function go(at: number) {
    if (!paper.isConnected || at < 0 || at > last) return;
    // Only the first arrival at an earned verdict may file it. A refused
    // installation leaves the cursor before the join and all media silent.
    if (at === last && !run.completed && finish && !finish()) return;
    run.step = at;
    draw();
    visit(events[at]!);
  }

  function draw() {
    const at = run.step, event = events[at]!, end = at === last;
    const focus = controls.ownerDocument.activeElement;
    previous.disabled = replay.disabled = at === 0;
    skip.disabled = next.disabled = !last || end;
    fresh.hidden = !end || !!finish;
    const label = 'Trial ' + run.attempt + ' · Step ' + (at + 1) + ' of ' + events.length;
    evidence.replaceChildren();
    if (!end) {
      heading.textContent = label + ' · ' + reader.eventName(event);
      evidence.append(eventView(event));
    } else {
      run.completed = true;
      const result = outcome === 'authoring-error' ? 'Trial unavailable' : outcome === 'rejected' ? 'Try another prediction'
        : residual.proof.length ? 'O21 · Compare Neighbours unlocked' : 'Prediction matched';
      heading.textContent = label + ' · ' + result;
      if (outcome === 'rejected') evidence.append(tag('p', correction[run.result.reason] ?? 'Check each observation against your prediction.'));
      if (outcome === 'authoring-error') evidence.append(tag('p', 'This setup could not run. Your earlier trials are safe.'));
      if (run.exercise === 'teach') {
        const comparison = events.find(step => step.type === 'comparison.visible');
        if (comparison?.type === 'comparison.visible') {
          evidence.append(tag('p', 'N replied on this link. A frame left H. Delivery beyond the link is still unverified.'),
            reader.compare(), tag('h3', 'show ipv6 neighbors'), rows(comparison.card));
        }
      }
      evidence.append(eventView(event));
      const trail = fold('All observations in order');
      for (const step of events) trail.append(fold(reader.eventName(step), eventView(step)));
      evidence.append(trail, fold('State after the trial', rows(residual)));
    }
    if (focus instanceof HTMLButtonElement && controls.contains(focus) && (focus.disabled || focus.hidden)) {
      (end ? fresh.hidden ? replay : fresh : next).focus();
    }
  }
  draw();
  return paper;
}
