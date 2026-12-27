// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { stationSound, stationTracks } from '../presentation/city-sounds';
import { cityExits } from '../state/city-walk';
import { cityRoomName, cityRoomScene, playLevelOneNote, scenicNeighbors } from './level-two-access';
import customs from '../../content/spec002/rooms/C01.json';
import foundry from '../../content/spec002/rooms/C02.json';
import room from '../../content/spec002/rooms/C03.json';
import { mountAddressExchange } from '../ui/brass-exchange';
export { mountAddressExchange };
import type { CityObservation } from '../state/exchange-journal';
import { recordedFields } from '../ui/exchange-notebook';
import { choiceLabel } from '../ui/campaign-progress';
import { createThresholdReturn, createUnderworldDoor } from '../ui/recovery';
import { residents } from '../state/city-companions';
import { mountCityCompendium } from '../ui/city-compendium';
import type { PlateContext } from '../ui/city-plate-readings';
import { preventHeldActivation } from '../ui/accessibility';
import { mountCanopy } from '../ui/canopy';
import { cityEpilogue } from '../state/city-epilogue';
import { printEpilogue } from '../ui/city-epilogue';
import { serviceOrders, shutdownOrder, type ReviewService } from '../ui/span-instrument';
import { mountIronStation } from '../ui/iron-station';
import { mountCityFrame } from '../ui/city-frame';
import { gameStage } from '../ui/game-frame';
import type { ContentRegistry } from '../content/registry';
import { clearReviewSwitch, createDispatchBoard, showCityOrder } from '../ui/canopy-dispatch';
import type { CrewJob } from '../state/canopy';
import { mountCustomsFoundry } from './iron-city-customs';
export { createGuestCityVisit } from './iron-city-visit';
export { fieldMeter } from '../ui/field-meter';
import type { createGuestCityVisit } from './iron-city-visit';
import type { CityRunHistory, OutcomeEvent } from '../state/types';

const local = (id: string) => id.replace(/^spec002:/, '');
function observationLabel(e: CityObservation) {
  return `${local(e.roomId)} · attempt ${e.attempt} · configuration ${e.configurationRevision} · ${local(e.observerId)} · ${e.stepId} · tick ${e.tick}`;
}

function archivedJournal(doc: Document, runs: readonly CityRunHistory[], handover?: OutcomeEvent) {
  const history = doc.createElement('details');
  const title = doc.createElement('summary');
  title.textContent = 'Earlier Iron City runs';
  history.append(title);
  history.addEventListener('toggle', () => {
    if (!history.open || history.childElementCount > 1) return;
    const journals = doc.createDocumentFragment();
    for (const [i, run] of runs.entries()) {
      const label = doc.createElement('h3'), list = doc.createElement('ul');
      label.textContent = 'Retired city run ' + (i + 1);
      const { choices, journal } = run;
      const receipts = new Map(journal.evidence.map((e, index) => [e.id.toLowerCase(), `Observation ${index + 1} · ${observationLabel(e)}`]));
      const hypotheses = journal.hypotheses.map(note => {
        const pinned = `${local(note.roomId)} · attempt ${note.attempt} · configuration ${note.configurationRevision} · ${note.text}`;
        if (!note.assessment) return pinned + ' · No assessment recorded.';
        const { evidenceId, interpretation } = note.assessment;
        return `${pinned} · ${receipts.get(evidenceId.toLowerCase())} ${interpretation} this hypothesis.`;
      });
      history.append(label);
      const story = cityEpilogue(run,i+1,handover);
      if (story) printEpilogue(history,story,true);
      else {
        const status = doc.createElement('p');
        status.textContent = choiceLabel(choices['IC-B1']?.option) + ' · ' + (choices['IC-B2']
          ? choiceLabel(choices['IC-B2'].option) + ' · The supporting receipt is unavailable.'
          : 'No signed verdict. This run ended before the hearing closed.');
        history.append(status);
      }
      for (const text of [journal.personalNotes,
        ...journal.factIds, ...journal.mapRoomIds, ...run.achievementIds, ...hypotheses,
        ...journal.assistance.map(hint => `${local(hint.roomId)} · attempt ${hint.attempt} · ${hint.hintId}`),
        ...journal.evidence.map(e => [receipts.get(e.id.toLowerCase()), e.result,
          ...recordedFields(e.fields).map(([name, value]) => name + ' ' + value),
          ...(e.staleReason ? ['Stale: ' + e.staleReason] : [])].join(' · '))]) {
        if (!text) continue;
        const row = doc.createElement('li');
        row.textContent = text;
        list.append(row);
      }
      const heading = doc.createElement('h3');
      heading.textContent = 'Journal · Retired run ' + (i + 1);
      journals.append(heading,list);
    }
    // A long list of observations must not bury the next signed ending.
    history.append(journals);
  });
  return history;
}

/** A visit owns its scene selection and instruments. Only the campaign can admit a walk. */
export interface CityAccessPort {
  /** Rooms the current entitlements let the visitor play. Every other room is sightseeing only. */
  canPlay(roomId: string): boolean;
  canResumeUnderworld?(): boolean;
  mountOffer?(host: HTMLElement): void;
}
export function mountIronCityOpening(host: HTMLElement, visit: ReturnType<typeof createGuestCityVisit>, roomChanged?: (id: string) => void,
  returnToThreshold?: Parameters<typeof createThresholdReturn>[1], mountStarted?: () => void, access?: CityAccessPort, toUnderworld?: () => boolean, registry?: ContentRegistry,
  expedition?: (opener: HTMLElement) => void) {

  const doc = host.ownerDocument;
  const scene = doc.createElement('section'), controls = doc.createElement('div');
  controls.className = 'city-journey';
  host.replaceChildren(scene, controls);
  const view = { mode: 'illustrated' };
  let generation = 0;
  let disposeRoom = () => {};
  // A sightseeing location is presentation only. The campaign keeps its last playable room and is never touched.
  let shownOwned = false;
  let shownResume = false;
  const canResume = () => !!returnToThreshold && !!access?.canResumeUnderworld?.() && !access.canPlay(visit.roomId);
  let scenicRoomId: string | null = access && !access.canPlay(visit.roomId) ? visit.roomId : null;
  function render() {
    mountStarted?.();
    scene.toggleAttribute('data-wilderness-postern', !!expedition && (scenicRoomId ?? visit.roomId) === 'spec002:C12');
    if (scenicRoomId) mountScenic(scenicRoomId); else mountRoom();
    roomChanged?.(scenicRoomId ?? visit.roomId);
  }
  function mountScenic(roomId: string) {
    const mounted = ++generation;
    disposeRoom();
    host.scrollTop = 0;
    scene.inert = false;
    const owned = !!access?.canPlay(roomId);
    shownOwned = owned;
    const title = doc.createElement('h1'); title.tabIndex = -1; title.textContent = cityRoomName(roomId);
    const region = doc.createElement('section');
    region.setAttribute('aria-label', 'Iron City visitor preview');
    region.className = 'nq-scenic nq-city-scenic';
    const description = doc.createElement('p'); description.textContent = cityRoomScene(roomId);
    const sound = doc.createElement('p'); sound.textContent = stationTracks(roomId)[0]?.text ?? '';
    const message = doc.createElement('p'); message.setAttribute('role', 'status');
    message.textContent = owned
      ? 'Level 2 is unlocked. Return to your last room to play this city in order.'
      : 'Explore this room freely. Level 2 unlocks the instruments and lessons from the Seal\u2019s Quay onward. Nothing you see here changes your adventure.';
    const exits = doc.createElement('nav'); exits.setAttribute('aria-label', 'Walk to an adjoining room');
    const go = (destination: string) => {
      if (mounted !== generation || !scene.isConnected) return;
      if (access?.canPlay(destination)) {
        const storyReachable = destination === visit.roomId
          || (cityExits(visit.ledger.activeRun).some(exit => exit.destination.id === destination && !exit.needs) && visit.walk(destination));
        if (storyReachable) { scenicRoomId = null; render(); scene.querySelector('h1')?.focus({ preventScroll: true }); return; }
      }
      scenicRoomId = destination; render();
      scene.querySelector('h1')?.focus({ preventScroll: true });
    };
    for (const next of scenicNeighbors(roomId)) {
      const button = doc.createElement('button'); button.type = 'button'; button.textContent = 'Walk to ' + next.name;
      button.onclick = () => go(next.id); exits.append(button);
    }
    if (access?.canPlay(visit.roomId)) {
      const back = doc.createElement('button'); back.type = 'button'; back.textContent = 'Return to ' + cityRoomName(visit.roomId);
      back.onclick = () => { if (mounted !== generation) return; scenicRoomId = null; render(); scene.querySelector('h1')?.focus({ preventScroll: true }); };
      exits.append(back);
    }
    shownResume = canResume();
    if (shownResume && returnToThreshold) exits.append(createThresholdReturn(doc, returnToThreshold, true));
    const offerHost = doc.createElement('div'); offerHost.hidden = owned;
    region.append(title, description, sound, exits, message, offerHost);
    // A visitor keeps the same caption and scenery frame, with only the
    // travel and ownership actions of the existing sightseeing view.
    const stage = gameStage(doc);
    stage.append(region);
    scene.replaceChildren(stage);
    controls.replaceChildren();
    if (!owned) access?.mountOffer?.(offerHost);
    disposeRoom = () => {};
  }
  function mountRoom(fromRetry = false) {
    const mounted = ++generation;
    disposeRoom();
    host.scrollTop = 0;
    const instruments = visit.instruments;
    const { ticket, exchange, notebook, assistance } = instruments;
    const roomId = visit.roomId;
    function walk(destination: string) {
      if (access && !access.canPlay(destination) && mounted === generation && instruments === visit.instruments && visit.roomId === roomId
        && scene.isConnected && !host.querySelector('dialog[open]')
        && cityExits(visit.ledger.activeRun).some(exit => exit.destination.id === destination && !exit.needs)) {
        scenicRoomId = destination; render();
        scene.querySelector('h1')?.focus({ preventScroll: true });
        return;
      }
      if (mounted !== generation || instruments !== visit.instruments || visit.roomId !== roomId || !scene.isConnected
        || host.querySelector('dialog[open]') || !visit.walk(destination)) return;
      render();
      // Keep shortcut focus inside the new room without stealing initial shell or review focus.
      if (!scene.inert && !host.querySelector('dialog[open]')) scene.querySelector('h1')?.focus({ preventScroll: true });
      host.scrollTop = 0;
    }
    const book = visit.companions();
    const plates: PlateContext = { instruments };
    const debrief = doc.createElement('p');
    const shutdown = ' · O08 · Shutdown debrief. Keep the messenger isolated.';
    const postern = visit.postern();
    const travel = {
      wildernessConnected: !!expedition,
      epilogue:roomId === 'spec002:C11' || roomId === 'spec002:C12'
        ? cityEpilogue(visit.ledger.activeRun,visit.archivedRuns.length+1,visit.handover) : null,
      get run() {
        // Arrival disables desk commands during the first paint. Include the
        // unsaved letter from this visit in the Postern sign and its model.
        return roomId === 'spec002:C12'
          ? visit.capture().episodes.spec002.activeRun : visit.ledger.activeRun;
      }, walk, view,
      hearShutdown() {
        if (!postern.hearShutdown()) return false;
        debrief.textContent = 'Signed verdict · ' + choiceLabel(visit.ledger.activeRun.choices['IC-B2']?.option) + shutdown;
        return true;
      },
      encounter(speaker: string) {
        const local = residents.find(r => r.roomId === roomId && (r.name === speaker || 'The ' + r.name === speaker));
        if (local) book.act({ kind: 'talk', id: local.id });
      },
    };
    const orders = visit.orders();
    const makeBoard = () => {
      if (orders.test.needsDistricts()) return;
      return createDispatchBoard(doc, visit.prepareDispatch(), job =>
        offer('Review ' + job.name, 'Confirm ' + job.name, () => visit.reviewSignature(job.option, null), job));
    };
    const dispatch = roomId === 'spec002:C09' ? makeBoard() : undefined;
    const reviewService: ReviewService = {
      fromRetry,
      retry() {
        if (mounted !== generation || instruments !== visit.instruments || !scene.isConnected ||
          host.querySelectorAll('dialog[open]').length !== 1 || !visit.retryPreparation()) return false;
        // The room has not changed. Rebind controls without announcing a walk or triggering a save.
        mountRoom(true);
        return true;
      },
      offer(option, repair) {
        const { name, warning } = option === 'IC-E3'
          ? shutdownOrder(travel.run.choices['IC-B1']!.option) : serviceOrders[option];
        return offer('Review ' + name, 'Sign ' + name, () => visit.reviewSignature(option,repair), () => warning, option);
      },
    };
    scene.inert = visit.awaitingDebrief;
    disposeRoom = roomId === 'spec002:C09' ? mountCanopy(scene, dispatch, travel, {
      orders, makeBoard, connectPlates: read => { plates.canopy = read; },
    }) : roomId === room.id
      ? mountAddressExchange(scene, exchange, () => walk(foundry.id), notebook, assistance, travel, instruments.clerk, () => visit.stampExchange(instruments.clerk), instruments.delivery)
      : ![customs.id, foundry.id].includes(roomId) ? mountIronStation(scene, travel, visit.station(), orders, reviewService, !!expedition)
      : mountCustomsFoundry(scene, roomId === foundry.id ? foundry : customs, ticket, {
          to: walk, stamped: visit.stamped, travel, view, handover: visit.handover, earlier: travel.run.journal.evidence,
        });
    const compendium = mountCityCompendium(scene, book, view, plates);
    controls.replaceChildren();
    // After a signed verdict the continuation must stay outside the inert room.
    if (scene.inert) host.append(controls);
    const roomDispose = disposeRoom;
    const frame = mountCityFrame(scene, controls, book, compendium, roomId, registry);
    disposeRoom = () => { frame.dispose(); roomDispose(); };
    if (roomId === customs.id && returnToThreshold) controls.append(createThresholdReturn(doc, returnToThreshold));
    else if (roomId === customs.id && toUnderworld) controls.append(createUnderworldDoor(doc, playLevelOneNote, toUnderworld));
    if (roomId === 'spec002:C12' && expedition && !visit.awaitingDebrief) {
      const desk = doc.createElement('button');
      desk.type = 'button';
      desk.textContent = 'Check Wilderness routes';
      desk.dataset['wildernessRoutes'] = '';
      desk.setAttribute('aria-haspopup', 'dialog');
      desk.onkeydown = preventHeldActivation;
      desk.onclick = () => {
        if (mounted === generation && desk.isConnected && !desk.closest('[hidden],[inert]') && !host.querySelector('dialog[open]')) expedition(desk);
      };
      controls.append(desk);
    }
    if (roomId === customs.id && visit.handover) {
      const receipt = doc.createElement('p');
      const { route, outcome } = visit.handover;
      receipt.textContent = `Underworld handover · ${route} · ${outcome}. ` + (outcome === 'E02'
        ? 'The borrowed installation still needs a permanent replacement and a new validation.'
        : 'The permanent repair passed its physical and endpoint checks.');
      controls.append(receipt);
    }
    if (visit.awaitingDebrief) {
      const next = doc.createElement('button'), outcome = doc.createElement('p');
      outcome.textContent = 'Signed verdict · ' + choiceLabel(visit.ledger.activeRun.choices['IC-B2']?.option);
      next.type = 'button';
      next.textContent = 'Continue to the city debrief';
      next.onkeydown = preventHeldActivation;
      next.onclick = () => {
        if (!next.isConnected || mounted !== generation || !visit.continueVerdict()) return;
        // O07 is the signature. O08 follows the deliberate Continue into
        // the closed Hall, or reading that order after reconciliation.
        visit.postern().hearShutdown();
        render();
      };
      controls.append(outcome, next);
      next.focus();
      return;
    }
    const signed = visit.ledger.activeRun.choices;
    if (roomId === 'spec002:C11' && signed['IC-B2']) {
      const verdict = signed['IC-B2'];
      debrief.textContent = 'Signed verdict · ' + choiceLabel(verdict.option)
        + (verdict.repair === 'spare-jack' ? ' · Moved to C4' : verdict.repair === 'port-reassignment' ? ' · Reassigned C3' : '')
        + (verdict.caveatIds.includes('spec002:FACT-unavailable-span') ? ' · The spare span remains unavailable.' : '');
      if (verdict.option === 'IC-E3') {
        debrief.textContent += visit.ledger.activeRun.completedObjectiveIds.includes('spec002:O08')
          ? shutdown : ' · 6 · Hear the shutdown debrief.';
      }
      controls.append(debrief);
    }
    if (visit.archivedRuns.length) controls.append(archivedJournal(doc, visit.archivedRuns,visit.handover));
    type Review = NonNullable<ReturnType<typeof visit.reviewReplay>>;
    function offer(label: string, affirmative: string, review: () => Review | null, terms: CrewJob | ((reviewed: Review) => string),
      hearing?: 'IC-E1' | 'IC-E2' | 'IC-E3') {
      const open = doc.createElement('button');
      open.type = 'button';
      open.textContent = label;
      open.setAttribute('aria-haspopup', 'dialog');
      // Back returns to this switch while a key may still be down.
      open.onkeydown = preventHeldActivation;
      open.onclick = () => {
        if (!open.isConnected || mounted !== generation) return;
        const dialogs = host.querySelectorAll('dialog[open]');
        if (hearing ? dialogs.length !== 1 || !dialogs[0]!.contains(open) : dialogs.length) return;
        const reviewed = review();
        if (!reviewed || !reviewed.beginWarning()) {
          const status = open.parentElement!.querySelector<HTMLElement>('.city-retest') ?? doc.createElement('p');
          status.className = 'city-retest';
          status.setAttribute('role','status');
          status.textContent = hearing ? 'The Hall needs a current docket. Check the signed job and retest the station before reviewing this order.'
            : typeof terms === 'function' ? 'Check the current run before starting a replay.'
            : 'Retest the return to Cedar before dispatching the crew.';
          open.after(status);
          status.scrollIntoView({block:'nearest'});
          return;
        }
        const dialog = doc.createElement('dialog'), warning = doc.createElement('p');
        dialog.setAttribute('aria-label', label);
        const identity = reviewed.signedInAs ? `Signed in as ${reviewed.signedInAs}. ` : '';
        const job = typeof terms === 'function' ? null : terms;
        const account = job || hearing
          ? 'Confirming records this choice for this run, even if you restore an earlier save. Your manual save stays where you left it.'
          : 'Confirming records this decision for this account run. Your manual save stays where you left it.';
        const guest = (label === 'Replay Iron City' ? 'This guest replay' : 'This guest choice') + ' is binding in this tab. It uses no account slot.';
        warning.textContent = (typeof terms === 'function' ? terms(reviewed) + ' ' : '') + identity + (reviewed.accountBacked ? account : guest)
          + (reviewed.canConfirm ? '' : ' This service needs the campaign update before it can record this decision.');
        warning.id = 'nq-city-replay-warning';
        warning.setAttribute('role', 'status');
        const back = doc.createElement('button'), confirm = doc.createElement('button');
        back.type = confirm.type = 'button';
        back.textContent = 'Back to preparation';
        confirm.textContent = affirmative;
        confirm.disabled = !reviewed.canConfirm;
        let submitted = false;
        back.autofocus = true;
        dialog.addEventListener('keydown', preventHeldActivation);
        const dismiss = () => {
          if (submitted) return;
          reviewed.cancel();
          dialog.close();
          dialog.remove();
        };
        dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
        back.onclick = dismiss;
        dialog.onclose = () => { reviewed.cancel(); dialog.remove(); };
        const reply = doc.createElement('strong');
        reply.className = 'city-decision-reply';
        const notice = (message: string) => {
          reply.textContent = message;
          warning.append(reply);
          reply.scrollIntoView({ block: 'nearest' });
        };
        confirm.onclick = async event => {
          if (!dialog.open || !dialog.isConnected || confirm.disabled) return;
          if (event.detail > 1) { if (!submitted) back.focus(); return; }
          let accepted: boolean;
          if (reviewed.accountBacked) {
            submitted = true;
            confirm.disabled = back.disabled = true;
            notice('Waiting for the account to record your decision.');
            const result = await reviewed.confirmAccount();
            if (!dialog.isConnected) return;
            if (result === 'pending') {
              confirm.textContent = 'Check this decision again';
              confirm.disabled = false;
              notice('The decision is unconfirmed. Retry this operation to check its receipt.');
              confirm.focus();
              return;
            }
            submitted = false;
            back.disabled = false;
            if (result === 'invalid-proof' || result === 'proof-too-large') {
              notice(result === 'proof-too-large'
                ? 'The decision exceeds the account request size limit. You can return to preparation.'
                : 'This reading no longer proves the decision. Review the account slot or retest the current setup before signing.');
              back.focus();
              return;
            }
            accepted = result === 'confirmed';
          } else accepted = reviewed.confirm();
          if (!accepted) {
            confirm.disabled = true;
            notice('The adventure or session changed. Return to preparation and review the current run again.');
            back.focus();
            return;
          }
          dialog.close();
          render();
          if (hearing && visit.ledger.activeRun.choices['IC-B2']) stationSound(scene,'verdict-file-shuts');
          if (job) scene.querySelector<HTMLElement>('.canopy-dispatch [role="status"]')?.focus();
        };
        const order = job ? { kind:'crew', job } as const : hearing ? {
          kind:'verdict', crew:reviewed.choices['IC-B1']!.option, isolation:hearing === 'IC-E3',
        } as const : { kind:'replay' } as const;
        showCityOrder(order, dialog, warning, back, confirm);
        // A native dialog remembers its opener even on pointer-only browsers.
        // A deferred close handler must never steal a later action's focus.
        open.focus({ preventScroll: true });
        scene.append(dialog);
        dialog.showModal();
        back.focus();
        clearReviewSwitch(dialog, open, confirm);
      };
      return open;
    }
    if (visit.canReplay) (dispatch ?? controls).append(offer('Replay Iron City', 'Retire this run and replay from C01', visit.reviewReplay, reviewed =>
      `Retire the run with ${choiceLabel(reviewed.choices['IC-B1']!.option)} and ${choiceLabel(reviewed.choices['IC-B2']?.option) ?? 'no signed verdict'}? `
      + `Start at Threshold Customs (C01). You have completed ${reviewed.completedObjectives} city objectives. All eight objectives (O01–O08) reset. Repeat the lessons before each fork. `
      + 'The new run starts with no charter, ending, completed city jobs, city-issued equipment, loans, city party assignments or current proof. '
      + 'Recruit your city companions again and re-earn their levels and abilities, including companions outside the active party. '
      + 'Keep your Underworld completion, route, inventory and caveats. Earlier discoveries, notes, hints, achievements and signed outcomes stay in the retired journal. Each new assignment needs fresh proof.'));
  }
  render();
  return { capture: visit.capture, get ledger() { return visit.ledger; },
    /** Entitlements changed: unlock a room being viewed, or close a room that is no longer paid for. */
    refreshAccess() {
      if (!access) return;
      if (scenicRoomId && access.canPlay(scenicRoomId)) {
        const open = scenicRoomId === visit.roomId
          || (cityExits(visit.ledger.activeRun).some(exit => exit.destination.id === scenicRoomId && !exit.needs) && visit.walk(scenicRoomId));
        if (open) { scenicRoomId = null; render(); } else if (!shownOwned) render();
      } else if (!scenicRoomId && !access.canPlay(visit.roomId)) { scenicRoomId = visit.roomId; render(); }
      if (scenicRoomId && shownResume !== canResume()) render();
    },
    get scenicRoomId() { return scenicRoomId; },
    dispose() { disposeRoom(); controls.remove(); scene.remove(); } };
}
