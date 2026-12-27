// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T229. Play the combined game against a disposable HTTPS origin. The
// fixture owns the muted browser, temporary profile and synthetic service.
import { expect, test } from '@playwright/test';
import { authorize } from './support/wilderness/owner-save/harness';
import {
  acknowledged, atlas, begin, button, depart, dialog, example, first, here, isolated, longJournal, loseReply, note, press,
  register, restore, resume, signIn, update, writes,
} from './support/wilderness/interruption';

test.use({ trace: 'off', screenshot: 'off', video: 'off' });
test.describe.configure({ mode: 'default', timeout: 95_000 });

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test('Atlas · cancel a slow crossing, survive a failed import, retry and return with the same notes', async ({ browserName }) => {
  await isolated(browserName, async (host, page) => {
    await resume(page, 'W24');
    const draft = 'Save the return route for the hearing.';
    await note(page, draft, true);
    await press(page, 'Inventory');
    const inventory = await dialog(page).innerText();
    await page.keyboard.press('Escape');
    const entry = await page.locator('.nq-guest-stage').elementHandle();
    await atlas(page);
    const list = page.getByRole('combobox', { name: 'Discovered rooms' });
    const status = page.getByRole('region', { name: 'Great Atlas' }).getByRole('status');
    const slow = /\/assets\/W06-[^/]+\.js$/;
    const pending = deferred();
    const arriving = page.waitForResponse(slow);
    await page.route(slow, async route => {
      await pending.promise;
      await route.fallback();
    });
    try {
      await depart(page, 'W06');
      await expect(status).toContainText('Loading W06');
      await expect(button(page, 'Cancel travel')).toBeFocused();
      await press(page, 'Cancel travel');
      await expect(status).toContainText('Journey cancelled');
      await expect(list).toBeFocused();
    } finally { pending.resolve(); }
    const late = await arriving;
    expect(late.ok()).toBe(true);
    expect(await late.finished()).toBeNull();

    const blocked = /\/assets\/W07-[^/]+\.js$/;
    let misses = 0;
    await page.route(blocked, async route => { misses++; await route.abort('failed'); });
    await depart(page, 'W07');
    await expect(status).toContainText('The room did not load. Try again or continue where you are.');
    expect(misses).toBeGreaterThan(0);
    await expect(list).toHaveValue('spec007:W24');
    await expect(list).toBeFocused();
    await here(page, 'W24');
    expect(await entry.evaluate(room => room.isConnected)).toBe(true);
    await page.unroute(blocked);
    await depart(page, 'W07');
    await here(page, 'W07');
    expect(await entry.evaluate(room => room.isConnected)).toBe(false);
    await note(page, draft);
    await atlas(page);
    await depart(page, 'W24');
    await here(page, 'W24');
    await note(page, draft);
    await press(page, 'Inventory');
    expect(await dialog(page).innerText()).toBe(inventory);
    await page.keyboard.press('Escape');
    await press(page, 'Use');
    await press(page, 'Use Last Router');
    await expect(button(page, 'Send the letter')).toBeVisible();
    expect(host.traffic).toEqual(['GET /session']);
  }, { guest: example('hearing') });
});

test('W07 · blocked room model and real WebGL loss preserve Walk, Talk, a live trace and text navigation', async ({ browserName }) => {
  await isolated(browserName, async (host, page) => {
    await resume(page, 'W24');
    const asset = '**/assets/spec007/rooms/W07/room.glb';
    let fetched = false;
    await page.route(asset, async route => { fetched = true; await route.fulfill({ status: 503 }); });
    await atlas(page);
    await depart(page, 'W07');
    await here(page, 'W07');
    const room = page.locator('.nq-creek');
    const ready = () => expect(room).toHaveAttribute('data-scenery', 'ready', { timeout: 15_000 });
    const canvas = room.locator('canvas');
    const fallback = async () => {
      await expect(room).toHaveAttribute('data-scenery', 'fallback');
      await expect(canvas).toHaveCount(0);
      await expect(page.locator('.nq-scenery-state')).toContainText('3D unavailable');
    };
    await fallback();
    expect(fetched).toBe(true);
    await press(page, 'Talk');
    await press(page, 'Talk to round paddle');
    await expect(dialog(page)).toContainText('One turn, one round');
    await page.keyboard.press('Escape');
    await expect(button(page, 'Talk to round paddle')).toBeFocused();
    await press(page, 'Walk');
    await press(page, 'Walk to round paddle');
    await page.unroute(asset);
    await press(page, 'Retry 3D');
    await expect(button(page, 'Walk to round paddle')).toBeFocused();
    await ready();
    await expect(canvas).toBeVisible();
    await press(page, 'Use');
    await press(page, 'Use round paddle');
    await press(page, 'Next round');
    const trace = page.getByRole('table', { name: /1 s · round 1 · periodic/ });
    await expect(trace).toBeVisible();
    const before = await trace.innerText();
    await expect(button(page, 'Next round')).toBeFocused();
    await canvas.evaluate(element => {
      const gl = (element as HTMLCanvasElement).getContext('webgl2');
      const loss = gl?.getExtension('WEBGL_lose_context');
      if (!gl || gl.isContextLost() || !loss) throw Error('The test requires an active WebGL 2 context.');
      loss.loseContext();
    });
    await fallback();
    expect(await trace.innerText()).toBe(before);
    await expect(button(page, 'Next round')).toBeFocused();
    await press(page, 'Skip to last round');
    await expect(page.getByRole('table', { name: /31 s · round 16/ })).toBeVisible();
    await expect(button(page, 'Previous round')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('table', { name: /29 s · round 15/ })).toBeVisible();
    await expect(button(page, 'Previous round')).toBeFocused();
    await press(page, 'Replay from loss');
    await expect(button(page, 'Next round')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button(page, 'Use round paddle')).toBeFocused();
    await press(page, 'Retry 3D');
    await ready();
    await press(page, 'Scene');
    await press(page, 'Text scene');
    await page.keyboard.press('Escape');
    await expect(button(page, 'Scene')).toBeFocused();
    await expect(canvas).toHaveCount(0);
    const guide = page.getByRole('table', { name: 'Station guide' });
    await expect(guide.locator('tbody button')).toHaveCount(5);
    await press(page, 'Use Count Downula');
    await press(page, 'Next reading');
    await expect(dialog(page)).toContainText('First probe · TTL 1');
    expect(host.traffic).toEqual(['GET /session']);
  }, { guest: example('hearing') });
});

test('W01 · missing music, ambience, effects and speech leave the words playable and all four channels retry', async ({ browserName }) => {
  await isolated(browserName, async (host, page) => {
    await begin(page);
    const files = '**/assets/spec007/audio/W01/*.mp3';
    const denied = new Set<string>();
    await page.route(files, async route => {
      denied.add(new URL(route.request().url()).pathname.split('/').at(-1)!);
      await route.fulfill({ status: 404 });
    });
    await press(page, 'Sound and reading');
    const score = page.locator('.nq-expedition-score'), room = page.locator('.nq-room-sound');
    const lines = page.locator('.nq-room-voices');
    const voice = lines.getByRole('button', { name: 'Play Gary the Gateway', exact: true }).first();
    const words = 'The Lost took a road right off my map. Help me get this letter one hop closer. Look at it first.';
    await expect(voice).toHaveAccessibleDescription(words);
    await press(page, 'Play music');
    await expect(score).toContainText('Music unavailable');
    await press(page, 'Start room sound');
    await expect(room).toHaveAttribute('data-ambience', 'unavailable');
    await expect(room).toHaveAttribute('data-effects', 'unavailable');
    await expect(room).toContainText('Room sound unavailable');
    await page.keyboard.press('Escape');
    await press(page, 'Talk');
    await press(page, 'Talk to Gary the Gateway');
    await expect(page.locator('.nq-shell-status')).toContainText(words);
    await press(page, 'Sound and reading');
    await voice.press('Enter');
    await expect(lines).toContainText('Gary the Gateway is unavailable');
    await expect(button(page, 'Retry Gary the Gateway')).toHaveAccessibleDescription(words);
    await expect(button(page, 'Retry Gary the Gateway')).toBeFocused();
    expect([...denied]).toEqual(expect.arrayContaining(['ridge.mp3', 'air.mp3', 'seal-lift.mp3', 'arrival.mp3']));
    await page.unroute(files);
    await press(page, 'Retry Gary the Gateway');
    await expect(lines).toHaveAttribute('data-state', 'playing');
    await expect(button(page, 'Stop Gary the Gateway')).toHaveAccessibleDescription(words);
    await press(page, 'Stop Gary the Gateway');
    await press(page, 'Retry music');
    await expect(score).toHaveAttribute('data-state', 'playing', { timeout: 12_000 });
    await press(page, 'Retry room sound');
    await expect(button(page, 'Stop room sound')).toBeFocused();
    await expect(room).toHaveAttribute('data-ambience', 'playing', { timeout: 12_000 });
    await expect(room).toHaveAttribute('data-effects', 'ready', { timeout: 12_000 });
    await press(page, 'Stop room sound');
    await press(page, 'Stop music');
    await page.keyboard.press('Escape');
    await here(page, 'W01');
    expect(host.traffic).toEqual(['GET /session']);
  });
});

for (const method of ['GET', 'PUT'] as const) {
  test('Expired session · refuse a stale ' + method + ', sign in from the same tab and choose which copy to keep', async ({ browserName }) => {
    await isolated(browserName, async (host, page) => {
      await begin(page);
      await register(page);
      await signIn(page);
      await first(page);
      await acknowledged(page, 1);
      const before = await host.inspect('github');
      const prior = await host.saved('github');
      expect(prior).toBeTruthy();
      await atlas(page);
      await press(page, /^Walk to W02/);
      await here(page, 'W02');
      const draft = 'This field note was never in the first save.';
      await note(page, draft, true);
      await register(page);
      const log = writes(page);
      expect(await host.expire('github')).toBeGreaterThan(0);
      expect(await host.sessions('github')).toBe(0);
      if (method === 'PUT') await update(page);
      else {
        await press(page, 'Load Existing Save');
        await press(page, 'Discard current progress and load');
      }
      await expect(dialog(page)).toContainText('Sign-in expired');
      expect(host.failures).toContain('401 ' + method + ' /save');
      await expect(button(page, 'Sign in with GitHub')).toBeVisible();
      await expect(button(page, 'Sign in with Google')).toBeVisible();
      await expect(button(page, /Update account save|Load Existing Save/)).toHaveCount(0);
      await expect(dialog(page)).not.toContainText('GitHub traveler');
      expect(await host.inspect('github')).toEqual(before);
      await press(page, 'Keep playing');
      await here(page, 'W02');
      await note(page, draft);
      await register(page);
      await signIn(page);
      await expect(dialog(page)).toContainText('Revision 1');
      await expect(dialog(page)).toContainText('Wilderness · W01');
      await expect(dialog(page)).toContainText('Wilderness · W02');
      expect(log).toHaveLength(method === 'PUT' ? 1 : 0);
      expect(await host.inspect('github')).toEqual(before);
      await press(page, 'Replace With This Adventure');
      await press(page, 'Back to preparation');
      expect(await host.saved('github')).toBe(prior);
      await press(page, 'Replace With This Adventure');
      await press(page, 'Confirm replacement');
      await acknowledged(page, 2);
      expect(log).toHaveLength(method === 'PUT' ? 2 : 1);
      if (method === 'PUT') expect(log[0]!.identity).not.toBe(log[1]!.identity);
      const after = await host.inspect('github');
      expect(after).toMatchObject({ revision: 2, saves:{ rows:1 }, write_receipts:{ rows:2 } });
      await restore(page, 'W02', 2);
      await note(page, draft);
      expect(await host.inspect('github')).toEqual(after);
    }, { problems: ['401 ' + method + ' /save'] });
  });
}

for (const outcome of ['retry', 'review'] as const) {
  test('Lost first-save reply · ' + outcome + ' preserves the one receipt and the active expedition', async ({ browserName }) => {
    await isolated(browserName, async (host, page) => {
      await loseReply(page, 'save', 201);
      const log = writes(page);
      await begin(page);
      const draft = 'I wrote this before the first save.';
      await note(page, draft, true);
      await register(page);
      await signIn(page);
      await first(page);
      const retry = button(page, 'Resume first import');
      await expect(dialog(page)).toContainText('Outcome unconfirmed');
      await expect(retry).toBeFocused();
      const stored = await host.inspect('github');
      expect(stored).toMatchObject({ revision: 1, saves:{rows:1}, write_receipts:{rows:1} });
      expect(log).toHaveLength(1);
      expect(log[0]).toMatchObject({ tagged: true, precondition: '*' });
      await page.keyboard.press('Escape');
      await expect(retry).toBeFocused();
      await press(page, 'Back to room');
      await expect(retry).toBeFocused();
      if (outcome === 'retry') {
        await retry.press('Enter');
        await acknowledged(page, 1);
        expect(log).toHaveLength(2);
        expect(log[1]).toEqual(log[0]);
      } else {
        await press(page, 'Review account instead');
        await expect(dialog(page)).toContainText('Revision 1');
        await expect(dialog(page)).not.toContainText('Your slot is empty');
        await expect(button(page, 'Load Existing Save')).toBeVisible();
        await press(page, 'Keep playing');
        expect(log).toHaveLength(1);
      }
      await note(page, draft);
      expect(await host.inspect('github')).toEqual(stored);
      await restore(page, 'W01', 1);
      await note(page, draft);
      expect(await host.inspect('github')).toEqual(stored);
    });
  });
}

test('Interrupted update · the old save survives an aborted request and the same retry writes exactly once', async ({ browserName }) => {
  await isolated(browserName, async (host, page) => {
    await begin(page);
    await register(page);
    await signIn(page);
    await first(page);
    await acknowledged(page, 1);
    const saved = await host.inspect('github');
    const firstBytes = await host.saved('github');
    await atlas(page);
    await press(page, /^Walk to W02/);
    await here(page, 'W02');
    const draft = 'Return to W01 after checking the mask.';
    await note(page, draft, true);
    await register(page);

    const log = writes(page);
    const block = deferred();
    const route = '**/api/v1/save';
    const intercepted = page.waitForRequest(req => req.method() === 'PUT' && req.url().endsWith('/api/v1/save'));
    await page.route(route, async entry => {
      if (entry.request().method() !== 'PUT') return entry.fallback();
      await block.promise;
      await entry.abort('failed');
    });
    try {
      await update(page);
      await intercepted;
      await expect(dialog(page)).toContainText('Checking with your account');
      await press(page, 'Back to room');
      await page.keyboard.press('Escape');
      await expect(dialog(page)).toContainText('Checking with your account');
      expect(await host.inspect('github')).toEqual(saved);
    } finally { block.resolve(); }
    await expect(dialog(page)).toContainText('Outcome unconfirmed');
    const retry = button(page, 'Retry same operation');
    await expect(retry).toBeFocused();
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ tagged:true, precondition:'"save-1"' });
    expect(await host.saved('github')).toBe(firstBytes);
    expect(await host.inspect('github')).toEqual(saved);
    await page.unroute(route);
    await retry.press('Enter');
    await acknowledged(page, 2);
    expect(log).toHaveLength(2);
    expect(log[1]).toEqual(log[0]);
    const next = await host.inspect('github');
    expect(next).toMatchObject({revision:2, saves:{rows:1}, write_receipts:{rows:2}});
    expect(next.payloadHash).not.toBe(saved.payloadHash);
    await restore(page, 'W02', 2);
    await note(page, draft);
    expect(await host.inspect('github')).toEqual(next);
  });
});

test('Multipart journal · loss of part two publishes nothing until a successful retry', async ({ browserName }) => {
  const guest = longJournal();
  await isolated(browserName, async (host, page) => {
    await resume(page, 'W01');
    await register(page);
    await signIn(page);
    const before = await host.inspect('github');
    const log = writes(page);
    const pieces: string[] = [];
    const route = '**/api/v1/save/part';
    let lost = false;
    await page.route(route, async record => {
      const request = record.request();
      if (request.method() === 'PUT') {
        const piece = request.headers()['x-save-part'] ?? '';
        pieces.push(piece);
        if (!lost && piece === '1') {
          lost = true;
          return record.abort('failed');
        }
      }
      return record.fallback();
    });
    await first(page);
    const retry = button(page, 'Resume first import');
    await expect(retry).toBeFocused({ timeout: 15_000 });
    await expect(dialog(page)).toContainText('Outcome unconfirmed');
    expect(lost).toBe(true);
    expect(pieces).toEqual(['0', '1']);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ tagged:true, precondition:'*' });
    const partial = await host.inspect('github');
    expect(partial.campaign_save_parts.rows).toBe(1);
    expect(partial).toEqual({ ...before, campaign_save_parts: partial.campaign_save_parts });
    expect(partial.saves.rows).toBe(0);
    expect(partial.write_receipts.rows).toBe(0);
    await retry.press('Enter');
    await acknowledged(page, 1);
    expect(pieces).toEqual(['0', '1', '0', '1']);
    expect(log).toHaveLength(3);
    expect(log[1]).toEqual(log[0]);
    expect(log[2]).toEqual(log[0]);
    const live = await host.inspect('github');
    expect(live).toMatchObject({revision:1, saves:{rows:1}, write_receipts:{rows:1}, campaign_save_parts:{rows:2}});
    expect(live.partBytes).toBeGreaterThan(262144);
    await restore(page, 'W01', 1);
    await note(page, guest.episodes.spec007.activeRun!.activeSegment.journal.personalNotes);
    expect(await host.inspect('github')).toEqual(live);
  }, { guest, problems: ['409 PUT /save', '409 PUT /save'] });
});

test('Stale receipt · a lost reply cannot outrank the next browser’s newer account save', async ({ browserName }) => {
  await isolated(browserName, async (host, page) => {
    await loseReply(page, 'save', 200);
    await begin(page);
    await register(page);
    await signIn(page);
    await first(page);
    await acknowledged(page, 1);
    const original = 'The first browser checked the gateway.';
    await note(page, original, true);
    await register(page);
    const log = writes(page);
    await update(page);
    await expect(dialog(page)).toContainText('Outcome unconfirmed');
    const earlier = await host.inspect('github');
    expect(earlier).toMatchObject({ revision:2, write_receipts:{ rows:2 } });

    const later = await host.client();
    await begin(later);
    await register(later);
    await signIn(later);
    await restore(later, 'W01', 2);
    await note(later, original);
    await atlas(later);
    await press(later, /^Walk to W02/);
    await here(later, 'W02');
    await note(later, 'The second browser crossed the bridge.', true);
    await register(later);
    await update(later);
    await acknowledged(later, 3);
    const latest = await host.inspect('github');
    expect(latest).toMatchObject({ revision:3, saves:{ rows:1 }, write_receipts:{ rows:3 } });

    await press(page, 'Retry same operation');
    await expect(dialog(page)).toContainText('The account record changed');
    expect(log).toHaveLength(2);
    expect(log[1]).toEqual(log[0]);
    await press(page, 'Keep playing');
    await note(page, original);
    await register(page);
    await expect(dialog(page)).toContainText('Revision 3');
    await expect(dialog(page)).not.toContainText('Retry the same operation');
    await expect(dialog(page)).not.toContainText('Revision 1');
    await expect(dialog(page)).toContainText('Wilderness · W02');
    await expect(dialog(page)).toContainText('Wilderness · W01');
    expect(await host.inspect('github')).toEqual(latest);
  });
});

test('W09 · an interrupted signature retries the original operation without replacing the slot', async ({ browserName }) => {
  await isolated(browserName, async (host, page) => {
    await host.seed('github', example('returned'));
    await loseReply(page, 'wilderness/choice', 200);
    await begin(page);
    await register(page);
    await signIn(page);
    await restore(page, 'W09', 1);
    const before = await host.inspect('github');
    const prior = await host.saved('github');
    expect(prior).toBeTruthy();
    const log = writes(page, 'wilderness/choice');
    await press(page, 'Use');
    await press(page, 'Use Dijkstra');
    await press(page, 'Compare the neighbours');
    await page.locator('input[name="area"]').fill('0');
    for (const phase of ['before', 'after']) {
      const cut = phase === 'after';
      for (const [router, cost] of Object.entries({ C:5, E:7, B:cut ? 10 : 8, D:cut ? 11 : 9 })) {
        await page.locator('input[name="' + phase + router + '"]').fill(String(cost));
      }
      for (const path of cut ? ['ABD', 'ACED'] : ['ACBD']) {
        await page.locator('input[name="' + phase + 'Path"][value="' + path + '"]').check();
      }
    }
    for (const step of ['Repair and send Hellos', 'Run SPF from A', 'Cut C–B', 'Recalculate the web',
      'File both trees', 'Review Link-State Accord']) await press(page, step);
    await expect(dialog(page)).toContainText('Your account records this choice');
    await press(page, 'Sign the Link-State Accord');
    await expect(dialog(page)).toContainText('Signature unconfirmed');
    await expect(button(page, 'Review DUAL Accord')).toHaveCount(0);
    const signed = await host.inspect('github');
    expect(signed.wilderness_operations.rows).toBe(before.wilderness_operations.rows + 1);
    expect(signed.write_receipts).toEqual(before.write_receipts);
    expect(signed.saves).toEqual(before.saves);
    await press(page, 'Retry the same signature');
    await expect(page.getByText(/O09 verified · Link-State Accord/).first()).toBeVisible({ timeout: 12_000 });
    expect(log).toHaveLength(2);
    expect(log[0]!.tagged).toBe(true);
    expect(log[1]).toEqual(log[0]);
    expect(await host.inspect('github')).toEqual(signed);
    expect(await host.saved('github')).toBe(prior);
    await restore(page, 'W09', 1);
    await expect(page.getByText(/O09 verified · Link-State Accord/).first()).toBeVisible();
    expect(await host.inspect('github')).toEqual(signed);
  });
});

test('Expired binding · a different provider neither inherits the first slot nor silently reopens replay', async ({ browserName }) => {
  await isolated(browserName, async (host, page) => {
    await resume(page, 'W24');
    await register(page);
    await signIn(page);
    await first(page);
    await acknowledged(page, 1);
    const one = await host.inspect('github');
    const other = await host.inspect('google');
    const draft = 'This hearing still belongs to the first adventure.';
    await note(page, draft, true);
    await register(page);
    await expect(button(page, 'Return to the Observatory')).toBeEnabled();
    await expect(button(page, 'Replay the Wilderness')).toBeEnabled();
    expect(await host.expire('github')).toBeGreaterThan(0);
    await update(page);
    await expect(dialog(page)).toContainText('Sign-in expired');
    await expect(button(page, /Replay the Wilderness|Return to the Observatory/)).toHaveCount(0);
    const log = writes(page);
    await authorize(page, 'google', 'Approve');
    await expect(dialog(page)).toContainText('Google traveler · Google · One account slot');
    await expect(dialog(page)).toContainText('Your slot is empty');
    await expect(dialog(page)).not.toContainText('GitHub traveler');
    await expect(button(page, /Load Existing Save|Update account save|Replay the Wilderness|Return to the Observatory/)).toHaveCount(0);
    await press(page, 'Keep playing');
    await here(page, 'W24');
    await note(page, draft);
    expect(await host.inspect('github')).toEqual(one);
    expect(await host.inspect('google')).toEqual(other);
    expect(log).toEqual([]);
  }, { guest: example('hearing'), problems: ['401 PUT /save'] });
});

test('Stale read and stale write · conflict reopens on the latest revision without importing it', async ({ browserName }) => {
  await isolated(browserName, async (host, page) => {
    await begin(page);
    await register(page);
    await signIn(page);
    await first(page);
    await acknowledged(page, 1);
    const draft = 'Keep this copy while reviewing other saves.';
    await note(page, draft, true);
    await register(page);
    const log = writes(page);
    const second = await page.context().newPage();
    await second.goto(host.url);
    await press(second, 'Continue');
    await press(second, 'Restore this save');
    await here(second, 'W01');
    for (const revision of [2, 3] as const) {
      await note(second, 'Newer copy ' + revision, true);
      await register(second);
      await update(second);
      await acknowledged(second, revision);
      const latest = await host.inspect('github');
      expect(latest).toMatchObject({ revision, saves:{ rows:1 }, write_receipts:{rows:revision} });
      if (revision === 2) {
        await update(page);
        await expect(dialog(page)).toContainText('The account record changed');
        expect(host.failures).toContain('412 PUT /save');
      } else {
        await press(page, 'Load Existing Save');
        await press(page, 'Discard current progress and load');
        await expect(dialog(page)).toContainText('The account record changed');
      }
      await press(page, 'Keep playing');
      await note(page, draft);
      await register(page);
      await expect(dialog(page)).toContainText('Revision ' + revision);
      expect(await host.inspect('github')).toEqual(latest);
      expect(log).toHaveLength(1);
    }
  }, { problems: ['412 PUT /save'] });
});
