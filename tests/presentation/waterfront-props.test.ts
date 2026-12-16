// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { verifiedOriginal } from '../../tools/distribution-sources.ts';
import { readFileSync } from 'node:fs';
import { Mesh, OrthographicCamera } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import register from '../../assets-src/spec002/asset-manifest.json';
import batch from '../../assets-src/spec002/props/C04-C06.json';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import { createQuayPress } from '../../src/state/quay';
import { createDyersBench } from '../../src/state/dyers';
import { createTagLoom } from '../../src/state/tagbridge';
import type { CampaignState } from '../../src/state/types';
import { readWaterfrontInstruments as read } from '../../src/ui/waterfront';
import { quayProps } from '../../src/ui/waterfront-props';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import type { CanopyPrediction } from '../../src/state/canopy-test';
import stable from '../fixtures/spec002/tree-stable.json';
import { fitIronProps, loadIronProps } from '../../src/ui/iron-props';

const hash = (path: string) => verifiedOriginal(path, createHash('sha256').update(readFileSync(path)).digest('hex'));
const model = (path: string) => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(path)).buffer, '');
const planned = register.assets.filter(item => item.batch === 'T116');
async function open(code: keyof typeof batch.rooms) {
  const { path, sha256 } = batch.rooms[code];
  expect(hash(path)).toBe(sha256);
  const { scene: room } = await model(path);
  room.updateMatrixWorld(true);
  const props = await loadIronProps(code, (id, file, use) => {
    expect(use).toBe('prop-placement');
    expect(planned.find(item => item.assetId === id)?.export).toBe(file);
    return model(file);
  });
  const fittings = fitIronProps(room, code, props);
  function active(tag: string) {
    const prefix = tag + '_if_';
    return fittings.get(tag).children.filter(part => part.visible && part.name.startsWith(prefix))
      .map(part => part.name.slice(prefix.length)).sort();
  }
  return { room, props, fittings, active };
}
function visit() {
  const run = structuredClone((example as unknown as CampaignState).episodes.spec002.activeRun);
  return { ...run, journal:{ ...run.journal, evidence:[] }, completedObjectiveIds:['spec002:O01','spec002:O02'] };
}
const original = example as unknown as CampaignState;
function campaign() {
  const s = structuredClone(original);
  const run = s.episodes.spec002.activeRun;
  return { ...s, episodes: { ...s.episodes, spec002: { archivedRuns: [], activeRun: {
    ...run, roomId: 'spec002:C07', safePositionId: 'spec002:C07.entry', safeState: 'safe-preparation' as const,
    completedObjectiveIds: run.completedObjectiveIds.slice(0,4), choices: { 'IC-B1': null, 'IC-B2': null },
    issuedInventory: [], flags: {}, completedQuestIds: [], dialogueEffectIds: [], configurationRevision: 1,
    journal: { ...run.journal, mapRoomIds: run.journal.mapRoomIds.slice(0,9), evidence: run.journal.evidence.filter(e => e.roomId === 'spec002:C03') },
  } } }, outcomeHistory: s.outcomeHistory.filter(e => e.episodeId === 'spec001') };
}
function court(visit: ReturnType<typeof createGuestCityVisit>) {
  const desk = visit.station();
  if (desk?.kind !== 'court') throw new Error('Expected Root Court');
  return desk;
}

type Visit = ReturnType<typeof createGuestCityVisit>;
const prediction: CanopyPrediction = {
  ends: Object.fromEntries(Object.entries(stable.settledTree.ends).map(([id,e])=>[id,e.role+' / '+e.state])),
  quiet:'reports', via:'C2', next:'root / forwarding', cost:'8',
};
function preparation() {
  const v = createGuestCityVisit(campaign());
  const c = court(v);
  c.judge('Alder','priority');
  c.choose('survivors');
  c.judge('Birch','mac');
  expect(v.walk('spec002:C09')).toBe(true);
  return v;
}
function deliver(v: Visit) {
  const {test} = v.orders();
  expect(test.start(prediction)).toBe('');
  for (let n=1; n<=4; ++n) expect(test.move(1)?.step).toBe(n);
  expect(test.confirm('reply')).toBe('');
  expect(v.prepareDispatch()?.kind).toBe('ready');
}
const awake = () => true;
const zero = '00:00:00:00:00:00';
const all = 'ff:ff:ff:ff:ff:ff';
const gateway = '00:00:5e:00:53:01';
const peer = '00:00:5e:00:53:0b';

describe('At the water’s edge', () => {
  it('matches the frozen 13/12/14 allocation and seats 39 different bodies on the survey', async () => {
    expect(hash('assets-src/spec002/asset-manifest.json')).toBe(batch.registerSha256);
    expect(batch.assets).toHaveLength(39);
    expect(batch.assets.map(a=>a.assetId)).toEqual(planned.map(a=>a.assetId));
    const distinctBodies = new Set<string>();
    for (const code of ['C04','C05','C06'] as const) {
      const { room, props, fittings } = await open(code);
      expect(props).toHaveLength({ C04: 13, C05: 12, C06: 14 }[code]);
      const camera = room.getObjectByName(code + '_camera');
      if (!(camera instanceof OrthographicCamera)) throw Error('Missing registered camera');
      for (const { assetId, tag } of props) {
        const source = batch.assets.find(a => a.assetId === assetId)!;
        expect(planned.find(a => a.assetId === assetId)).toMatchObject({ title:source.title, source:source.source,
          export:source.export, roomId:'spec002:' + code, semanticIdentity:'spec002:' + tag });
        expect(hash(source.source)).toBe(source.sourceSha256);
        expect(hash(source.export)).toBe(source.exportSha256);
        expect(source.bevels).toBeGreaterThan(0);
        expect(source.materials).toBeGreaterThan(2);
        const pivot = fittings.get(tag);
        expect(pivot.userData['anchor']).toBe(source.anchor);
        const point = pivot.position.clone().project(camera);
        expect((1+point.x)*600).toBeCloseTo(source.plateXY[0]!,2);
        expect((1-point.y)*270).toBeCloseTo(source.plateXY[1]!,2);
        let count = 0;
        for (const part of pivot.children) {
          if (!(part instanceof Mesh)) throw Error('Expected a mechanical group');
          const mesh = part.geometry;
          const n = mesh.index.count / 3;
          expect(n).toBe(Reflect.get(source.groups,part.name.slice(tag.length+1)));
          count += n;
          const positions = mesh.getAttribute('position');
          expect(mesh.getAttribute('color').count).toBe(positions.count);
          if (part.name === tag + '_body') distinctBodies.add(createHash('sha256')
            .update(Buffer.from(positions.array.buffer,positions.array.byteOffset,positions.array.byteLength)).digest('hex'));
        }
        expect(count).toBe(source.triangles);
      }
    }
    expect(distinctBodies.size).toBe(39);
  });

  it('raises separate shutters for question, answer, IP enclosure, local handoff and archived mapping', async () => {
    const { fittings, active } = await open('C04');
    let awards = 0;
    const press = createQuayPress(visit(), [], awake, () => { awards++; });
    function show() {
      const history = structuredClone(press.history);
      const glass = read(press);
      fittings.show(glass.switches);
      expect(press.history).toEqual(history);
      return glass.reading;
    }
    show();
    expect(active('PR042')).toEqual(['noEntry']);
    expect(press.load('peer','miss',zero)).toBe(true);
    expect(press.ask(all,'192.0.2.1')).toBe(false);
    show();
    expect(active('PR044')).toEqual(['paperPeer']);
    expect(active('PR050')).toEqual([]);
    expect(press.ask(all,'192.0.2.20')).toBe(true);
    show();
    expect(active('PR042')).toEqual(['noEntry']);
    expect(active('PR043')).toEqual(['broadcast']);
    expect(active('PR047')).toEqual(['waiting']);
    expect(active('PR050')).toEqual(['askPeer']);
    expect(active('PR052')).toEqual(['arp']);
    expect(press.listen()).toBe(true);
    expect(show()).toContain('192.0.2.20 → ' + peer);
    expect(active('PR042')).toEqual(['cachePeer']);
    expect(active('PR051')).toEqual(['answer']);
    expect(active('PR054')).toEqual(['cachePeer']);
    expect(press.stamp(gateway,'192.0.2.20')).toBe(false);
    show();
    expect(active('PR044')).toEqual(['paperPeer']);
    expect(press.stamp(peer,'192.0.2.20')).toBe(true);
    expect(press.file('peer')).toBe(true);
    show();
    expect(active('PR044')).toEqual(['paperPeer','peerMac']);
    expect(active('PR052')).toEqual(['ipv4']);
    press.reset();
    expect(show()).toContain('Archive only · 192.0.2.20 → ' + peer);
    expect(active('PR042')).toEqual(['noEntry']);
    expect(active('PR054')).toEqual(['oldPeer']);
    expect(press.load('alternate','hit',zero)).toBe(true);
    expect(press.stamp(gateway,'203.0.113.42')).toBe(true);
    expect(press.file('gateway')).toBe(true);
    expect(show()).toContain('Onward delivery is unknown');
    expect(active('PR043')).toEqual([]);
    expect(active('PR044')).toEqual(['gateMac','paperIsles']);
    expect(active('PR045')).toEqual(['gateMac']);
    expect(active('PR048')).toEqual([]);
    expect(active('PR054')).toEqual(['cacheGate','oldPeer']);
    expect(awards).toBe(1);
    press.reset();
    expect(press.load('remote','unanswered',zero)).toBe(true);
    expect(press.ask(all,'192.0.2.1')).toBe(true);
    expect(press.listen()).toBe(true);
    expect(press.file('none')).toBe(true);
    expect(show()).toContain('Broadcast went unanswered');
    expect(active('PR047')).toEqual(['expired']);
    expect(active('PR051')).toEqual([]);
    expect(active('PR054')).toEqual(['oldGate']);
    expect(active('PR044')).toEqual(['paperFar']);
  });

  it('drives the A3 roller only from this signed Courier run’s completed job', async () => {
    const { fittings, active } = await open('C04');
    const v = preparation();
    deliver(v);
    const issue = v.reviewSignature('courier-escort',null)!;
    expect(issue.beginWarning()).toBe(true);
    expect(issue.confirm()).toBe(true);
    for (const id of ['C07','C06','C04']) expect(v.walk('spec002:'+id)).toBe(true);
    const press = v.station();
    if (press?.kind !== 'quay') throw Error('Expected the Quay');
    const desk = v.orders();
    expect(desk.escort('ask')).toBe('');
    expect(desk.escort('listen')).toBe('');
    expect(desk.escort('address',gateway)).toBe('');
    expect(desk.escort('step')).toBe('');
    expect(desk.escort('step')).toBe('');
    fittings.show(read(press,desk).switches);
    expect(active('PR048')).toEqual([]);
    expect(desk.escort('file','gateway')).toBe('');
    const snapshot = v.capture();
    const result = read(press,desk);
    fittings.show(result.switches);
    expect(result.reading).toContain('local gateway receipt at A3');
    expect(active('PR048')).toEqual(['courier']);
    expect(active('PR054')).toEqual([]);
    expect(active('PR042')).toEqual(['noEntry']);
    expect(v.capture()).toEqual(snapshot);
    const run = snapshot.episodes.spec002.activeRun;
    expect(quayProps(press,{ ...run, runId:crypto.randomUUID() }).switches.courier).toBe(false);
    const evidence = run.journal.evidence.map(e => ({ ...e, stale:true }));
    expect(quayProps(press,{ ...run, journal:{ ...run.journal, evidence } }).switches.courier).toBe(false);
  });

  it('reads a lead separately from observed zero, one, untested and filed counts', async () => {
    const { fittings, active } = await open('C05');
    const dyes = createDyersBench(visit(), [], awake);
    const show = () => fittings.show(read(dyes).switches);
    show();
    expect(active('PR058')).toEqual(['selectedTen']);
    expect(active('PR059')).toEqual(['unstamped']);
    expect(dyes.send()).toBe(true);
    show();
    expect(active('PR059')).toEqual(['dryDesk','eastOffice']);
    expect(active('PR065')).toEqual(['dryDesk']);
    expect(dyes.adjust('lead')).toBe(true);
    show();
    expect(active('PR057')).toEqual(['office','original']);
    expect(active('PR059')).toEqual(['unstamped']);
    expect(active('PR060')).toEqual(['selectedTwenty']);
    expect(active('PR061')).toEqual([]);
    expect(dyes.send()).toBe(true);
    expect(dyes.file('0','1')).toBe(false);
    show();
    expect(active('PR059')).toEqual(['dryOffice','eastDesk']);
    expect(active('PR065')).toEqual(['eastDesk']);
    expect(active('PR066')).toEqual(['original']);
    expect(dyes.file('1','0')).toBe(true);
    show();
    expect(active('PR066')).toEqual(['original','swatch']);
    expect(dyes.adjust('keys')).toBe(true);
    show();
    expect(active('PR058')).toEqual(['selectedTen']);
    expect(active('PR065')).toEqual(['unstamped']);
    expect(active('PR066')).toEqual(['swapped']);
    expect(dyes.proof()).toBeNull();
  });

  it('separates unread stencils, native mismatch, refusal at each end, span bytes and a plain landing', async () => {
    const { fittings, active } = await open('C06');
    const bridge = createTagLoom(visit(), [], awake, () => null, () => { throw Error('Unexpected award'); });
    const show = () => {
      const history = structuredClone(bridge.history);
      const glass = read(bridge);
      fittings.show(glass.switches);
      expect(bridge.history).toEqual(history);
      return glass.reading;
    };
    function trial(name: string) {
      expect(bridge.choose(name)).toBe(true);
      expect(bridge.read('west')).toBe(true);
      show();
      expect(active('PR072')).toEqual(['westOnly']);
      expect(active('PR075')).toEqual([]);
      expect(bridge.read('east')).toBe(true);
      if (name !== 'inspect') expect(bridge.send()).toBe(true);
      return show();
    }
    expect(trial('inspect')).toContain('Native mismatch');
    expect(active('PR075')).toEqual(['mismatch']);
    expect(active('PR069')).toEqual(['east10','west99']);
    expect(active('PR070')).toEqual([]);
    expect(active('PR073')).toEqual([]);
    expect(trial('receiver')).toContain('VID bits 000000010100');
    expect(active('PR067')).toEqual(['twenty']);
    expect(active('PR068')).toEqual(['eastCut','westSet']);
    expect(active('PR070')).toEqual(['twenty']);
    expect(active('PR073')).toEqual(['stoppedEast']);
    expect(active('PR076')).toEqual([]);
    expect(active('PR077')).toEqual(['plusFour']);
    expect(active('PR078')).toEqual(['revised']);
    expect(active('PR079')).toEqual(['tagged']);
    expect(trial('native')).toContain('Untagged');
    expect(active('PR070')).toEqual([]);
    expect(active('PR074')).toEqual(['plain']);
    expect(active('PR076')).toEqual(['registryCopy']);
    expect(active('PR077')).toEqual(['sameSize']);
    expect(active('PR078')).toEqual([]);
    expect(active('PR079')).toEqual([]);
    expect(trial('omit')).toContain('Stopped at West');
    expect(active('PR073')).toEqual(['stoppedWest']);
    expect(active('PR080')).toEqual([]);
    expect(trial('control')).toContain('Comparison ticket');
    expect(active('PR070')).toEqual(['ten']);
    expect(active('PR073')).toEqual(['admitted']);
    expect(active('PR076')).toEqual(['officeCopy']);
    expect(active('PR080')).toEqual(['paired']);
  });
});
