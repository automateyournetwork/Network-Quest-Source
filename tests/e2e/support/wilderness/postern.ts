// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { GuestTools } from '../../../../src/app/wilderness/guest-room.ts';
import { enterPostern, returnPostern } from '../../../../src/state/wilderness/postern.ts';
import type { CampaignState } from '../../../../src/state/types.ts';
import compact from '../../../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import records from '../../../fixtures/spec007/T052/records.json';

// Fixed, synthetic guest inputs only. postern-records.test.ts reproduces the
// four captures with the released instruments. Neither URL nor storage is read.
const samples = [
  ['span', 'IC-E1', 'The Bailiff filed a handover after the span was restored.', records.span],
  ['courier', 'IC-E2', 'The Seal filed a handover over Birch. The missing span still needs work.', records.courier],
  ['maximum', 'O08 only', 'The old city ledger carries an O08 stamp without a letter receipt.', compact],
  ['unfiled', 'Unfiled', 'The gateway received the letter. The desk still has the loose receipt.', records.unfiled],
  ['isolation', 'IC-E3', 'The city is isolated. An earlier signed IC-E1 survives in this adventure’s archive.', records.isolation],
] as const;
const note = 'Guest diagnostic · Sample records only. No save changes.';
const spare = 'The Spare Road · The city span is restored. The next hop still needs testing.';
const courier = 'The Last Courier · Birch carried the letter. The missing city span still needs work.';

export const tools: GuestTools = {
  door({ room, ctx }, opener, { trip, cross, resume }) {
    const { doc } = ctx;
    function text(line: string) {
      const p = doc.createElement('p');
      p.textContent = line;
      return p;
    }
    function action(label: string, press: () => void) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.onclick = () => { if (button.isConnected) press(); };
      return button;
    }
    function show(title: string, ...parts: HTMLElement[]) {
      const pane = doc.createElement('div');
      pane.className = 'nq-guest-door';
      pane.append(text(note), ...parts);
      ctx.open(title, pane, opener);
    }
    if (trip) {
      const span = trip.origin === 'IC-E1';
      const source = (span ? records.span : records.courier) as unknown as CampaignState;
      const title = trip.origin + ' · Postern door';
      const back = () => {
        const result = returnPostern(source, trip, 'spec007:' + room);
        if (!result.ok) {
          show(title, text(result.message), action('Resume visitor fieldwork', ctx.close));
          return;
        }
        resume();
        show('C12 · Wilderness Postern',
          text('You are back at the C12 handover desk. The Postmistress keeps the original receipt.'),
          text('Safe arrival · ' + result.destination.safePositionId), action('Resume guest fieldwork', ctx.close));
      };
      if (room !== 'W01') {
        show(title, text('The return road starts at the Outer Postern. Visit W01 and open the door again.'),
          action('Visit W01', () => ctx.visit('W01')));
        return;
      }
      const controls = [action('Return to C12', back)];
      // The shutdown replay actually retired this span run. Compare it without
      // replacing the suspended adventure or leaving the active field visit.
      if (span) controls.push(action('Check return after IC-E3', () => {
        const replay = returnPostern(records.isolation as unknown as CampaignState, trip);
        show('IC-E3 · Return check', text('A separate replay of this visit ended in isolation.'),
          text(replay.ok ? 'Unexpected return in this sample.' : replay.message), action('Resume visitor fieldwork', ctx.close));
      }));
      show(title, text(span ? spare : courier), ...controls);
      return;
    }

    function choose(index = 0) {
      const select = doc.createElement('select');
      const label = doc.createElement('label');
      label.append('City record ', select);
      for (const [value, name] of samples) select.add(new Option(name, value));
      select.selectedIndex = index;
      const description = text(samples[index]![2]);
      description.setAttribute('aria-live', 'polite');
      select.onchange = () => { description.textContent = samples[select.selectedIndex]![2]; };
      show('Postern door', label, description, action('Try the Postern', () => {
        const choice = select.selectedIndex;
        const source = samples[choice]![3] as unknown as CampaignState;
        const checked = enterPostern(source);
        const again = action('Choose another record', () => choose(choice));
        if (!checked.ok) {
          show('Postern closed', text(checked.message), again);
          return;
        }
        function leaveDesk() {
          const current = enterPostern(source);
          if (!current.ok) show('Postern closed', text(current.message), again);
          else if (!cross(current.trip)) show('Fieldwork unavailable',
            text('The Outer Postern could not open. Your notes and earlier work are unchanged.'),
            action('Check the scene again', leaveDesk), action('Choose another record', () => choose(choice)));
        }
        show('C12 · Wilderness Postern', text(checked.trip.origin === 'IC-E1' ? spare : courier),
          text('The Postmistress shows you the receipt. “Gary has the letter. Where will it go next?”'),
          text('This visit keeps its own notes. Use the Postern door again at W01 to return.'),
          action('Cross to W01', leaveDesk), again);
      }));
    }
    choose();
  },
};
