// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { verifiedOriginal } from '../../tools/distribution-sources.ts';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import allocation from '../../assets-src/spec002/asset-manifest.json';
import { readFinalStation } from '../../src/ui/final-stations';
import { active, boundHall, move, reader, restored, walk } from '../state/hall-walk';
import reference from '../fixtures/spec002/lacp-wlan.json';

const rooms = allocation.assets.filter(asset => asset.batch === 'T110');
const digest = (path: string) => verifiedOriginal(path, createHash('sha256').update(readFileSync(path)).digest('hex'));

it.each(rooms)('$title matches the editable source, camera and registered seats', room => {
  const code = room.roomId.slice(-3);
  const survey = JSON.parse(readFileSync(room.source.replace('room.blend','survey.json'),'utf8'));
  expect(survey).toMatchObject({assetId:room.assetId,roomId:room.roomId,camera:code+'_camera',
    source:room.source,sourceSha256:digest(room.source),export:room.export,exportSha256:digest(room.export)});
  const pins = allocation.assets.filter(a => a.roomId === room.roomId && (a.batch === 'T118' || a.kind === 'character-model'));
  const mounts = new Set<string>();
  for (const row of pins) {
    const point = survey.anchors[code+'_'+row.assetId.split('-').at(-1)];
    expect(point,row.title).toHaveLength(2);
    mounts.add(point.join('/'));
  }
  expect(mounts.size).toBe(pins.length);
});

function lit(view: ReturnType<typeof readFinalStation>) {
  return Object.keys(view.switches).filter(name => view.switches[name]).sort();
}
const {cases, bundleTables, probeTraces} = reference.lacp;
describe('Chain Ferry · expose each reading at its own observation', () => {
  it.each(cases)('reads carrier, data membership and local delivery independently · $id', row => {
    const visit = walk('span-works',true);
    move(visit,'C10');
    const desk = visit.instruments.ferry;
    const current = () => readFinalStation(desk,active(visit));
    expect(desk.choose(row.id)).toBe(true);
    desk.hint(3);
    expect(lit(current())).toEqual(['covered','pending','unread']);
    expect(desk.inspect(1)).toBe(true);
    const carriers = row.members.map((state,i) => 'm'+(i+1)+(state === 'lost' ? '_down' : '_up'));
    expect(lit(current())).toEqual([...carriers,'pending','unread']);
    expect(current().reading).not.toContain('Mb/s');
    expect(desk.inspect(2)).toBe(true);
    const table = bundleTables[row.expected.bundle as keyof typeof bundleTables];
    const data: string[] = table.dataMembers;
    const choices = ['m1','m2'].map(name => name + (data.includes(name) ? '_carries' : '_idle'));
    const members = [...choices,...carriers,table.operational ? table.nominalMbps === 100 ? 'single' : 'double' : 'stopped'];
    expect(lit(current())).toEqual([...members,'pending'].sort());
    expect(current().reading).toContain(table.nominalMbps + ' Mb/s');
    expect(desk.inspect(3)).toBe(true);
    const count = probeTraces[row.expected.trace as keyof typeof probeTraces].filter(line => line[2]).length;
    expect(lit(current())).toEqual([...members,count ? 'delivered' : 'empty'].sort());
    expect(current().reading).toContain(count + ' of 3');
    expect(desk.records()).toEqual([]);
    expect(desk.choose(row.id)).toBe(true);
    expect(lit(current())).toEqual(['covered','pending','unread']);
  });
});

it('keeps both stations closed before binding and the road closed before a verdict', () => {
  const visit = walk('span-works',true);
  expect(lit(readFinalStation(reader(visit),active(visit)))).toEqual(['covered','idle','vacant']);
  move(visit,'C12');
  expect(lit(readFinalStation(visit.postern(),active(visit)))).toEqual(['waiting']);
});

for (const charter of ['span-works','courier-escort'] as const) {
  describe(charter, () => {
    for (const repair of [null,'spare-jack','port-reassignment'] as const) {
      it('follows the live docket, signed ruling and local desk · '+(repair ?? 'shutdown'), () => {
        const visit = boundHall(charter);
        const span = charter === 'span-works';
        const hall = () => readFinalStation(reader(visit),active(visit));
        const incident = reader(visit).incident;
        expect(lit(hall())).toEqual(['active','hearing','original','out','pending',span ? 'works' : 'escort'].sort());
        if (repair) {
          expect(incident.send()).toBe(true);
          expect(hall().switches).toMatchObject({silent:true,pending:false,confirmed:false});
          expect(incident.change(repair)).toBe(true);
          expect(hall().switches).toMatchObject({silent:false,pending:true,confirmed:false,original:false});
          expect(hall().reading).toContain('Comparison C5 · VLAN 20.');
          expect(hall().reading).toContain(repair==='spare-jack' ? 'Vacant C3 · VLAN 20.' : 'Vacant C4 · VLAN 10.');
          if (span) expect(incident.span.install()).toBe(true);
          expect(incident.send()).toBe(true);
          expect(hall().switches).toMatchObject({fitted:span,out:!span,confirmed:true,spare:repair==='spare-jack'});
          if (span) expect(incident.span.rehearse() && incident.span.converge() && incident.span.send()).toBe(true);
        }
        const ruling = visit.reviewSignature(!repair ? 'IC-E3' : span ? 'IC-E1' : 'IC-E2',repair)!;
        expect(ruling.beginWarning() && ruling.confirm() && visit.continueVerdict()).toBe(true);
        expect(hall().switches).toMatchObject({hearing:false,vacant:true,works:false,escort:false,
          isolated:!repair,crown:!!repair && span,branch:!!repair && !span,confirmed:!!repair});
        move(visit,'C12');
        const before = visit.capture();
        const desk = () => readFinalStation(visit.postern(),active(visit));
        if (!repair) {
          expect(lit(desk())).toEqual(['isolated','sealed']);
          expect(desk().reading).toContain('No gateway receipt');
          expect(visit.capture()).toEqual(before);
          return;
        }
        const seal = span ? 'crown' : 'branch';
        expect(lit(desk())).toEqual([seal,'letter']);
        expect(visit.capture()).toEqual(before);
        expect(visit.postern().send()).toBe(true);
        expect(lit(desk())).toEqual([seal,'received','unfiled']);
        expect(desk().reading).toContain('onward route unknown');
        expect(visit.postern().file()).toBe(true);
        expect(lit(desk())).toEqual([seal,'filed','received']);
        const continued = restored(visit.capture());
        expect(readFinalStation(continued.postern(),active(continued))).toEqual(desk());
      });
    }
  });
}
