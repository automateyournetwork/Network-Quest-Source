// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { mountObservatory,observatoryTools } from '../../../src/app/wilderness/W09.ts';
import { observatoryVisit } from '../../../src/app/wilderness/observatory-visit.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { toCanopy } from './observatory-campaign.ts';
import { segment } from './road-campaign.ts';

const host = toCanopy();
const session = { adventureId:host.current().adventureId, generation:1, revision:1 };
const mode = location.search.slice(1);
const account = mode === 'account' ? {
  current: () => session,
  async submit(request) {
    const delivered = window.submitAccord(host.current(),request);
    if (innerWidth === 1440) await new Promise(resolve => { window.releaseReply = resolve; });
    return delivered;
  },
} : undefined;

if (mode !== 'play') {
  const before = { costs:{ B:8,C:5,D:9,E:7 }, pathsToD:['ACBD'] };
  const after = { costs:{ B:10,C:5,D:11,E:7 }, pathsToD:['ABD','ACED'] };
  const visit = observatoryVisit(host);
  for (const action of ['inspect',{ type:'repair-and-predict',edit:{ 'C.area':0 },before,after },
    'trace','cut','rebuild','file']) visit.advance(action,visit.state);
  if (!visit.canOfferAccord()) throw Error('O09 absent');
  visit.dispose();
}

const room = { id:'W09',title:'The Observatory',compactTitle:'Observatory',toolText:observatoryTools,
  mount(ctx) {
    let dispose = mountObservatory(ctx,host,account);
    window.readAccord = () => ({ image:JSON.stringify(host.current()),installs:host.state.installs,
      signature:segment(host.current()).choices['spec007:EW-B1'] });
    window.revoke = () => { host.state.allowed = false; };
    window.revisit = () => {
      dispose();
      host.move('W08');
      host.move('W09');
      dispose = mountObservatory(ctx,host,account);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'),[room],room);
if (account) {
  document.querySelector('.nq-save-indicator').textContent = 'Test account';
  document.querySelector('.nq-save p').textContent = 'Disposable local account. The save is unchanged by a signature.';
}
