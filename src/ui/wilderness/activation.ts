// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

/** Bind a consequential button to a single, fresh native activation.
 * Enter normally clicks on keydown, before a hold can be detected. Wait
 * for this button's matching release, cancelling on repeat or focus loss.
 * A native assistive action can click directly without any key or pointer.
 * No timeout or speed threshold is involved. The caller must still check
 * the current proposal, visit, rights and account at the point of use. */
export function onExplicitActivation(button: HTMLButtonElement, act: (detail: 0 | 1, trigger?: MouseEvent) => void) {
  let key: string | null = null;
  let pointer: number | null = null;
  let released = false;
  function reset() {
    key = pointer = null;
    released = false;
  }
  const available = () => button.isConnected && !button.matches(':disabled')
    && !button.closest('[inert],[hidden],dialog:not([open])');
  button.addEventListener('blur', reset);
  button.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const start = event.isTrusted && !event.defaultPrevented && !event.repeat && !event.isComposing
      && !event.metaKey && !event.ctrlKey && !event.altKey && key === null && pointer === null;
    event.preventDefault();
    reset();
    if (start) key = event.key;
  });
  button.addEventListener('keyup', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const activate = event.isTrusted && !event.defaultPrevented && !event.isComposing && event.key === key
      && !event.repeat && button.ownerDocument.activeElement === button;
    event.preventDefault();
    reset();
    if (activate && available()) act(0);
  });
  button.addEventListener('pointerdown', event => {
    reset();
    if (event.isTrusted && event.isPrimary && event.button === 0) pointer = event.pointerId;
  });
  button.addEventListener('pointerup', event => {
    released = event.isTrusted && event.isPrimary && event.button === 0 && pointer === event.pointerId;
  });
  button.addEventListener('pointercancel', reset);
  button.addEventListener('click', event => {
    const activate = event.isTrusted && !event.defaultPrevented && key === null
      && (event.detail === 0 && pointer === null || event.detail === 1 && released);
    event.preventDefault();
    reset();
    if (activate && available()) act(event.detail === 0 ? 0 : 1, event);
  });
}

/** Firefox touch can report two successive taps as two first clicks.
 * Keep the new action away from the finger that opened the warning.
 * Read bounds after Back takes focus, including any scroll it caused.
 * A centered dialog grows in both directions. Leave at least a target's
 * radius clear even there, with ordinary scrolling on a short viewport. */
export function separateConfirmation(button: HTMLButtonElement, trigger?: MouseEvent) {
  if (!trigger?.isTrusted || trigger.detail === 0) return;
  const { clientX: x, clientY: y } = trigger;
  const radius = 24;
  const rect = button.getBoundingClientRect();
  if (x < rect.left - radius || x > rect.right + radius || y < rect.top - radius || y > rect.bottom + radius) return;
  const gap = Math.ceil((y + radius - rect.top + 4) * 2);
  const before = parseFloat(getComputedStyle(button).marginBlockStart) || 0;
  button.style.marginBlockStart = (before + gap) + 'px';
}
