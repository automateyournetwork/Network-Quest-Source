// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import underworld from '../../../content/spec001/items-introduction.json' with { type: 'json' };
import docket from '../../../content/spec002/items/hearing-docket.json' with { type: 'json' };
import type { WildernessParty } from '../../state/wilderness/party.ts';
import { appendAddressText } from './address-groups.ts';
import { addItemPicture } from './item-pictures.ts';
import './items.css';

type View = NonNullable<ReturnType<WildernessParty['inventory']>>;
const earlier = new Map([...underworld.records,docket].map(item => [item.id,item.name]));

function localClue(view: View, clue: string) {
  if (view.room !== 'spec007:W01') return clue;
  const {origin, sent} = view;
  if (sent && origin.kind === 'dead-letter') return 'Gary sent a fresh test letter on the separate link. The archive is unchanged. Compare both envelopes at his counter.';
  if (sent) return 'Gary sent the NQ letter. Your field copy lets you compare both envelopes at his counter.';
  switch (origin.kind) {
    case 'direct': return clue;
    case 'IC-E1': return 'The NQ letter from C12 comes with a sketch of the restored city span. The receipt ends at Gary’s gate. Check the onward route.';
    case 'IC-E2': return 'Birch carried the NQ letter from C12. The city span still needs attention. The receipt ends at Gary’s gate. Check the onward route.';
    case 'dead-letter': return (origin.letter === 'copy'
      ? 'The Dead Letter is an archived copy. The old receipt covers prior service only.'
      : 'The Dead Letter is a supplied example. There is no verified receipt for this letter.')
      + ' The city stays sealed. Use the separate test link at Gary’s counter.';
  }
}

/** The reader receives only a view. Even the explanations and source
 * records are local text. Opening them cannot touch the field journal. */
export function showWildernessItems(pane: HTMLElement, inventory: ReturnType<WildernessParty['inventory']>, clue: string) {
  const doc = pane.ownerDocument;
  function line(copy: string) {
    const p = doc.createElement('p');
    appendAddressText(p,copy,'nq-tool-address');
    return p;
  }
  pane.className = 'nq-wild-tools';
  if (!inventory) {
    pane.append(line('This inventory is unavailable. Return to your current expedition.'));
    return;
  }
  const { entries, total } = inventory;
  const heading = doc.createElement('h3');
  heading.textContent = 'Wilderness tools · ' + entries.length + ' of ' + total;
  const local = line(localClue(inventory,clue));
  local.className = 'nq-tool-local';
  pane.append(local,heading);
  if (!entries.length) {
    pane.append(line('Complete a field puzzle or ticket to collect a tool. Try Gary’s counter at the Outer Postern.'));
  } else {
    pane.append(line('Open a tool to study a sample. You keep every tool on replay. Each new investigation needs fresh observations.'));
    const list = doc.createElement('div');
    list.className = 'nq-tool-list';
    const rows = entries.slice().reverse().map(({ item, state }) => {
      const detail = doc.createElement('details'), summary = doc.createElement('summary');
      const topic = doc.createElement('span'), name = doc.createElement('strong');
      detail.dataset['item'] = item.id;
      detail.dataset['award'] = item.award;
      detail.dataset['state'] = state;
      const award = item.award.slice(8);
      name.textContent = item.name;
      topic.textContent = item.topic + ' · ' + (state === 'current' ? award : state === 'history'
        ? 'Kept from history · ' + award : 'Carried from an earlier save');
      summary.append(name, topic);
      addItemPicture(summary, item.id);
      const answer = doc.createElement('details'), question = doc.createElement('summary');
      question.textContent = item.question;
      answer.append(question,line(item.reading));
      const source = doc.createElement('details'), cite = doc.createElement('summary');
      cite.textContent = 'Source and sample';
      const {edition,section,reference} = item.source;
      const address = doc.createElement('p');
      address.textContent = reference;
      source.append(cite,line(edition + ' · ' + section),address,line('Sample · ' + item.caseId));
      detail.append(summary,line(item.sample),answer,source);
      list.append(detail);
      return { detail, words:[item.name,item.topic,award].join(' ').toLowerCase() };
    });
    if (entries.length > 4) {
      const label = doc.createElement('label'), find = doc.createElement('input'), result = doc.createElement('p');
      label.append('Find a tool',find);
      find.type = 'search';
      find.placeholder = 'e.g. O21';
      result.setAttribute('role','status');
      find.oninput = () => {
        const key = find.value.trim().toLowerCase().replaceAll('’',"'");
        let matches = 0;
        for (const { detail,words } of rows) {
          detail.hidden = !words.includes(key);
          if (!detail.hidden) matches++;
        }
        result.textContent = !key ? '' : matches ? 'Tools shown · ' + matches
          : 'No tools match. Clear the search to see them all.';
      };
      pane.append(label,result);
    }
    pane.append(list);
  }
  if (inventory.earlier.length) {
    const carried = doc.createElement('h3');
    carried.textContent = 'From earlier realms';
    pane.append(carried);
    for (const {itemId,quantity} of inventory.earlier) {
      const name = earlier.get(itemId) ?? itemId.split('ITEM-').at(-1)!.replaceAll('-',' ');
      pane.append(line(name + (quantity > 1 ? ' × ' + quantity : '')));
    }
  }
}
