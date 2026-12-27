// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { Accord, AccordWarning } from '../../state/wilderness/accord.ts';
import { containWindowTab, preventHeldActivation } from '../../ui/accessibility.ts';
import { onExplicitActivation, separateConfirmation } from '../../ui/wilderness/activation.ts';
import { hallButton, paragraph } from './hall-reader.ts';

const terms = {
  'Link-State': [
    "Abraham will summarize area 1 toward Area 0 with a Null0 discard at W10. Eddie's EIGRP stub and hub assignment at W11 will close for this run, and the Citadel will rebuild with OSPFv3. To choose the DUAL Accord instead, return to the Observatory (W09) or replay the Wilderness from W01.",
    'The temples at W12 become the IS-IS core. Redistribute OSPF at W15 and rebuild with OSPFv3 at W22. At W24, use BFD to detect the failed link and recalculate the shortest paths.',
  ],
  DUAL: [
    "Eddie's kingdoms will become stubs and the hub will summarize. Abraham's summarization assignment at the Council of Area Zero will close for this run, and the Citadel will rebuild with EIGRP for IPv6. To choose the Link-State Accord instead, return to the Observatory (W09) or replay the Wilderness from W01.",
    'At W11 add a Null0 discard at the hub. Redistribute EIGRP at W15 and rebuild with EIGRP for IPv6 at W22. At W24, use BFD to detect the failed link and switch to a feasible successor.',
  ],
} as const;

const notices = {
  idle: 'Both accords work. You still study W10 and W11, form an OSPFv3 adjacency at W22 and can pursue all four endings.',
  sending: 'Waiting for the account record. Your save stays unchanged.',
  unconfirmed: 'Signature unconfirmed. Keep this visit open. Retry sends the same choice and operation to check the result.',
  conflict: 'The account record changed. Check the current save and decisions before trying again.',
  rejected: 'The account could not accept the request. Check your access and the current Observatory report.',
  superseded: 'The account or visit changed. Check the latest decisions before trying again. This report has not been replaced.',
  blocked: 'This visit changed. Return to the Observatory and check your current report before signing.',
  'too-large': 'The report exceeds the transfer limit. Check the account save and its history before signing.',
  signed: 'Accord signed.',
};

// The player may close and reopen the report while the server responds.
// Reattach the pending panel so the result goes to the current reader.
const outstanding = new WeakMap<Accord,HTMLElement>();

// Keep the report mounted under a separate modal. Cancellation leaves even
// its expanded tables, current packet hop and the original opener intact.
export function accordPanel(doc: Document, accord: Accord, signed: (visible: boolean) => void) {
  const active = outstanding.get(accord);
  if (active) return active;
  const panel = doc.createElement('div'), notice = paragraph(doc,'');
  panel.className = 'nq-accord-panel';
  notice.setAttribute('role','status');
  notice.tabIndex = -1;

  async function submit(warning?: AccordWarning) {
    outstanding.set(accord,panel);
    const result = warning ? accord.confirm(warning) : accord.retry();
    render();
    notice.focus();
    const outcome = await result;
    outstanding.delete(accord);
    if (outcome === 'signed') signed(panel.isConnected);
    else render();
  }

  function review(option: AccordWarning['option'], opener: HTMLButtonElement, trigger: MouseEvent) {
    if (!opener.isConnected) return;
    const warning = accord.review(option);
    if (!warning) {
      notice.textContent = accord.cityUpdateNeeded
        ? 'Your Iron City decision is recorded. Open Game, then Expedition register and Update account save before signing the accord.'
        : 'Check your current adventure, account and access before signing.';
      notice.focus();
      return;
    }
    const modal = doc.createElement('dialog'), title = doc.createElement('h2');
    const action = 'Sign the ' + option + ' Accord';
    title.textContent = action + '?';
    modal.className = 'nq-accord-warning';
    modal.setAttribute('aria-label',title.textContent);
    const back = hallButton(doc,'Back to preparation',cancel);
    back.autofocus = true;
    back.setAttribute('aria-keyshortcuts','Escape');
    function dismiss() {
      modal.close();
      modal.remove();
    }
    function cancel() {
      if (!modal.isConnected || !modal.open) return;
      accord.cancel(warning!);
      dismiss();
      opener.focus();
    }
    const confirm = doc.createElement('button');
    confirm.type = 'button';
    confirm.textContent = action;
    onExplicitActivation(confirm, () => {
      if (!modal.open || !modal.isConnected || !panel.contains(modal)) return;
      dismiss();
      void submit(warning);
    });
    // The second press of a double click belongs to the opener. Keep it
    // from moving focus into the warning or activating the new target.
    modal.addEventListener('mousedown',event => {
      if (event.detail > 1) event.preventDefault();
    },{ once:true });
    modal.oncancel = event => { event.preventDefault(); cancel(); };
    modal.onkeydown = event => {
      event.stopPropagation();
      preventHeldActivation(event);
      if (event.key === 'Escape') { event.preventDefault(); cancel(); }
      else containWindowTab(event,modal);
    };
    const heading = doc.createElement('header');
    heading.append(title,back);
    const cost = doc.createElement('h3');
    cost.textContent = 'Changing your mind later';
    modal.append(heading,...terms[option].map(line => paragraph(doc,line)),cost,
      paragraph(doc,'Return to the Observatory retires O09–O24 and X4–X7. Prove the web again at W09. Replay the Wilderness retires O01–O24 and every ticket. Restart at W01.'),
      paragraph(doc,'Both keep the old accord and verdict as history. You keep every item, companion and earlier realm.'),
      paragraph(doc,warning.account
        ? 'Your account records this choice and the readings that support it. Your save slot stays unchanged. Save separately to keep your place and notes.'
        : 'Signing changes this adventure in memory only. Reloading loses unsaved guest progress.'),confirm);
    panel.append(modal);
    modal.showModal();
    back.focus();
    separateConfirmation(confirm, trigger);
  }

  function render() {
    panel.replaceChildren(notice);
    notice.textContent = notices[accord.status];
    if (accord.status === 'idle') {
      for (const option of ['Link-State','DUAL'] as const) {
        const button = doc.createElement('button');
        button.type = 'button';
        button.textContent = 'Review ' + option + ' Accord';
        button.onclick = event => review(option, button, event);
        button.setAttribute('aria-haspopup','dialog');
        panel.append(button);
      }
    } else if (accord.status === 'unconfirmed') {
      const retry = doc.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Retry the same signature';
      onExplicitActivation(retry, () => {
        if (panel.contains(retry) && accord.status === 'unconfirmed') void submit();
      });
      panel.append(retry);
    }
  }
  render();
  return panel;
}
