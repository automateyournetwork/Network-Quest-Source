// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import customs from '../../content/spec002/rooms/C01.json';
import foundry from '../../content/spec002/rooms/C02.json';
import exchangeRoom from '../../content/spec002/rooms/C03.json';
import quayRoom from '../../content/spec002/rooms/C04.json';
import tagRoom from '../../content/spec002/rooms/C06.json';
import dyersRoom from '../../content/spec002/rooms/C05.json';
import docket from '../../content/spec002/items/hearing-docket.json';
import { accessEntry, createCityIncident, readCityIncident } from '../state/city-incident';
import { retryCityPreparation } from '../state/encounter';
import { agrees, rehearsalEntry } from '../state/city-outcomes';
import { createPostern } from '../state/postern';
import posternRoom from '../../content/spec002/rooms/C12.json';
import { createHearingDocket } from '../state/hearing-docket';
import { createCrewOrders } from '../state/crew-orders';
import { createProtectionDesk } from '../state/protection-desk';
import { createNeighborDelivery } from '../state/neighbor-delivery';
import deliveryQuest from '../../content/spec002/quests/neighbor-delivery.json';
import { createBellClerk } from '../state/bell-clerk';
import { createAddressExchange } from '../domain/address-exchange';
import { createCustomsTicket, type Bench } from '../domain/customs-ticket';
import type { ItemId, RoomId, SafePositionId } from '../domain/types';
import { withExchangeHistory, type CityObservation } from '../state/exchange-journal';
import { createExchangeAssistance } from '../state/exchange-hints';
import { ironThresholdHandover } from '../state/repair-handover';
import { arriveInCampaign, canReplayIronCity, replayIronCity, type NavigationResolution } from '../state/navigation';
import { createExchangeNotebook } from '../state/notebook';
import { proposeCitySignature, type AccessRepair, type CityOption } from '../state/city-signature';
import { prepareDispatch } from '../state/canopy';
import { cityExits } from '../state/city-walk';
import courtRoom from '../../content/spec002/rooms/C07.json';
import aviaryRoom from '../../content/spec002/rooms/C08.json';
import ferryRoom from '../../content/spec002/rooms/C10.json';
import { createFerry } from '../state/ferry';
import { createAviary } from '../state/aviary';
import { createRootCourt } from '../state/root-court';
import { createQuayPress } from '../state/quay';
import { createTagLoom } from '../state/tagbridge';
import { createDyersBench } from '../state/dyers';
import { turnCityPage, type CityCompanions } from '../state/city-companions';
import type { GameApi } from '../services/game-api';
import type { ActivityState, CampaignState, CityRun, RuntimeState } from '../state/types';

/** Instruments survive room changes. Their IDs and observations belong to this run. */
function openInstruments(run: CityRun, active: (roomId: string) => boolean, award: (id: string) => void, complete: (id: string) => void,
  storyAttempt: () => number) {
  const base = run.journal;
  // A reopened station cannot reuse the trace coordinates of a recorded session.
  const retainedHints = base.assistance.filter(use => use.roomId === exchangeRoom.id && use.objectiveId !== deliveryQuest.id);
  const seenExchange = retainedHints.length > 0 || [...base.evidence, ...base.hypotheses]
    .some(e => e.roomId === exchangeRoom.id && e.profileId !== deliveryQuest.profile);
  const observations: CityObservation[] = [];
  const orderHints: CityRun['journal']['assistance'][number][] = [];
  const superseded = new Set<string>();
  const quay = createQuayPress(run, observations, () => active(quayRoom.id), () => award(quayRoom.objectiveId));
  const dyers = createDyersBench(run, observations, () => active(dyersRoom.id));
  const loom = createTagLoom(run, observations, () => active(tagRoom.id), dyers.proof, () => award(tagRoom.objectiveId));
  const court = createRootCourt(run, observations, () => active(courtRoom.id));
  const aviary = createAviary(run, observations, () => active(aviaryRoom.id), complete, currentAttempt);
  const ferry = createFerry(run, observations, () => active(ferryRoom.id), complete, currentAttempt);
  const bellIds: string[] = [];
  const exchange = createAddressExchange(run.attempt + (seenExchange ? 1 : 0), (trace, prediction) => {
    const index = trace.steps.length - 1, step = trace.steps[index]!;
    const { roomId, profileId, caseId, attempt, configurationRevision } = trace;
    const id = crypto.randomUUID();
    observations.push({ id, roomId, profileId, caseId, attempt, configurationRevision, observerId: step.observerId,
      tick: step.tick, stepId: step.stepId, traceIndex: index, result: step.reason, stale: false, staleReason: null,
      fields: { ingressPortId: step.ingressPortId, observedEgress: step.egress.map(copy => copy.portId),
        prediction: prediction ? [...prediction] : null, before: step.databaseBefore.rows, after: step.databaseAfter.rows } });
    bellIds.push(id);
  });
  const clerk = createBellClerk(exchange);
  const delivery = createNeighborDelivery(run, observations, () => active(exchangeRoom.id), complete, currentAttempt);
  const played = createExchangeNotebook(exchange), notebook = withExchangeHistory(played, exchangeRoom.id, base, () => clerk.receipts);
  const assistance = createExchangeAssistance(retainedHints);
  const profileId = 'spec002:X1-customs-v1', caseId = 'spec002:X1';
  const previousBench = base.evidence.filter(e => e.profileId === profileId);
  const last = previousBench.reduce<CityObservation | undefined>((latest, e) =>
    !latest || e.configurationRevision >= latest.configurationRevision ? e : latest, undefined);
  const selection = last?.fields['bench'];
  const knownLead = typeof selection === 'string' && Object.hasOwn(customs.bench, selection);
  // A compact legacy reading may omit the lead. Reopen the training bench under a
  // distinct configuration generation so the old reading cannot describe the new setup.
  const ticket = createCustomsTicket(run.completedObjectiveIds.includes('spec002:O01'), run.attempt + (last ? 1 : 0), {
    bench: knownLead ? selection as Bench : 'open',
    revision: last ? last.configurationRevision + (knownLead ? 0 : 2) : 1,
    observe(reading) { observations.push({ ...reading, profileId, caseId, id: crypto.randomUUID(), stale: false, staleReason: null }); },
  });
  const hypothesisIds: string[] = [];
  function currentAttempt() {
    const bench = observations.some(e => e.profileId === profileId);
    const bells = bellIds.length || clerk.receipts.length || played.hypotheses.length || assistance.history.length > retainedHints.length;
    return Math.max(storyAttempt(), bench ? ticket.attempt : 0, bells ? exchange.context.attempt : 0,
      quay.view.attempt, dyers.view.attempt, loom.attempt);
  }
  function capture(current: CityRun): CityRun {
    const receiptIds = new Map(played.receipts().map(({ key }, index) => [key, bellIds[index]!]));
    const hypotheses = played.hypotheses.map((note, i) => ({
      id: hypothesisIds[i] ??= crypto.randomUUID(), ...note.context, nextIndex: note.nextIndex, text: note.text,
      assessment: note.result ? { evidenceId: receiptIds.get(note.result.receiptKey)!, interpretation: note.result.interpretation } : null,
    }));
    const hints = assistance.history.slice(retainedHints.length);
    const benchUsed = observations.some(e => e.profileId === profileId);
    const plates = clerk.receipts;
    const exchangeUsed = bellIds.length || plates.length || hypotheses.length || hints.length;
    const round = currentAttempt();
    // Retry dates the discarded trials in the run. Preserve those immutable
    // slips when projecting the still-live instruments, including the Exchange.
    const retired = current.journal.evidence === base.evidence ? null :
      new Map(current.journal.evidence.filter(e => e.stale).map(e => [e.id,e]));
    const evidence = [...base.evidence, ...observations, ...plates].map(e => {
      if (e.stale) return e;
      const earlier = retired?.get(e.id);
      if (earlier) return earlier;
      if (superseded.has(e.id)) return { ...e, stale:true, staleReason:'Earlier field test' };
      let reason: string | null = null;
      if (benchUsed && e.profileId === profileId) {
        if (e.configurationRevision !== ticket.revision) reason = 'Bench connection changed';
        else if (e.attempt !== ticket.attempt) reason = 'Earlier bench attempt';
      }
      if (exchangeUsed && [exchange.context.profileId, exchangeRoom.register.profile].includes(e.profileId) && e.attempt !== exchange.context.attempt) reason = 'Earlier Exchange attempt';
      return reason ? { ...e, stale: true, staleReason: reason } : aviary.radio.date(ferry.optical.date(loom.date(dyers.date(quay.date(e))), round), round);
    });
    return { ...current, attempt: round,
      journal: { ...current.journal, evidence,
        hypotheses: [...base.hypotheses, ...hypotheses], assistance: [...base.assistance, ...hints, ...delivery.newHints, ...quay.newHints, ...dyers.newHints, ...loom.newHints, ...court.newHints, ...aviary.newHints, ...ferry.newHints, ...orderHints] } };
  }
  return { ticket, exchange, notebook, assistance, quay, dyers, loom, court, aviary, ferry, clerk, delivery, capture,
    postern(current: () => CityRun | null) {
      return createPostern(current, reading => observations.push(reading), () => award(posternRoom.objectiveId));
    },
    admission(current: () => CityRun | null, issue: () => void, update: (revision: number, installed: boolean) => void) {
      const assist = (hint: CityRun['journal']['assistance'][number]) => orderHints.push(hint);
      const incident = createCityIncident(current, entry => {
        for (const e of [...base.evidence,...observations]) {
          const changed = entry.configurationRevision !== e.configurationRevision || e.stepId === entry.stepId;
          if (accessEntry(e) && changed || rehearsalEntry(e) && (changed || entry.stepId === 'access-probe') ||
            e.stepId === 'span-installed' && e.stepId === entry.stepId) {
            superseded.add(e.id);
          }
        }
        observations.push(entry);
        update(entry.configurationRevision,entry.stepId === 'span-installed');
      }, assist);
      const hearing = createHearingDocket(current, loom.proof, reading => {
        observations.push(reading);
        issue();
      }, assist, incident);
      return { ...hearing, protection:createProtectionDesk(current,observations,assist,complete) };
    },
    orders(current: () => CityRun | null, commit: (reading: CityObservation, questId?: string) => void) {
      return createCrewOrders(current, (reading, questId) => {
        if (!questId) {
          for (const e of [...base.evidence,...observations]) {
            if (e.profileId === reading.profileId && e.caseId === reading.caseId && e.stepId === reading.stepId) superseded.add(e.id);
          }
        }
        observations.push(reading);
        commit(reading, questId);
      }, hint => orderHints.push(hint), quay.reserveCourier);
    },
  };
}

/** Instruments share a visit until a confirmed choice or replay. */
export function createGuestCityVisit(initial: CampaignState, session?: {
  auth(): RuntimeState['auth'];
  accountBacked(): boolean;
  choice?: GameApi['cityChoice'];
  canRecord?(): boolean;
  pending?(value: boolean): void;
  current?(): boolean;
}) {
  let campaign = initial;
  let awaitingDebrief = false, stop = 0;
  // The player may review several offers. Only one request may own the
  // current visit until its original receipt has been resolved.
  let pendingDecision: string | null = null;
  const warnings = new Set<string>();
  const handover = ironThresholdHandover(initial.episodes.spec001,
    initial.outcomeHistory.flatMap(row => row.episodeId === 'spec001' ? [row.event] : []));
  const city = () => campaign.episodes.spec002;
  const run = () => city().activeRun;
  function onFloor(id: string) {
    return campaign.episodeId === 'spec002' && run().roomId === id && !awaitingDebrief && !pendingDecision;
  }
  function installInstruments(): ReturnType<typeof openInstruments> {
    const next = openInstruments(run(), id => instruments === next && onFloor(id), award, complete, () => run().attempt);
    return next;
  }
  let instruments = installInstruments();
  function capture(): CampaignState {
    return { ...campaign, episodes: { ...campaign.episodes, spec002: { ...city(), activeRun: instruments.capture(run()) } } };
  }
  function arrive(activity: ActivityState, resolution: NavigationResolution) {
    if (awaitingDebrief || pendingDecision) return false;
    const next = arriveInCampaign(campaign, activity, resolution);
    if (!next) return false;
    campaign = next;
    stop++;
    return true;
  }
  function walk(roomId: string) {
    // The episode door owns loading R12 and the handover back to the Underworld.
    if (campaign.episodeId !== 'spec002' || !cityExits(run()).some(exit => exit.destination.id === roomId && !exit.needs)) return false;
    return arrive({ kind: run().safeState }, { ok: true, kind: 'arrival', message: '',
      destination: { roomId: roomId as RoomId, safePositionId: (roomId + '.entry') as SafePositionId, activity: 'stable-exploration' } });
  }
  function award(id: string) {
    const active = run();
    if (active.completedObjectiveIds.includes(id)) return;
    campaign = { ...campaign, episodes: { ...campaign.episodes, spec002: { ...city(),
      activeRun: { ...active, completedObjectiveIds: [...active.completedObjectiveIds, id] } } } };
  }
  function complete(id: string) {
    const active = run();
    if (active.completedQuestIds.includes(id)) return;
    campaign = { ...campaign, episodes: { ...campaign.episodes, spec002: { ...city(),
      activeRun: { ...active, completedQuestIds: [...active.completedQuestIds, id] } } } };
  }
  function stamped() {
    if (onFloor(foundry.id) && instruments.ticket.awarded) award('spec002:O01');
  }
  function stampExchange(clerk: typeof instruments.clerk) {
    if (!onFloor(exchangeRoom.id) || instruments.clerk !== clerk || !clerk.ticket().ready
      || !run().completedObjectiveIds.includes('spec002:O01') || run().completedObjectiveIds.includes('spec002:O02')) return;
    award('spec002:O02');
    return run();
  }
  function companions(): CityCompanions {
    const scope = instruments, here = run().roomId, mounted = stop;
    const read = () => scope === instruments && mounted === stop && onFloor(here) && session?.current?.() !== false
      ? capture() : null;
    return { read, act(action) {
      const state = read(), next = state && turnCityPage(state, action);
      if (!next) return false;
      const { player, recruits, flags, factIds } = next;
      const active = run();
      campaign = { ...campaign, player, episodes: { ...campaign.episodes, spec002: { ...city(), activeRun: {
        ...active, recruits, flags, journal: { ...active.journal, factIds },
      } } } };
      return true;
    } };
  }
  function orders() {
    const scope = instruments, here = run().roomId, mounted = stop;
    const current = () => scope === instruments && mounted === stop && onFloor(here)
      ? capture().episodes.spec002.activeRun : null;
    return scope.orders(current, (reading, questId) => {
      if (!questId) award('spec002:O05');
      const active = run();
      campaign = { ...campaign, episodes:{ ...campaign.episodes, spec002:{ ...city(), activeRun:{
        ...active, attempt:Math.max(active.attempt,reading.attempt),
        configurationRevision:questId ? active.configurationRevision : reading.configurationRevision,
        completedQuestIds:questId ? [...active.completedQuestIds,questId] : active.completedQuestIds,
      } } } };
    });
  }
  function postern() {
    const scope = instruments, here = run().roomId, mounted = stop;
    return scope.postern(() => scope === instruments && mounted === stop && onFloor(here) && session?.current?.() !== false
      ? capture().episodes.spec002.activeRun : null);
  }
  function retryPreparation() {
    if (!onFloor(docket.roomId) || session?.current?.() === false) return false;
    const current = capture().episodes.spec002.activeRun;
    const activeRun = retryCityPreparation(current,readCityIncident(current));
    if (!activeRun) return false;
    campaign = { ...campaign, episodes:{ ...campaign.episodes, spec002:{ ...city(), activeRun } } };
    // Replace just the Hall handles. An unpinned draft or an unfinished
    // comparison at another station is still the player's current work.
    stop++;
    return true;
  }
  function reviewDecision(action: 'IC-B1' | 'IC-B2' | 'replay', key: string, captured: CampaignState,
    propose: () => CampaignState | null) {
    const reviewed = campaign, retired = run();
    const auth = session?.auth();
    if (auth && auth.status !== 'authenticated' && auth.status !== 'guest') return null;
    const accountBacked = session?.accountBacked() === true;
    let open = true;
    let sending = false;
    const current = () => open && auth === session?.auth() && accountBacked === (session?.accountBacked() === true)
      && session?.current?.() !== false && campaign === reviewed && (!pendingDecision || pendingDecision === key);
    function authorized() {
      if (!current() || !warnings.has(key)) return false;
      // Recompute the same proposal, including its receipt ID. A new note
      // or hint can change the active journal without replacing campaign.
      // Installing the old proposal would erase that knowledge.
      const fresh = propose();
      return !!fresh && agrees(fresh.episodes.spec002.activeRun, captured.episodes.spec002.activeRun);
    }
    function cancel() {
      if (!open || pendingDecision === key) return;
      open = false;
      if (warnings.delete(key) && !warnings.size && !pendingDecision && !awaitingDebrief) session?.pending?.(false);
    }
    function install(nextRunId: string | null) {
      const next = action !== 'replay' ? captured : nextRunId && replayIronCity(captured, { kind: retired.safeState }, { adventureId: reviewed.adventureId, retiredRunId: retired.runId, nextRunId });
      if (!next) return false;
      open = false;
      warnings.clear();
      campaign = next;
      awaitingDebrief = action === 'IC-B2';
      session?.pending?.(awaitingDebrief);
      instruments = installInstruments();
      return true;
    }
    return {
      accountBacked, canConfirm: !accountBacked || (!!session?.choice && session.canRecord?.() !== false),
      signedInAs: auth?.status === 'authenticated' ? `${auth.displayName} (${auth.provider})` : null,
      choices: retired.choices, completedObjectives: retired.completedObjectiveIds.length,
      beginWarning() {
        if (!current() || warnings.has(key)) return false;
        warnings.add(key);
        session?.pending?.(true);
        return true;
      },
      cancel,
      confirm() {
        return authorized() && !accountBacked && install(action === 'replay' ? crypto.randomUUID() : null);
      },
      async confirmAccount(): Promise<'confirmed' | 'pending' | 'declined' | 'invalid-proof' | 'proof-too-large'> {
        if (sending || !accountBacked || !session?.choice || session.canRecord?.() === false || !authorized()) return 'declined';
        sending = true;
        pendingDecision = key;
        const result = await session.choice(action, key, captured);
        sending = false;
        if (current() && !result.ok && (['network','timeout','invalid-response'].includes(result.kind) ||
          (result.status ?? 0) >= 500 || result.status === 429)) return 'pending';
        pendingDecision = null;
        if (current() && result.ok && result.data.current && install(result.data.nextRunId)) return 'confirmed';
        // A definitive refusal consumes this review. A retry after retesting
        // must show a fresh warning and use a new operation.
        cancel();
        if (!result.ok && result.problem?.code === 'invalid-choice') return 'invalid-proof';
        if (!result.ok && (result.kind === 'body-too-large' || result.status === 413)) return 'proof-too-large';
        return 'declined';
      },
    };
  }
  function reviewReplay() {
    if (awaitingDebrief || pendingDecision || !canReplayIronCity(campaign, { kind: run().safeState })) return null;
    return reviewDecision('replay', crypto.randomUUID(), capture(), capture);
  }
  function reviewSignature(option: CityOption, repair: AccessRepair | null) {
    if (awaitingDebrief || pendingDecision) return null;
    const key = crypto.randomUUID();
    const receipt = option === 'IC-E2' || option === 'IC-E3' ? crypto.randomUUID() : undefined;
    const propose = () => proposeCitySignature(capture(), option, repair, key, receipt);
    const proposal = propose();
    return proposal && reviewDecision(proposal.point, key, proposal.candidate, () => propose()?.candidate ?? null);
  }
  function continueVerdict() {
    if (!awaitingDebrief) return false;
    campaign = { ...campaign, episodes: { ...campaign.episodes, spec002: { ...city(),
      activeRun: { ...run(), safeState: 'safe-continue' } } } };
    awaitingDebrief = false;
    session?.pending?.(false);
    return true;
  }
  return { handover, capture, arrive, walk, companions, orders, postern, stamped, stampExchange, reviewReplay, reviewSignature, continueVerdict, retryPreparation,
    station() {
      if (onFloor(quayRoom.id)) return instruments.quay;
      if (onFloor(tagRoom.id)) return instruments.loom;
      if (onFloor(dyersRoom.id)) return instruments.dyers;
      if (onFloor(aviaryRoom.id)) return instruments.aviary;
      if (onFloor(ferryRoom.id)) return instruments.ferry;
      if (onFloor(courtRoom.id)) return instruments.court;
      if (onFloor(posternRoom.id)) return postern();
      if (onFloor(docket.roomId)) {
        const scope = instruments, mounted = stop;
        return scope.admission(() => scope === instruments && mounted === stop && session?.current?.() !== false && onFloor(docket.roomId)
          ? capture().episodes.spec002.activeRun : null, () => {
          const active = run();
          campaign = { ...campaign, episodes:{ ...campaign.episodes, spec002:{ ...city(), activeRun:{
            ...active, completedObjectiveIds:[...active.completedObjectiveIds,docket.objectiveId],
            issuedInventory:[...active.issuedInventory,{ itemId:docket.id as ItemId, quantity:1 }],
          } } } };
        }, (configurationRevision,installed) => {
          campaign = { ...campaign, episodes:{ ...campaign.episodes, spec002:{ ...city(),
            activeRun:{ ...run(), configurationRevision,
              flags:installed ? { ...run().flags, 'spec002:FLAG-span-restored':true } : run().flags },
          } } };
        });
      }
      return undefined;
    },
    prepareDispatch() { return prepareDispatch(run(), option => !!reviewSignature(option, null)); },
    get awaitingDebrief() { return awaitingDebrief; },
    get roomId() { return campaign.episodeId === 'spec002' ? run().roomId : campaign.episodes.spec001.roomId; },
    get ledger() { return city(); }, get archivedRuns() { return city().archivedRuns; }, get instruments() { return instruments; },
    get canReplay() { return !awaitingDebrief && !pendingDecision && canReplayIronCity(campaign, { kind: run().safeState }); } };
}
