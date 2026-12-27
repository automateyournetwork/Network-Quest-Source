// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

/** One published room reading. `to` waits for a value, `from` also requires
 * the step before it. `changed` accepts any new value and `grows` only a
 * higher count, so clearing a trial can never sound like a new event. */
export interface Trigger {
  readonly key: string;
  readonly from?: string;
  readonly to?: string;
  readonly changed?: boolean;
  readonly grows?: boolean;
}

export function crossed({ from, to, changed, grows }: Trigger, before: string | undefined, after: string | undefined) {
  if (before === after || after === undefined) return false;
  if (grows) return Number(after) > Number(before ?? 0);
  if (changed) return before !== undefined || after !== '';
  return after === to && (from === undefined || before === from);
}

/** Watch the attributes a mounted room already shows on its own section. The
 * state found on arrival is history. Later differences are observations. */
export function observe(stage: HTMLElement, triggers: readonly Trigger[], seen: (matches: boolean[]) => void) {
  const keys = [...new Set(triggers.map(t => t.key))];
  const find = () => Array.from(stage.children).find(child => child.localName === 'section') as HTMLElement | undefined;
  const read = (room: HTMLElement | undefined) => new Map(keys.map(key => [key, room?.dataset[key]]));
  let room = find();
  let last = read(room);
  const watcher = new MutationObserver(() => {
    const current = find();
    const next = read(current);
    const before = last;
    const same = current === room;
    room = current;
    last = next;
    // A room rebuilt after an error starts again from what it already shows.
    if (!same) return;
    const matches = triggers.map(t => crossed(t, before.get(t.key), next.get(t.key)));
    if (matches.includes(true)) seen(matches);
  });
  watcher.observe(stage, { childList: true, subtree: true, attributes: true, attributeFilter: keys.map(key => 'data-' + key) });
  return () => watcher.disconnect();
}
