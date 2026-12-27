// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { campaignRoomAccess, type createWildernessAccess, type WildernessRights } from '../../state/wilderness/access.ts';
import { wildernessMap } from '../../state/wilderness/gates.ts';
import type { GuestContext } from './guest-room.ts';

const drawings = import.meta.glob<string>('./*.svg', { query: '?url', import: 'default' });
const stops = new Map<string, [string, string]>([
  ['W04', ['bridge', 'Barry waits beside a break in the span. A carrier lamp and a light meter stand by the fibre.']],
  ['W05', ['W05-hall', 'In the Hall of Living Maps, three petitioners await a ruling on the next hop.']],
  ['W06', ['road', 'On the Stone Road, a drawbridge links Gary to his neighbour.']],
  ['W07', ['creek', 'Beside the crooked stream, Ripley counts each hop in candlelight.']],
  ['W08', ['masquerade', 'Couples in masks gather for the prince’s address.']],
  ['W09', ['observatory', 'The Observatory looks out across a web of neighbour links.']],
  ['W10', ['council', 'Two delegations bring their maps to the Council.']],
  ['W11', ['pass', 'The mountain pass offers two ways through the peaks.']],
  ['W12', ['temples', 'Carvings at the Lost Temples identify the neighbouring systems.']],
  ['W13', ['bazaar', 'Traders spread their routes across the bazaar.']],
  ['W14', ['parliament', 'Representatives gather to debate the best path.']],
  ['W15', ['ministry', 'The Ministry keeps red and blue routes in separate ledgers.']],
  ['W16', ['concert', 'A forest audience waits for the multicast concert.']],
  ['W17', ['passage', 'A northern portal marks the entrance to the passage.']],
  ['W18', ['express', 'Labels are ready at the express platform.']],
  ['W19', ['gates', 'Inspectors watch the traffic through the gates.']],
  ['W20', ['kingdoms', 'The kingdoms meet at a border between networks.']],
  ['W21', ['', 'Glowing lanterns guide the boats beneath the IPv6 sky.']],
  ['W22', ['crystal', 'The citadel rises from a field of crystals.']],
  ['W23', ['universes', 'A bridge joins the two address families.']],
  ['W24', ['harbor', 'At the harbour, the last router waits for a verdict.']],
]);
export const roomName = (id: string) => id.slice(-3) + ' · ' + wildernessMap.room(id)!.name;
export function tour(ctx: GuestContext, opener: HTMLElement, access: ReturnType<typeof createWildernessAccess>,
  rights: () => WildernessRights, roomId: string, back: string, openPrices?: (opener: HTMLElement) => void) {
  if (!access.visit(roomId)) return;
  const { doc } = ctx;
  const panel = doc.createElement('div');
  panel.className = 'nq-walk';
  function action(label: string, press: () => void) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.onclick = press;
    panel.append(button);
    return button;
  }
  function draw(id: string) {
    const heading = doc.createElement('h3'), line = doc.createElement('p'), note = doc.createElement('p');
    heading.textContent = id === 'spec002:C12' ? 'C12 · Wilderness Postern' : roomName(id);
    heading.tabIndex = -1;
    const [art, caption] = stops.get(id.slice(-3)) ?? ['', 'The gateway desk stands on the Iron City side of the Postern.'];
    line.textContent = caption;
    note.textContent = 'Scenic visit only. Your expedition stays at ' + back + '. No puzzle, field reading or Atlas mark is recorded here.';
    const image = doc.createElement('img');
    image.alt = '';
    image.className = 'nq-tour-art';
    image.onerror = () => image.remove();
    if (art) {
      void drawings['./' + art + '.svg']?.().then(url => { if (image.isConnected) image.src = url; }, () => image.remove());
    } else if (id === 'spec007:W21') image.src = import.meta.env.BASE_URL + 'assets/spec007/images/layers/W21-distance.webp';
    else image.src = import.meta.env.BASE_URL + 'assets/spec002/images/illustrations/C12/frontier-envelope.webp';
    panel.replaceChildren(heading, line, image, note);
    action('Leave tour · Return to ' + back, ctx.close);
    if (openPrices) {
      const prices = action('Level access and prices', () => openPrices(prices));
      prices.setAttribute('aria-haspopup', 'dialog');
    }
    if (id !== 'spec002:C12') for (const next of wildernessMap.room(id)!.neighbors) {
      if (campaignRoomAccess(next, rights()) === 'scenic') action('Visit ' + roomName(next), () => {
        if (access.scenic === id && panel.isConnected) {
          if (access.visit(next)) draw(next);
          else note.textContent = 'Access changed. Leave the tour and check the roads again.';
        }
      });
    }
    if (panel.isConnected) heading.focus();
  }
  draw(roomId);
  ctx.open('Scenic tour', panel, opener, access.leave);
}
