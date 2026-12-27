// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { ApiFailure, CommerceCatalog, CommerceSku, GameApi } from '../services/game-api';
import type { EpisodePreviewOptions } from '../app/episode-preview';
import { guestPrices, offerRows, ownedSummary, ownershipMessage, refundNote, taxNote } from './commerce-offer';

interface View {
  host: HTMLElement;
  menu: boolean;
  account: HTMLElement;
  refunds: HTMLElement;
  list: HTMLUListElement;
  actions: HTMLElement;
  providers: Record<'google' | 'github', HTMLButtonElement>;
  purchases: Map<CommerceSku, HTMLButtonElement>;
  check: HTMLButtonElement;
  status: HTMLElement;
  fallback: HTMLAnchorElement;
}

/** One verified account catalog shared by all three levels and the title. */
export function createWebPurchase(win: Window, refreshAccess: () => void) {
  const doc = win.document;
  const views = new Set<View>();
  let api: GameApi | null = null, disposed = false, busy = false, read = 0, intent = 0;
  let episode1 = false, episode2 = false, episode3 = false, catalog: CommerceCatalog | null = null, message = '';
  let canAccessAccount: (background: boolean) => boolean = () => true;
  let confirmedToken: string | null = null, rejectedToken: string | null = null;
  let linkUrl: string | null = null;
  function button(label: string, action: () => void) {
    const control = doc.createElement('button');
    control.type = 'button'; control.textContent = label; control.onclick = action;
    return control;
  }
  function renderView(view: View) {
    const session = api?.session;
    const authenticated = session?.state === 'authenticated' && rejectedToken === null;
    view.account.textContent = authenticated
      ? `${session.displayName} (${session.provider === 'google' ? 'Google' : 'GitHub'})`
      : 'the purchasing web account';
    view.providers.google.hidden = view.providers.github.hidden = !session || authenticated;
    view.check.hidden = !authenticated;
    view.status.textContent = !session ? 'Account checkout is unavailable on this connection.'
      : rejectedToken ? 'Could not verify this session. Sign in again to check your purchase.'
      : !authenticated ? 'Sign in to see your offers or restore purchases.' : message || 'Checking purchases…';
    if (authenticated && linkUrl) { view.fallback.href = linkUrl; view.fallback.hidden = false; }
    else { view.fallback.hidden = true; view.fallback.removeAttribute('href'); }
    view.refunds.textContent = refundNote(catalog?.supportContact ?? 'ptcapo@gmail.com');
    const rows = authenticated ? offerRows(catalog) : [];
    const owned = authenticated ? ownedSummary(catalog) : '';
    const descriptions = session?.state === 'guest' ? guestPrices : [
      ...(owned ? [owned] : []),
      ...rows.map(row => view.menu ? `${row.name} · ${row.price}` + (row.detail ? '. ' + row.detail : '')
        : `${row.name} · web edition · ${row.price} once, plus applicable tax. ` + row.detail),
    ];
    view.list.hidden = descriptions.length === 0;
    view.list.replaceChildren(...descriptions.map(textContent => Object.assign(doc.createElement('li'), { textContent })));
    // Keep the same keyboard targets on rechecks. A removed offer cannot keep a stale handler.
    for (const [sku, buy] of view.purchases) {
      if (!authenticated || !rows.some(row => row.sku === sku)) {
        if (doc.activeElement === buy && authenticated) view.check.focus();
        buy.remove(); view.purchases.delete(sku);
      }
    }
    if (authenticated) for (const row of rows) {
      let buy = view.purchases.get(row.sku);
      if (!buy) {
        buy = button(row.buttonLabel, () => { void checkout(view, row.sku); });
        view.purchases.set(row.sku, buy);
        view.actions.insertBefore(buy, view.check);
      }
      buy.textContent = row.buttonLabel;
      // Protect against repeat activation without dropping keyboard focus.
      buy.setAttribute('aria-disabled', String(busy));
    }
  }
  function render() {
    for (const view of views) {
      if (!view.host.isConnected) views.delete(view);
      else renderView(view);
    }
  }
  function retireCheckout() { intent++; busy = false; linkUrl = null; }
  function apply(one: boolean, two: boolean, three = false) {
    if (episode1 === one && episode2 === two && episode3 === three) return;
    episode1 = one; episode2 = two; episode3 = three;
    retireCheckout();
    refreshAccess();
  }
  function needsSignIn(error: ApiFailure) {
    const session = api?.session;
    if (session?.state !== 'authenticated' || (error.status !== 401 && error.status !== 403)) return false;
    const focused = [...views].find(view => view.host.contains(doc.activeElement));
    // Retire only the offer. The account controller owns unresolved save/deletion receipts.
    rejectedToken = session.csrfToken; confirmedToken = null; catalog = null; message = '';
    read++; retireCheckout(); apply(false, false); render();
    focused?.providers[session.provider].focus();
    return true;
  }
  async function refresh(background = true) {
    const client = api, serial = ++read;
    // A protected read can reconcile a pending account deletion. Only receipt status may run then.
    if (disposed || rejectedToken || !canAccessAccount(background) || !client || client.session?.state !== 'authenticated') return;
    const epoch = client.capture(), token = client.session.csrfToken;
    const current = () => !disposed && canAccessAccount(background) && read === serial && client.isCurrent(epoch);
    const result = await client.getCommerceCatalog();
    if (!current()) return;
    if (result.ok) {
      catalog = result.data;
      const { episode1: one, episode2: two, episode3: three } = catalog.entitlements;
      confirmedToken = token; message = ownershipMessage(one, two, three);
      apply(one, two, three === true);
    } else {
      if (needsSignIn(result)) return;
      // Older deployments can verify Level 1 access. Never infer a purchase price from that read.
      catalog = null; retireCheckout();
      message = 'Checking your account. Prices are temporarily unavailable.';
      render();
      const legacy = await client.getEpisodeOwnership();
      if (!current()) return;
      if (!legacy.ok && needsSignIn(legacy)) return;
      confirmedToken = legacy.ok ? token : null;
      message = legacy.ok
        ? (legacy.data.owned ? 'Level 1 is unlocked. ' : '') + 'Current offers are unavailable. Check your purchase again.'
        : 'Could not confirm ownership. You can keep exploring and check again.';
      apply(legacy.ok && legacy.data.owned, false);
    }
    render();
  }
  async function checkout(view: View, sku: CommerceSku) {
    const client = api, buy = view.purchases.get(sku);
    if (!client || client.session?.state !== 'authenticated' || !buy?.isConnected || rejectedToken || busy
      || disposed || !canAccessAccount(false) || !offerRows(catalog).some(row => row.sku === sku)) return;
    const epoch = client.capture(), serial = ++intent;
    // Reserve the tab during activation so the adventure stays in memory.
    const tab = win.open('about:blank', '_blank');
    if (tab) tab.opener = null;
    busy = true; linkUrl = null; message = 'Opening secure checkout…'; render();
    const result = await client.startCheckout(sku);
    if (disposed || intent !== serial || !client.isCurrent(epoch)) { tab?.close(); return; }
    busy = false;
    if (!canAccessAccount(false)) { tab?.close(); render(); return; }
    if (!result.ok) {
      tab?.close();
      if (needsSignIn(result)) return;
      message = 'Checkout is unavailable. Check your purchase before trying again.';
    } else if (result.data.status === 'owned') {
      tab?.close(); await refresh(false); return;
    } else {
      if (tab && !tab.closed) tab.location.replace(result.data.url);
      else linkUrl = result.data.url;
      message = 'After checkout, return here and check your purchase.';
    }
    render();
    if (linkUrl && doc.activeElement === buy) view.fallback.focus();
  }
  function sessionChanged(next: GameApi | null) {
    const token = next?.session?.csrfToken ?? null;
    api = next; read++; retireCheckout();
    if (token !== rejectedToken || next?.session?.state !== 'authenticated') rejectedToken = null;
    if (token !== confirmedToken || next?.session?.state !== 'authenticated') {
      catalog = null; confirmedToken = null; message = ''; apply(false, false);
    }
    render(); void refresh();
  }
  function mountOffer(host: HTMLElement, client: GameApi | null, start: (provider: 'google' | 'github') => void,
    accessAllowed: (background: boolean) => boolean, layout: 'menu' | 'visit' = 'visit') {
    const menu = layout === 'menu';
    api = client; canAccessAccount = accessAllowed;
    const details = doc.createElement('div'), account = doc.createElement('bdi'), intro = doc.createElement('p');
    const list = doc.createElement('ul'), tax = doc.createElement('p'), refunds = doc.createElement('p');
    const controls = doc.createElement('div'), actions = doc.createElement('div'), status = doc.createElement('p');
    const fallback = doc.createElement('a');
    const providers = {
      google: button('Sign in with Google', () => start('google')),
      github: button('Sign in with GitHub', () => start('github')),
    };
    const check = button('Check purchase', () => { void refresh(false); });
    intro.append(menu ? 'One-time web purchases unlock the remaining investigations and endings for '
      : 'Unlock conversations, tools, investigations and endings for ', account, '.');
    tax.textContent = taxNote;
    status.setAttribute('role', 'status');
    fallback.textContent = 'Open secure checkout in a new tab';
    fallback.target = '_blank'; fallback.rel = 'noopener noreferrer'; fallback.hidden = true;
    controls.className = 'nq-visit-account'; actions.className = 'nq-visit-actions';
    actions.append(providers.google, providers.github, check);
    controls.append(actions, fallback, status);
    details.append(intro, list, tax);
    if (!menu) details.append(refunds);
    host.append(details, controls);
    if (menu) host.append(refunds);
    const view: View = { host, menu, account, refunds, list, actions, providers, purchases: new Map(), check, status, fallback };
    for (const previous of views) if (!previous.host.isConnected) views.delete(previous);
    views.add(view); renderView(view);
    return () => { views.delete(view); fallback.removeAttribute('href'); };
  }
  const focus = () => { void refresh(); };
  win.addEventListener('focus', focus);
  const confirmed = () => api?.session?.state === 'authenticated' && confirmedToken === api.session.csrfToken;
  const options: EpisodePreviewOptions = { edition: 'web-preview', ownsEpisode: () => episode1 && confirmed(),
    ownsLevelTwo: () => episode2 && confirmed(), ownsLevelThree: () => episode3 && confirmed(), mountOffer, sessionChanged };
  return { options, dispose() {
    disposed = true; read++; win.removeEventListener('focus', focus); retireCheckout();
    for (const view of views) view.fallback.removeAttribute('href');
    views.clear();
  } };
}
