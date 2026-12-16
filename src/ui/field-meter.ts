// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { aviaryInstrument } from './radio-ticket';
import ticket from '../../content/spec002/quests/optical-gangway.json';
import type { CityRun } from '../state/types';
import type { CityObservation } from '../state/exchange-journal';
import { createGangway } from '../state/optical-gangway';
import { containWindowTab } from './accessibility';
import { loanMeter } from './optical-ticket';

/** A field visit may append readings to its city ticket. Only the issuing
 * city station can change a setup, send a probe or close a work order. */
function instrument(run:CityRun, room:string, pending:CityObservation[]) {
  if (room === 'spec001:R07' || room === 'spec001:R08') return aviaryInstrument(run,room,pending);
  if (room !== ticket.vault) return null;
  const station = createGangway(run,pending,where => where === room);
  if (station.view?.room !== room) return null;
  return {
    label:'Ferry meter', style:'x2-machine',
    show:(node:HTMLElement, text:boolean, commit:()=>boolean) => loanMeter(node,station,text,commit),
  };
}

export function fieldMeter(run:CityRun, room:string) {
  const pending:CityObservation[] = [];
  const tool = instrument(run,room,pending);
  if (!tool) return null;
  return {
    label:tool.label,
    open(opener:HTMLButtonElement, host:HTMLElement, text:boolean, append:(records:CityObservation[])=>boolean) {
      if (!opener.isConnected || opener.closest('[hidden],[inert]') || host.querySelector('dialog[open]')) return;
      const panel = host.ownerDocument.createElement('dialog');
      panel.className = 'field-loan';
      panel.setAttribute('aria-label',tool.label);
      panel.onkeydown = event => { containWindowTab(event,panel); event.stopPropagation(); };
      const close = host.ownerDocument.createElement('button');
      close.type = 'button';
      close.textContent = 'Close';
      close.onclick = () => panel.close();
      panel.onclose = () => {
        panel.remove();
        // Native close usually restores the opener immediately. The queued
        // event can arrive after the player has moved to the next control.
        const doc = host.ownerDocument;
        if (doc.activeElement === doc.body && opener.isConnected && !opener.closest('[hidden],[inert]')) opener.focus();
      };
      const machine = host.ownerDocument.createElement('article');
      machine.className = tool.style;
      panel.append(close,machine);
      host.append(panel);
      opener.focus();
      panel.showModal();
      tool.show(machine,text,() => panel.open && append([...pending]));
    },
  };
}
