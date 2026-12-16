// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { verifiedOriginal } from '../../tools/distribution-sources.ts';
import { readFileSync } from 'node:fs';
import { Mesh, OrthographicCamera } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import register from '../../assets-src/spec002/asset-manifest.json';
import batch from '../../assets-src/spec002/props/C01-C03.json';
import { createCustomsTicket, pressSpecimen } from '../../src/domain/customs-ticket';
import { createAddressExchange } from '../../src/domain/address-exchange';
import { createBellClerk } from '../../src/state/bell-clerk';
import type { OutcomeEvent } from '../../src/state/types';
import { customsProps, exchangeProps, foundryProps } from '../../src/ui/workshop-props';
import { balcony } from '../fixtures/migrations/spec001-cases';
import { fitIronProps, loadIronProps } from '../../src/ui/iron-props';

const hash = (path: string) => verifiedOriginal(path, createHash('sha256').update(readFileSync(path)).digest('hex'));
const model = (path: string) => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(path)).buffer, '');
const planned = register.assets.filter(item => item.batch === 'T115');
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
describe('The Customs bench, press and brass counter', () => {
  it('matches the frozen 10/15/16 allocation and seats 41 different bodies on the survey', async () => {
    expect(hash('assets-src/spec002/asset-manifest.json')).toBe(batch.registerSha256);
    expect(batch.assets).toHaveLength(41);
    expect(batch.assets.map(a=>a.assetId)).toEqual(planned.map(a=>a.assetId));
    const distinctBodies = new Set<string>();
    for (const code of ['C01','C02','C03'] as const) {
      const { room, props, fittings } = await open(code);
      expect(props).toHaveLength({ C01: 10, C02: 15, C03: 16 }[code]);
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
    expect(distinctBodies.size).toBe(41);
  });

  it('punches the validated crossing separately from this local lead and its history', async () => {
    const { fittings, active } = await open('C01');
    const ticket = createCustomsTicket();
    const event = balcony.expected.outcomeHistory.at(-1) as unknown as OutcomeEvent;
    expect(event.outcome).toBe('E02');
    function read(handover?: OutcomeEvent) {
      fittings.show({ ...customsProps(ticket, handover), glass_unread: !ticket.carrierReading,
        glass_up: !!ticket.carrierReading && ticket.carrier, glass_down: !!ticket.carrierReading && !ticket.carrier });
      return ['PR001', 'PR004', 'PR007', 'PR008', 'PR010'].flatMap(active);
    }
    expect(read()).toEqual(['glass_unread', 'unread']);
    expect(read({ ...event, route: null })).toEqual(read());
    expect(read({ ...event, outcome: 'E01' })).toEqual(['crossing', 'glass_unread', 'unread']);
    expect(read(event)).toEqual(['crossing', 'loan', 'glass_unread', 'unread']);
    ticket.measure();
    expect(ticket.passes).toBe(false);
    expect(read()).toEqual(['glass_unread', 'fresh']);
    ticket.lookCarrier();
    ticket.loadStrip();
    ticket.send('intact');
    expect(read()).toEqual(['glass_down', 'fresh']);
    ticket.configure('repaired');
    expect(read()).toEqual(['glass_unread', 'old']);
    ticket.lookCarrier();
    expect(read()).toEqual(['glass_up', 'fresh']);
    expect(ticket.reading).toBeUndefined();
    ticket.send('damaged');
    expect(read()).toEqual(['glass_up', 'received', 'fresh']);
    ticket.retry();
    expect(read(event)).toEqual(['crossing', 'loan', 'glass_unread', 'old']);
  });

  it('matches the dies and both rows of the comparator to the actual six fields in capture order', async () => {
    const { fittings, active } = await open('C02');
    const ticket = createCustomsTicket();
    const hex = (value?: Uint8Array | null) => Buffer.from(value ?? []).toString('hex').toUpperCase();
    function read() {
      fittings.show(foundryProps(ticket));
      return ['PR017', 'PR019', 'PR020', 'PR024', 'PR025'].flatMap(active);
    }
    expect(read()).toEqual(['noFrame', 'noFrame']);
    ticket.loadStrip();
    ticket.send('intact');
    expect(read()).toEqual(['loaded', 'noFrame', 'noFrame']);
    ticket.configure('fiber');
    ticket.measure();
    ticket.lookCarrier();
    for (const specimen of ['damaged', 'intact', 'damaged'] as const) {
      const good = specimen === 'intact';
      const bytes = pressSpecimen(specimen);
      const end = [0, 6, 12, 14, 54, 60, 64];
      expect(bytes).toHaveLength(64);
      expect(end.slice(1).map((to, i) => bytes.slice(end[i], to).length)).toEqual([6, 6, 2, 40, 6, 4]);
      expect(hex(bytes.slice(12, 14))).toBe('0800');
      expect(hex(bytes.slice(42, 44))).toBe('4E51');
      expect(hex(bytes.slice(54, 60))).toBe(good ? '000000000000' : '000000000001');
      ticket.send(specimen);
      const receipt = ticket.trace!.steps.at(-1)!.reception!;
      expect(hex(receipt.suppliedFcs)).toBe('F2A25E6B');
      expect(hex(receipt.computedFcs)).toBe(good ? 'F2A25E6B' : '6492591C');
      expect(read()).toEqual(good ? ['loaded', 'lastGood', 'rejected', 'lastGood', 'forwarded']
        : ['loaded', 'lastBad', 'rejected', 'lastBad']);
      if (good) expect(ticket.compare()).toContain('O01 earned');
    }
    expect(foundryProps(ticket).stamped).toBe(true);
    ticket.retry();
    expect(read()).toEqual(['loaded', 'noFrame', 'noFrame']);
    expect(foundryProps(ticket).stamped).toBe(false);
  });

  it('keeps the live source book, fan and reply ramp separate from the mirror, including rewind', async () => {
    const { fittings, active } = await open('C03');
    const exchange = createAddressExchange();
    const clerk = createBellClerk(exchange);
    function read() {
      const step = exchange.current.trace?.steps.at(-1);
      const values = exchangeProps(step, clerk);
      for (let i = 0; i < 5; i++) {
        const port = 'spec002:p' + (i + 1);
        values['in_' + i] = step?.ingressPortId === port;
        values['out_' + i] = !!step?.egress.some(copy => copy.portId === port);
      }
      fittings.show(values);
      return {
        live: ['PR029', 'PR030', 'PR031', 'PR041'].flatMap(active),
        plate: ['PR027', 'PR028', 'PR032', 'PR033', 'PR034', 'PR035', 'PR038', 'PR039', 'PR040'].flatMap(active),
      };
    }
    expect(read()).toEqual({ live: [], plate: [] });
    exchange.send('A');
    expect(read().live).toEqual(['in_0', 'learnedA', 'out_1', 'out_4']);
    exchange.send('B');
    expect(read().live).toEqual(['in_1', 'learnedA', 'learnedB', 'out_0', 'answer']);
    exchange.send('A');
    const warm = ['in_0', 'learnedA', 'learnedB', 'out_1'];
    expect(read().live).toEqual(warm);
    for (let i = 0; i < 4; i++) clerk.turn(1);
    expect(read().plate).toEqual(['tick3', 'row2', 'samePort', 'mirrored']);
    clerk.turn(1);
    expect(read().plate).toEqual(['tick4', 'row2', 'broadcast', 'mirrored']);
    clerk.choose('station-move');
    expect(read().plate).toEqual(['row2', 'otherB']);
    clerk.turn(1);
    const early = ['tick5', 'row2', 'relocated', 'otherB', 'mirrored', 'before'];
    expect(read().plate).toEqual(early);
    clerk.turn(1);
    expect(read().plate).toEqual(['tick6', 'row6', 'relocated', 'otherB', 'mirrored', 'after']);
    clerk.turn(-1);
    expect(read().plate).toEqual(early);
    clerk.choose('ageing');
    expect(read().plate).toEqual(['row2', 'pinned', 'otherB']);
    clerk.turn(1);
    expect(read().plate).toEqual(['tick3', 'row2', 'pinned', 'otherB', 'mirrored']);
    clerk.turn(1);
    expect(read().plate).toEqual(['tick4', 'pinned', 'otherB']);
    expect(read().live).toEqual(warm);
    clerk.retry();
    expect(read()).toEqual({ live: [], plate: ['row2', 'pinned', 'otherB'] });
  });
});
