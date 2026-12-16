// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import sources from '../../content/spec001/sources.json';
import customs from '../../content/spec002/rooms/C01.json';
import foundry from '../../content/spec002/rooms/C02.json';
import type { scenarioTopology } from '../content/schema-types.generated';
import { evaluateCopper, type CopperProfile } from './copper';
import { createForwardingDatabase } from './forwarding-database';
import { replayLinkTrace, type LinkTrace, type LinkTraceAction } from './link-trace';
import { evaluateOptics, type OpticalProfile } from './optics';
import type { ActionId, WorldVersion } from './types';

export type Bench = keyof typeof customs.bench;
export type Specimen = keyof typeof foundry.frame.padding;
const decode = (hex: string) => hex.split(' ').map(byte => Number.parseInt(byte, 16));

export function pressSpecimen(specimen: Specimen) {
  const frame = foundry.frame;
  return Uint8Array.from([...decode([frame.destination, frame.source, frame.etherType, frame.networkAndTransport].join(' ')),
    ...customs.strip.octets, ...decode([frame.letterSuffix, frame.padding[specimen], frame.seal].join(' '))]);
}

export function benchTopology(bench: Bench) {
  const topology = structuredClone(foundry.topology) as scenarioTopology;
  if (bench === 'fiber') {
    const span = topology.links.find(link => link.id === 'spec002:customs-bench');
    if (!span) return { kind: 'authoring-error', stepId: null, reason: 'The fiber exercise is missing its spec002:customs-bench span.' } as const;
    span.medium = 'fiber';
    for (const device of topology.devices) {
      for (const port of device.ports) if (span.ends.includes(port.id)) port.medium = span.medium;
    }
  }
  return topology;
}

function readInstrument(bench: Bench, revision: number, attempt: number) {
  const expectedVersion = { attemptId: `spec002:customs-guest-${attempt}`, configurationRevision: revision } as WorldVersion;
  const actionId = 'spec002:measure-customs' as ActionId;
  if (bench === 'fiber') {
    const profile = sources.profiles.find(p => p.id === 'spec001:PROFILE-OPTICAL') as OpticalProfile;
    const { sensitivity, maximumReceive, requiredMargin, inclusiveBounds } = profile.parameters;
    const result = evaluateOptics({ kind: 'optical-receive-range', sensitivity, maximumReceive, requiredMargin, inclusiveBounds,
      compatible: true, receive: { value: customs.bench.fiber.receiveDbm, unit: 'dBm' } },
    { actionId, expectedVersion, input: { kind: 'measure-optics' } }, expectedVersion);
    const reading = result.observations[0];
    if (reading?.kind === 'optical-power') return { pass: result.status === 'correct',
      text: `Optical receive power ${reading.receive.value} dBm. Reserve ${reading.margin.value} dB. This profile requires ${reading.requiredMargin.value} dB.` };
  } else {
    const profile = sources.profiles.find(p => p.id === 'spec001:PROFILE-COPPER-100') as CopperProfile;
    const lead = customs.bench[bench];
    const result = evaluateCopper({ kind: 'copper-path', profile, compatible: true, lengths: [{ value: lead.lengthM, unit: 'm' }],
      requiredConductors: lead.requiredConductors }, { actionId, expectedVersion, input: { kind: 'test-path' } }, expectedVersion);
    const reading = result.observations[0];
    if (reading?.kind === 'copper-path' && reading.compatible) return { pass: reading.pathPasses,
      text: `Wiremap: ${reading.total.value} m of the ${reading.maximum.value} m teaching profile. ${reading.continuous ? 'All required paths are continuous.' : 'A required conductor is open.'}` };
  }
  return { pass: false, text: 'Instrument unavailable. No physical reading recorded.' };
}

export interface CustomsReading {
  readonly roomId: string;
  readonly observerId: string;
  readonly stepId: string;
  readonly tick: number;
  readonly fields: Readonly<Record<string, unknown>>;
  readonly result: string;
  readonly attempt: number;
  readonly configurationRevision: number;
}
interface TicketOptions {
  readonly bench: Bench;
  readonly revision: number;
  readonly observe: (reading: CustomsReading) => void;
}

export function createCustomsTicket(awarded = false, attempt = 1, options?: TicketOptions) {
  let bench: Bench = options?.bench ?? 'open', revision = options?.revision ?? 1;
  let carrierSeen = false, stripLoaded = false;
  let measurement: ReturnType<typeof readInstrument> | undefined;
  let trace: LinkTrace | undefined;
  let actions: LinkTraceAction[] = [];
  let certified = false;
  const history: string[] = [];

  const carrierLabel = () => `Carrier indicator: ${customs.bench[bench].carrier ? 'up' : 'down'} on the current bench.`;
  function recordBench(stepId: string, result: string, fields: Record<string, unknown>) {
    options?.observe({ roomId: customs.id, observerId: 'spec002:customs-bench', attempt, configurationRevision: revision,
      stepId, tick: 0, fields: { ...fields, bench }, result });
  }
  function lookCarrier() {
    carrierSeen = true;
    const result = carrierLabel();
    recordBench('look-carrier', result, { carrier: customs.bench[bench].carrier });
    return result;
  }
  function measure() {
    measurement = readInstrument(bench, revision, attempt);
    recordBench('measure-customs', measurement.text, { passed: measurement.pass });
    return measurement.text;
  }
  function retireReadings() {
    if (measurement || carrierSeen || trace) {
      const past = [measurement?.text, carrierSeen ? carrierLabel() : null, ...(trace?.steps.map(s => s.reception?.reason) ?? [])];
      history.push(`Attempt ${attempt} · Revision ${revision} · ${customs.bench[bench].label}. ${past.filter(Boolean).join(' ')}`);
    }
    carrierSeen = certified = false;
    measurement = trace = undefined;
    actions = [];
  }

  function configure(selection: Bench) {
    if (selection === bench) return;
    retireReadings();
    bench = selection;
    revision++;
    recordBench('fit-connection', customs.bench[bench].label, {});
  }
  function retry() {
    retireReadings();
    attempt++;
  }

  // A down carrier never delivers the offered octets to the frame receiver.
  function send(specimen: Specimen) {
    if (!stripLoaded || !customs.bench[bench].carrier) return;
    const database = createForwardingDatabase('spec002:foundry-receiver', 0, 300);
    if (database.kind === 'authoring-error') return { ...database, stepId: null };
    const topology = benchTopology(bench);
    if ('kind' in topology) return topology;
    const tick = actions.length + 1;
    const action: LinkTraceAction = { kind: 'receive', stepId: specimen + '-' + tick, tick, ingressPortId: 'spec002:bench-in',
      capture: pressSpecimen(specimen), captureFcs: 'included' };
    const next = replayLinkTrace({ profileId: 'spec002:X1-customs-v1', caseId: 'spec002:X1', attempt,
      configurationRevision: revision, topology,
      bridges: [{ database, states: { 'spec002:VLAN-10': { 'spec002:bench-in': 'forwarding', 'spec002:receipt-desk': 'forwarding' } } }] },
    [...actions, action]);
    if (next.kind === 'link-trace') {
      actions.push(action);
      trace = next;
      const step = next.steps.at(-1)!;
      const hex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(' ');
      options?.observe({ roomId: next.roomId, observerId: step.observerId, attempt, configurationRevision: revision,
        stepId: step.stepId, tick: step.tick, result: step.reception?.reason ?? step.reason,
        fields: { bench, ingressPortId: step.ingressPortId, observedEgress: step.egress.map(copy => copy.portId),
          suppliedFcsHex: step.reception?.suppliedFcs ? hex(step.reception.suppliedFcs) : null,
          computedFcsHex: step.reception ? hex(step.reception.computedFcs) : null } });
    }
    return next;
  }
  function compare() {
    if (certified) return 'X1 complete · This ticket is already stamped.';
    const intact = trace?.steps.find(step => step.reception?.outcome === 'accept');
    const damaged = trace?.steps.find(step => step.reception?.outcome === 'drop');
    if (!measurement?.pass || !carrierSeen || !customs.bench[bench].carrier) return 'The ticket needs a current passing bench reading and an observed up carrier at Customs.';
    if (!intact || !damaged) return 'The ticket needs both receiver records on this bench. Send the intact letter and its nicked twin.';
    certified = true;
    const reward = awarded ? 'O01 was earned earlier' : 'O01 earned';
    awarded = true;
    return 'X1 complete · ' + reward + '. The receiver accepted the intact letter and dropped its twin. Both carried NQ. The changed pad broke the seal. Endpoint health remains unmeasured.';
  }
  return {
    get bench() { return bench; }, get attempt() { return attempt; }, get revision() { return revision; }, get stripLoaded() { return stripLoaded; },
    get trace() { return trace; }, get certified() { return certified; }, get awarded() { return awarded; },
    get reading() { return measurement?.text; }, get passes() { return measurement?.pass; },
    get carrierReading() { return carrierSeen ? carrierLabel() : undefined; },
    get history(): readonly string[] { return history; }, get carrier() { return customs.bench[bench].carrier; },
    measure, lookCarrier, configure, retry, send, compare, loadStrip() { stripLoaded = true; },
  };
}
