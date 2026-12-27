// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable guest only. Walk through all three gates with actual earned observations.
import { passageVisit } from '../../../src/app/wilderness/passage-visit.ts';
import { passageHost } from './passage-campaign.ts';

export function gatesHost(source?:Parameters<typeof passageHost>[0]) {
  return throughPortal(passageHost(source));
}

export function throughPortal(h:ReturnType<typeof passageHost>) {
  const visit = passageVisit(h)!;
  visit.advance({type:'send',bytes:1400},visit.state);
  visit.advance({type:'explain',greExposesContents:true,requiresConfidentiality:true,portalProtocol:41},visit.state);
  if (visit.advance('file',visit.state)?.phase !== 'proven') throw Error('Missing O17');
  visit.dispose();
  h.move('W19');
  return h;
}
