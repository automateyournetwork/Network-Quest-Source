// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
/** Use the same reading preference as the Underworld, including after
 * re-entry. The isolated diagnostic still follows the operating system. */
export function lessMotion(node: HTMLElement | Document, system: boolean) {
  const frame = node instanceof Document ? node.querySelector<HTMLElement>('.nq-expedition .nq-game')
    : node.closest<HTMLElement>('.nq-game');
  const choice = frame?.dataset['motion'];
  return choice === 'on' || (choice !== 'off' && system);
}
