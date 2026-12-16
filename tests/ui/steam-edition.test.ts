// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { createSteamEdition } from '../../src/ui/steam-edition';

it('uses a Steam account for its slot while ignoring legacy ownership and store fields', async () => {
  const account = { scope: 'fixture-account', online: false };
  const status = vi.fn().mockResolvedValue({ ...account, owned: true, overlay: true });
  const openStore = vi.fn();
  const window = Object.assign(new EventTarget(), {
    location: { protocol: 'nq:' },
    nqSteam: { status, openStore, readSlot: vi.fn(), writeSlot: vi.fn() },
    setInterval: vi.fn(() => 1), clearInterval: vi.fn(),
  });
  const changed = vi.fn();
  const edition = createSteamEdition(window as unknown as Window, changed);
  await vi.waitFor(() => expect(changed).toHaveBeenCalledOnce());
  expect(edition.options.steam.status()).toEqual(account);
  expect(edition.options).not.toHaveProperty('ownsEpisode');
  expect(edition.options).not.toHaveProperty('mountOffer');

  status.mockResolvedValueOnce({ scope: null, online: false });
  window.dispatchEvent(new Event('focus'));
  await vi.waitFor(() => expect(edition.options.steam.status().scope).toBeNull());
  expect(openStore).not.toHaveBeenCalled();
  edition.dispose();
  window.dispatchEvent(new Event('focus'));
  expect(status).toHaveBeenCalledTimes(2);
  expect(window.clearInterval).toHaveBeenCalledWith(1);
});
