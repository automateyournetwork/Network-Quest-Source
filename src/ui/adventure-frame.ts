// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { containWindowTab, isEditingControl, isPlainShortcut, readingSpace } from './accessibility';
import type { AppShell } from './app-shell';
import { campaignControls } from './campaign-controls';
import { createGuideLinks } from './guide-links';
import { gameStage, gameToolbar } from './game-frame';
import { frameKey, liftBadge } from './frame-ornaments';

// When Orca reads the whole dialog it skips the buttons and pictures between
// words. Separate panels in reading order, outside the live status and transcript.
function prepareSoundReading(sound: HTMLElement) {
  const details = sound.querySelector('details');
  if (details) details.open = true;
  // Room sound, music and voice install independently. Always start at the sliders.
  const preferences = sound.querySelector(':scope.nq-expedition-settings > .nq-presentation-settings');
  if (preferences && preferences !== sound.firstElementChild) sound.prepend(preferences);
  if (!details && !preferences) return;

  const panel = details ?? sound;
  // Room changes move or replace the panels. Only the spaces within a panel
  // follow it, so renew the ones between panels on each visit.
  for (const gap of panel.querySelectorAll(':scope > .nq-reading-space')) gap.remove();
  const fields = details
    ? ':scope > :is(.city-mix, section, .nq-media-cue):not([hidden]), ' +
      '.city-mix > :is(label, small), section > label > output, section > :is(p, small)'
    : ':scope > section, :scope > section + p, section > div + p, section > ul, li strong + p';
  for (const field of panel.querySelectorAll(fields)) {
    if (!field.previousElementSibling?.classList.contains('nq-reading-space')) field.before(readingSpace(sound.ownerDocument));
  }
}

/** Presentation-only window composition. Controllers retain every action and capture. */
export function createAdventureFrame(host: HTMLElement, ports: {
  menu: HTMLElement; saves: HTMLElement; settings: HTMLElement; sound: HTMLElement; adventure: HTMLElement;
  wayBack?: string | null;
  onGameClose?(): void;
}) {
  const doc = host.ownerDocument, abort = new AbortController();
  let attachment = new AbortController();
  const root = doc.createElement('div'); root.className = 'nq-game';
  const chrome = doc.createElement('header'); chrome.className = 'nq-game-chrome';
  const brand = doc.createElement('span'); brand.className = 'nq-game-brand'; brand.textContent = 'NETWORK QUEST';
  const roomName = doc.createElement('span'); roomName.className = 'nq-game-location';
  const makeButton = (label: string, action: (button: HTMLButtonElement) => void, signal = abort.signal) => {
    const b = doc.createElement('button'); b.type = 'button'; b.textContent = label;
    b.addEventListener('click', () => action(b), { signal }); return b;
  };
  const menuButton = makeButton('Game', opener => open('game', opener));
  const soundButton = makeButton('Sound and reading', opener => open('sound', opener));
  const guideButton = makeButton('Guides', opener => open('guides', opener));
  guideButton.className = 'nq-guides-button';
  guideButton.setAttribute('aria-haspopup', 'dialog');
  soundButton.prepend(frameKey(doc, 'sound'));
  guideButton.prepend(frameKey(doc, 'guides'));
  menuButton.prepend(frameKey(doc, 'game'));
  chrome.append(liftBadge(doc), brand, roomName, soundButton, guideButton, menuButton);
  const windows = doc.createElement('div'); windows.className = 'nq-game-windows';
  root.append(chrome, ports.adventure, windows); host.replaceChildren(root);
  const windowMap = new Map<string, HTMLElement>();
  const returnTargets = new WeakMap<HTMLElement, HTMLElement>();
  const suspendedWindows = new WeakMap<HTMLElement, string>();
  const movedControls = new Map<HTMLButtonElement, { parent: HTMLElement; next: ChildNode | null }>();
  let inputFocus: HTMLElement | null = null;
  root.addEventListener('pointerdown', event => { const target = event.target instanceof Element ? event.target.closest<HTMLElement>('button, input, select, textarea, summary, a[href]') : null; inputFocus = target ?? (doc.activeElement instanceof HTMLElement ? doc.activeElement : null); }, { capture:true, signal:abort.signal });
  root.addEventListener('keydown', () => { inputFocus = doc.activeElement instanceof HTMLElement ? doc.activeElement : null; }, { capture:true, signal:abort.signal });
  let manual: string | null = null, active: HTMLElement | null = null;
  let stageHost: HTMLElement | null = null, feedback: HTMLElement | null = null, saveIndicator: HTMLElement | null = null, saveMessage: HTMLElement | null = null;
  let playing = false, shell: AppShell | null = null, lastFallback = false, dialogueWrapper: HTMLElement | null = null;
  const makeWindow = (id: string, label: string, content: HTMLElement[], signal = abort.signal) => {
    const window = doc.createElement('section'); window.className = 'nq-frame-window';
    window.hidden = true; window.setAttribute('role', 'dialog'); window.setAttribute('aria-label', label);
    const bar = doc.createElement('div'); bar.className = 'nq-window-bar';
    const heading = doc.createElement('h2'); heading.textContent = ({ 'Scene objects and exits': 'Scene', 'Evidence and captions': 'Evidence', 'Game menu': 'Game' } as Record<string,string>)[label] ?? label; heading.tabIndex = -1;
    const close = makeButton(`Close ${label}`, () => closeWindow(), signal); close.className = 'nq-window-close'; close.setAttribute('aria-label', `Close ${label}`); close.textContent = 'Close';
    bar.append(heading, close); window.append(bar, ...content); windows.append(window); windowMap.set(id, window); return window;
  };
  // A frame-owned wrapper keeps modality separate from the application's busy-save inert boundary.
  const saveWindowHost = doc.createElement('div'); saveWindowHost.append(ports.saves);
  const menuGuides = createGuideLinks(doc);
  const playerGuides = createGuideLinks(doc);
  const help = campaignControls(doc);
  help.setRoom(null);
  const game = makeWindow('game', 'Game menu', [help.chapter, ports.menu, readingSpace(doc), menuGuides.element, saveWindowHost]);
  makeWindow('controls', 'Controls', [help.card]);
  const controlsButton = makeButton('Controls', opener => open('controls', playing ? menuButton : opener));
  controlsButton.setAttribute('aria-haspopup', 'dialog');
  makeWindow('guides', 'Player guides', [playerGuides.element]);
  // Wilderness view controls attach after the last spoken line.
  const readingWindow = makeWindow('sound', 'Sound and reading', [ports.sound, readingSpace(doc)]);
  const transcript = doc.createElement('div');
  makeWindow('caption', 'Full caption', [transcript]);
  // Q opens the same reader as the pointer but keeps the player's place at
  // the original target. The Wilderness supplies its own grouped text.
  let reader: { button: HTMLButtonElement; show(origin: HTMLElement): void };
  function setCaptionReader(button: HTMLButtonElement, show: (origin: HTMLElement) => void) {
    button.setAttribute('aria-label', 'Read full caption');
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-keyshortcuts', 'Q');
    button.title = 'Read full caption (Q)';
    reader = { button, show };
  }
  const readCaption = makeButton('Read', showCaption);
  readCaption.className = 'nq-room-read';
  setCaptionReader(readCaption, showCaption);
  function showCaption(opener: HTMLElement) {
    const stage = readCaption.parentElement;
    if (!stage) return;
    // Capture both strips before opening a modal. The live status may
    // move into the underlying window as focus changes.
    const lines = new Set<string>();
    for (const selector of ['.nq-media-caption', '.nq-shell-status']) {
      const strip = stage.querySelector<HTMLElement>(':scope > ' + selector);
      if (!strip || strip.hidden) continue;
      const children = strip.classList.contains('canopy-output') ? [...strip.children] : [strip];
      for (const item of children) {
        const text = item.textContent?.trim();
        if (text && !item.hasAttribute('hidden')) lines.add(text);
      }
    }
    if (!lines.size) return;
    transcript.replaceChildren(...Array.from(lines, text => {
      const paragraph = doc.createElement('p');
      paragraph.textContent = text;
      return paragraph;
    }));
    open('caption', opener);
  }
  windows.append(ports.settings);
  const visible = (element: HTMLElement) => !element.closest('[hidden]');
  function closeWindow() {
    const back = active && returnTargets.get(active);
    // Settings reached through Game returns to its menu. The dedicated
    // toolbar shortcut returns directly to the room.
    manual = playing && back && game.contains(back) ? 'game' : null;
    sync(currentRoom);
    if (back?.isConnected && visible(back) && !back.closest('[inert]')) back.focus();
    else if (playing) menuButton.focus();
  }
  function open(id: string, opener: Element | null = doc.activeElement) {
    const target = windowMap.get(id);
    if (target && opener instanceof HTMLElement) returnTargets.set(target, opener);
    manual = id;
    if (id === 'sound') {
      const fromMenu = !!opener && game.contains(opener);
      const label = fromMenu ? 'Settings' : 'Sound and reading';
      readingWindow.setAttribute('aria-label', label);
      readingWindow.querySelector('h2')!.textContent = label;
      readingWindow.querySelector('.nq-window-close')!.setAttribute('aria-label', 'Close ' + label);
      prepareSoundReading(ports.sound);
    }
    sync(currentRoom);
    // A fresh visit starts with the heading and the first control together.
    // Closing a child uses sync directly and keeps the parent's scroll.
    target?.querySelector<HTMLElement>('h2')?.focus();
    if (target) target.scrollTop = 0;
  }
  // Only the selected window is modal. Browser Tab and accessibility traversal
  // cannot leave it, while Escape is first offered to its owning controller.
  let composing = false;
  root.addEventListener('compositionstart', () => { composing = true; }, { capture: true, signal: abort.signal });
  root.addEventListener('compositionend', () => { composing = false; }, { capture: true, signal: abort.signal });
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && isPlainShortcut(event)) {
      if (manual && active === windowMap.get(manual)) { event.preventDefault(); closeWindow(); }
      return;
    }
    if (active) containWindowTab(event, active);
    if (event.key.toLowerCase() !== 'q' || !isPlainShortcut(event, composing) ||
      !playing || atCover || active || !(event.target instanceof HTMLElement)) return;
    const target = event.target;
    if (target.closest('.nq-game') !== root || isEditingControl(target) ||
      target.closest('dialog, [role="dialog"], [role="alertdialog"], [inert], [hidden]') ||
      !root.contains(reader.button) || reader.button.closest('[inert], [hidden]') ||
      !reader.button.checkVisibility({ visibilityProperty: true })) return;
    event.preventDefault();
    reader.show(target);
  }, { signal: abort.signal });
  let currentRoom: string | null = null;
  let atCover = false;
  let audioCaption: HTMLElement | null = null;
  function sync(room: string | null, renderFocus?: Element | null, arriving = false) {
    // Showing the title leaves the mounted room and its unsaved work intact.
    if (atCover) room = null;
    saveMessage ??= ports.saves.querySelector<HTMLElement>('.nq-save > p:nth-child(2)');
    saveIndicator ??= ports.saves.querySelector<HTMLElement>('.nq-save > p');

    if (currentRoom !== room) {
      if (room?.startsWith('spec002:') && (manual === 'scene' || manual === 'evidence')) manual = null;
      currentRoom = room;
      help.setRoom(room, ports.wayBack);
      menuGuides.setRoom(room);
      playerGuides.setRoom(room);
    }
    playing = !!room; root.dataset['playing'] = String(playing);
    guideButton.hidden = !playing;
    ports.adventure.hidden = !playing; menuButton.hidden = !playing;
    const titleDialog = ports.menu.querySelector<HTMLElement>('[role="dialog"]:not([hidden])');
    const saveDialog = ports.saves.querySelector<HTMLElement>('[role="dialog"]:not([hidden])');
    if (saveIndicator) {
      const target = saveDialog ?? (manual === 'game' ? game : chrome);
      saveIndicator.classList.toggle('nq-save-indicator', target === chrome);
      saveIndicator.tabIndex = saveIndicator.textContent?.trim() ? 0 : -1;
      if (saveIndicator.parentElement !== target) { if (target === chrome) chrome.insertBefore(saveIndicator, soundButton); else target.querySelector('h2')?.parentElement === target ? target.querySelector('h2')!.after(saveIndicator) : target.querySelector('.nq-window-bar')!.after(saveIndicator); }
    }
    if (saveMessage) { const target = saveDialog ?? ports.saves.querySelector<HTMLElement>('.nq-save')!; if (saveMessage.parentElement !== target) target.append(saveMessage); }
    const settingsDialog = ports.settings.querySelector<HTMLElement>('[role="dialog"]:not([hidden])');
    if (shell) {
      dialogueWrapper ??= shell.panelHost.querySelector<HTMLElement>('[aria-label="Dialogue"]')?.parentElement ?? null;
      if (dialogueWrapper) {
        const dialog = dialogueWrapper.querySelector<HTMLElement>('[role="dialog"]')!;
        const target = dialog.hidden ? windowMap.get('scene')! : shell.panelHost;
        if (dialogueWrapper.parentElement !== target) target.append(dialogueWrapper);
      }
    }
    const panel = shell ? [...shell.panelHost.querySelectorAll<HTMLElement>('[role="dialog"]')].find(visible) : undefined;
    const inputWasVisible = !!inputFocus && visible(inputFocus);
    const owner = settingsDialog ?? panel;
    if (owner && owner !== active && manual && !['sound', 'controls', 'guides'].includes(manual) && !(owner === panel && manual === 'game')) suspendedWindows.set(owner, manual);
    if (settingsDialog || (panel && !['game', 'sound', 'controls', 'guides'].includes(manual ?? ''))) manual = null;
    if (active && !visible(active) && !manual && playing) manual = suspendedWindows.get(active) ?? null;
    for (const [id, window] of windowMap) window.hidden = !(manual === id || (id === 'game' && (!playing || !!titleDialog || !!saveDialog)));
    game.classList.toggle('nq-title-window', !playing);
    game.querySelector<HTMLElement>('.nq-window-bar')!.hidden = !playing;
    game.setAttribute('role', playing ? 'dialog' : 'region');
    const next = settingsDialog ?? saveDialog ?? titleDialog ?? (manual ? windowMap.get(manual)! : panel ?? null);
    // Reset the previous modal before considering focus restoration. Controller
    // renderers may have already restored focus to their original opener.
    for (const el of root.querySelectorAll<HTMLElement>('.nq-window-active')) { el.classList.remove('nq-window-active'); el.removeAttribute('aria-modal'); }
    for (const el of root.querySelectorAll<HTMLElement>('[data-frame-inert]')) { el.inert = false; delete el.dataset['frameInert']; }
    const previous = active;
    // Returning from a child window (for example Game opened by Diagnostics)
    // must preserve the parent's original opener, not replace it with a heading
    // in the child that is about to be hidden.
    const resumingOwner = !!next && !!previous && !!returnTargets.get(previous) && next.contains(returnTargets.get(previous)!);
    // open() already remembered each frame window's actual opener. A nested
    // Game or Settings window must not replace Scene's original return target.
    if (next && next !== previous && !next.classList.contains('nq-frame-window') && !resumingOwner
      && inputFocus?.isConnected && inputWasVisible && !inputFocus.classList.contains('nq-window-close') && !next.contains(inputFocus)) {
      returnTargets.set(next, inputFocus);
    }
    active = next;
    if (previous === game && next !== game) ports.onGameClose?.();
    if (!playing && !active) game.classList.add('nq-window-active');
    if (feedback && stageHost) {
      const reading = active && shell?.element.contains(active) ? active : null;
      const target = reading && active === reading ? reading : stageHost;
      const besideAction = reading === windowMap.get('scene') && reading?.contains(feedback);
      if (feedback.parentElement !== target && !besideAction) {
        if (target === reading) target.insertBefore(feedback, target.children[1] ?? null); else target.append(feedback);
      }
      // Packet controls already announce their current status. Keep a different
      // action error visible, but do not repeat an identical live message.
      const packetStatus = reading?.getAttribute('aria-label') === 'Packet journey'
        ? reading.querySelector<HTMLElement>('[role="status"]:not(.nq-shell-status)') : null;
      const message = (node: HTMLElement | null) => node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
      feedback.hidden = !!packetStatus && message(packetStatus) !== '' && message(packetStatus) === message(feedback);
    }
    if (active) {
      if (active === panel && active.querySelector('[data-epilogue-result]') && !active.querySelector('.nq-ending-sound')) {
        const listen = makeButton('Sound and reading', opener => open('sound', opener), attachment.signal);
        listen.className = 'nq-ending-sound'; active.querySelector('h2')?.after(listen);
      }
      if (active === panel && !active.querySelector('.nq-panel-game')) { const button = makeButton('Game', opener => open('game', opener), attachment.signal); button.className = 'nq-panel-game'; active.querySelector('h2')?.after(button); }
      if (active === panel && active.getAttribute('aria-label') === 'Notebook' && !active.querySelector('.nq-panel-guides')) {
        const guides = makeButton('Guides', opener => open('guides', opener), attachment.signal);
        guides.className = 'nq-panel-guides';
        guides.setAttribute('aria-haspopup', 'dialog');
        active.querySelector('.nq-panel-game')?.before(guides);
      }
      if (!active.classList.contains('nq-frame-window')) {
        const close = [...active.querySelectorAll<HTMLButtonElement>('button')].find(b => !b.hidden && (b.getAttribute('aria-keyshortcuts') === 'Escape' || /^(Close |Cancel(?: sign-in)?$|Keep [Pp]laying [Ww]ithout [Ss]aving$|Continue as guest$)/.test(b.textContent ?? '')));
        close?.classList.add('nq-sticky-close');
        if (close && close.previousElementSibling !== active.querySelector('h2')) {
          if (!movedControls.has(close)) movedControls.set(close, { parent:close.parentElement!, next:close.nextSibling });
          active.querySelector('h2')?.after(close);
        }
      }
      active.classList.add('nq-window-active'); active.setAttribute('aria-modal', 'true');
      // Inert siblings on the path to the frame, not the window's ancestors.
      let branch: HTMLElement = active;
      while (branch !== root) {
        for (const sibling of branch.parentElement?.children ?? []) if (sibling !== branch && sibling instanceof HTMLElement) { sibling.inert = true; sibling.dataset['frameInert'] = ''; }
        branch = branch.parentElement!;
      }
      const returned = previous && !visible(previous) ? returnTargets.get(previous) : null;
      if (previous === active && renderFocus instanceof HTMLElement && renderFocus.isConnected && active.contains(renderFocus) && visible(renderFocus) && !renderFocus.closest('[inert]') && doc.activeElement !== renderFocus) renderFocus.focus();
      else if (returned?.isConnected && active.contains(returned)) returned.focus();
      else if (!active.contains(doc.activeElement)) active.querySelector<HTMLElement>('h1, h2, button')?.focus();
    } else if (!arriving && previous && returnTargets.get(previous)?.isConnected && visible(returnTargets.get(previous)!) && !returnTargets.get(previous)!.closest('[inert]')) {
      returnTargets.get(previous)!.focus();
    } else if (!arriving && playing && doc.activeElement instanceof HTMLElement && (doc.activeElement.closest('[hidden]') || doc.activeElement === doc.body)) {
      shell?.element.querySelector<HTMLElement>('.nq-shell-controls button')?.focus();
    }
    const inCity = room?.startsWith('spec002:');
    // A remounted city room gets the same caption strip as the Underworld.
    const captionStage = inCity ? ports.adventure.querySelector('.nq-city-visit .nq-game-stage') : stageHost;
    if (audioCaption && captionStage && audioCaption.parentElement !== captionStage) captionStage.append(audioCaption);
    if ((inCity || room?.startsWith('spec001:')) && captionStage && readCaption.parentElement !== captionStage) captionStage.append(readCaption);
    const heading = inCity ? ports.adventure.querySelector('.nq-city-visit h1') : shell?.element.querySelector('h1');
    if (heading && heading.getAttribute('data-nq-arrival') !== help.location.textContent) {
      if (help.location.textContent) heading.setAttribute('data-nq-arrival', help.location.textContent);
      else heading.removeAttribute('data-nq-arrival');
    }
    roomName.textContent = playing ? heading?.getAttribute('data-sign') ?? heading?.textContent ?? '' : 'THE UNDERWORLD';
    const presentationStatus = shell?.element.querySelector<HTMLElement>('.nq-shell-presentation-status');
    const unavailable = presentationStatus?.textContent ?? '';
    if (presentationStatus) {
      presentationStatus.hidden = !/unavailable/i.test(unavailable);
      const scene = windowMap.get('scene');
      if (presentationStatus.hidden) scene?.removeAttribute('aria-describedby');
      else scene?.setAttribute('aria-describedby', presentationStatus.id);
    }
    const fallback = playing && !inCity && /unavailable|Text presentation/i.test(unavailable);
    root.dataset['textScene'] = String(fallback);
    const revealFallback = fallback && !lastFallback && !active; lastFallback = fallback;
    if (revealFallback) open('scene');
  }
  return {
    element: root,
    controlsButton,
    get atCover() { return atCover; },
    showCover(show: boolean) {
      if (atCover === show) return;
      atCover = show;
      // Resume is a title control. It must never become the return target
      // of a room panel that was open before the title appeared.
      inputFocus = null;
      manual = null;
      game.scrollTop = 0;
    },
    focusMenuButton() { menuButton.focus(); },
    attach(next: AppShell, visualControls: HTMLElement) {
      attachment.abort(); movedControls.clear(); attachment = new AbortController(); inputFocus = null;
      // Sign-in can finish while the player is reading a title window. These
      // windows live in the frame. Only the room content is being replaced.
      const keepTitleWindow = !playing && !atCover && (manual === 'sound' || manual === 'controls')
        && active === windowMap.get(manual);
      if (!keepTitleWindow) { manual = null; active = null; }
      else if (manual === 'sound') {
        const details = ports.sound.querySelector('details');
        if (details) details.open = true;
      }
      shell = next; lastFallback = false; dialogueWrapper = null;
      for (const id of ['scene', 'evidence']) { windowMap.get(id)?.remove(); windowMap.delete(id); }
      const section = next.element; section.classList.add('nq-framed-shell');
      const title = section.querySelector<HTMLElement>('h1')!; title.classList.add('nq-room-heading');
      const scene = section.querySelector<HTMLElement>('.nq-shell-scene')!;
      const evidence = section.querySelector<HTMLElement>('.nq-shell-evidence')!;
      const captions = section.querySelector<HTMLElement>('.nq-shell-captions')!;
      const status = section.querySelector<HTMLElement>('.nq-shell-status')!;
      const presentationStatus = section.querySelector<HTMLElement>('.nq-shell-presentation-status')!;
      const controls = section.querySelector<HTMLElement>('.nq-shell-controls')!;
      const stage = gameStage(doc); stageHost = stage; feedback = status;
      next.presentationHost.dataset['contained'] = 'true';
      const fallback = makeButton('Open scene description', opener => open('scene', opener), attachment.signal); fallback.className = 'nq-scene-fallback';
      stage.append(next.presentationHost, fallback, status);
      audioCaption = ports.sound.querySelector<HTMLElement>('.nq-media-caption'); if (audioCaption) stage.append(audioCaption);
      const cityNotice = ports.sound.querySelector<HTMLElement>('.nq-city-audio-note'); if (cityNotice) chrome.append(cityNotice);
      scene.prepend(readingSpace(doc), presentationStatus, visualControls);
      const hotspots = makeButton('Show hotspots', () => { const shown = root.dataset['hotspots'] !== 'true'; root.dataset['hotspots'] = String(shown); hotspots.setAttribute('aria-pressed', String(shown)); }, attachment.signal);
      hotspots.setAttribute('aria-pressed', root.dataset['hotspots'] ?? 'false'); visualControls.append(hotspots);
      // The live status moves after the heading. Put the pause outside each
      // named region so its first room code stays separate from an exit code.
      const sceneWindow = makeWindow('scene', 'Scene objects and exits', [readingSpace(doc), scene], attachment.signal);
      const evidenceWindow = makeWindow('evidence', 'Evidence and captions', [
        readingSpace(doc), evidence, readingSpace(doc), captions,
      ], attachment.signal);
      // Window nodes stay inside the semantic shell so shortcuts keep their
      // original event route and no capture is regenerated by presentation.
      section.append(sceneWindow, evidenceWindow);
      scene.querySelector('h2')!.hidden = true;
      const toolbar = gameToolbar(controls, open, attachment.signal);
      section.querySelector('.nq-shell-layout')?.remove();
      section.prepend(title, stage, toolbar);
      next.panelHost.classList.add('nq-frame-panels');
      // Frame windows are children of this shell; their original semantic action
      // listeners and return-focus targets remain owned by the original modules.
      const click = () => { queueMicrotask(() => sync(currentRoom)); };
      section.addEventListener('click', click, { signal: attachment.signal });
    },
    // Restore original containers immediately before their owners reconcile.
    // In particular a closed packet panel must remove its old close control.
    preparePanels() {
      for (const [control, home] of movedControls) if (control.isConnected && home.parent.isConnected) home.parent.insertBefore(control, home.next?.parentNode === home.parent ? home.next : null);
      movedControls.clear();
    },
    sync,
    setCaptionReader,
    open,
    dispose() { movedControls.clear(); attachment.abort(); abort.abort(); root.remove(); },
  };
}
