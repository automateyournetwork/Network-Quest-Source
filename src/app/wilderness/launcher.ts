// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { ContentRegistry } from '../../content/registry.ts';
import type { CampaignState, PresentationSettings, RuntimeState } from '../../state/types.ts';
import type { WildernessRights } from '../../state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../state/wilderness/campaign-types.ts';
import { containWindowTab, preventHeldActivation } from '../../ui/accessibility.ts';
import { journeyStrip } from '../../ui/campaign-controls.ts';
import type { WildernessAccountHost } from './account.ts';
import './launcher.css';

export interface WildernessEdition {
  readonly ownsLevelThree?: () => boolean;
  /** A host can supply an in-memory campaign. Admission, current access and
   * a deliberate title selection are still required before every arrival. */
  readonly adventure?: WildernessSnapshot;
}
interface Application {
  readonly host: HTMLElement;
  readonly registry: ContentRegistry;
  readonly rights: () => WildernessRights;
  readonly runtime: () => RuntimeState;
  readonly city: () => CampaignState | undefined;
  readonly busy: () => boolean;
  readonly prepareCity: () => Promise<void>;
  readonly enter: (image: WildernessSnapshot, fresh: boolean) => void;
  readonly update: (image: WildernessSnapshot) => void;
  readonly leave: (earlier?: RuntimeState) => void;
  readonly render: () => void;
  readonly scale: () => number;
  readonly openPrices?: (opener: HTMLElement) => void;
  /** Present when this connection can reach an account service. Guests simply never use it. */
  readonly account?: WildernessAccountHost;
  /** Loads the account host on demand, so the earlier levels never fetch Level 3 save code. */
  readonly accountHost?: () => Promise<WildernessAccountHost>;
}

export interface Expedition extends Application {
  readonly root: HTMLElement;
  /** A tab choice, kept separate from the three account volume settings. */
  readonly roomMix: { ambience?: number };
  readonly current: () => boolean;
  readonly started: (dispose: () => void, apply: (values: PresentationSettings) => void) => void;
}

export interface Page {
  line(copy: string): void;
  alternative(title: string): void;
  action(label: string, act: () => void): void;
  status(copy: string, loading?: boolean): void;
  readonly signal: AbortSignal;
  readonly close: () => void;
}

export function createExpeditionLauncher(app: Application) {
  const doc = app.host.ownerDocument;
  const root = doc.createElement('div');
  root.className = 'nq-expedition';
  let dismiss: (() => void) | undefined;
  let retire: (() => void) | undefined;
  let apply: ((values: PresentationSettings) => void) | undefined;
  let roomMix: Expedition['roomMix'] = {};
  function stop() {
    dismiss?.();
    retire?.();
    retire = undefined;
    apply = undefined;
    root.remove();
  }
  function label() {
    return (app.runtime().wilderness?.episodes.spec007.activeRun ? 'Resume' : 'Start') + ' Level 3 · The Endless Wilderness';
  }
  function open(opener: HTMLElement, options: { readonly resume?: boolean } = {}) {
    if (dismiss || retire || !opener.isConnected) return;
    const origin = app.runtime();
    const controller = new AbortController();
    const dialog = doc.createElement('dialog'), copy = doc.createElement('div'), choices = doc.createElement('div');
    const heading = doc.createElement('h2'), status = doc.createElement('p'), cancel = doc.createElement('button');
    const name = label();
    heading.textContent = name;
    heading.tabIndex = -1;
    heading.autofocus = true;
    dialog.className = 'nq-expedition-start nq-chapter-intro';
    dialog.style.fontSize = app.scale() + 'rem';
    dialog.setAttribute('aria-label', name);
    status.setAttribute('role', 'status');
    cancel.textContent = 'Cancel';
    cancel.type = 'button';
    function close() {
      if (dismiss !== close) return;
      dismiss = undefined;
      controller.abort();
      // On arrival the next focus is the room. Only a cancellation needs
      // the browser to restore the title or menu control behind the dialog.
      if (!retire) dialog.close();
      dialog.remove();
      if (!retire && opener.isConnected && !opener.closest('[hidden],[inert]')) opener.focus();
    }
    dismiss = close;
    cancel.onclick = close;
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
    dialog.addEventListener('keydown', event => { preventHeldActivation(event); containWindowTab(event, dialog); });
    dialog.append(heading, cancel, journeyStrip(doc, 'W'), copy, status, choices);
    app.host.append(dialog);
    dialog.showModal();
    heading.focus();
    const current = () => !controller.signal.aborted && origin === app.runtime() && !app.busy();
    let section = copy, travelling = false;
    const page: Page = {
      signal: controller.signal, close,
      line(value) { const line = doc.createElement('p'); line.textContent = value; section.append(line); },
      alternative(title) {
        // Keep the earned passage and button together, before any offer
        // that would replace the adventure. Both share the pending guard.
        const heading = doc.createElement('h3');
        heading.textContent = title;
        section = choices;
        section.append(heading);
      },
      action(text, act) {
        const button = doc.createElement('button');
        button.type = 'button';
        button.textContent = text;
        button.onclick = () => {
          if (!controller.signal.aborted && !travelling) act();
        };
        choices.append(button);
      },
      status(text, loading = false) {
        status.textContent = text;
        travelling = loading;
        for (const button of choices.querySelectorAll('button')) {
          if (loading) button.setAttribute('aria-disabled', 'true');
          else button.removeAttribute('aria-disabled');
        }
      },
    };
    async function show() {
      copy.replaceChildren();
      choices.replaceChildren();
      section = copy;
      page.status('Reading the expedition register…');
      try {
        const { offerJourney } = await import('./journey.ts');
        const account = await app.accountHost?.().catch(() => undefined);
        if (controller.signal.aborted) return;
        if (!current()) { page.status('Finish the current operation and open the register again.'); return; }
        page.status('');
        offerJourney({ ...app, ...(account && { account }), root, current, roomMix, started(dispose, update) {
          retire = dispose;
          apply = update;
          close();
          app.host.append(root);
        }, leave(earlier) {
          stop();
          app.leave(earlier);
        } }, page, options);
      } catch {
        if (controller.signal.aborted) return;
        page.status('The expedition register did not open. Keep your current adventure or try again.');
        page.action('Retry', () => { void show(); });
      }
    }
    void show();
  }
  return { open, label, root, stop, get active() { return !!retire; },
    resetMix() { roomMix = {}; },
    applySettings(values: PresentationSettings) { apply?.(values); } };
}
