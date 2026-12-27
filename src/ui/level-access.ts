// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { EpisodePreviewOptions } from '../app/episode-preview';
import type { GameApi } from '../services/game-api';
import type { createSaveDialogsController } from './save-dialogs';
import { containWindowTab, preventHeldActivation } from './accessibility';
import { journeyStrip } from './campaign-controls';

type WebOffer = NonNullable<Extract<EpisodePreviewOptions, { edition: 'web-preview' }>['mountOffer']>;

/** The title, all three Game menus and the Wilderness tour use the same sheet.
 * The expedition parks the earlier frame, including its account window. Keep
 * its real provider flow and recovery controls available here in either frame. */
export function createLevelAccess(host: HTMLElement, mount: WebOffer, api: GameApi | null,
  saves: ReturnType<typeof createSaveDialogsController>, allowed: (background: boolean) => boolean, scale: () => number) {
  const doc = host.ownerDocument;
  let sheet: { update(): void; close(): void } | null = null;
  function open(opener: HTMLElement) {
    if (sheet || !opener.isConnected || !allowed(false)) return;
    const dialog = doc.createElement('dialog'), heading = doc.createElement('h2'), note = doc.createElement('p');
    const offer = doc.createElement('div'), login = doc.createElement('div'), status = doc.createElement('p');
    const button = (label: string, action: () => void) => {
      const control = doc.createElement('button');
      control.type = 'button'; control.textContent = label; control.onclick = action;
      return control;
    };
    dialog.className = 'nq-expedition-start nq-chapter-intro nq-level-access';
    dialog.style.fontSize = scale() + 'rem';
    heading.textContent = 'Level access and prices';
    heading.tabIndex = -1;
    heading.autofocus = true;
    dialog.setAttribute('aria-label', heading.textContent);
    note.textContent = 'Play the first three rooms of each level free. Level 3 is sold separately. Return to this tab after checkout and choose Check purchase. Your save stays unchanged.';
    offer.className = 'nq-visit-offer';
    status.setAttribute('role', 'status');
    const check = button('Check Session', () => { void saves.act('check-session'); });
    const retry = button('Open Sign-in Tab', () => { void saves.act('open-tab'); });
    const cancel = button('Cancel sign-in', () => saves.cancel());
    login.append(status, check, retry, cancel);
    login.hidden = true;
    let signing = false;
    function update() {
      if (!signing) return;
      const view = saves.project();
      signing = view.panel === 'signin';
      offer.hidden = signing;
      login.hidden = !signing;
      if (!signing) { heading.focus(); return; }
      const kind = view.account?.kind;
      retry.hidden = kind !== 'popup-blocked';
      check.hidden = !retry.hidden || kind === 'failed';
      status.textContent = !retry.hidden ? 'The sign-in popup was blocked. Open a separate sign-in tab to keep this adventure here.'
        : kind === 'failed' ? 'Sign-in failed. Cancel to return to your offers and try again.'
        : 'Complete sign-in in the separate window, then choose Check Session. You can cancel and keep playing.';
      if (!login.contains(doc.activeElement) || doc.activeElement?.hasAttribute('hidden')) {
        (!retry.hidden ? retry : !check.hidden ? check : cancel).focus();
      }
    }
    const unmount = mount(offer, api, provider => {
      if (!dialog.open || signing || !allowed(false)) return;
      void saves.signIn(provider);
      signing = true;
      update();
    }, allowed, 'menu');
    function close() {
      if (sheet?.close !== close) return;
      sheet = null;
      if (signing) saves.cancel();
      unmount?.();
      dialog.close();
      dialog.remove();
      if (opener.isConnected && !opener.closest('[hidden],[inert]')) opener.focus();
    }
    sheet = { update, close };
    dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
    dialog.addEventListener('keydown', event => { preventHeldActivation(event); containWindowTab(event, dialog); });
    dialog.append(heading, button('Close', close), journeyStrip(doc), note, offer, login);
    host.append(dialog);
    dialog.showModal();
    heading.focus();
  }
  return { open, update: () => sheet?.update(), dispose: () => sheet?.close() };
}
