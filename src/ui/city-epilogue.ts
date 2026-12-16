// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { CityEpilogue } from '../state/city-epilogue';
import { choiceLabel } from './campaign-progress';
import { add } from './hall-paper';
import engraving from './evening-dispatch.svg?raw';
import './city-epilogue.css';

/** One illustrated sheet for the clerk, the Postmistress and the archive.
 * All story text comes from the signed run. The engraving is decorative. */
export function printEpilogue(parent: HTMLElement, story: CityEpilogue, archived = false) {
  const { runId, number, charter, option, physical } = story;
  const sheet = add(parent,'article','','city-epilogue');
  sheet.dataset['runId'] = runId;
  sheet.dataset['verdict'] = option;
  sheet.dataset['charter'] = charter;
  const run = (archived ? 'Retired run ' : 'City run ') + number;
  sheet.setAttribute('aria-label','Epilogue · ' + run + ' · ' + choiceLabel(option));
  const left = add(sheet,'div','','dispatch-story');
  add(left,'div','The Evening Dispatch · ' + run,'dispatch-mast');
  const image = add(left,'div','','dispatch-art');
  image.innerHTML = engraving;
  add(left,'h3',choiceLabel(option));
  add(left,'p',story.scene);
  add(left,'p',story.voice,'dispatch-voice');

  const right = add(sheet,'div','','dispatch-record');
  add(right,'h3',choiceLabel(charter) + ' · Signed verdict');
  add(right,'p',story.journey);
  if (story.repair) add(right,'p',story.repair,'dispatch-repair');
  add(right,'p',story.ruling);
  if (story.jack) add(right,'p','The messenger at ' + story.jack +
    ' received the gateway’s directed ARP reply. C5 saw zero copies of the VLAN 10 broadcast.');
  add(right,'p',story.duty);
  if (!archived && story.replay) add(right,'p',story.replay);
  add(right,'small','C11 · Attempt ' + story.attempt + ' · Configuration ' + story.configuration + ' · Step ' + story.step);
  if (physical) {
    const note = add(left,'p','','dispatch-duty');
    add(note,'strong','Underworld ' + physical.outcome + ' · ' + physical.route + ' ');
    note.append(physical.note);
  }
  return sheet;
}
