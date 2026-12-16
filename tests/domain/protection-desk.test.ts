// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import quest from '../../content/spec002/quests/protection-desk.json';
import { correction, protectionFiles, readAdmission, readInspection, readWitnesses } from '../../src/domain/protection-desk';
import deck from '../fixtures/spec002/discovery-guards.json';

const { admission, inspection, witnesses } = deck;
const cards = protectionFiles();
describe('DL10 · Mirror Inspector against the independent T013 records', () => {
  it('keeps the approved inputs in order and the answer deck out of play', () => {
    expect(quest.admission).toMatchObject({ profile:admission.profile, observer:admission.observer, vid:admission.vid, frameSource:admission.frameSource });
    expect(quest.inspection).toMatchObject({ arp:inspection.arp, bindingRows:inspection.bindingRows,
      inventory:inspection.inventory, aclRows:inspection.aclRows, profile:inspection.profile, atSec:inspection.atSec });
    expect(quest.witnesses).toMatchObject({ profile:witnesses.profile, id:witnesses.id, records:witnesses.records });
    expect(JSON.stringify(quest)).not.toContain('"expected"');
    expect(cards.map(c=>c.id)).toEqual([...admission.cases,...inspection.cases,witnesses].map(c=>c.id));
  });

  for (const [i,{ expected,...slip }] of [...admission.cases,...inspection.cases].entries()) {
    it(slip.id + ' requires all three findings and supports corrections', () => {
      const card = cards[i]!;
      expect([...quest.admission.cases,...quest.inspection.cases][i]).toMatchObject(slip);
      expect(card.answer).toEqual(expected);
      for (const key of Object.keys(expected)) {
        expect(correction(card,{ ...expected, [key]:'' })).toBeTruthy();
        expect(correction(card,{ ...expected, [key]:'invented' })).toBeTruthy();
      }
      expect(correction(card,expected)).toBeNull();
    });
  }

  it('accepts exactly the independent answer among all 1,476 choices exposed by the desk', () => {
    const dials = {
      admission:{
        source:['permitted','drop-restrict-port-up','disabled'],
        ordinaryDataAtControlledPort:['admitted','withheld','insufficient-evidence'],
        person:['secure-mac','session','unestablished'],
      },
      inspection:{
        disposition:['permit','drop','insufficient-evidence','pass-without-inspection'],
        basis:['press','pressPermit','no-applicable-permit','acl-page-unavailable','ingress-trust','ticket'],
        response:['record-local-check','request-approved-policy','request-binding','request-vlan-acl','request-asset-ticket','record-trust'],
      },
      witnesses:{
        trail:['tap-fdb-cache','cache-fdb-tap','same'], inputErrorDelta:['0','2','8','10'],
        destinationReceipt:['received','lost','unobserved'], cause:['proved-arp','insufficient-evidence'],
      },
    };
    const expected = [...admission.cases,...inspection.cases,{ expected:{
      trail:'tap-fdb-cache', inputErrorDelta:String(witnesses.expected.inputErrorDelta),
      destinationReceipt:witnesses.expected.destinationReceipt, cause:witnesses.expected.cause,
    } }];
    let count = 0;
    for (const [i,card] of cards.entries()) {
      let options: Record<string,string>[] = [{}];
      for (const [field,labels] of Object.entries(dials[card.kind])) {
        options = options.flatMap(item=>labels.map(value=>({ ...item,[field]:value })));
      }
      count += options.length;
      expect(options.filter(answer=>!correction(card,answer)),card.id).toEqual([expected[i]!.expected]);
    }
    expect(count).toBe(1476);
  });

  it('attributes four observations to their own points in time, with limited conclusions', () => {
    const { request, ...expected } = witnesses.expected;
    expect(request).toContain('Quay');
    const card = readWitnesses()!;
    expect(card.observations).toEqual(expected);
    const answer = { trail:'tap-fdb-cache', inputErrorDelta:String(expected.inputErrorDelta),
      destinationReceipt:expected.destinationReceipt, cause:expected.cause };
    expect(correction(card,answer)).toBeNull();
    for (const [key,wrong] of Object.entries({ trail:'cache-fdb-tap', inputErrorDelta:'10',
      destinationReceipt:'received', cause:'proved-arp' })) {
      expect(correction(card,{ ...answer,[key]:wrong })).toBeTruthy();
    }
    const copy = structuredClone(quest.witnesses);
    copy.records.counters.end++;
    expect(readWitnesses(copy)?.answer.inputErrorDelta).toBe('3');
  });

  it('compares evidence instead of matching titles or IDs, including expiry, ACL priority and MAC spelling', () => {
    const source = structuredClone(quest.inspection);
    const slip = source.cases[0]!;
    source.bindingRows.press.expiresSec = source.atSec;
    expect(readInspection(slip,source)?.answer.disposition).toBe('drop');
    source.bindingRows.press.expiresSec++;
    source.bindingRows.press.mac = '0200.0000.2014';
    expect(readInspection(slip,source)?.answer.basis).toBe('press');
    source.bindingRows.press.ip = '192.0.2.21';
    expect(readInspection(slip,source)?.answer.disposition).toBe('drop');
    source.bindingRows.press.ip = '192.0.2.20';
    source.bindingRows.press.port = 'east-2';
    expect(readInspection(slip,source)?.answer.disposition).toBe('drop');
    source.bindingRows.press.port = 'stamp-1';
    source.bindingRows.press.vid = 10;
    expect(readInspection(slip,source)?.answer.disposition).toBe('drop');
    source.bindingRows.press.vid = 20;
    expect(readInspection({ ...slip,acls:['pressPermit'] },source)?.answer.basis).toBe('pressPermit');
    expect(readInspection({ ...slip,acls:['eastPermit'] },source)?.answer.basis).toBe('press');
    expect(readAdmission({ ...quest.admission.cases[2]!, secureMacs:['02-00-00-00-20-14'] })?.answer.source).toBe('permitted');
  });

  it('rejects bad references, unsupported controls, impossible chronology and duplicate cases as authoring errors', () => {
    type Change = (deck: typeof quest) => void;
    const changes: Change[] = [
      d=>d.revision++, d=>d.admission.mode='shutdown', d=>d.admission.limit++, d=>d.admission.frameSource='01:02:03:04:05:06',
      d=>d.admission.cases[0]!.session='unrecognized', d=>d.admission.cases[2]!.secureMacs=[],
      d=>d.inspection.cases[3]!.bindings=['constructor'], d=>d.inspection.cases[0]!.acls=['unknown'],
      d=>d.inspection.cases[6]!.inventory='withdrawn', d=>d.inspection.cases[3]!.trust='assumed',
      d=>d.inspection.inventory.fixed.port='east-2', d=>d.inspection.bindingRows.press.expiresSec=-1,
      d=>d.inspection.arp.senderMac='invalid', d=>d.inspection.atSec=1.5, d=>d.inspection.cases.pop(),
      d=>d.witnesses.records.cache.sec=100, d=>d.witnesses.records.counters.end=7,
      d=>d.witnesses.records.fdb.observer='Quay', d=>d.witnesses.id=d.admission.cases[0]!.id,
    ];
    for (const change of changes) {
      const copy = structuredClone(quest);
      change(copy);
      expect(protectionFiles(copy),String(change)).toEqual([]);
    }
  });
});
