// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { request, villagePrefix } from '../../domain/network/policy-access.ts';
import type { PracticePage } from './practice.ts';
import { ministryStart, runPolicyTrial, type Translation } from '../../domain/network/policy.ts';
import type { Compact } from './ministry-visit.ts';

// The mill's final first match drives a new packet demonstration in both tables.
// Even a correctly predicted denial is only a practice result.
export function passportEdit(accord: Compact, move:'permit'|'deny'|'none', predict:'permit'|'deny') {
  const edit = runPolicyTrial('Revise',{ priorProof:false },{ type:'edit',start:100,increment:10,
    deleteSeq:move === 'none' ? null : move === 'permit' ? 110 : 100,
    reinsertAt:move === 'none' ? null : move === 'permit' ? 90 : 120,predict });
  const last = edit.events.filter(e=>e.type === 'acl.checked').at(-1);
  const trace = runPolicyTrial('Ministry',ministryStart(accord),{ type:'trace-library',keepTablesSeparate:true,
    importLibrary:['RED','BLUE'],aclOrder:last?.['verdict'] === 'permit' ? 'permit-first' : 'deny-first',
    testOrder:['RED','BLUE'],identifyReturnBy:['protocol','insideGlobal','outsideGlobal'] });
  return { edit,trace };
}

// The two villages already have library routes in this copy. Only the
// packet exercise runs, so an unsigned guest can use it without a relay.
export function passportOffice(accord: Compact | null = null): PracticePage | null {
  function run(move: 'permit' | 'deny' | 'none'): PracticePage | null {
    const { edit, trace } = passportEdit(accord ?? 'Link-State', move, 'permit');
    const decisions = edit.events.filter(e => e.type === 'acl.checked');
    const translations = trace.residual['live'] as readonly Translation[] | undefined;
    if (edit.outcome === 'authoring-error' || trace.outcome !== 'observed' || trace.residual.newProof ||
      !decisions.length || !translations) return null;
    const strip = decisions.map(e => e['seq'] + ' · ' + e['verdict']);
    if (move === 'none') {
      if (translations.length || trace.events.filter(e => e['reason'] === 'explicit-deny').length !== 2) return null;
      return {
        heading:'No replies',
        strip, lines:['Renumbering preserves the order. The broad deny still matches first. The mill never reaches the permit.',
          'Both requests stop before translation. Move either rule past the other and try again.'],
      };
    }
    if (translations.length !== 2 || translations[0]?.vrf !== 'RED' || translations[1]?.vrf !== 'BLUE' ||
      !trace.events.some(e => e['reason'] === 'implicit-deny')) return null;
    const returns: string[] = [];
    for (const t of translations) {
      const leg = t.vrf + '-reply';
      const restore = trace.events.find(e => e['leg'] === leg && e.type === 'ingress.passed');
      const out = trace.events.find(e => e['leg'] === leg && e.type === 'frame.sent');
      if (!out || restore?.['lookupVrf'] !== t.vrf || !restore['destinationTranslation']) return null;
      returns.push(t.insideGlobal.join(':') + ' → ' + t.vrf + ' via ' + out['link'] + ' → ' + t.insideLocal.join(':'));
    }
    const final = (heading: string): PracticePage => ({
      heading, strip:returns,
      lines:['The local address and port are identical for both borrowers. Match UDP, the library at ' +
        request.dst.join(':') + ' and the translated address and port on each slip.',
      'Each match restores the village table (VRF) and local destination before route lookup.',
      'A separate probe to 192.0.2.51 matches neither rule. It reaches the implicit deny at the end.'],
    });
    return {
      heading:'The permit catches both requests',
      strip,
      lines:['First matches on the mill, from the original numbers to your edit. Natalie copies the final order to both villages. Each keeps its own table.',
        'Translation slips · ' + [...translations].reverse().map(t => t.vrf + ' · ' + t.insideGlobal.join(':')).join(' / '),
        'The library replies to ' + translations.map(t => t.insideGlobal.join(':')).join(' then ') + '. Where do those replies go?'],
      actions:{
        'BLUE then RED': final('Check the global addresses'),
        'Local address only': final('One house number fits twice'),
        'RED then BLUE': final('Both books find their way home'),
      },
    };
  }
  const same = run('none'), permit = run('permit'), deny = run('deny');
  if (!same || !permit || !deny) return null;
  return {
    heading:'The first matching stamp',
    strip:['100 · deny ' + villagePrefix + ' to the library', '110 · permit this exact request'],
    lines:['Both villages have a route to the library. Each sends the same UDP request from ' + request.src.join(':') +
      ' to ' + request.dst.join(':') + '.',
    'This access list (ACL) stops at its first match. Natalie has renumbered lines 10 and 20 to 100 and 110. Which edit lets both requests through?'],
    actions:{ 'Renumber only':same, 'Move permit to 90':permit, 'Move deny to 120':deny },
  };
}
