// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { createWildernessAccess, type WildernessRights } from '../../state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../state/wilderness/campaign-types.ts';
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { createAccountReplay, installWildernessReplay, type RestartHost } from '../../state/wilderness/replay.ts';
import type { TravelDestination } from '../../state/wilderness/transition.ts';
import type { AuthProvider } from '../../state/types.ts';
import { createWildernessSlot, type SlotRequest } from '../../ui/wilderness/slot.ts';
import type { WildernessAccountHost } from './account.ts';
import { showContentError } from './content-error.ts';
import type { GuestContext, GuestView } from './guest-room.ts';

/** Open the register from a safe connected walk. A guest has no account transport. A signed-in player on a
 * service that saves Level 3 can load, save, import or replace, and a bound expedition records its returns and
 * replays on the account. The host owns the old scene until a complete arrival is ready. */
export function openGuestRegister(ctx: GuestContext, opener: HTMLElement, host: RestartHost, account?: WildernessAccountHost) {
  const replay = account && createAccountReplay(host, account.accord);
  const register = createWildernessSlot(ctx.doc, {
    current: host.current, rights: host.rights, access: host.access,
    account: account ? account.account : () => ({ kind: 'guest' }), close: ctx.close,
    ...(account && replay && { signIn: (provider: AuthProvider) => account.signIn(provider),
      boundToTab: () => account.accord.boundToTab?.() === true, forgetReview: account.forgetReview,
      submit: (request: SlotRequest, signal: AbortSignal, progress: (received: number, parts: number) => void) =>
        request.action === 'return' || request.action === 'replay' ? replay(request, signal) : account.submit(request, signal, progress) }),
    installGuest(candidate, expected, action) {
      if (!installWildernessReplay(host, candidate, expected, action)) return false;
    },
  });
  const page = ctx.doc.createElement('div'), notice = ctx.doc.createElement('p'), cancel = ctx.doc.createElement('button');
  notice.setAttribute('role', 'status');
  cancel.type = 'button';
  cancel.textContent = 'Cancel sign-in';
  cancel.hidden = true;
  cancel.onclick = () => account?.cancelSignIn();
  page.append(notice, cancel, register.element);
  const refresh = () => {
    if (!account) return;
    const state = account.account();
    notice.textContent = account.signing && state.kind === 'guest' ? 'Check the provider window. Your expedition stays in this tab.'
      : account.notice || (state.kind === 'signed' && account.unsupported() ? 'This service does not save Level 3 yet. Your expedition stays in this tab. Saving the earlier levels without it would lose it, so nothing is saved.' : '');
    cancel.hidden = !(account.signing && state.kind === 'guest');
    register.refresh();
  };
  const stop = account?.subscribe(refresh);
  if (account) refresh();
  ctx.open('Your expedition', page, opener, () => { stop?.(); register.dispose(); }, false, register.requestClose);
}

interface Scene {
  activate(): void;
  discard(): void;
}
interface GuestStage {
  readonly root: HTMLElement;
  readonly host: FieldworkHost;
  readonly rights: () => WildernessRights;
  mount(container: HTMLElement, field: FieldworkHost, roomId: string,
    fail: (view?: GuestView, retry?: () => void) => void): Scene;
  publish(dispose: () => void): void;
}

/** Mount off screen against an isolated, read-only view. The new room
 * gets the live adventure only after the final travel and access checks. */
export function stageGuestRestart(snapshot: WildernessSnapshot, destination: TravelDestination,
  { root, host, rights, mount, publish }: GuestStage) {
  const access = createWildernessAccess(() => ({ snapshot, activity: destination.activity }), rights);
  let state: 'staging' | 'live' | 'failed' = 'staging';
  function fail(view?: GuestView, retry?: () => void) {
    if (state === 'staging') state = 'failed';
    else if (state === 'live' && view && retry) showContentError(view, retry);
  }
  const field: FieldworkHost = {
    get access() { return state === 'live' ? host.access : access; },
    current() { return state === 'live' ? host.current() : state === 'staging' ? snapshot : null; },
    replace(expected, next) {
      if (state !== 'live') { fail(); return false; }
      return host.replace(expected, next);
    },
  };
  if (access.play?.roomId !== destination.roomId) return null;
  const container = root.ownerDocument.createElement('div');
  const scene = mount(container, field, destination.roomId, fail);
  let discarded = false;
  const discard = () => {
    if (discarded) return;
    discarded = true;
    state = 'failed';
    scene.discard();
  };
  const size = 'select[aria-label="Text size"]';
  const scale = container.querySelector<HTMLSelectElement>(size);
  const stage = container.querySelector<HTMLElement>('.nq-guest-stage');
  const shared = container.querySelector('.nq-expedition-settings');
  if (!field.current() || (!scale && !shared) || stage?.dataset['room'] !== destination.roomId.slice(-3)
    || !stage.querySelector('.nq-guest-target')) {
    discard();
    return null;
  }
  return { destination, discard, install() {
    if (state !== 'staging') return false;
    if (scale) {
      scale.value = root.querySelector<HTMLSelectElement>(size)?.value ?? '100';
      scale.dispatchEvent(new Event('change'));
    }
    if (root.querySelector('.nq-room-mode[aria-pressed="true"]')) {
      container.querySelector<HTMLButtonElement>('.nq-room-mode[aria-pressed="false"]')?.click();
    }
    state = 'live';
    publish(discard);
    root.replaceChildren(...container.childNodes);
    scene.activate();
    return true;
  } };
}
