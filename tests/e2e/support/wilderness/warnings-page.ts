// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Private browser fixture. Real W09/W24 encounters, journals and warnings.
// Only the disposable test process can call the isolated PHP choice fixture.
import { mountObservatory, observatoryTools } from '../../../../src/app/wilderness/W09.ts';
import { mountHarbor, harborTools } from '../../../../src/app/wilderness/W24.ts';
import { createCampaignNotebook } from '../../../../src/app/wilderness/campaign-notebook.ts';
import { withDiscoveries } from '../../../../src/app/wilderness/discoveries.ts';
import type { GuestRoom, GuestRoomId } from '../../../../src/app/wilderness/guest-room.ts';
import { observatoryVisit } from '../../../../src/app/wilderness/observatory-visit.ts';
import type { AccordAccount, AccordRequest } from '../../../../src/state/wilderness/binding.ts';
import type { WildernessSnapshot } from '../../../../src/state/wilderness/campaign-types.ts';
import { createDiscoveryJournal } from '../../../../src/state/wilderness/discoveries.ts';
import { createWildernessParty } from '../../../../src/state/wilderness/party.ts';
import { worldLocation } from '../../../../src/state/wilderness/run.ts';
import { createWildernessSlot, type SlotRequest } from '../../../../src/ui/wilderness/slot.ts';
import { toCanopy } from '../../../app/wilderness/observatory-campaign.ts';
import { game, segment } from '../../../app/wilderness/road-campaign.ts';
import { mountGuestFieldwork } from './mount.ts';

export interface WarningWindow extends Window {
  arrival: WildernessSnapshot;
  submitSignature(image: WildernessSnapshot, request: AccordRequest): ReturnType<AccordAccount['submit']>;
  probe(): { image: WildernessSnapshot; installs: number; requests: string[]; replies: number; applied: number };
  revoke(): void;
  changeAccount(): void;
  releaseReply(): void;
}
const browser = window as unknown as WarningWindow;
const params = new URLSearchParams(location.search);
const id = params.get('room') ?? 'W24', slot = params.get('slot');
const signed = params.has('account');

function observatory() {
  const host = toCanopy(), visit = observatoryVisit(host);
  if (!visit) throw Error('Observatory unavailable');
  const before = { costs: { B:8,C:5,D:9,E:7 }, pathsToD:['ACBD'] };
  const after = { costs: { B:10,C:5,D:11,E:7 }, pathsToD:['ABD','ACED'] };
  for (const action of ['inspect', { type:'repair-and-predict', edit:{ 'C.area':0 }, before, after },
    'trace','cut','rebuild','file'] as const) visit.advance(action, visit.state);
  if (!visit.canOfferAccord()) throw Error('Missing O09');
  visit.dispose();
  return host;
}

function harbor() {
  const image = browser.arrival;
  if (!slot) {
    const active = segment(image);
    Object.assign(image.episodes.spec007.activeRun!, { safeState:'stable-exploration' });
    Object.assign(active.choices, { 'spec007:EW-B2': null });
    Object.assign(active.journal, { evidence: active.journal.evidence.filter(row =>
      !['spec007:O24','spec007:lead-great-crossing'].includes(row.subjectId)) });
    Object.assign(image.episodes.spec007.collection, { itemIds: [] });
    Object.assign(image, { outcomeHistory: [] });
  }
  return game(image);
}

const host = id === 'W09' ? observatory() : harbor();
const snapshot = host.current();
const session = { adventureId: snapshot.adventureId, generation: 1, revision: 1 };
const requests: string[] = [];
let receipt: Awaited<ReturnType<AccordAccount['submit']>> | undefined;
let replies = 0, applied = 0;
const delayed = new Promise<void>(resolve => { browser.releaseReply = resolve; });
browser.probe = () => ({ image: host.current(), installs: host.state.installs, requests, replies, applied });
browser.revoke = () => { host.state.allowed = false; };
browser.changeAccount = () => { session.generation++; };
const account: AccordAccount | undefined = signed ? {
  current: () => session,
  async submit(request) {
    requests.push(JSON.stringify(request));
    if (!receipt) receipt = await browser.submitSignature(host.current(), request);
    if (params.has('delay')) await delayed;
    replies++;
    if (params.has('lost') && replies === 1) throw Error('Drop the first reply');
    return receipt;
  },
} : undefined;

const toolText = id === 'W09' ? observatoryTools : harborTools;
const notebook = createCampaignNotebook(host, toolText.notebook);
const party = createWildernessParty(notebook.field), journal = createDiscoveryJournal(party.field);
const room: GuestRoom & { toolText: typeof toolText } = {
  // This private fixture uses the original three-room guest frame.
  id: id as GuestRoomId, title: id === 'W09' ? 'The Observatory' : 'The Last Router', toolText,
  mount(ctx) {
    withDiscoveries(ctx, journal, scene => id === 'W09' ? mountObservatory(scene, journal.field, account)
      : mountHarbor(scene, journal.field, account));
  },
};
mountGuestFieldwork(document.querySelector('main')!, [room], room, {
  ...notebook.tools,
  register({ctx}, opener) {
    const installed = host.current();
    const register = createWildernessSlot(ctx.doc, {
      current: () => ({ snapshot: host.current(), activity: worldLocation(host.current())!.safeState }),
      access: host.access, rights: () => ({ episode3: host.state.allowed }), close: () => ctx.close(),
      account: () => signed ? {
        kind:'signed', backed: slot !== 'import' && slot !== 'replace', generation: session.generation,
        provider:'github', displayName:'Local test', slot: slot === 'import' ? null :
          { revision:1, savedAt:'2026-12-19T00:00:00Z', snapshot },
      } : { kind:'guest' },
      installGuest(candidate, expected) {
        if (!host.replace(expected, candidate)) return false;
        applied++;
      },
      async submit(request: SlotRequest) {
        // The slot transport is deliberately observable at its dispatch
        // boundary. Separate login and transfer suites exercise HTTP.
        requests.push(JSON.stringify(request));
        if (params.has('delay')) await delayed;
        replies++;
        if (params.has('lost') && replies === 1) return 'unconfirmed';
        return { apply() {
          if (!host.replace(installed, request.candidate)) return false;
          applied++;
          return true;
        } };
      },
    });
    ctx.open('Expedition register', register.element, opener, register.dispose);
  },
});
