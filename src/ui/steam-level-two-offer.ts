// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { SteamEdition } from './steam-edition';

/**
 * The Steam edition's Level 2 offer. It appears only in the scenic view of a paid Iron City room (C04-C12) and has one
 * job: send the player to the Steam store page of the Level 2 downloadable content. It never mentions a price (Steam
 * shows the owner's regional price on its own page), never opens a browser or a Stripe checkout, and offers the
 * purchase action only while Steam names an account and a configured DLC the account does not own.
 */
export function mountSteamLevelTwoOffer(host: HTMLElement, steam: SteamEdition) {
  const doc = host.ownerDocument;
  const intro = doc.createElement('p'), status = doc.createElement('p');
  status.setAttribute('role', 'status');
  const license = steam.levelTwo();
  intro.textContent = 'Level 2 · Iron City is downloadable content for Network Quest on Steam. Rooms C01 to C03 stay free. Owning Level 2 opens the instruments, lessons and decisions from the Seal’s Quay onward.';
  host.append(intro);
  if (license === 'not-owned') {
    const action = doc.createElement('button');
    action.type = 'button'; action.textContent = 'Purchase on Steam';
    const note = doc.createElement('p');
    note.textContent = 'This opens the Steam overlay on the Level 2 store page. Steam handles payment, refunds and your library. When Steam lists Level 2 as owned, this room opens by itself.';
    action.onclick = async () => {
      action.disabled = true;
      status.textContent = 'Opening the Steam store…';
      const result = await steam.openLevelTwoStore();
      action.disabled = false;
      status.textContent = ({
        ok: 'The Steam overlay is open on the Level 2 store page. Return here when you are done.',
        owned: 'Steam already lists Level 2 as owned. This room opens in a moment.',
        'overlay-disabled': 'The Steam overlay is turned off. Open Network Quest in your Steam library and look for its Level 2 downloadable content.',
        session: 'The Steam account changed. Check the active Steam session and try again.',
        unavailable: 'The Steam store could not be opened from here. Open Network Quest in your Steam library and look for its Level 2 downloadable content.',
      } as const)[result.code];
    };
    host.append(note, action);
  } else {
    // No Steam account or no Level 2 offer configured in this build (for example, the local package): sightseeing only.
    const note = doc.createElement('p');
    note.textContent = 'Level 2 unlocks with an active Steam account that owns it. Start Network Quest from Steam to buy or unlock it. Nothing you see here changes your adventure.';
    host.append(note);
  }
  host.append(status);
}
