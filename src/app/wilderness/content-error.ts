// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { fieldSites } from '../../state/wilderness/notebook.ts';
import type { GuestRoomId, GuestView } from './guest-room.ts';
import './content-error.css';

export function isDiagnosticRoom(id: string): id is GuestRoomId {
  return Object.hasOwn(fieldSites, id);
}

/** A failed preflight has no playable scene to return to. Keep the same controls
 * on stage after Escape. An established room keeps its scene and opener intact. */
export function showContentError({ ctx, room, visited }: GuestView, retry: () => void) {
  const { doc, stage } = ctx;
  const title = 'Fieldwork unavailable';
  const panel = doc.createElement('section');
  panel.className = 'nq-content-error';
  const message = doc.createElement('p');
  message.textContent = 'An authoring error stopped this exercise in ' + (isDiagnosticRoom(room) ? fieldSites[room].name : room)
    + '. Nothing was graded. Your notes and earlier work are unchanged.';
  panel.append(message);
  function action(label: string, run: () => void) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.onclick = () => {
      if (!panel.isConnected) return;
      ctx.close();
      run();
    };
    panel.append(button);
    return button;
  }
  const check = action('Check the scene again', retry);
  const other = doc.createElement('p');
  other.textContent = 'Or visit another stop';
  for (const id of Object.keys(fieldSites) as GuestRoomId[]) {
    if (room === id || !ctx.canVisit?.(id)) continue;
    if (!other.parentNode) panel.append(other);
    action(fieldSites[id].name, () => ctx.visit(id));
  }
  if (visited.includes(room)) {
    ctx.open(title, panel);
    return;
  }

  // The reader borrows the panel and restores focus to its original button.
  stage.append(panel);
  ctx.open(title, panel, check, () => {
    const heading = doc.createElement('h2');
    heading.textContent = title;
    panel.prepend(heading);
    stage.replaceChildren(panel);
  });
}
