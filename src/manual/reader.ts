// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { ManualChapter } from './chapters';
import { wildernessGuide } from './edition';
import { bookLink, index, node } from './reference';
import { roomAddress, roomAtHash, type EarlierVolume, type Volume } from './room-address';

type Atlas = { element: HTMLElement; selectRoom(id: string): void; focusRoom(): void };
/** A volume with its own rooms and with places inside its chapters. */
export type Bookmarks = {
  readonly atlasTitle: string;
  roomAddress(id: string): { readonly code: string; readonly hash: string } | undefined;
  roomAtHash(hash: string): string | undefined;
  /** The chapter that prints an element with this ID. */
  chapterOf(place: string): string | undefined;
};
type CreateAtlas = (initial: string, onRoomChange: (id: string) => void) => Atlas;

const earlier = (volume: EarlierVolume): Bookmarks => ({
  atlasTitle: index[volume].find(([id]) => id === 'atlas')![1],
  roomAddress, roomAtHash: hash => roomAtHash(hash, volume), chapterOf: () => undefined,
});

export function bindReader(volume: EarlierVolume, firstRoom: string, makeAtlas: CreateAtlas,
  manuscript: readonly (ManualChapter | 'atlas')[]): void;
export function bindReader(volume: 'wilderness', firstRoom: string, makeAtlas: CreateAtlas,
  manuscript: readonly (ManualChapter | 'atlas')[], bookmarks: Bookmarks): void;
export function bindReader(volume: Volume, firstRoom: string, makeAtlas: CreateAtlas,
  manuscript: readonly (ManualChapter | 'atlas')[], bookmarks = earlier(volume as EarlierVolume)) {
  const { atlasTitle, roomAddress, roomAtHash, chapterOf } = bookmarks;
  const book = document.querySelector<HTMLElement>('#book')!;
  const cover = book.querySelector<HTMLElement>('.title-spread')!;
  // This native target is only used while reading the static front matter.
  cover.removeAttribute('id');
  const title = document.title;
  const guide = title.split(' · ')[0]!;
  const volumeHeading = node('h1', guide);
  volumeHeading.className = 'volume-name';
  book.before(volumeHeading);
  const contents = document.querySelector<HTMLDialogElement>('#contents')!;
  const list = document.querySelector<HTMLOListElement>('#contents-list')!;
  const button = (id: string) => document.querySelector<HTMLButtonElement>('#' + id)!;
  const previous = button('prev');
  const next = button('next');
  const view = button('view-button');
  const printButton = button('print-button');
  const toolbar = document.querySelector<HTMLElement>('.toolbar')!;
  const progress = document.querySelector<HTMLElement>('#page-status')!;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const print = matchMedia('print');
  const pages: ManualChapter[] = [
    { id: 'title', title: 'Title spread', section: 'Front matter', render: () => cover },
    ...manuscript.map(page => page === 'atlas' ? {
      id: 'atlas', title: atlasTitle, section: 'Maps & layouts', render() {
        atlas = makeAtlas(atlasRoom, visitRoom);
        return atlas.element;
      },
    } : page),
  ];
  const byId = new Map(pages.map((page, i) => [page.id, i]));
  const atlasIndex = byId.get('atlas')!;
  let atlas: Atlas | undefined;
  let atlasRoom = firstRoom;
  let selected = 0;
  /** An ID inside the selected chapter, or empty for its title. */
  let place = '';
  let continuous = false;
  let restorePrint: (() => void) | undefined;
  let stopTurn: (() => void) | undefined;
  let navigation = 0;
  let scrollFrame = 0;
  let currentURL = location.href;
  let positionedAt = scrollY;

  // A native offset measured in single-page mode points into an unrelated
  // chapter in the continuous book. Position by chapter and room instead.
  history.scrollRestoration = 'manual';

  function cancelPending() {
    ++navigation;
    stopTurn?.();
    stopTurn = undefined;
    cancelAnimationFrame(scrollFrame);
    scrollFrame = 0;
  }

  function renderPage(page: ManualChapter, folio: number) {
    if (page.id === 'title') return cover;
    const header = node('div', node('span', page.section), node('span', 'Folio ' + String(folio).padStart(2, '0')));
    header.className = 'paper-head';
    const heading = node('h2', page.title);
    heading.id = 'heading-' + page.id;
    heading.tabIndex = -1;
    const sheet = node('article', header, heading, page.render('h3'));
    sheet.className = 'chapter-sheet';
    sheet.dataset['chapter'] = page.id;
    sheet.setAttribute('aria-labelledby', heading.id);
    return sheet;
  }

  function markPosition() {
    const page = pages[selected]!;
    volumeHeading.hidden = selected === 0 || continuous;
    progress.textContent = page.title + '  ·  ' + (selected + 1) + ' of ' + pages.length;
    previous.disabled = selected === 0;
    next.disabled = selected === pages.length - 1;
    document.querySelector<HTMLElement>('.pager')!.hidden = continuous;
    view.setAttribute('aria-pressed', String(continuous));
    for (const link of document.querySelectorAll<HTMLAnchorElement>('#contents-list a, .masthead nav a[href^="#"]')) {
      if (link.hash === '#' + page.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    const station = selected === atlasIndex ? ' · ' + roomAddress(atlasRoom)!.code : '';
    document.title = selected === 0 ? title : page.title + station + ' · ' + guide;
  }

  // The sticky controls may wrap at large type sizes or when an
  // illustration is missing. Always land below their actual height.
  function measureToolbar() {
    const sticky = getComputedStyle(toolbar).position === 'sticky';
    book.style.setProperty('--toolbar-space', sticky ? toolbar.offsetHeight + 12 + 'px' : '0px');
    return sticky;
  }
  function refreshToolbar() {
    // Retry can appear after landing. Scroll anchoring then changes scrollY
    // while leaving a bookmarked heading at the old margin. Only fix that
    // landing, never a chapter the reader has since scrolled or left.
    const title = document.activeElement;
    const landing = currentURL === location.href && !restorePrint && !print.matches
      && title instanceof HTMLElement
      && ((selected === atlasIndex && title.classList.contains('atlas-room-name')) || (place !== '' && title.id === place))
      && Math.abs(title.getBoundingClientRect().top - parseFloat(getComputedStyle(title).scrollMarginTop)) <= 1.5;
    measureToolbar();
    if (landing && title.getBoundingClientRect().top < toolbar.getBoundingClientRect().bottom) {
      title.scrollIntoView({ block: 'start', behavior: 'instant' });
      positionedAt = scrollY;
    }
  }
  new ResizeObserver(refreshToolbar).observe(toolbar);

  function focusReadingPosition() {
    const sticky = measureToolbar();
    const spot = place ? document.getElementById(place) : null;
    if (spot) {
      spot.tabIndex = -1;
      spot.style.scrollMarginTop = 'max(.5rem, var(--toolbar-space, 0px))';
      spot.focus({ preventScroll: true });
      spot.scrollIntoView({ block: 'start', behavior: 'instant' });
    } else if (atlas && roomAtHash(location.hash)) atlas.focusRoom();
    else {
      const heading = selected ? document.getElementById('heading-' + pages[selected]!.id)! : cover.querySelector('h1')!;
      heading.focus({ preventScroll: true });
      if (!selected && heading.getBoundingClientRect().bottom + scrollY <= innerHeight) {
        window.scrollTo({ top: 0, behavior: 'instant' });
      } else (continuous || !sticky ? heading : book).scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    positionedAt = scrollY;
  }

  function remember(hash: string) {
    if (location.hash !== hash) history.pushState(null, '', hash);
    currentURL = location.href;
  }

  function visitRoom(id: string) {
    cancelPending();
    atlasRoom = id;
    place = '';
    remember(roomAddress(id)!.hash);
    selected = atlasIndex;
    markPosition();
  }

  function show(folio: number, focus: boolean, animate: boolean) {
    const old = selected;
    cancelPending();
    const serial = navigation;
    selected = folio;
    if (!continuous) {
      atlas = undefined;
      book.replaceChildren(renderPage(pages[selected]!, selected));
    } else if (selected === atlasIndex) atlas!.selectRoom(atlasRoom);
    markPosition();
    checkArt();
    if (focus) focusReadingPosition();
    if (animate && !continuous && old !== selected && !motion.matches) {
      void import('./page-turn').then(({ turnLeaf }) => {
        if (serial !== navigation || motion.matches || print.matches) return;
        stopTurn = turnLeaf(book, selected > old, pages[old]!.title, guide, old === 0 ? cover.querySelector('img') : null);
      }).catch(() => { /* The HTML chapter is already available. */ });
    }
  }

  function navigate(folio: number, room?: string, spot = '') {
    const page = pages[folio];
    if (!page) return;
    if (room) atlasRoom = room;
    place = spot;
    const precise = folio === atlasIndex && (room || atlasRoom !== firstRoom);
    remember(precise ? roomAddress(atlasRoom)!.hash : '#' + (spot || page.id));
    show(folio, true, true);
  }

  function readAddress(initial = false) {
    if (!initial && location.href === currentURL) return;
    if (contents.open) contents.close();
    const hash = location.hash;
    const room = roomAtHash(hash);
    let folio = byId.get(room ? 'atlas' : hash.slice(1) || 'title');
    place = '';
    if (folio === undefined) {
      folio = byId.get(chapterOf(hash.slice(1)) ?? '');
      if (folio !== undefined) place = hash.slice(1);
    }
    if (folio === undefined) {
      const fallback = volume !== 'underworld' ? 'volumes' : hash.startsWith('#atlas/') ? 'atlas' : 'title';
      folio = byId.get(fallback)!;
      history.replaceState(null, '', '#' + fallback);
    }
    if (folio === atlasIndex) atlasRoom = room ?? firstRoom;
    currentURL = location.href;
    show(folio, !initial || !!hash, false);
  }

  // Add the other sheets around the active one. Printing must not discard
  // open disclosures, the selected landmark, keyboard focus or a live bench.
  function setContinuous(enabled: boolean) {
    cancelPending();
    continuous = enabled;
    book.classList.toggle('continuous', enabled);
    if (enabled) {
      const sheets = pages.map((page, i) => i === selected ? book.firstElementChild! : renderPage(page, i));
      book.prepend(...sheets.slice(0, selected));
      book.append(...sheets.slice(selected + 1));
    } else {
      const keep = book.children[selected]!;
      for (const sheet of Array.from(book.children)) if (sheet !== keep) sheet.remove();
      if (selected !== atlasIndex) atlas = undefined;
    }
    markPosition();
    checkArt();
  }

  // A failed decorative image must not block a page. Retry only the failed
  // sources, leaving the active chapter, its fields and its address in place.
  const retry = button('retry-art');
  function missingArt() {
    return Array.from(book.querySelectorAll('img')).filter(img => img.complete && !img.naturalWidth);
  }
  function checkArt() {
    const hidden = missingArt().length === 0;
    if (retry.hidden === hidden) return;
    retry.hidden = hidden;
    // A history turn can hide and reveal Retry in a single frame, leaving
    // ResizeObserver with the same final height as the previous room.
    refreshToolbar();
  }
  book.addEventListener('error', checkArt, true);
  book.addEventListener('load', checkArt, true);
  retry.addEventListener('click', () => {
    for (const image of missingArt()) image.src = image.src;
    focusReadingPosition();
    checkArt();
  });

  for (const [i, page] of pages.entries()) {
    const link = node('a', node('span', page.title), node('span', i ? String(i).padStart(2, '0') : 'i'));
    link.href = '#' + page.id;
    list.append(node('li', link));
  }
  document.addEventListener('click', event => {
    const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
    if (!(link instanceof HTMLAnchorElement) || event.defaultPrevented || event.metaKey || event.ctrlKey
      || event.shiftKey || event.altKey || event.button !== 0) return;
    const room = roomAtHash(link.hash);
    const id = link.hash.slice(1), page = byId.get(id);
    const folio = room ? atlasIndex : page ?? byId.get(chapterOf(id) ?? '');
    if (folio === undefined) return;
    event.preventDefault();
    if (contents.open) contents.close();
    navigate(folio, room, room || page !== undefined ? '' : id);
  });
  // A wrapped link may otherwise be only partly visible at the edge of the
  // scrolling dialog or beneath the sticky toolbar when tabbing backwards.
  document.addEventListener('focusin', event => {
    const el = event.target;
    if (!(el instanceof HTMLElement) || toolbar.contains(el)
      || !el.matches(':is(a,button,select,input,summary):focus-visible')) return;
    const box = el.getBoundingClientRect();
    const menu = contents.contains(el) ? contents.getBoundingClientRect() : null;
    const top = menu?.top ?? (book.contains(el) ? Math.max(0, toolbar.getBoundingClientRect().bottom) : 0);
    if (box.top < top + 7 || box.bottom > (menu?.bottom ?? innerHeight) - 7) {
      if (menu) contents.scrollTop += (box.top + box.bottom - menu.top - menu.bottom) / 2;
      else el.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  });
  button('contents-button').addEventListener('click', () => contents.showModal());
  button('close-contents').addEventListener('click', () => contents.close());
  previous.addEventListener('click', () => navigate(selected - 1));
  next.addEventListener('click', () => navigate(selected + 1));
  view.addEventListener('click', () => {
    setContinuous(!continuous);
    focusReadingPosition();
  });
  motion.addEventListener('change', () => { if (motion.matches) cancelPending(); });
  window.addEventListener('popstate', () => readAddress());
  window.addEventListener('hashchange', () => readAddress());
  let savedFocus: Element | null = null;
  window.addEventListener('pagehide', () => {
    savedFocus = document.activeElement;
    cancelPending();
  });
  window.addEventListener('pageshow', event => {
    // A history reload can drop the bookmark's focus just after pageshow.
    // A cached page can instead retain the link the reader left from.
    const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (!event.persisted && entry?.type !== 'back_forward') return;
    const target = event.persisted ? savedFocus : document.activeElement;
    savedFocus = null;
    if (!(target instanceof HTMLElement) || target === document.body) return;
    const serial = navigation;
    requestAnimationFrame(() => {
      if (document.activeElement === document.body && target.isConnected && serial === navigation
        && location.href === currentURL && !restorePrint && !print.matches) {
        target.focus({ preventScroll: true });
      }
    });
  });
  window.addEventListener('beforeprint', () => {
    if (restorePrint) return;
    cancelPending();
    const paged = !continuous;
    const offset = scrollY;
    const fromPrintButton = document.activeElement === printButton;
    restorePrint = () => {
      // A long preview can clear focus when print CSS hides the toolbar.
      // Respect a reader who has already selected another control.
      const lostFocus = document.activeElement === document.body;
      if (paged) setContinuous(false);
      if (fromPrintButton && lostFocus) printButton.focus({ preventScroll: true });
      window.scrollTo({ top: offset, behavior: 'instant' });
      positionedAt = scrollY;
    };
    if (paged) setContinuous(true);
  });
  window.addEventListener('afterprint', () => {
    restorePrint?.();
    restorePrint = undefined;
  });
  printButton.addEventListener('click', () => window.print());
  document.querySelector('.skip')!.addEventListener('click', event => {
    event.preventDefault();
    book.focus({ preventScroll: true });
    book.scrollIntoView({ block: 'start' });
  });

  // Traversal can change location before hashchange, while a frame for
  // the old room still awaits paint. Never overwrite a different entry.
  window.addEventListener('scroll', () => {
    if (!continuous || scrollFrame || restorePrint || currentURL !== location.href) return;
    const serial = navigation;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      if (serial !== navigation || !continuous || restorePrint || print.matches
        || currentURL !== location.href || scrollY === positionedAt) return;
      positionedAt = scrollY;
      const line = Math.max(0, toolbar.getBoundingClientRect().bottom) + 12;
      let folio = 0;
      for (const [i, sheet] of Array.from(book.children).entries()) {
        if (sheet.getBoundingClientRect().top > line) break;
        folio = i;
      }
      if (folio !== selected) {
        selected = folio;
        place = '';
        history.replaceState(null, '', folio === atlasIndex ? roomAddress(atlasRoom)!.hash : '#' + pages[folio]!.id);
        currentURL = location.href;
        markPosition();
      }
    });
  }, { passive: true });
  document.querySelector('#reading-position')!.textContent = wildernessGuide && volume === 'wilderness'
    ? 'Volume III  /  The Network Layer' : volume === 'iron-city'
      ? 'Volume II  /  The Data Link Layer' : 'Volume I  /  The Physical Layer';
  if (wildernessGuide && volume !== 'wilderness') {
    const link = bookLink((volume === 'iron-city' ? '../' : '') + 'wilderness/', 'Volume III · Wilderness');
    link.className = 'volume-link';
    document.querySelector('.masthead nav a:nth-child(2)')!.after(link);
  }
  document.body.classList.remove('closed');
  toolbar.hidden = false;
  readAddress(true);
}
