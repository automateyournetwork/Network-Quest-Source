// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import dyers from '../../content/spec002/rooms/C05.json';
import type { DyersBench } from '../state/dyers';
import type { QuayPress } from '../state/quay';
import type { TagLoom } from '../state/tagbridge';
import type { CrewOrders } from '../state/crew-orders';
import { quayProps, dyerProps, bridgeProps } from './waterfront-props';
import { mountStationModel } from './iron-model';
import './waterfront.css';

type Keeper = QuayPress | DyersBench | TagLoom;
type Glass = { switches: Record<string,boolean>; reading: string; pose?: string };

/** One read drives the register, the magnifier and the plain-text plate.
 * Inspection never sends a letter, opens a stencil or files a result. */
export function readWaterfront(controller: Keeper): Glass {
  if (controller.kind === 'quay') {
    const { peer, gateway, readings, phase } = controller.view;
    const received = readings.at(-1)?.fields['filed'];
    const filed = received === 'peer' || received === 'gateway';
    const receipt = filed ? 'Wax on this letter · ' + received + ' received locally.' : 'This letter has no filed local receipt.';
    // A cache hit skips both ARP gestures. A timeout leaves the seal up.
    const step = readings.at(-1)?.stepId;
    const pose = step === 'arp-request' ? (phase === 'listen' ? 'Call' : 'Wait')
      : step === 'arp-reply' ? 'Listen' : step === 'ipv4-letter' ? 'Stamp' : 'Stand';
    return { switches:{ peer, gateway, filed, plain:!filed }, pose,
      reading:'Press marks on file · Peer p2 ' + (peer ? 'yes' : 'no') + ', gateway p3 ' + (gateway ? 'yes' : 'no')
        + '. ' + receipt + ' Onward delivery is unknown.' };
  }
  if (controller.kind === 'dyers') {
    const { rack } = controller.view;
    const swapped = rack.twenty === 'desk', desk = rack.lead === 'desk';
    return { switches:{ swapped, original:!swapped, desk, office:!desk },
      reading:'East targets · Desk ' + dyers.districts.desk + ', office ' + dyers.districts.office
        + '. West rack · Desk ' + (swapped ? '20' : '10') + ', office ' + (swapped ? '10' : '20')
        + '. Lead in the ' + rack.lead + ' jack. The keys show assignments. Send a letter to check delivery.' };
  }
  const { west, east, result } = controller.view.spindle;
  const span = result?.span;
  const sign = !result ? 'Ready' : !span ? 'No span copy' : span.vid === null ? 'Untagged' : 'Tag ' + span.vid;
  return { switches:{ west:!!west, east:!!east, idle:!result, empty:!!result && !span,
      ten:span?.vid === 10, twenty:span?.vid === 20, plain:span?.vid === null },
    reading:'Stencils · West ' + (west ? 'read' : 'closed') + ', east ' + (east ? 'read' : 'closed')
      + '. Span glass · ' + sign + '. The glass shows the span only. Read the east copies separately.' };
}

export function readWaterfrontInstruments(controller: Keeper, orders?: CrewOrders): Glass {
  const glass = readWaterfront(controller);
  const props = controller.kind === 'quay' ? quayProps(controller, orders?.current())
    : controller.kind === 'dyers' ? dyerProps(controller) : bridgeProps(controller);
  return { ...glass, switches: { ...glass.switches, ...props.switches }, reading: [glass.reading, props.reading].filter(Boolean).join(' ') };
}

export function mountWaterfront(art: HTMLElement, controls: HTMLElement, target: HTMLButtonElement,
  controller: Keeper, orders?: CrewOrders) {
  const code = controller.kind === 'quay' ? 'C04' : controller.kind === 'dyers' ? 'C05' : 'C06';
  return mountStationModel(art, controls, target, code, () => readWaterfrontInstruments(controller, orders), 2);
}
