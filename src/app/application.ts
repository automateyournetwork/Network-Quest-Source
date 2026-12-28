import { createPartyController, createPartyPanel } from '../ui/party';
import { apprenticeDiscovery } from '../state/party';
import { physicalProjection } from '../state/migrations/campaign';
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { ActionId, ObjectiveId, QualifiedId, RoomId } from '../domain/types';
import type { ToySymbolProfile } from '../domain/packet-journey';
import { createNavigation } from '../state/navigation';
import { createReducer, createReducerState } from '../state/reducer';
import type { CampaignState, RuntimeState, SaveSummary } from '../state/types';
import { createExpeditionLauncher, type WildernessEdition } from './wilderness/launcher';
import type { WildernessAccountHost } from './wilderness/account';
import type { WildernessSnapshot } from '../state/wilderness/campaign-types';
import type { ReducerState } from '../state/reducer';
import type { PresentationSettings } from '../state/types';
import { createTutorialReducer } from '../state/tutorial';
import { createPacketActivityController } from '../state/packet-activity';
import { contextFromRuntime, createActionBus } from '../ui/action-bus';
import { createAppShell } from '../ui/app-shell';
import { createAdventureFrame } from '../ui/adventure-frame';
import { commandEmblem } from '../ui/game-frame';
import { announceArrivals } from '../ui/campaign-controls';
import { createPresentationControls } from '../ui/settings';
import { createDialogueController, createDialoguePanel, introductionDialogueBindings } from '../ui/dialogue';
import { illustrationFor } from '../content/illustrations';
import { createInventoryController, createInventoryPanel, inventoryView } from '../ui/inventory';
import { createNotebookController, createNotebookPanel } from '../ui/notebook';
import { createCompendiumController, createCompendiumPanel } from '../ui/compendium';
import { createOptionalActivitiesController, createOptionalActivityPanel } from '../ui/optional-activities';
import { optionalActivityDefinition, optionalEffectBindings } from '../state/optional-activities';
import { createPacketJourneyPanel } from '../ui/packet-journey';
import { createNavigationPlanner, createSceneObjectProjection } from '../ui/scene-objects';
import { createTitleController, createTitlePanel } from '../ui/title';
import { createSaveDialogsController, createSaveDialogsPanel } from '../ui/save-dialogs';
import { createAccountSettingsController, createAccountSettingsPanel, createAutosaveSettingsPanel } from '../ui/account-settings';
import { accountBackupPolicy } from './account-backup-policy';
import { AccountService, browserAccountWindowPort } from '../services/account';
import { GameApi } from '../services/game-api';
import { SaveCoordinator } from '../services/save-coordinator';
import { SaveValidator } from '../services/save-validator';
import { createCampaignSaveReader } from '../state/migrations/campaign';
import { createSpec001SaveReader } from '../state/migrations/spec001';
import { advanceDirtyGeneration } from '../state/snapshot';
import { AutosaveController } from '../state/autosave';
import { publicPaths } from '../config';
import { createVerbController } from '../ui/verbs';
import type { HotspotBinding } from '../ui/verbs';
import { guardedPlan, playable, reductionPlan, unavailable } from '../ui/controller-store';
import { createDiagnosticsController, createDiagnosticsPanel } from '../ui/diagnostics';
import { createRepairPlanController, createRepairPlanPanel } from '../ui/repair-plan';
import { createEpiloguePanel, projectAcceptedNarrative } from '../ui/epilogue';
import type { EpilogueProjection } from '../ui/epilogue';
import { createRecoveryController, createRecoveryPanel } from '../ui/recovery';
import { copperEffectBindings, createCopperScenarioResolver } from '../state/copper-scenario';
import { fiberEffectBindings, createFiberScenarioResolver, prepareFiberAction } from '../state/fiber-scenario';
import { radioEffectBindings, createRadioScenarioResolver, prepareRadioAction } from '../state/radio-scenario';
import { createEquipmentScenarioResolver, equipmentInteractionBindings, inspectClockworksSamples } from '../state/equipment-scenarios';
import { objectiveEffectBindings } from '../state/objectives';
import type { ObjectiveScenarioResolver } from '../state/objectives';
import { createRepairScenarioResolver, repairEffectBindings } from '../state/repair-plan';
import { allowRiftEncounterInput, isActiveRiftEncounter } from '../state/rift-encounter';
import { captureOutcomeContext, createOutcomeController } from '../state/outcomes';
import { createRiftHazardController } from '../state/rift-hazard';
import { validateEndingsContent } from '../content/endings';
import { createRiftHazardPlan } from '../ui/rift-hazard';
import { allowRiftEncounterAction, createEncounterClassificationPlan, createEncounterExecutionPlan, createRiftEncounterNavigation } from '../ui/encounter';
import routeNotebook from '../../content/spec001/notebook-first-route.json';
import technicalSources from '../../content/spec001/sources.json';
import endingsDocument from '../../content/spec001/endings.json';
import introLayouts from '../../content/spec001/presentation/introduction-graybox.json';
import routeLayouts from '../../content/spec001/presentation/first-route-graybox.json';
import { createIntroductionGraybox, type GrayboxGeometry, type IntroductionGrayboxView } from '../presentation/introduction-graybox';
import { createRoomAdapter, type RoomSettings } from '../presentation/room-adapter';
import { createResourcePool } from '../presentation/resource-pool';
import { createThreeRoom, type RoomResource } from '../presentation/three-room';
import { createWorkshopDecoration } from '../presentation/workshop-decoration';
import { createThresholdMural } from '../presentation/threshold-mural';
import { createRadioDecoration } from '../presentation/radio-decoration';
import { createRegisteredLayeredRooms } from '../presentation/layered-room';
import type { RoomRenderer } from '../presentation/room-adapter';
import { resolveRoomMedia } from '../presentation/room-media';
import { createRoomAudioPanel } from '../presentation/room-audio';
import { observeVisibility } from '../presentation/visibility';
import { createIntroductionRuntime, restoreIntroduction, startIntroduction } from './adventure';
import { createIronThresholdDoor, resumeLockedHandover, returnFromCustoms } from './iron-threshold';
import { episodeNavigationEntries, loadIntroductionContent } from './content';
import { introductionBindings } from './introduction';
import { introductionSavePolicy } from './save-policy';
import { createSteamSaves } from '../ui/steam-saves';
import { mountSteamLevelTwoOffer } from '../ui/steam-level-two-offer';
import { createLevelAccess } from '../ui/level-access';
import { createScenicView, isFreeRoom, type EpisodePreviewOptions } from './episode-preview';
import { cityRoomAccess, directJumpCampaign, isDirectStart, playLevelOneFromDirect } from './level-two-access';

const q = <T extends string = string>(id: string) => `spec001:${id}` as QualifiedId<T>;
const optionalNames: Readonly<Record<string, string>> = {
  'spec001:SQ01': 'Serial Post', 'spec001:SQ02': 'Energy audit', 'spec001:SQ03': 'Weather Diary',
  'spec001:SQ04': 'Maintenance record', 'spec001:MG01': 'Bit Loom',
  'spec001:MG02': 'Prism Budget Bench', 'spec001:MG03': 'Channel Scout',
};
/** Actual browser composition. No public state hook, browser storage or provider simulation. */
export function createIntroductionApplication(host: HTMLElement, preview?: EpisodePreviewOptions, wilderness?: WildernessEdition) {
  const { registry, world } = loadIntroductionContent(), bindings = introductionBindings(registry), media = resolveRoomMedia(registry);
  const equipmentBindings = equipmentInteractionBindings(registry), copperEffects = copperEffectBindings(registry);
  const fiberEffects = fiberEffectBindings(registry), radioEffects = radioEffectBindings(registry);
  const optionalDefinitions = world.optionalActivities.flatMap(entry => { const definition = optionalActivityDefinition(registry, entry.id); return definition ? [definition] : []; });
  if (!copperEffects.length) throw new Error('The copper preparation actions could not be validated.');
  if (!fiberEffects.length || !radioEffects.length) throw new Error('The branch preparation actions could not be validated.');
  const copperBindings: HotspotBinding[] = [
    ['R03', 'copper-bench-cards', 'read-compatibility'], ['R03', 'copper-original-section', 'read-defect'],
    ['R03', 'copper-original-section', 'restore-original'], ['R03', 'copper-replacement', 'replace-section'],
    ['R03', 'copper-alternate-path', 'alternate-path'], ['R04', 'echo-before-case', 'read-before'],
    ['R04', 'echo-repeater-core', 'read-repeater'], ['R04', 'echo-repeater-core', 'repeater-requires-continuity'],
    ['R04', 'echo-repeater-core', 'repeater-bridges-open'],
    ['R03', 'copper-motor', 'isolate-demonstration'], ['R04', 'echo-repeater-core', 'echo-relay-demonstration'],
    ['R04', 'echo-bat', 'echo-bat-demonstration'],
  ].map(([room, hotspot, choice]) => ({ roomId: q<'room'>(room!), hotspotId: q(`HOTSPOT-${hotspot}`), verb: 'use', itemId: null,
    actionId: q(`ACTION-copper-${choice}`), sourceId: q(`DIALOGUE-copper-${room === 'R03' ? 'bench' : 'exhibit'}`), mode: 'effects' }));
  const copperScenario = createCopperScenarioResolver(registry), equipmentScenario = createEquipmentScenarioResolver(registry);
  const fiberScenario = createFiberScenarioResolver(registry), radioScenario = createRadioScenarioResolver(registry);
  const objectiveScenario: ObjectiveScenarioResolver = (game, id) => copperScenario(game, id) ?? fiberScenario(game, id) ?? radioScenario(game, id) ?? equipmentScenario(game, id);
  const repairScenario = createRepairScenarioResolver(registry);
  const effectBindings = [...bindings.effects, ...copperEffects, ...fiberEffects, ...radioEffects, ...equipmentBindings.effects, ...optionalDefinitions.flatMap(optionalEffectBindings),
    ...objectiveEffectBindings(registry, ['O03', 'O04', 'O05', 'O06', 'O07', 'O08', 'O09', 'O10'].map(id => q<'objective'>(id))), ...repairEffectBindings(registry)];
  const routeObjective = (room: string | undefined): ObjectiveId | null => {
    const id = ({ 'spec001:R03': 'O03', 'spec001:R04': 'O04', 'spec001:R05': 'O05', 'spec001:R06': 'O06', 'spec001:R07': 'O07', 'spec001:R08': 'O08', 'spec001:R09': 'O09', 'spec001:R10': 'O10', 'spec001:R11': 'O11', 'spec001:R12': 'O12' } as Record<string, string>)[room ?? ''];
    return id ? q<'objective'>(id) : null;
  };
  let activityPanel: 'diagnostics' | 'repair' | null = null, activityRoom: string | null = null;
  const defaultPresentation: PresentationSettings = { musicVolume: 1, effectsVolume: 1, voiceVolume: 1, captions: true, reducedMotion: 'system', textScale: 1 };
  let loadedAuthGeneration: number | null = null, preferenceReviewRequired = false;
  let presentation = defaultPresentation, preferenceMessage = 'Guest preferences last for this tab.', preferenceRevision = '', preferenceOperation: object | null = null;
  const entries = episodeNavigationEntries(registry, world);
  const navigation = createNavigation({ registry, world, entries });
  const webPreview = preview?.edition === 'web-preview' ? preview : undefined;
  const owned = () => !preview || webPreview?.ownsEpisode?.() === true;
  // Level 2 ownership is store specific: the web edition reads its account, the Steam edition reads Steam's DLC license.
  const ownsLevelTwo = () => !preview || webPreview?.ownsLevelTwo?.() === true || (preview.edition === 'steam' && preview.steam.ownsLevelTwo());
  type OfferArguments = [GameApi | null, (provider: 'google' | 'github') => void, (background: boolean) => boolean];
  let offerArguments: OfferArguments | null = null;
  const cityAccess = preview ? { canPlay: (roomId: string) => cityRoomAccess(roomId, { episode2: ownsLevelTwo() }) === 'play',
    canResumeUnderworld: () => {
      const { auth, persistence, cityCampaign } = state.runtime;
      const slot = persistence.knownSlot;
      return webPreview?.commercialLaunch === true && owned() && !ownsLevelTwo() && auth.status === 'authenticated'
        && persistence.accountBacked === true && slot?.episodeId === 'spec002' && slot.adventureId === cityCampaign?.adventureId
        && slot.roomId === cityCampaign.episodes.spec002.activeRun.roomId;
    },
    mountOffer: (offerHost: HTMLElement) => {
      if (preview.edition === 'steam') mountSteamLevelTwoOffer(offerHost, preview.steam);
      else if (webPreview?.mountOffer && offerArguments) webPreview.mountOffer(offerHost, ...offerArguments);
    } } : undefined;
  let visit: { readonly roomId: RoomId; readonly anchorRoomId: RoomId; readonly adventureId: string } | null = null;
  let state = createReducerState({ ...createIntroductionRuntime(), wilderness: wilderness?.adventure });
  const store = { getState: () => state,
    reduce: createTutorialReducer({ registry, reduce: createReducer({ registry, bindings: effectBindings, objectiveScenario, repairScenario, canReachRoom: navigation.canReachRoom,
      allowDuringEncounter: allowRiftEncounterInput }), nextActionId: () => crypto.randomUUID() as ActionId }),
    // Controllers finish their own transient session updates after this returns.
    compareAndSet: (expected: ReducerState, next: ReducerState) => { if (state !== expected) return false; state = next; return true; },
  };
  const bus = createActionBus({ getContext: () => contextFromRuntime(state.runtime),
    isSuspended: () => !!visit || (!!preview && !!state.runtime.game && !isFreeRoom(state.runtime.game.world.roomId) && !owned()) });
  function beginVisit(roomId: RoomId) {
    const game = state.runtime.game;
    if (!game) return;
    visit = { roomId, anchorRoomId: game.world.roomId, adventureId: game.adventureId };
    bus.invalidate();
  }
  // Rejoin ordinary story travel only at a validated destination currently reachable
  // from the adventure. R11/R12 visits never manufacture a route, repair or ending.
  function resumeStory(roomId: RoomId) {
    const game = state.runtime.game;
    if (!game || (!isFreeRoom(roomId) && !owned()) || !navigation.canReachRoom(game.world, roomId)) return false;
    if (game.world.roomId !== roomId) {
      const destination = entries.find(entry => entry.roomId === roomId);
      if (!destination) return false;
      const result = store.reduce(state, { adventureId: game.adventureId, expectedVersion: game.world, actionId: crypto.randomUUID() as ActionId,
        input: { kind: 'apply', destination, evaluation: { status: 'correct', reasonCode: 'authored-navigation', observations: [], acceptedEffects: [] } } });
      if (result.status === 'rejected') return false;
      state = result.state;
    }
    visit = null; bus.invalidate();
    // The same anchor keeps its exact game and notebook drafts. Rebind the panel
    // controls whose cached action captures belonged to the previous visit.
    notebook.refreshCapture(); optional.refreshCapture(); compendium.invalidate();
    diagnostics.invalidate(); repair.invalidate(); party.invalidate();
    projectedGame = null; focusRoom = true;
    return true;
  }
  // These exact authored sources are already accepted by the closed adapters.
  // Every exposed choice still runs its adapter against the captured game before
  // the shared reducer commits; UI metadata never supplies effects or verdicts.
  const branchBindings: HotspotBinding[] = ([
    ['R05', 'DIALOGUE-fiber-gardens', prepareFiberAction], ['R06', 'DIALOGUE-fiber-vault', prepareFiberAction],
    ['R07', 'DIALOGUE-radio-skywell', prepareRadioAction], ['R08', 'DIALOGUE-radio-observatory', prepareRadioAction],
  ] as const).flatMap(([roomId, sourceId, prepare]) => {
    const room = registry.record(q(roomId)), source = registry.record(q(sourceId));
    if (room?.kind !== 'room' || source?.kind !== 'dialogue' || source.nodes.length !== 1) throw new Error('An authored branch interaction is missing.');
    return room.hotspots.flatMap(hotspot => source.nodes[0]!.choices.filter(choice => hotspot.actionIds.includes(choice.id) && (choice.effects.length || choice.id === 'spec001:ACTION-fiber-filter-shutter')).map(choice => ({
      roomId: q<'room'>(roomId), hotspotId: hotspot.id as QualifiedId, verb: 'use' as const, itemId: null,
      actionId: choice.id as QualifiedId, sourceId: q(sourceId), mode: 'port' as const,
      plan: (_interaction, action, before) => {
        const game = before.runtime.game;
        if (!game) return unavailable('unavailable-state', 'Start an adventure before preparing a route.');
        const evaluation = prepare(registry, game, choice.id as QualifiedId);
        if (evaluation.status !== 'correct') return unavailable(evaluation.reasonCode, 'This preparation is unavailable. Check the current room evidence and controls.');
        return guardedPlan(store, before, reductionPlan(store, action, before, { kind: 'apply', evaluation }, choice.text));
      },
    })));
  });
  const notebookPresentation = { ...routeNotebook, facts: [...routeNotebook.facts, ...optionalDefinitions.flatMap(definition => definition.evidence.map(fact => ({
    id: fact.id, heading: `${definition.optionalActivity.kind === 'notebook-combination' ? 'Lost Maintenance Record' : world.optionalActivities.find(entry => entry.id === definition.id)!.name}: ${fact.kind === 'observation' ? 'journal entry' : 'instructions'}`,
    sourceId: definition.id, kind: fact.kind === 'observation' ? 'Observation' : 'Scenario context',
  })))] };
  const notebook = createNotebookController({ registry, store, bus, presentation: notebookPresentation, allowDuringEncounter: allowRiftEncounterAction });
  const compendium = createCompendiumController({ registry, store, bus, metadata: world, navigation, notebook, sourceCatalog: technicalSources.sources,
    gameBase: import.meta.env.BASE_URL, allowDuringEncounter: allowRiftEncounterAction });
  const party = createPartyController({ registry, world, store, bus, resolveScenario: objectiveScenario });
  const optional = createOptionalActivitiesController({ registry, store, bus, activityIds: optionalDefinitions.map(definition => definition.id as QualifiedId), sources: technicalSources.sources });
  const dialogue = createDialogueController({ registry, store, bus, bindings: introductionDialogueBindings, effectBindings });
  const diagnostics = createDiagnosticsController({ registry, store, bus, resolveScenario: objectiveScenario, allowDuringEncounter: allowRiftEncounterAction });
  const outcomes = createOutcomeController({ registry, repairScenario });
  const checkedEndings = validateEndingsContent(endingsDocument);
  if (!checkedEndings.ok) throw new Error('The ending and fictional danger descriptions could not be validated.');
  const endings = checkedEndings.value, hazards = createRiftHazardController({ registry, content: endings });
  const unsubscribeHazard = bus.register('commit-rift-hazard', action => createRiftHazardPlan({ controller: hazards, store, action, before: store.getState() }));
  const repair = createRepairPlanController({ registry, store, bus, resolveScenario: repairScenario, allowDuringEncounter: allowRiftEncounterAction,
    hazard: hazards.offer,
    executePlan: (action, before, message) => createEncounterExecutionPlan({ registry, store, action, before, message }),
    classifyPlan: (action, before, message) => createEncounterClassificationPlan({ controller: outcomes, store, action, before, message }) });
  const inventory = createInventoryController({ registry, store, bus });
  const packet = createPacketActivityController({ registry, store, bus, resolveRepairScenario: repairScenario });
  const sceneBindings = bindings.hotspots.filter(binding => !(binding.roomId === q('R01') && binding.hotspotId === q('HOTSPOT-capsule') && binding.actionId === q('ACTION-packet-context')));
  const normalWalk = createNavigationPlanner({ navigation, store }), encounterNavigation = createRiftEncounterNavigation({ navigation, store });
  const door = world.futureDoors.find(entry => entry.id === 'spec001:FD-IRON-CITY');
  type Opening = typeof import('./iron-city-exchange');
  let opening: Opening | undefined, loadingOpening = false, openingFailed = false;
  async function prepareCity() {
    opening ??= await import('./iron-city-exchange');
    openingFailed = false;
  }
  const visitingFieldStation = (roomId?: string) => (roomId === 'spec001:R06' || roomId === 'spec001:R07' || roomId === 'spec001:R08') &&
    state.runtime.game?.ironCity?.activeRun.journal.evidence.some(e => !e.stale && e.fields['access'] === 'guest-loan');
  function loadOpening() {
    if (opening || loadingOpening || disposed) return;
    loadingOpening = true; openingFailed = false;
    void prepareCity().catch(() => { openingFailed = true; })
      .finally(() => { loadingOpening = false; render(); });
  }
  let city: ReturnType<Opening['mountIronCityOpening']> | undefined;
  let cityRoomId: string | null = null;
  const cityHost = host.ownerDocument.createElement('div');
  cityHost.className = 'nq-city-visit';
  cityHost.hidden = true;
  function leaveCity() {
    city?.dispose(); city = undefined; cityRoomId = null; cityHost.hidden = true;
  }
  // A city save can arrive before the city module. The Level 1 half of the
  // slot is a return point, never a playable fallback while the city opens.
  const arrival = host.ownerDocument.createElement('section');
  const arrivalHeading = host.ownerDocument.createElement('h1');
  const arrivalStatus = host.ownerDocument.createElement('p');
  const retryArrival = host.ownerDocument.createElement('button');
  arrival.className = 'nq-city-arrival';
  arrivalHeading.textContent = 'Iron City'; arrivalHeading.tabIndex = -1;
  arrivalStatus.setAttribute('role', 'status');
  retryArrival.type = 'button'; retryArrival.textContent = 'Retry loading Iron City';
  retryArrival.addEventListener('click', () => { openingFailed = false; focusRoom = true; render(); });
  arrival.append(arrivalHeading, arrivalStatus, retryArrival);
  function captureCityChanges() {
    if (!city || state.runtime.cityArrivalPending || state.runtime.activity?.kind !== 'city-exploration') return;
    const campaign = city.capture(), previous = state.runtime.cityCampaign;
    if (previous && previous.player === campaign.player && previous.episodes.spec002.archivedRuns === campaign.episodes.spec002.archivedRuns
      && JSON.stringify(previous.episodes.spec002.activeRun) === JSON.stringify(campaign.episodes.spec002.activeRun)) return;
    const persistence = state.runtime.persistence, dirtyGeneration = advanceDirtyGeneration(persistence.dirtyGeneration);
    if (dirtyGeneration === null) return;
    state = { ...state, runtime: { ...state.runtime, cityCampaign: campaign, persistence: { ...persistence, dirtyGeneration,
      status: persistence.status === 'saved' ? 'unsaved' : persistence.status } } };
    // City instruments handle their own events outside the Underworld action
    // bus. Update the save indicator without rebuilding the active instrument.
    saveDialogs?.render(saves.project());
    autosave?.observe();
  }
  cityHost.addEventListener('click', captureCityChanges);
  cityHost.addEventListener('change', captureCityChanges);
  function enterCity(arrived: CampaignState, before: ReducerState, restoring = false) {
    if (state !== before || !opening || disposed || city || accountSettings?.busy) return false;
    const direct = isDirectStart(arrived);
    const balcony = panels.thresholdView;
    const persistence = before.runtime.persistence;
    const dirtyGeneration = advanceDirtyGeneration(persistence.dirtyGeneration);
    if ((!balcony && !direct) || dirtyGeneration === null) return false;
    const previousFocus = host.ownerDocument.activeElement;
    cityHost.hidden = false;
    try {
      const visit = opening.createGuestCityVisit(arrived, {
        auth: () => state.runtime.auth,
        accountBacked: () => state.runtime.auth.status === 'authenticated' && state.runtime.persistence.accountBacked === true,
        ...(api && {
          choice: (action, operationId, campaign) => {
            const saved = state.runtime.persistence.knownSlot;
            return api.cityChoice(action, operationId, campaign, saved?.saveSchemaVersion === 3 ? saved.revision : undefined);
          },
          canRecord: () => api.supportsCampaignWrites && (!state.runtime.wilderness || api.supportsWildernessSlot),
        }),
        current: () => !disposed && !state.runtime.cityArrivalPending && city?.ledger === visit.ledger && !accountSettings?.busy,
        pending(value) {
          if (disposed || city?.ledger !== visit.ledger) return;
          state = { ...state, runtime: { ...state.runtime, cityDecisionPending: value } };
          autosave?.observe();
        },
      });
      city = opening.mountIronCityOpening(cityHost, visit, roomId => {
        if (city) {
          panels.leaveRoom(); frame.sync(roomId);
          panels.sound.show(roomId, presentation, state.runtime);
          state = { ...state, runtime: { ...state.runtime, cityArrivalPending: false } };
          captureCityChanges();
        }
        cityRoomId = roomId;
      }, direct || !balcony ? undefined : async (textOnly, exitIsCurrent) => {
        const origin = city, originPanels = panels;
        if (!origin || state.runtime.cityDecisionPending || !exitIsCurrent() || state.runtime.activity?.kind !== 'city-exploration' || accountSettings?.busy) return false;
        const locked = cityAccess && !cityAccess.canPlay(visit.roomId);
        if (locked && !cityAccess.canResumeUnderworld()) return false;
        state = { ...state, runtime: { ...state.runtime, cityDecisionPending: true } };
        autosave?.observe();
        try {
          const loaded = await originPanels.prepareThresholdReturn(balcony, textOnly);
          if (disposed || city !== origin || originPanels !== panels || !exitIsCurrent()) return false;
          const next = loaded && !accountSettings?.busy && (locked
            ? cityAccess.canResumeUnderworld() && resumeLockedHandover(state, visit.capture(), navigation)
            : returnFromCustoms(state, visit.capture(), navigation));
          if (!next) { originPanels.leaveRoom(); return false; }
          state = next;
          bus.invalidate(); focusRoom = true; render();
          panels.shell.announce('Returned to the Iron Threshold.');
          return true;
        } finally {
          if (city === origin && state.runtime.cityDecisionPending) {
            state = { ...state, runtime: { ...state.runtime, cityDecisionPending: false } };
          }
        }
      }, () => {
        if (!city || city.ledger !== visit.ledger) return;
        state = { ...state, runtime: { ...state.runtime, cityArrivalPending: true } };
        autosave?.observe();
      }, cityAccess, direct ? () => {
        const done = playLevelOne(state);
        if (done) render();
        return done;
      } : undefined, registry, opener => expedition.open(opener));
    } catch {
      cityRoomId = null; cityHost.hidden = true; cityHost.replaceChildren();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
      return false;
    }
    // Suspend v1 gameplay and snapshot writers while the city owns the active visit.
    if (restoring) state = { ...state, runtime: { ...state.runtime, cityArrivalPending: false } };
    else state = { ...before, runtime: { ...before.runtime, cityArrivalPending: false, cityCampaign: arrived, activity: { kind: 'city-exploration' },
      persistence: { ...persistence, dirtyGeneration, status: persistence.status === 'saved' ? 'unsaved' : persistence.status } } };
    panels.leaveRoom(); focusRoom = true;
    return true;
  }
  const episodeDoor = door && createIronThresholdDoor(door, registry, () => !!opening, enterCity);
  const verbs = createVerbController({ registry, store, bus, ...(episodeDoor && { episodeDoor }), allowDuringEncounter: allowRiftEncounterAction,
    bindings: [...sceneBindings, ...copperBindings, ...branchBindings, ...equipmentBindings.hotspots, ...notebook.hotspotBindings, ...dialogue.hotspotBindings, ...packet.hotspotBindings],
    walk: (target, action, before) => {
      if (isActiveRiftEncounter(before)) return encounterNavigation.plan(target, action, before);
      const planned = normalWalk(target, action, before);
      const exit = target.room.exits.find(exit => exit.toRoomId === target.targetId);
      if (planned.status !== 'ready' || !exit || isFreeRoom(exit.toRoomId) || owned()) return planned;
      return { status: 'ready', commit: () => { beginVisit(exit.toRoomId as RoomId); return { status: 'handled' }; } };
    },
    sceneObjects: createSceneObjectProjection({ registry, navigation, resolveDuringEncounter: encounterNavigation.resolve }), panels: (panel, action, before) => panel === 'party' ? party.panels(panel, action, before) : panel === 'compendium'
      ? compendium.panels(panel, action, before) : notebook.panels(panel, action, before) });
  const mediaHost = host.ownerDocument.createElement('div');
  const menuHost = host.ownerDocument.createElement('div'), saveHost = host.ownerDocument.createElement('div'), settingsHost = host.ownerDocument.createElement('div'), adventureHost = host.ownerDocument.createElement('div'); host.replaceChildren(menuHost, mediaHost, saveHost, settingsHost, adventureHost);
  adventureHost.className = 'nq-adventure-host';
  adventureHost.append(cityHost);
  const frame = createAdventureFrame(host, { menu: menuHost, saves: saveHost, settings: settingsHost, sound: mediaHost, adventure: adventureHost });
  const stopArrivals = announceArrivals(host);
  const scenic = preview ? createScenicView(host, registry, world, publicPaths.gameBase, preview.edition, roomId => {
    if (!visit || !registry.has('room', roomId)) return;
    const from = registry.record(visit.roomId);
    if (from?.kind !== 'room' || !from.exits.some(exit => exit.toRoomId === roomId)) return;
    if (!resumeStory(roomId)) beginVisit(roomId);
    render();
  }) : null;
  const dismissedCompletions = new Set<string>();
  // Rebuilding presentation panels or restoring the same adventure in this tab
  // must not restart its greetings. No narration state belongs in the save.
  const greetedRooms = new Set<string>();
  let recovery: ReturnType<typeof createRecoveryController> | null = null;
  let narrativeProjection: EpilogueProjection<() => void> | null = null, narrativeState: ReducerState | null = null;
  const createPanels = (retainedEpilogue?: ReturnType<typeof createEpiloguePanel<() => void>>) => {
    const shell = createAppShell(adventureHost, bus);
    const pool = createResourcePool<GrayboxGeometry>({ maxEntries: 2, maxInFlight: 1, maxPrefetch: 0, maxLeases: 2, maxBytes: 32_768 });
    const layouts = { version: 1, rooms: [...introLayouts.rooms, ...routeLayouts.rooms] };
    const graybox = createIntroductionGraybox(shell.presentationHost, { data: layouts, roomIds: layouts.rooms.map(room => room.roomId) });
    const mediaPool = createResourcePool<RoomResource>({ maxEntries: 32, maxInFlight: 4, maxPrefetch: 0, maxLeases: 32, maxBytes: 244_000_000 });
    const finished = createThreeRoom(shell.presentationHost, media, publicPaths.gameBase);
    const radioDecoration = createRadioDecoration(() => state.runtime.game?.world.flags);
    const layered = createRegisteredLayeredRooms(shell.presentationHost, registry, publicPaths.gameBase, {
      'spec001:R02': createWorkshopDecoration, 'spec001:R07': radioDecoration, 'spec001:R08': radioDecoration,
      'spec001:R12': createThresholdMural(() => state.runtime.game, () => !!episodeDoor && !!opening),
    });
    type SpriteRenderer = RoomRenderer<RoomResource> & Pick<typeof finished, 'react' | 'dispose'>;
    let sprite: SpriteRenderer | undefined;
    const spriteRenderer: RoomRenderer<RoomResource> = { reuseView: true, async prepare(request) {
      const { createSpriteRoom } = await import('../presentation/sprite-room');
      if (request.signal.aborted) throw new Error('Room was left during sprite loading');
      sprite ??= createSpriteRoom(shell.presentationHost, registry, publicPaths.gameBase);
      return sprite.prepare(request);
    } };
    const sound = createRoomAudioPanel(mediaHost, media, publicPaths.gameBase, presentation, registry, cityHost, greetedRooms);
    let mode: RoomSettings['mode'] = 'three', detail: RoomSettings['detail'] = 'default';
    const motionPreference = host.ownerDocument.defaultView!.matchMedia('(prefers-reduced-motion: reduce)');
    const reducedMotion = () => {
      const preference = presentation.reducedMotion;
      return preference === 'on' || (preference === 'system' && motionPreference.matches);
    };
    let roomId: string | null = null, thresholdView: IntroductionGrayboxView | null = null;
    let pendingReturn: ((ready: boolean) => void) | null = null;
    function finishReturn(ready: boolean) {
      pendingReturn?.(ready); pendingReturn = null;
    }
    const onView = (view: Parameters<typeof shell.render>[0] | null, originalCapture?: Parameters<typeof shell.render>[1]) => {
      if (view && pendingReturn) {
        const { kind } = activeAdapter().status();
        if (kind !== 'loading') finishReturn(kind === 'ready' || kind === 'text');
      }
      if (view && !city) {
        shell.render(view, originalCapture);
        // A synchronous loading view may precede the room heading in this render.
        frame.sync(state.runtime.game?.world.roomId ?? null, null, focusRoom);
      }
    };
    const grayAdapter = createRoomAdapter({ pool, dispatcher: bus, renderers: { three: graybox }, onView });
    const threeRenderer: RoomRenderer<RoomResource> = { reuseView: true,
      prepare: request => request.view.roomId === q<'room'>('R01') ? finished.prepare(request) : layered.prepare(request),
    };
    const finishedAdapter = createRoomAdapter({ pool: mediaPool, dispatcher: bus, renderers: { three: threeRenderer, layered, sprite: spriteRenderer }, onView });
    const visualMode = (): Exclude<RoomSettings['mode'], 'text'> => {
      const room = roomId && registry.record(roomId);
      if (room && room.kind === 'room' && room.presentationMode === 'hybrid' && layered.supports(room.id)) return 'layered';
      if (room && room.kind === 'room' && room.presentationMode === 'rendered-room' && room.mediaBindings?.some(b => b.use === 'sprite-animation')) return 'sprite';
      return 'three';
    };
    const activeAdapter = () => roomId === 'spec001:R01' || (roomId && layered.supports(roomId)) || visualMode() === 'sprite' ? finishedAdapter : grayAdapter;
    const selectedMode = () => mode === 'text' ? 'text' : visualMode();
    const visualControls = host.ownerDocument.createElement('div'); visualControls.className = 'nq-graybox-controls';
    visualControls.setAttribute('role', 'group'); visualControls.setAttribute('aria-label', 'Scene presentation');
    const events = new AbortController();
    for (const [label, nextMode, nextDetail] of [['Retry visual scene', 'three', 'default'], ['Text scene', 'text', 'default'], ['Low detail scene', 'three', 'low']] as const) {
      const button = host.ownerDocument.createElement('button'); button.type = 'button'; button.textContent = label;
      button.addEventListener('click', () => { mode = nextMode; detail = nextDetail; activeAdapter().setMode(selectedMode(), detail); }, { signal: events.signal }); visualControls.append(button);
    }
    frame.attach(shell, visualControls);
    const diagnosticButton = host.ownerDocument.createElement('button'), repairButton = host.ownerDocument.createElement('button');
    diagnosticButton.type = repairButton.type = 'button'; diagnosticButton.textContent = 'Diagnostics';
    const repairLabel = host.ownerDocument.createTextNode('Repair plan');
    repairButton.append(repairLabel);
    commandEmblem(diagnosticButton, 'diagnostics');
    commandEmblem(repairButton, 'repair');
    diagnosticButton.hidden = repairButton.hidden = true;
    const contextControls = shell.element.querySelector('.nq-frame-tools')!;
    const retryOpening = host.ownerDocument.createElement('button');
    retryOpening.type = 'button'; retryOpening.textContent = 'Retry loading Threshold Customs';
    retryOpening.addEventListener('click', () => { loadOpening(); render(); }, { signal: events.signal });
    contextControls.append(retryOpening);
    const optionalOpeners = host.ownerDocument.createElement('span'); optionalOpeners.className = 'nq-optional-openers';
    let optionalOpenerEvents = new AbortController();
    contextControls.append(diagnosticButton, repairButton, optionalOpeners);
    diagnosticButton.addEventListener('click', () => { activityPanel = 'diagnostics'; render(); }, { signal: events.signal });
    repairButton.addEventListener('click', () => { activityPanel = 'repair'; render(); }, { signal: events.signal });
    const closeActivity = () => { activityPanel = null; render(); };
    const dismissProgress = host.ownerDocument.createElement('button'); dismissProgress.type = 'button'; dismissProgress.textContent = 'Dismiss investigation progress'; dismissProgress.hidden = true;
    shell.element.querySelector('.nq-shell-captions')!.append(dismissProgress);
    let progressGame = state.runtime.game;
    dismissProgress.addEventListener('click', () => {
      if (!progressGame || state.runtime.game !== progressGame) return;
      progressGame.world.completedObjectiveIds.forEach(id => dismissedCompletions.add(id));
      autosave?.objectiveFeedbackDismissed(); render();
    }, { signal: events.signal });
    motionPreference.addEventListener('change', () => { if (presentation.reducedMotion === 'system' && state.runtime.game) render(); }, { signal: events.signal });
    const syncScenePause = () => {
      const paused = host.ownerDocument.hidden || !!frame.element.hidden;
      grayAdapter.setPaused(paused); finishedAdapter.setPaused(paused);
    };
    observeVisibility(host.ownerDocument, events.signal, syncScenePause);
    // First visible gameplay dialog owns the frame. A recovery confirmation
    // therefore precedes the epilogue that opened it, while both keep their own
    // captured commands and local presentation state.
    const recoveryPanel = createRecoveryPanel(shell.panelHost, {
      confirm: confirmation => { const result = recovery?.confirm(confirmation); if (result?.ok && result.action === 'rollback') panels.shell.announce(result.message); },
      cancel: confirmation => { recovery?.cancel(confirmation); },
      isCurrent: confirmation => recovery?.project() === confirmation,
    });
    const epilogue = retainedEpilogue ?? createEpiloguePanel<() => void>(shell.panelHost, {
      dispatch: command => command(), isCurrent: projection => projection === narrativeProjection && state === narrativeState,
    });
    if (retainedEpilogue) epilogue.mount(shell.panelHost);
    return { shell, sound, syncScenePause,
      visitorSettings: () => ({ detail, reducedMotion: reducedMotion(), textOnly: mode === 'text' }),
      playResidentAbility: (assetId: string) => { if (roomId && layered.supports(roomId)) layered.playAbility(assetId); }, react(kind: 'walk' | 'reaction', target?: string) {
      if (roomId === 'spec001:R01') finished.react(kind, target);
      else if (roomId && layered.supports(roomId)) layered.react(kind, target);
      else if (visualMode() === 'sprite') sprite?.react(kind, target);
    }, show: (view: IntroductionGrayboxView) => {
      thresholdView = view.roomId === q('R12') ? view : null;
      if (roomId !== view.roomId) { activeAdapter().hide(); roomId = view.roomId; }
      // A city Continue needs the balcony's return view. Keep its text while
      // loading Customs and fetch the models only on a real walk back.
      const resumingCity = thresholdView && state.runtime.activity?.kind === 'city-exploration'
        && state.runtime.cityCampaign;
      activeAdapter().show(view, { mode: resumingCity ? 'text' : selectedMode(), detail, reducedMotion: reducedMotion() });
    },
      // Prepare the suspended balcony behind Customs. The normal renderer's
      // deadline, asset failure and text-mode result all settle the same walk.
      get thresholdView() { return thresholdView; },
      prepareThresholdReturn(view: IntroductionGrayboxView, textOnly: boolean) {
        finishReturn(false);
        activeAdapter().hide();
        roomId = view.roomId;
        if (textOnly) mode = 'text';
        return new Promise<boolean>(resolve => {
          pendingReturn = resolve;
          try { activeAdapter().show(view, { mode: selectedMode(), detail, reducedMotion: reducedMotion() }); }
          catch { finishReturn(false); }
        });
      },
      leaveRoom: () => { finishReturn(false); activeAdapter().hide(); roomId = null; },
      progress: (visible: boolean) => { progressGame = state.runtime.game; dismissProgress.hidden = !visible; },
      contextual: (currentRoom: string | undefined) => {
        retryOpening.hidden = !openingFailed || (currentRoom !== door?.roomId && !visitingFieldStation(currentRoom));
        retryOpening.textContent = visitingFieldStation(currentRoom) ? 'Retry loading field meter' : 'Retry loading Threshold Customs';
        diagnosticButton.hidden = !routeObjective(currentRoom);
        repairButton.hidden = currentRoom !== q('R11') && currentRoom !== q('R12');
        repairLabel.data = currentRoom === q('R12') ? 'Validate repair' : 'Repair plan';
        const projected = optional.project();
        optionalOpenerEvents.abort(); optionalOpenerEvents = new AbortController();
        const buttons = projected.entries.map(entry => {
          const button = [...optionalOpeners.querySelectorAll('button')].find(node => node.dataset['activity'] === entry.activityId)
            ?? host.ownerDocument.createElement('button');
          button.dataset['activity'] = entry.activityId; button.type = 'button'; button.textContent = optionalNames[entry.activityId] ?? world.optionalActivities.find(activity => activity.id === entry.activityId)?.name ?? entry.label;
          button.disabled = !entry.available;
          if (entry.unavailableReason) {
            if (entry.activityId === q('MG03')) button.textContent = 'Channel Scout · complete radio verification first';
            if (entry.activityId === q('MG02')) button.textContent = 'Prism Bench · complete fiber verification first';
            button.removeAttribute('aria-label');
            button.title = entry.unavailableReason;
          } else {
            button.removeAttribute('title');
            button.setAttribute('aria-label', `Open ${button.textContent}`);
          }
          button.addEventListener('click', () => {
            if (!button.disabled && entry.available && button.isConnected && optionalOpeners.contains(button) && !button.closest('[hidden], [inert]'))
              bus.dispatch(projected.capture({ kind: 'start-optional', activityId: entry.activityId, hotspotId: entry.hotspotId }));
          }, { signal: optionalOpenerEvents.signal }); return button;
        });
        const issued = state.runtime.game?.ironCity?.activeRun;
        const meter = currentRoom && issued && opening?.fieldMeter(issued,currentRoom);
        if (meter && issued) {
          const button = optionalOpeners.querySelector<HTMLButtonElement>('[data-field-meter]') ?? host.ownerDocument.createElement('button');
          button.dataset['fieldMeter'] = '';
          button.type = 'button';
          button.textContent = meter.label;
          button.disabled = !playable(state);
          button.addEventListener('click', () => {
            if (!playable(state) || state.runtime.game?.ironCity?.activeRun !== issued || !optionalOpeners.contains(button)) return;
            let expected = issued;
            meter.open(button,shell.element,selectedMode() === 'text',records => {
              const { game, persistence } = state.runtime;
              if (disposed || city || accountSettings?.busy || !playable(state) || !game?.ironCity
                || game.ironCity.activeRun !== expected || game.world.roomId !== currentRoom) return false;
              const dirtyGeneration = advanceDirtyGeneration(persistence.dirtyGeneration);
              if (dirtyGeneration === null) return false;
              expected = { ...issued, journal:{ ...issued.journal, evidence:[...issued.journal.evidence,...records] } };
              state = { ...state, runtime:{ ...state.runtime,
                game:{ ...game, ironCity:{ ...game.ironCity, activeRun:expected } },
                persistence:{ ...persistence, dirtyGeneration, status:persistence.status === 'saved' ? 'unsaved' : persistence.status } } };
              render();
              return true;
            });
          }, { signal:optionalOpenerEvents.signal });
          buttons.unshift(button);
        }
        if (buttons.length !== optionalOpeners.children.length || buttons.some((button, index) => optionalOpeners.children[index] !== button)) optionalOpeners.replaceChildren(...buttons);
      },
      disposeScene: () => { finishReturn(false); events.abort(); optionalOpenerEvents.abort(); grayAdapter.dispose(); finishedAdapter.dispose(); graybox.dispose(); finished.dispose(); layered.dispose(); sprite?.dispose(); pool.dispose(); mediaPool.dispose(); sound.dispose(); visualControls.remove(); },
      epilogue, recovery: recoveryPanel,
      notebook: createNotebookPanel(shell.panelHost, bus), compendium: createCompendiumPanel(shell.panelHost, bus), party: createPartyPanel(shell.panelHost, bus), dialogue: createDialoguePanel(shell.panelHost, bus), inventory: createInventoryPanel(shell.panelHost, bus),
      optional: createOptionalActivityPanel(shell.panelHost, bus),
      diagnostics: createDiagnosticsPanel(shell.panelHost, bus, closeActivity), repair: createRepairPlanPanel(shell.panelHost, bus, closeActivity),
      packet: createPacketJourneyPanel(shell.panelHost, bus, { reducedMotion }) };
  };
  const disposePanels = (retainEpilogue = false) => { panels.disposeScene(); panels.optional.dispose(); panels.packet.dispose(); panels.inventory.dispose(); panels.dialogue.dispose(); panels.notebook.dispose(); panels.compendium.dispose(); panels.party.dispose(); panels.diagnostics.dispose(); panels.repair.dispose(); panels.recovery.dispose(); if (!retainEpilogue) panels.epilogue.dispose(); panels.shell.dispose(); };
  let panels = createPanels();
  let projectedGame = state.runtime.game, capture = bus.captureScope(contextFromRuntime(state.runtime)), disposed = false, focusRoom = false, installing = false;
  const window = host.ownerDocument.defaultView!;
  // Static HTTP remains playable. The API itself refuses non-HTTPS origins.
  const api = preview?.edition !== 'steam' && window.location.protocol === 'https:' ? new GameApi({ origin: window.location.origin, apiBase: publicPaths.apiBase, commercialLaunch: webPreview?.commercialLaunch === true }) : null;
  const policy = introductionSavePolicy(registry, world), validator = new SaveValidator([policy]);
  const reader = createCampaignSaveReader();
  const account = api ? new AccountService(api, browserAccountWindowPort(window)) : null;
  const coordinator = api ? new SaveCoordinator({ api, store, validator, reader }) : null;
  const autosave = api && coordinator ? new AutosaveController({ api, coordinator, store }) : null;
  let accountScope: object = {}, settingsInstallation = false;
  let accountSettings: ReturnType<typeof createAccountSettingsController> | null = null;
  const retirePreferenceOperation = () => {
    if (preferenceOperation) {
      preferenceOperation = null; preferenceReviewRequired = true;
      preferenceMessage = 'Preferences apply in this tab. Account confirmation was interrupted. Reload to check the account setting.';
    }
    accountScope = {};
  };
  const invalidateGameplay = () => {
    frame.showCover(false);
    retirePreferenceOperation();
    if (!settingsInstallation) accountSettings?.invalidateView();
    autosave?.invalidateView(); dismissedCompletions.clear();
    activityPanel = null; activityRoom = null; diagnostics.invalidate(); repair.invalidate(); packet.invalidate(); dialogue.invalidate(); notebook.invalidate(); compendium.invalidate(); party.invalidate(); optional.invalidate(); bus.invalidate();
    recovery?.invalidate(); narrativeProjection = null; narrativeState = null;
    const retainedEpilogue = panels.epilogue;
    // Capture presentation before removing the old shell; moving a focused DOM
    // node can otherwise send focus to body even when its story is unchanged.
    retainedEpilogue.mount(adventureHost);
    disposePanels(true); panels = createPanels(retainedEpilogue); projectedGame = null; capture = bus.captureScope(contextFromRuntime(state.runtime));
  };
  const saves = createSaveDialogsController({ api, account, coordinator, store,
    // Only a Level 3 visit sets runtime.wilderness. These two hooks are read nowhere else.
    expedition: { status: () => wildernessAccount?.status().short ?? 'Unsaved changes', review: () => openExpeditionRegister() },
    currentCity: () => state.runtime.cityArrivalPending ? state.runtime.cityCampaign?.episodes.spec002 : city?.ledger ?? state.runtime.game?.ironCity,
    changed: () => render(), invalidateGameplay,
    restore: (review, view) => {
      if (!coordinator?.isCurrentView(view) || !coordinator.isCurrentReview(review) || review.read?.status !== 'ready' || !review.summary) return false;
      const restored = restoreIntroduction(state.runtime, review.read);
      const next = createReducerState({ ...restored, cityArrivalPending: !!restored.cityCampaign });
      installing = true;
      leaveCity();
      saves.invalidateView(); invalidateGameplay(); state = next; installPresentation(presentation); title.invalidate(); focusRoom = true;
      saves.bindCurrentSession({ knownSlot: review.summary });
      installing = false; return true;
    },
  });
  const steam = preview?.edition === 'steam' ? preview.steam : undefined;
  const steamSaves = steam ? createSteamSaves(saveHost, steam, store.getState, validator, createSpec001SaveReader(), reader, read => {
    // A schema-1 slot restores as before. A schema-2 slot restores a direct Level 2 start or a city run.
    const restored = restoreIntroduction(state.runtime, 'underworld' in read ? read : read.snapshot);
    installing = true; leaveCity(); invalidateGameplay();
    state = createReducerState({ ...restored, cityArrivalPending: !!restored.cityCampaign });
    installPresentation(presentation); title.invalidate(); visit = null; focusRoom = true; installing = false;
  }, () => render()) : null;
  // Level 3 saving. Every piece below loads on first use and is reached only from a Level 3 action, the title's
  // Save or Restore Save with a three-realm slot, or a Save after a Level 3 visit. Levels 1 and 2 never touch it.
  let wildernessAccount: WildernessAccountHost | null = null;
  const accountHost = api ? async () => {
    if (wildernessAccount) return wildernessAccount;
    const [{ createWildernessAccountHost }, { earlierRuntime }] = await Promise.all([import('./wilderness/account'), import('./wilderness/bridge')]);
    return wildernessAccount ??= createWildernessAccountHost({ api, runtime: () => state.runtime, city: () => city?.capture(),
      rights: expeditionRights,
      signIn: provider => { void saves.signIn(provider); }, cancelSignIn: () => saves.cancel(),
      changed: () => render(),
      mirror(summary: SaveSummary) {
        const before = state;
        state = { ...before, runtime: { ...before.runtime, persistence: { ...before.runtime.persistence, knownSlot: summary,
          accountBacked: true, status: 'saved', pendingRequest: null } } };
        render();
      },
      install(image: WildernessSnapshot, summary: SaveSummary) {
        if (disposed || installing) return false;
        const { auth, persistence } = state.runtime;
        let runtime: RuntimeState | null;
        if (image.episodeId === 'spec007') {
          const base = createIntroductionRuntime();
          runtime = { ...base, auth, wilderness: image, persistence: { ...base.persistence, knownSlot: summary, accountBacked: true } };
        } else {
          runtime = earlierRuntime({ ...state.runtime, persistence: { ...persistence, knownSlot: summary, accountBacked: true } }, image);
        }
        if (!runtime) return false;
        if (expedition.active) expedition.stop();
        if (!frame.element.isConnected) host.prepend(frame.element);
        frame.element.hidden = false;
        changeRealm(runtime);
        render();
        if (image.episodeId === 'spec007') {
          const opener = menuHost.querySelector<HTMLElement>('button');
          if (opener) expedition.open(opener, { resume: true });
        }
        return true;
      } });
  } : undefined;
  // The isolated review host supplies its own rights. A web game always uses
  // the same verified account for all three levels, even after a world switch.
  const expeditionRights = () => ({ episode1: owned(), episode2: ownsLevelTwo(),
    episode3: preview ? webPreview?.ownsLevelThree?.() === true : wilderness?.ownsLevelThree?.() === true });
  // The register for a parked expedition: from the earlier levels, with the expedition kept beside them.
  const openExpeditionRegister = () => {
    const opener = menuHost.querySelector<HTMLElement>('button') ?? menuHost;
    void accountHost?.().then(async account => {
      const { openAccountRegister } = await import('./wilderness/account');
      openAccountRegister(host.ownerDocument, host, opener, presentation.textScale, account, { rights: expeditionRights,
        current: () => account.currentImage() ?? { snapshot: null, activity: null, runtime: state.runtime } });
    });
  };
  const restoreSlot = (): Promise<void> | void => {
    if (steamSaves) return steamSaves.review('restore');
    // The session already names the slot's version. Only a three-realm slot leaves the ordinary Level 1 and 2 path.
    const summary = api?.session?.state === 'authenticated' ? api.session.saveSummary : null;
    if (accountHost && summary?.saveSchemaVersion === 3) {
      const opener = menuHost.querySelector<HTMLElement>('button') ?? menuHost;
      return accountHost().then(async account => {
        const { openAccountRestore } = await import('./wilderness/account');
        openAccountRestore(host.ownerDocument, host, opener, presentation.textScale, account, !!state.runtime.game || !!state.runtime.wilderness);
      });
    }
    return saves.continue();
  };
  // Direct start at Threshold Customs (spec 005 T513): a real, saveable campaign with an untouched Level 1 half and entry 'direct'.
  const startLevelTwo = (before: ReducerState) => {
    if (disposed || !opening || state !== before || accountSettings?.busy) return false;
    const fresh = startIntroduction(before.runtime, registry);
    const direct = directJumpCampaign(fresh.game!);
    const next = createReducerState({ ...fresh, cityCampaign: direct, cityArrivalPending: true, activity: { kind: 'city-exploration' } });
    installing = true; steamSaves?.invalidate(); saves.invalidateView(); leaveCity(); invalidateGameplay(); state = next; installPresentation(presentation); focusRoom = true;
    saves.bindCurrentSession({ knownSlot: before.runtime.persistence.knownSlot, autosaveOff: true });
    installing = false;
    return true;
  };
  // Direct start -> Level 1. Level 1 begins fresh, the city run is carried over untouched, nothing is lost.
  const playLevelOne = (before: ReducerState) => {
    const live = before.runtime.activity?.kind === 'city-exploration' ? (city ? city.capture() : before.runtime.cityCampaign) : undefined;
    const room = registry.record(q('R01'));
    if (state !== before || accountSettings?.busy || !live || room?.kind !== 'room' || before.runtime.cityArrivalPending || before.runtime.cityDecisionPending) return false;
    const next = playLevelOneFromDirect(live, apprenticeDiscovery(registry, room));
    if (!next) return false;
    const source = { status: 'ready', snapshot: next, underworld: physicalProjection(next), originalBytes: Object.freeze([]), migrated: false,
      explanations: Object.freeze([]) } as unknown as Parameters<typeof restoreIntroduction>[1];
    const restored = restoreIntroduction(before.runtime, source);
    const runtime = before.runtime.wilderness ? { ...restored, wilderness: before.runtime.wilderness,
      persistence: { ...restored.persistence, accountBacked: before.runtime.persistence.accountBacked === true } } : restored;
    installing = true; steamSaves?.invalidate(); saves.invalidateView(); invalidateGameplay(); state = createReducerState(runtime); installPresentation(presentation); focusRoom = true;
    saves.bindCurrentSession({ knownSlot: before.runtime.persistence.knownSlot, autosaveOff: true });
    installing = false;
    return true;
  };
  const title = createTitleController({ getState: store.getState, changed: () => render(), startLevelTwo, playLevelOne,
    prepareLevelTwo: () => opening ? undefined : prepareCity(), start: before => {
    if (state !== before || accountSettings?.busy) return false;
    const next = createReducerState(startIntroduction(before.runtime, registry));
    installing = true; steamSaves?.invalidate(); saves.invalidateView(); invalidateGameplay(); state = next; installPresentation(presentation); focusRoom = true;
    saves.bindCurrentSession({ knownSlot: before.runtime.persistence.knownSlot, autosaveOff: true });
    installing = false;
    return true;
  }, steamConnected: () => !!steam?.status().scope, services: { available: !!api || !!steam, save: () => { if (steamSaves) void steamSaves.review('save'); else void saves.save(); }, review: () => { void saves.act('review'); }, continue: () => { void restoreSlot(); }, signIn: provider => { void saves.signIn(provider); },
    ...(accountHost && { expedition: () => openExpeditionRegister() }) } });
  recovery = createRecoveryController({ registry, store, outcomes, hazards,
    restore: { authenticated: () => !!steam?.status().scope || state.runtime.auth.status === 'authenticated', available: () => !!steam?.status().scope || (!!api && !!coordinator && !accountSettings?.busy),
      continue: restoreSlot, signIn: () => { void restoreSlot(); } },
    changed: () => render(), afterRollback: () => {
      // Keep the ordinary save coordinator and any prior pending write intact.
      // Recovery installed its complete new attempt before this callback.
      // These controllers notify synchronously. Reconcile the complete UI once
      // through recovery.changed, after all old scopes have been retired; three
      // intermediate renders would exhaust the bounded room preparation pool.
      installing = true;
      try {
        activityPanel = null; activityRoom = null; diagnostics.invalidate(); repair.invalidate(); packet.invalidate(); dialogue.invalidate(); notebook.invalidate(); compendium.invalidate(); party.invalidate(); optional.invalidate(); bus.invalidate();
        saves.retireAdventureReview();
        narrativeProjection = null; narrativeState = null; projectedGame = null;
        // Preserve this adventure's already-declined guest sign-in invitation.
        title.act('cancel');
      } finally { installing = false; }
    },
  });
  const deletionAccount = api ? new AccountService(api, browserAccountWindowPort(window)) : null;
  accountSettings = api && deletionAccount ? createAccountSettingsController({ api, account: deletionAccount, getState: store.getState, changed: () => render(),
    backupPolicy: accountBackupPolicy,
    lifecycle: {
      capture: () => accountScope, isCurrent: view => !disposed && accountScope === view,
      stopCompetingWork: view => {
        if (disposed || accountScope !== view) return null;
        installing = true; settingsInstallation = true;
        try { retirePreferenceOperation(); saves.invalidateView(); autosave?.invalidateView(); return accountScope; }
        finally { settingsInstallation = false; installing = false; }
      },
      adoptDeletionSession: (view, session, generation) => {
        if (disposed || accountScope !== view || !api.isCurrent(generation) || api.session !== session) return null;
        installing = true; settingsInstallation = true;
        try { return saves.adoptVerifiedSession(session, generation) ? { runtime: accountScope, generation: api.capture() } : null; }
        finally { settingsInstallation = false; installing = false; }
      },
      clearToTitle: (view, generation) => {
        if (disposed || accountScope !== view || !api.isCurrent(generation)) return false;
        installing = true; settingsInstallation = true;
        try {
          if (api.forgetSession(generation) === null) return false;
          saves.invalidateView(); deletionAccount?.invalidateView(); autosave?.invalidateView(); state = createReducerState(createIntroductionRuntime()); presentation = defaultPresentation; preferenceRevision = ''; loadedAuthGeneration = null; preferenceReviewRequired = false; preferenceMessage = 'Guest preferences last for this tab.';
          invalidateGameplay(); title.invalidate(); focusRoom = false; return true;
        } finally { settingsInstallation = false; installing = false; }
      },
    },
  }) : null;
  const settingsPanel = accountSettings ? createAccountSettingsPanel(settingsHost, action => { void accountSettings?.act(action); }) : null;
  const autosavePanel = settingsPanel && autosave ? createAutosaveSettingsPanel(settingsPanel.element, autosave) : null;
  function changeRealm(runtime: RuntimeState) {
    installing = true;
    frame.element.querySelector<HTMLButtonElement>('.nq-frame-window.nq-window-active:not(.nq-title-window) .nq-window-close')?.click();
    steamSaves?.invalidate(); saves.invalidateView();
    leaveCity();
    invalidateGameplay(); state = createReducerState(runtime);
    installPresentation(presentation); title.invalidate(); visit = null; focusRoom = !!runtime.game;
    saves.bindCurrentSession({ knownSlot: runtime.persistence.knownSlot, autosaveOff: true });
    installing = false;
  }
  const accessAllowed = (background: boolean) => !accountSettings?.busy && !(background && !!accountSettings?.unresolvedDeletionForCurrentSession);
  const prices = webPreview?.mountOffer && createLevelAccess(host, webPreview.mountOffer, api, saves, accessAllowed, () => presentation.textScale);
  const expedition = createExpeditionLauncher({
    host, registry, render,
    ...(prices && { openPrices: prices.open }),
    runtime: () => state.runtime,
    scale: () => presentation.textScale,
    rights: expeditionRights,
    city: () => city?.capture(),
    ...(accountHost && { accountHost }),
    busy() {
      const { auth, persistence, cityArrivalPending, cityDecisionPending } = state.runtime;
      return disposed || installing || !!state.control.pending || !!visit || !!cityArrivalPending || !!cityDecisionPending
        || !!accountSettings?.busy || !!preferenceOperation || autosave?.state.kind === 'updating' || saves.project().busy
        || !!persistence.pendingRequest || persistence.status === 'saving' || !['guest', 'authenticated'].includes(auth.status);
    },
    prepareCity,
    enter(image, fresh) {
      const base = createIntroductionRuntime();
      const { auth, persistence } = state.runtime;
      changeRealm({ ...base, auth, wilderness: image, persistence: { ...base.persistence,
        knownSlot: persistence.knownSlot, accountBacked: !fresh && persistence.accountBacked === true } });
      frame.element.hidden = true;
      frame.element.remove();
    },
    update(image) {
      state = { ...state, runtime: { ...state.runtime, wilderness: image } };
      // A recorded decision may refresh the register without writing the slot.
      wildernessAccount?.imageChanged();
    },
    leave(earlier) {
      if (!frame.element.isConnected) host.prepend(frame.element);
      frame.element.hidden = false;
      changeRealm(earlier ?? state.runtime);
      render();
      if (!earlier) menu.levelThree.focus();
    },
  });
  const menu = createTitlePanel(menuHost, action => {
    if (action === 'settings' && accountSettings) { title.act('cancel'); void accountSettings.act('open'); return; }
    if (accountSettings?.busy) return;
    if (accountSettings?.project().open) void accountSettings.act('close');
    title.act(action);
  }, steam ? 'The first three areas are fully playable. Walk through the other nine to see the characters and puzzle equipment.'
    : webPreview?.commercialLaunch ? {
      offer: 'Play the first three rooms of each level free. Start at any level.',
      reset: 'One account save holds your progress. Sign in with the same account to continue. For Level 3, use the Expedition register where available. Guest progress stays in this tab.',
    }
    : webPreview ? 'The first three areas are fully playable. Walk through all twelve areas of the Underworld. Episode 1 unlocks the remaining investigations.' : 'New Adventure starts in the Underworld. Carry one letter from the Arrival Lift through Iron City and into the Wilderness.', !!steam, expedition, frame.controlsButton, show => {
      if (disposed || installing || !state.runtime.game || accountSettings?.busy) return;
      frame.showCover(show);
      render();
      if (show) menu.resume.focus();
      else frame.focusMenuButton();
    }, prices?.open);
  const saveDialogs = steam ? null : createSaveDialogsPanel(saveHost, action => { if (!accountSettings?.busy) void saves.act(action); });
  const matchingPreferenceSession = () => {
    const session = api?.session, auth = state.runtime.auth;
    return !!api && session?.state === 'authenticated' && auth.status === 'authenticated' && session.csrfToken === auth.csrfToken
      && session.provider === auth.provider && session.displayName === auth.displayName;
  };
  const installPresentation = (next: PresentationSettings) => {
    presentation = Object.freeze({ ...next });
    if (state.runtime.ui) state = { ...state, runtime: { ...state.runtime, ui: { ...state.runtime.ui, presentation } } };
  };
  async function refreshPresentation() {
    if (disposed || !api || !matchingPreferenceSession() || accountSettings?.busy || preferenceOperation) return;
    const operation = {}, scope = accountScope, generation = api.capture(), authGeneration = state.runtime.auth.clientGeneration;
    preferenceOperation = operation; preferenceMessage = 'Reading account presentation preferences…'; render();
    const result = await api.getSession();
    if (disposed || preferenceOperation !== operation || accountScope !== scope || state.runtime.auth.clientGeneration !== authGeneration) return;
    preferenceOperation = null;
    if (!api.isCurrent(generation) || !matchingPreferenceSession()) {
      preferenceReviewRequired = true; preferenceMessage = 'The account session changed. Sign in again before updating account preferences.'; render(); return;
    }
    if (!result.ok || result.data.state !== 'authenticated') {
      preferenceReviewRequired = true; preferenceMessage = 'Account preferences could not be read. Your current tab settings remain; use Reload to try again.'; render(); return;
    }
    const { autosaveEnabled: _autosave, ...values } = result.data.preferences.values;
    installPresentation(values); preferenceRevision = result.data.preferences.etag; loadedAuthGeneration = authGeneration;
    preferenceReviewRequired = false; preferenceMessage = 'Current account preferences loaded for review. Choose a setting to change it.'; render();
  }
  // The first HTTPS response can still replace the tab defaults. Don't accept
  // a change for an unknown owner, or discard it when their settings arrive.
  const checkingPreferences = () => !!api && !api.session && saves.project().busy;
  const controls = createPresentationControls(host.ownerDocument, {
    preview(patch) {
      if (disposed || checkingPreferences() || accountSettings?.busy || preferenceOperation || preferenceReviewRequired) return;
      presentation = { ...presentation, ...patch };
      panels.sound.applySettings(presentation);
      expedition.applySettings(presentation);
      frame.element.style.fontSize = `${presentation.textScale}rem`;
      const field = expedition.root.querySelector<HTMLElement>('.nq-game');
      if (field) field.style.fontSize = frame.element.style.fontSize;
    },
    change: patch => { void changePresentation(patch); },
    reload: () => { void refreshPresentation(); },
  });
  async function changePresentation(patch: Partial<PresentationSettings>) {
    if (disposed || checkingPreferences() || accountSettings?.busy || preferenceOperation || preferenceReviewRequired) return;
    const session = api?.session;
    if ((session?.state === 'authenticated' || state.runtime.auth.status === 'authenticated') && !matchingPreferenceSession()) { preferenceReviewRequired = true; preferenceMessage = 'Sign in again before updating account preferences.'; render(); return; }
    installPresentation({ ...presentation, ...patch });
    const operation = {}, scope = accountScope, generation = api?.capture(), authGeneration = state.runtime.auth.clientGeneration;
    preferenceOperation = operation;
    if (!api || session?.state !== 'authenticated' || generation === undefined) {
      preferenceOperation = null; preferenceMessage = 'Guest preferences last for this tab.'; render(); return;
    }
    preferenceMessage = 'Saving account presentation preferences…'; render();
    const ownsScope = () => !disposed && preferenceOperation === operation && accountScope === scope && state.runtime.auth.clientGeneration === authGeneration;
    const result = await api.patchPreferences(patch, preferenceRevision);
    if (!ownsScope()) return;
    if (!api.isCurrent(generation) || !matchingPreferenceSession()) {
      preferenceOperation = null; preferenceReviewRequired = true; preferenceMessage = 'The account session changed. Sign in again before updating account preferences.'; render(); return;
    }
    if (!result.ok) {
      preferenceOperation = null; preferenceReviewRequired = true;
      preferenceMessage = result.status === 412 ? 'Account preferences changed in another tab. Reload account presentation preferences to review them before changing a setting.'
        : 'Preferences apply in this tab. Account update was not confirmed; reload account presentation preferences before retrying.';
      render(); return;
    }
    const refreshed = await api.getSession();
    if (!ownsScope()) return;
    preferenceOperation = null;
    if (api.isCurrent(generation) && matchingPreferenceSession() && refreshed.ok && refreshed.data.state === 'authenticated'
      && refreshed.data.preferences.revision >= result.data.revision
      && Object.entries(patch).every(([key, value]) => refreshed.data.state === 'authenticated' && refreshed.data.preferences.values[key as keyof PresentationSettings] === value)) {
      const { autosaveEnabled: _autosave, ...values } = refreshed.data.preferences.values;
      installPresentation(values); preferenceRevision = refreshed.data.preferences.etag; loadedAuthGeneration = authGeneration;
      preferenceReviewRequired = false; preferenceMessage = 'Presentation preferences saved to your account.';
    } else { preferenceReviewRequired = true; preferenceMessage = 'Preferences apply in this tab. Reload account presentation preferences to confirm the account setting.'; }
    render();
  }
  let lastAccessGeneration: number | null | undefined, lastAccessSession: GameApi['session'] | null | undefined;
  offerArguments = [api, (provider: 'google' | 'github') => { void saves.signIn(provider); }, accessAllowed];
  webPreview?.mountOffer?.(scenic!.offerHost, ...offerArguments);
  let lastSteamScope: string | null = null, lastAccountSession: string | null = null;
  function render() {
    if (disposed || installing) return;
    const activeScope = steam?.status().scope;
    if (activeScope && lastSteamScope && activeScope !== lastSteamScope) {
      installing = true;
      expedition.resetMix();
      if (expedition.active) { expedition.stop(); host.prepend(frame.element); frame.element.hidden = false; }
      steamSaves?.invalidate(); invalidateGameplay(); state = createReducerState(createIntroductionRuntime());
      title.invalidate(); visit = null; focusRoom = false; installing = false;
    }
    if (activeScope) lastSteamScope = activeScope;
    if (webPreview && (lastAccessGeneration !== (api?.capture() ?? null) || lastAccessSession !== (api?.session ?? null))) {
      lastAccessGeneration = api?.capture() ?? null; lastAccessSession = api?.session ?? null;
      webPreview.sessionChanged?.(api);
    }
    prices?.update();
    const renderFocus = host.ownerDocument.activeElement;
    const session = api?.session;
    // A different account or a sign-out leaves nothing of the previous owner's Level 3 slot behind.
    const csrf = session?.state === 'authenticated' ? session.csrfToken : null;
    if (csrf !== lastAccountSession) {
      lastAccountSession = csrf;
      expedition.resetMix();
      wildernessAccount?.sessionChanged();
    }
    // New adventure/restore retires API callbacks without adopting a new account.
    // An interrupted write still needs a fresh read; a cached session cannot confirm it.
    const identityChanged = loadedAuthGeneration !== state.runtime.auth.clientGeneration;
    if (loadedAuthGeneration !== null && state.runtime.auth.status === 'guest' && session?.state === 'guest') {
      installPresentation(defaultPresentation); preferenceRevision = ''; loadedAuthGeneration = null;
      preferenceReviewRequired = false; preferenceMessage = 'Guest preferences last for this tab.';
    }
    if (!preferenceOperation && matchingPreferenceSession() && session?.state === 'authenticated'
      && (identityChanged || (!preferenceReviewRequired && session.preferences.etag !== preferenceRevision))) {
      const { autosaveEnabled: _autosave, ...values } = session.preferences.values;
      installPresentation(values); preferenceRevision = session.preferences.etag; loadedAuthGeneration = state.runtime.auth.clientGeneration;
      preferenceReviewRequired = false; preferenceMessage = 'Account presentation preferences loaded.';
    }
    const checking = checkingPreferences();
    const settingsMessage = checking ? 'Checking for saved sound and reading settings…' : preferenceMessage;
    const settingsState = {
      authenticated: matchingPreferenceSession(), reviewRequired: preferenceReviewRequired,
      busy: checking || !!preferenceOperation || accountSettings?.busy === true || autosave?.state.kind === 'updating',
    };
    if (expedition.active) {
      const field = expedition.root.querySelector<HTMLElement>('.nq-game');
      const settings = field?.querySelector<HTMLElement>('.nq-expedition-settings');
      if (field && settings) {
        expedition.applySettings(presentation);
        field.style.fontSize = `${presentation.textScale}rem`;
        field.dataset['motion'] = presentation.reducedMotion;
        controls.render(settings, presentation, settingsMessage, settingsState);
      }
      return;
    }
    const current = state.runtime.game;
    if (visit && (visit.adventureId !== current?.adventureId || visit.anchorRoomId !== current.world.roomId)) visit = null;
    // The city owns the view of a city-anchored save. Missing Level 1 ownership must never replace it with the Level 1 preview.
    if (preview && !visit && current && state.runtime.activity?.kind !== 'city-exploration' && !isFreeRoom(current.world.roomId) && !owned()) beginVisit(current.world.roomId);
    const saveView = saves.project();
    if (visit && owned() && saveView.panel === 'none') resumeStory(visit.roomId);
    const viewing = visit && saveView.panel === 'none' ? visit : null;
    if (frame.element.hidden !== !!viewing) {
      frame.element.hidden = !!viewing;
      panels.syncScenePause();
    }
    if (scenic && viewing) scenic.show(viewing.roomId, owned(), presentation.textScale, presentation.effectsVolume, panels.visitorSettings());
    else scenic?.hide();
    const game = state.runtime.game;
    const cityRun = state.runtime.activity?.kind === 'city-exploration' ? state.runtime.cityCampaign : undefined;
    if (!cityRun && !cityHost.hidden) leaveCity();
    const needsCity = (door && game?.world.roomId === door.roomId) || visitingFieldStation(game?.world.roomId) || cityRun;
    if (needsCity && !openingFailed) loadOpening();
    else if (!needsCity) openingFailed = false;
    panels.shell.element.hidden = !!cityRun;
    const narrative = projectAcceptedNarrative(endings, state, { outcomes, hazards });
    if (narrative) activityPanel = null;
    if ((game?.world.roomId ?? null) !== activityRoom) { activityRoom = game?.world.roomId ?? null; activityPanel = null; }
    panels.contextual(game?.world.roomId);
    frame.element.style.fontSize = `${presentation.textScale}rem`;
    frame.element.dataset['motion'] = presentation.reducedMotion;
    cityHost.dataset['motion'] = presentation.reducedMotion;
    adventureHost.hidden = game === null;
    if (game !== projectedGame) { projectedGame = game; capture = bus.captureScope(contextFromRuntime(state.runtime)); }
    const notebookView = notebook.project();
    if (game && !city && !isDirectStart(cityRun)) {
      const room = registry.record(game.world.roomId), name = world.rooms.find(room => room.id === game.world.roomId)?.name;
      if (room?.kind !== 'room' || !name) throw new Error('The current room is unavailable.');
      const completions = game.world.completedObjectiveIds.filter(id => !dismissedCompletions.has(id)).flatMap(id => { const objective = registry.record(id); return objective?.kind === 'objective'
        ? [{ id: `completion:${id}`, speaker: 'Investigation progress', text: objective.completionExplanation }] : []; });
      const symbolProfile = registry.record(q('PROFILE-SYMBOLS'));
      const samples = symbolProfile?.kind === 'profile' ? inspectClockworksSamples(game, { id: symbolProfile.id, parameters: symbolProfile.parameters } as ToySymbolProfile) : null;
      const trace = samples?.observations.find(observation => observation.kind === 'toy-trace');
      const sampling = trace?.kind === 'toy-trace' ? [{ id: 'clockworks-samples', speaker: 'Sampling gate',
        text: trace.samples.map((sample, index) => `Sample position ${sample.position}: ${sample.value} toy-level represents ${trace.pairs[index]}.`).join(' ') + ' This is the declared teaching map, not a complete PAM4 PHY.' }] : [];
      const decorations = optionalDefinitions.flatMap(definition => {
        const reward = definition.optionalActivity.reward;
        if (reward.kind !== 'workshop-decoration' || reward.roomId !== String(game.world.roomId)
          || !game.world.completedQuestIds.some(id => id === definition.id) || !game.notebook.factIds.some(id => String(id) === reward.factId)) return [];
        const source = definition.evidence.find(e => e.id === reward.factId);
        const bound = source && illustrationFor(registry, source.roomId, 'journal', reward.factId);
        const illustration = bound?.assetId === reward.assetId ? bound : undefined;
        return [{ id: `decoration:${definition.id}`, speaker: 'Workshop ledger decoration', illustration, unavailableText: reward.unavailableText,
          text: illustration ? reward.alternativeText : `${reward.alternativeText} ${reward.unavailableText}` }];
      });
      panels.progress(completions.length > 0);
      panels.show({ roomId: game.world.roomId, activeAllyIds: game.world.activeAllyIds, safePositionId: game.world.position.safePositionId,
        context: contextFromRuntime(state.runtime), title: name, description: room.description, controls: verbs.controls(), objects: verbs.objects(),
        evidence: notebookView.view.evidence.map(entry => ({ id: entry.id, label: entry.heading, text: entry.text, source: `${entry.sourceRoom} · ${entry.kind}`, freshness: entry.freshness })),
        captions: [{ id: `ambience:${room.id}`, text: room.ambience.text }, ...sampling, ...completions, ...decorations] });
    }
    if (!city && cityRun) {
      if (!opening || !enterCity(cityRun, state, true)) {
        if (!cityHost.contains(arrival)) cityHost.replaceChildren(arrival);
        cityHost.hidden = false;
        retryArrival.hidden = loadingOpening;
        const status = loadingOpening ? 'Opening your city room…' : 'Iron City could not open. Retry here or open Game to choose another adventure.';
        if (arrivalStatus.textContent !== status) arrivalStatus.textContent = status;
      }
    } else city?.refreshAccess();
    // While a restored city is loading, its Underworld room is dormant.
    // A null cityRoomId waits for the mounted room before starting audio.
    const soundRoom = state.runtime.activity?.kind === 'city-exploration' ? cityRoomId : game?.world.roomId ?? null;
    panels.sound.show(viewing ? null : soundRoom, presentation, state.runtime);
    frame.preparePanels();
    panels.inventory.render(inventoryView(registry, state, [q('ITEM-inspection-kit')]), capture);
    panels.notebook.render(notebookView.view, notebookView.capture);
    const partyView = party.project(); panels.party.render(partyView.view, partyView.open, partyView.capture);
    const compendiumView = compendium.project(); panels.compendium.render(compendiumView.view, compendiumView.open, compendiumView.capture);
    const dialogueView = dialogue.project(); panels.dialogue.render(dialogueView.view, dialogueView.capture);
    const packetView = packet.project();
    const payload = packetView.view.open && game ? illustrationFor(registry, game.world.roomId, 'diagnostic', 'spec001:FACT-packet-context') : undefined;
    panels.packet.render({ ...packetView.view, illustration: payload }, packetView.capture);
    const optionalView = optional.project(); panels.optional.render(optionalView.view, optionalView.capture);
    if (optionalView.view) activityPanel = null;
    if (packetView.view.open && game?.world.roomId === q('R12')) activityPanel = null;
    const objectiveId = routeObjective(game?.world.roomId);
    panels.diagnostics.render(activityPanel === 'diagnostics' && objectiveId ? diagnostics.project(objectiveId) : null);
    panels.repair.render(activityPanel === 'repair' ? repair.project() : null);
    narrativeState = state;
    narrativeProjection = narrative && recovery ? { ...narrative, content: endings, ...recovery.availability(state), capture: intent => {
      const before = state;
      if (intent === 'continue' && narrative.view.kind === 'ending' && narrative.view.outcome !== 'E03') {
        const context = captureOutcomeContext(before);
        return () => {
          if (disposed || state !== before || accountSettings?.busy || !context) { render(); return; }
          const prepared = outcomes.prepareDismissal(before, context);
          if (!prepared.ok || !outcomes.commit(store, prepared.change).ok) { render(); return; }
          activityPanel = null; render();
          // Only the actual successful Continue dismisses completion feedback.
          autosave?.objectiveFeedbackDismissed();
        };
      }
      const command = recovery!.capture(intent);
      return () => { if (!disposed && state === before && !accountSettings?.busy && command) recovery!.request(command); else render(); };
    } } : null;
    panels.epilogue.render(narrativeProjection);
    panels.recovery.render(recovery?.project() ?? null);
    // Focus the invitation only after the panel that just closed restores focus.
    const titleView = title.project();
    menu.render(titleView, !!api && !api.session && !titleView.hasAdventure && saveView.busy, accountSettings?.busy,
      frame.atCover ? cityRun ? 'Iron City' : 'Underworld' : undefined);
    let controlsHost = titleView.panel === 'settings' ? menu.presentationHost : panels.sound.settingsHost;
    // Coordinator events and ordinary reducer edits both update save status.
    saveDialogs?.render(saveView);
    if (saveView.panel === 'migrated') focusRoom = true;
    if (accountSettings && settingsPanel) {
      const settings = accountSettings.project(); settingsPanel.render(settings); autosavePanel?.render(settings.open, settings.busy || !!preferenceOperation);
      if (settings.open && settings.phase === 'idle') controlsHost = settingsPanel.presentationHost;
      // Busy account operations cannot race another title/save choice. Gameplay
      // memory remains intact until the confirmed lifecycle CAS above.
      saveHost.inert = settings.busy;
    }
    if (viewing && scenic) controlsHost = scenic.settingsHost;
    controls.render(controlsHost, presentation, settingsMessage, settingsState);
    frame.sync(cityRoomId ?? cityRun?.episodes.spec002.activeRun.roomId ?? game?.world.roomId ?? null, renderFocus, focusRoom);
    // A migration notice owns focus until the player resumes the installed room.
    if (focusRoom) {
      const heading = (cityRun ? cityHost : panels.shell.element).querySelector('h1');
      if (heading && !heading.closest('[inert], [hidden]')) { heading.focus(); focusRoom = false; }
    }
    autosave?.observe();
  }
  // Every controller subscriber was registered before this final render observer.
  const unsubscribe = bus.subscribe((action, result) => {
    render();
    if (city) return;
    panels.sound.action(action.input, result, state.runtime);
    if (result.status !== 'handled') return;
    const input = action.input;
    if (input.kind === 'interact' || input.kind === 'choose-hotspot-action') {
      panels.react(input.verb === 'walk' ? 'walk' : 'reaction', input.targetId);
    }
    if (input.kind === 'use-ally-ability' && state.runtime.game?.world.roomId === q('R05')
      && String(input.abilityId) === 'spec001:ABILITY-CH03-optical-checklist') panels.playResidentAbility('spec001:ASSET-CH03');
    if (input.kind === 'use-ally-ability' && state.runtime.game?.world.roomId === q('R07')
      && String(input.abilityId) === 'spec001:ABILITY-CH07-radio-observation') panels.playResidentAbility('spec001:ASSET-CH07');

    if (input.kind === 'use-ally-ability' && state.runtime.game?.world.roomId === q('R09')
      && String(input.abilityId) === 'spec001:ABILITY-CH19-delivered-power') panels.playResidentAbility('spec001:ASSET-CH19');
    if (input.kind === 'use-ally-ability' && state.runtime.game?.world.roomId === q('R10')
      && String(input.abilityId) === 'spec001:ABILITY-CH22-capability-intersection') panels.playResidentAbility('spec001:ASSET-CH22');
    if (state.runtime.game?.world.roomId !== q('R01')) return;
    if (input.kind === 'interact' || input.kind === 'choose-hotspot-action') {
      if (input.verb === 'look' && input.targetId === 'spec001:HOTSPOT-power') panels.sound.trigger('control');
      if (input.verb === 'talk' && input.targetId === 'spec001:HOTSPOT-photon') panels.sound.trigger('photon');
    }
    if (input.kind === 'skip-dialogue' || input.kind === 'close-dialogue') panels.sound.stopVoice();
    if (input.kind === 'replay-dialogue' && input.dialogueId === q('DIALOGUE-photon-intro')) panels.sound.trigger('photon');
  }), unsubscribeAutosave = autosave?.subscribe(() => render()); render(); void saves.bootstrap();
  return { refreshAccess() { wildernessAccount?.accessChanged(); render(); }, dispose() {
    stopArrivals();
    prices?.dispose();
    if (disposed) return; disposed = true; expedition.stop(); scenic?.dispose(); unsubscribe(); unsubscribeHazard(); diagnostics.dispose(); repair.dispose(); packet.dispose(); dialogue.dispose(); notebook.dispose(); compendium.dispose(); party.dispose(); optional.dispose(); inventory.dispose(); verbs.dispose();
    steamSaves?.dispose(); city?.dispose(); unsubscribeAutosave?.(); controls.dispose(); recovery?.dispose(); accountSettings?.dispose(); autosavePanel?.dispose(); settingsPanel?.dispose(); autosave?.dispose(); saves.dispose(); saveDialogs?.dispose(); menu.dispose(); disposePanels(); frame.dispose(); bus.dispose();
  } };
}
