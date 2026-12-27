// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { mountWitness } from '../presentation/iron-city-scenes';
import { stationSound } from '../presentation/city-sounds';
import type { CrewOrders } from '../state/crew-orders';
import { workOrder, writeCommission } from './crew-instrument';
import { crewAccess, station, wilderness } from '../state/city-walk';
import { containWindowTab, isEditingControl, isPlainShortcut } from './accessibility';
import { mountPractice } from './city-practice';
import { commandIcon, etchedTravellers } from './canopy-etching';
import { bindWalkMap } from './city-map-page';
import { cityKey, cityPassages, guidance, routeKey, type CityTravel } from './city-passages';
import { stationHardware } from './station-etching';
import type { Aviary } from '../state/aviary';
import { aviaryInstrument } from './aviary-instrument';
import type { HearingDocket } from '../state/hearing-docket';
import { docketInstrument } from './docket-instrument';
import type { Ferry } from '../state/ferry';
import { ferryInstrument } from './ferry-instrument';
import { guardDesk } from './guard-instrument';
import { inspectorDesk } from './protection-instrument';
import type { ProtectionDesk } from '../state/protection-desk';
import { hallBriefing, hallStations } from '../state/hall-briefing';
import { messengerCabinet, sealedPostern } from './hall-engraving';
import type { Postern } from '../state/postern';
import { printEpilogue } from './city-epilogue';
import { posternInstrument, hallPostscript } from './postern-instrument';
import { serviceRecord, type ReviewService } from './span-instrument';
import { earlierTrials, hallInstrument } from './hall-instrument';
import type { RootCourt } from '../state/root-court';
import { courtInstrument } from './court-instrument';
import type { QuayPress } from '../state/quay';
import { quayInstrument } from './quay-instrument';
import type { TagLoom } from '../state/tagbridge';
import { tagbridgeInstrument } from './tagbridge-instrument';
import type { DyersBench } from '../state/dyers';
import { dyersInstrument } from './dyers-instrument';
import skyline from './iron-skyline.svg?url';
import portrait from './canopy-switchmaster.svg?url';
import { speakerPortrait } from './resident-portraits';
import { loadSpeaker } from './city-paintings';
import { speakingTube } from './speaking-tube';
import { stationCalls } from './station-dialogue';
import './iron-station.css';
import { mountWaterfront } from './waterfront';
import { mountFinalStation } from './final-stations';
import { mountHeights } from './heights';

const verbs = ['Walk', 'Look', 'Talk', 'Use'] as const;
type Verb = typeof verbs[number];

/** Travel and inspection only. Lesson controllers own their evidence and awards. */
export function mountIronStation(host: HTMLElement, travel: CityTravel, controller?: QuayPress | DyersBench | TagLoom | RootCourt | Aviary | (HearingDocket & { protection: ProtectionDesk }) | Ferry | Postern, orders?: CrewOrders, reviewService?: ReviewService, connected = false) {
  const { run, view } = travel, place = station(run.roomId), crew = crewAccess(run);
  const doc = host.ownerDocument;
  const verdict = place.id === 'spec002:C11' && serviceRecord(run);
  const court = controller?.kind === 'court' ? courtInstrument(controller) : undefined;
  const docket = controller?.kind === 'docket' ? docketInstrument(controller) : undefined;
  const postern = controller?.kind === 'postern' ? posternInstrument(controller,run,travel.epilogue) : undefined;
  const lesson = controller?.kind === 'quay' ? quayInstrument(controller)
    : controller?.kind === 'tagbridge' ? tagbridgeInstrument(controller)
    : controller?.kind === 'aviary' ? aviaryInstrument(controller)
    : controller?.kind === 'ferry' ? ferryInstrument(controller, () => travel.encounter?.('Optical Diver'))
    : controller?.kind === 'dyers' ? dyersInstrument(controller,run.completedObjectiveIds,() => travel.encounter?.('Voice Finch')) : docket ?? court ?? postern;
  function part<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls: string, label?: string) {
    const el = doc.createElement(tag);
    el.className = cls;
    if (label) el.textContent = label;
    parent.append(el);
    return el;
  }
  function button(parent: HTMLElement, cls: string, text: string, action: (button: HTMLButtonElement) => void) {
    const el = part(parent, 'button', cls, text);
    el.type = 'button';
    el.onclick = () => { if (el.isConnected && !el.closest('[inert],[hidden]')) action(el); };
    return el;
  }

  host.replaceChildren();
  const room = part(host, 'article', 'iron-room city-station');
  room.dataset['station'] = run.roomId;
  const title = part(room, 'h1', 'canopy-heading', place.name);
  title.tabIndex = -1;
  const stage = part(room, 'div', 'city-street');
  const art = part(stage, 'div', 'city-print');
  art.setAttribute('aria-hidden', 'true');
  const sky = part(art, 'img', 'city-sky');
  sky.alt = '';
  const travellers = etchedTravellers(doc);
  travellers.classList.add('city-travellers');
  if (lesson) lesson.dress(art);
  else art.append(stationHardware(doc, place.id));
  art.append(travellers);

  const controls = part(stage, 'div', 'city-legend');
  const selector = part(controls, 'label', 'city-dial', 'Scene');
  const mode = part(selector, 'select', 'city-view');
  for (const [value, name] of [['illustrated', 'Illustrated'], ['low', 'Low detail'], ['text', 'Text scene']] as const) {
    part(mode, 'option', '', name).value = value;
  }
  mode.value = view.mode;
  const retry = button(controls, 'city-retry', 'Skyline unavailable · Retry', () => {
    retry.hidden = true;
    sky.src = new URL(skyline, doc.baseURI).href + '?retry=' + crypto.randomUUID();
    target.focus();
  });
  retry.hidden = true;
  sky.onerror = () => { sky.hidden = true; retry.hidden = false; };
  sky.onload = () => { sky.hidden = false; retry.hidden = true; };
  function draw() {
    view.mode = mode.value;
    room.dataset['mode'] = view.mode;
    if (view.mode === 'illustrated' && !sky.hasAttribute('src')) sky.src = skyline;
    art.hidden = view.mode === 'text';
    demonstration?.draw(view.mode);
    stationModel?.draw(view.mode);
  }
  mode.onchange = draw;
  const description = part(controls, 'p', 'city-scenery', court?.caption ?? place.scene);
  const instrument = part(stage, 'div', 'city-workbench');
  const target = button(instrument, 'city-instrument', '', operate);
  const targetName = part(target, 'span', '', place.instrument + ' ');
  cityKey(target, '5');
  const stationModel = controller && (controller.kind === 'quay' || controller.kind === 'dyers' || controller.kind === 'tagbridge')
    ? mountWaterfront(art,controls,target,controller,orders)
    : controller && (controller.kind === 'court' || controller.kind === 'aviary')
      ? mountHeights(art,controls,target,controller,crew?.option === 'span-works')
      : controller ? mountFinalStation(art,controls,target,controller,run) : undefined;
  const speaker = lesson && button(stage, 'city-call', lesson.speaker + ' ', opener => {
    verb = 'Talk';
    write('The local keeper answers.');
    operate(opener);
  });
  if (speaker) {
    speaker.setAttribute('aria-label', 'Talk to ' + lesson!.speaker);
    cityKey(speaker, 'S');
  }
  let hearing: ReturnType<typeof hallInstrument> | undefined;
  let demonstration: ReturnType<typeof mountWitness> | undefined;
  function inspectOrder(order?: string | null) {
    if (!order || !crew) return null;
    const reading = docket && hallBriefing(orders?.current() ?? run);
    if (reading && controller?.kind === 'docket') {
      hearing = hallInstrument(reading,controller.incident,art,stage,controls,speaker,opener => {
        if (!hearing) return;
        verb = 'Talk';
        write('The witness mirror answers.');
        action.textContent = 'Talk · ' + hearing.speaker;
        openPanel(opener, hearing.speaker, hearing.speech, 'speech');
        if (panel.open) travel.encounter?.(hearing.speaker);
      },reviewService);
      description.textContent = hearing.caption;
      demonstration = mountWitness(art,hearing.witness,() => stationModel?.draw(view.mode));
      demonstration.draw(view.mode);
      stationModel?.draw(view.mode);
    }
    const label = hearing?.order ?? order;
    const el = button(instrument,'city-job',label + ' ',opener => {
      if (hearing) {
        verb = 'Use';
        write('Read the briefing and compare the two districts.');
        action.textContent = 'Use · Messenger station';
        openPanel(opener, 'Messenger station · ' + crew.charter.name, [], 'hearing');
      } else if (crew.job && orders) {
        write('Inspect the crew’s commission.');
        action.textContent = 'Use · ' + order;
        openPanel(opener, crew.charter.name, [], 'order');
      } else openPanel(opener, crew.charter.name, [order, crew.job ? crew.charter.jobNote : crew.charter.actionNote, 'Reading this order leaves the record unchanged.']);
    });
    if (hearing) {
      el.setAttribute('aria-description','Messenger station · ' + crew.charter.name);
      el.setAttribute('aria-haspopup','dialog');
    }
    el.setAttribute('aria-label', 'Inspect order · ' + label);
    cityKey(el, '6');
    return el;
  }
  let job = inspectOrder(crew?.job ?? crew?.hallAction);
  const signedCue = verdict ? '6 · Read ' + verdict.name + (run.choices['IC-B2']?.option === 'IC-E3' ||
    run.completedObjectiveIds.includes('spec002:O08') ? '. N · Review the signed verdict.' : '. File the handover at C12.') : null;
  if (verdict) {
    const signed = run.choices['IC-B2']!;
    if (signed.option === 'IC-E3') {
      room.dataset['hearing'] = 'isolated';
      if (speaker) controls.append(speaker);
      art.append(sealedPostern(doc));
    } else if (signed.option === 'IC-E2' && (signed.repair === 'spare-jack' || signed.repair === 'port-reassignment')) {
      // Leave the two live dials on the floor after the courier has gone.
      room.dataset['hearing'] = 'delivered';
      if (speaker) controls.append(speaker);
      art.append(messengerCabinet(doc,hallStations(signed.repair)));
    }
    description.textContent = verdict.lines[0]!;
    job = button(instrument,'city-job','Read ' + verdict.name + ' ',opener => {
      verb = 'Look';
      write('The clerk reads the signed ruling.');
      action.textContent = 'Look · Signed verdict';
      openPanel(opener,verdict.name,verdict.lines);
      if (panel.open && signed.option === 'IC-E3') travel.hearShutdown?.();
    });
    cityKey(job,'6');
  }
  if (place.id === wilderness.roomId) {
    const closed = run.choices['IC-B2']?.option === 'IC-E3';
    if (closed) description.textContent = 'The Postern is closed. The messenger segment is isolated. The return stair leads to the Hall.';
    const notice = !connected ? wilderness.notice : closed ? 'Crossing sealed' : 'Level 3 routes';
    const road = part(stage, 'p', 'city-boundary', (closed ? 'Shutdown · No local service. ' : '') + wilderness.name + ' · ' + notice);
    postern?.sign(road,description);
  }
  const protection = controller?.kind === 'docket' ? inspectorDesk(controller.protection) : undefined;
  const desk = protection && button(controls, 'city-protection', 'Protection desk ', opener => {
    verb = 'Use';
    write('Inspect the Hall’s independent records.');
    action.textContent = 'Use · Protection desk';
    openPanel(opener, 'Protection desk', [], 'protection');
    if (panel.open) travel.encounter?.(protection.speaker);
  });
  if (desk) {
    desk.setAttribute('aria-haspopup', 'dialog');
    cityKey(desk, 'P');
  }
  const watch = controller?.kind === 'ferry' ? guardDesk() : undefined;
  const files = watch && button(stage, 'city-watch', 'Guard files ', opener => {
    verb = 'Use';
    write('Read the copies from the Root Court.');
    action.textContent = 'Use · Guard files';
    openPanel(opener, 'Inspector’s guard files', [], 'watch');
  });
  if (files) {
    files.setAttribute('aria-haspopup', 'dialog');
    cityKey(files, 'G');
  }
  const practice = controller?.kind === 'court' ? mountPractice(room,controls,'choir')
    : controller?.kind === 'tagbridge' ? mountPractice(room,controls,'loom') : undefined;
  if (practice && court) selector.after(practice);
  const exits = cityPassages(doc, travel);
  stage.append(exits);

  const rail = part(room, 'div', 'canopy-rail');
  const commands = part(rail, 'div', 'canopy-commands');
  commands.setAttribute('role', 'group');
  commands.setAttribute('aria-label', 'Actions');
  let verb: Verb = lesson ? 'Use' : 'Look';
  const actions = [...verbs, 'Notebook' as const].map(name => {
    const b = button(commands, 'canopy-command', '', opener => {
      if (name === 'Notebook') {
        openPanel(opener, 'Field notebook', directions(), 'book');
        return;
      }
      verb = name;
      const prompt = {
        Walk: 'Choose a street sign or walk to the instrument.',
        Look: 'Inspect the instrument or choose a street sign.',
        Talk: hearing ? 'R · The Recursive. S · The Switchmaster.' : court ? '7–9 · Speaking leaves. 5 · The Switchmaster.' : lesson ? 'Press 5 to speak to the keeper.' : 'Call the Switchmaster through the speaking tube.',
        Use: signedCue ?? hearing?.prompt ?? lesson?.prompt() ?? 'Check the station plate for the next task.',
      };
      write(prompt[name]);
    });
    b.setAttribute('aria-label', name);
    b.append(commandIcon(doc, name));
    cityKey(b, name[0]!, part(b, 'span', 'canopy-command-name', name));
    return b;
  });
  const output = part(rail, 'div', 'canopy-output');
  output.setAttribute('role', 'status');
  output.setAttribute('aria-atomic', 'true');
  const action = part(output, 'strong', 'canopy-target');
  const message = part(output, 'div', 'canopy-indicators');
  function directions() {
    const latest = orders?.current() ?? run;
    return guidance(lesson?.earned() && !latest.completedObjectiveIds.includes(lesson.objectiveId)
      ? { ...latest, completedObjectiveIds: [...latest.completedObjectiveIds, lesson.objectiveId] } : latest);
  }

  function write(text: string) {
    for (const [index, name] of verbs.entries()) actions[index]!.setAttribute('aria-pressed', String(name === verb));
    const subject = verb === 'Talk' && lesson ? lesson.speaker : place.instrument;
    action.textContent = verb + ' · ' + subject;
    message.textContent = text;
    target.setAttribute('aria-label', action.textContent);
    targetName.textContent = subject + ' ';
  }
  function operate(opener: HTMLButtonElement) {
    if (verb === 'Walk') {
      travellers.dataset['walked'] = 'true';
      stationModel?.draw(view.mode,true);
      write('You reach the ' + place.instrument.toLowerCase() + '.');
    } else if (verb === 'Talk') {
      openPanel(opener, lesson?.speaker ?? 'The Switchmaster', [...(lesson?.dialogue ?? [place.tip]), ...directions()], 'speech');
      if (lesson && panel.open) travel.encounter?.(lesson.speaker);
    } else if (verb === 'Use' && lesson) {
      openPanel(opener, place.instrument, [], 'instrument');
    } else {
      const instruction = verb === 'Look' ? [description.textContent!, lesson?.inspection ?? place.tip] : [place.tip, ...directions()];
      if (crew && (place.id === 'spec002:C04' || place.id === 'spec002:C07') && crew.charter.roomId !== place.id) {
        instruction.push('The other crew has gone. The lesson here stays open.');
      }
      if (crew && place.id === 'spec002:C11' && !crewAccess(orders?.current() ?? run)?.hallAction) {
        instruction.push(crew.closed ? 'The hearing is closed for this run.' : 'The clerk needs the signed job and the hearing docket.');
      }
      if (postern && verb === 'Look') instruction.push('A hinged sign points back down the stair to the Hall of Echoes.');
      openPanel(opener, place.instrument, instruction);
      if (postern && verb === 'Look' && panel.open) stationSound(panel,'turnboard-creak');
    }
  }

  const panel = part(room, 'dialog', 'canopy-folio city-folio');
  if (controller?.kind === 'quay' || controller?.kind === 'court' || controller?.kind === 'aviary'
      || controller?.kind === 'ferry' || controller?.kind === 'docket' || controller?.kind === 'postern') {
    // Keep exposed brass readings current even behind an open folio.
    const refreshPlate = () => {
      if (!panel.open || !['instrument','hearing'].includes(panel.dataset['kind'] ?? '')) return;
      court?.refresh();
      stationModel?.draw(view.mode);
    };
    panel.addEventListener('change', refreshPlate);
    panel.addEventListener('click', refreshPlate);
  }
  function updatePrompt() {
    if (panel.dataset['kind'] === 'protection') write(signedCue ?? hearing?.prompt ?? lesson!.prompt());
    if (panel.dataset['kind'] === 'watch') write(lesson!.prompt());
    if (lesson && panel.dataset['kind'] === 'instrument') {
      court?.refresh();
      stationModel?.draw(view.mode);
      if (docket) {
        docket.dismiss();
        if (!job && orders) job = inspectOrder(crewAccess(orders.current() ?? run)?.hallAction);
      }
      write(signedCue ?? hearing?.prompt ?? lesson.prompt());
    }
    if (panel.dataset['kind'] === 'hearing' && hearing) {
      stationModel?.draw(view.mode);
      description.textContent = hearing.caption;
      if (job) {
        job.firstChild!.textContent = hearing.order + ' ';
        job.setAttribute('aria-label','Inspect order · ' + hearing.order);
      }
      write(hearing.prompt);
      action.textContent = 'Use · Messenger station';
    }
    if (panel.dataset['kind'] === 'order') {
      if (controller?.kind === 'quay') stationModel?.draw(view.mode);
      const latest = orders?.current();
      if (job && latest && crewAccess(latest)?.completed) {
        job.hidden = true;
        panel.addEventListener('close',() => target.focus(),{once:true});
        write('Job recorded. Open the notebook with N.');
      } else write('The order remains open.');
    }
    if (panel.dataset['kind'] === 'leaf') write('7–9 · Speaking leaves. U then 5 · Use the scales.');
  }
  panel.oncancel = updatePrompt;
  function openPanel(opener: HTMLButtonElement, label: string, lines: string[], kind = 'plate', leaf = 0) {
    if (panel.open) return;
    panel.replaceChildren();
    panel.dataset['kind'] = kind;
    panel.setAttribute('aria-label', label);
    const top = part(panel, 'div', 'canopy-binding');
    part(top, 'h2', 'canopy-book-label', label);
    const close = button(top, 'canopy-close', 'Close', () => { updatePrompt(); panel.close(); });
    if (kind === 'protection' && protection || kind === 'watch' && watch || kind === 'order' && orders || kind === 'leaf' && court || kind === 'instrument' && lesson || kind === 'hearing' && hearing) {
      if (kind === 'protection') protection!.open(panel, view.mode);
      else if (kind === 'watch') watch!.open(panel, view.mode);
      else if (kind === 'hearing') hearing!.open(panel, view.mode);
      else if (kind === 'order') workOrder(panel, orders!, view.mode);
      else if (kind === 'leaf') court!.leaf(panel, leaf, view.mode);
      else {
        lesson!.open(panel, view.mode);
        if (view.mode !== 'text' && stationModel) panel.querySelector('.quay-plate')?.prepend(stationModel.cameo);
      }
      opener.focus();
      panel.showModal();
      panel.scrollTop = 0;
      return;
    }
    if (verdict && kind === 'plate' && label === verdict.name && travel.epilogue) {
      printEpilogue(panel,travel.epilogue);
      opener.focus();
      panel.showModal();
      panel.scrollTop = 0;
      return;
    }
    const pages = part(panel, 'div', 'canopy-pages');
    const page = part(pages, 'section', 'city-page');
    part(page, 'h3', '', label === hearing?.speaker ? 'From the opening brief' : place.name);
    for (const line of lines) part(page, 'p', '', line);
    if (kind === 'plate' && verb === 'Look' && label === place.instrument) stationModel?.inspect(page);
    if (kind === 'book') {
      bindWalkMap(panel, top, travel);
      lesson?.notebook(page);
      hearing?.notebook(page);
      if (verdict) {
        part(page,'h3','','O07 · Signed verdict');
        for (const line of verdict.lines) part(page,'p','',line);
      }
      if (place.id === 'spec002:C11') earlierTrials(page,orders?.current() ?? run,!!verdict);
      watch?.notebook(page);
      protection?.notebook(page);
      const leaf = part(pages, 'section', 'city-page');
      part(leaf, 'h3', '', 'Places visited');
      const visited = part(leaf, 'ul', '');
      for (const id of run.journal.mapRoomIds) part(visited, 'li', '', station(id).name);
      if (crew) {
        const latest = crewAccess(orders?.current() ?? run);
        part(leaf, 'p', '', 'Signed · ' + crew.charter.name + ' · ' + (latest?.completed ? 'Job recorded' : crew.charter.job));
      }
      if (orders) writeCommission(leaf, orders);
      if (verdict) hallPostscript(leaf,orders?.current() ?? travel.run);
      if (run.journal.personalNotes) part(leaf, 'p', '', run.journal.personalNotes);
    } else if (kind === 'speech' && view.mode !== 'text') {
      const image = part(pages, 'img', 'city-speaker');
      image.alt = '';
      const witness = hearing?.speaker === label ? hearing : undefined;
      const drawing = witness?.source ?? lesson?.portrait ?? portrait;
      const source = speakerPortrait(label, drawing);
      const recover = part(page, 'button', 'city-portrait-retry', 'Portrait unavailable · Retry');
      recover.type = 'button';
      loadSpeaker(image, source, recover, close, () => {
        const figure = witness?.portrait ?? art.querySelector<HTMLImageElement>('img[data-city-portrait]');
        if (figure?.hidden) figure.src = drawing;
      });
    }
    opener.focus();
    panel.showModal();
    if (kind === 'speech') {
      const source = controller?.kind === 'quay' || controller?.kind === 'court' ? controller : undefined;
      const calls = stationCalls(orders?.current() ?? travel.run, label, source);
      speakingTube(panel, connected ? calls.filter(line => line.key !== 'C12/the-road-ahead') : calls, view.mode);
      if (label === hearing?.speaker) demonstration?.open(panel);
    }
    panel.scrollTop = 0;
    if (kind === 'book' && postern && run.choices['IC-B2']) stationSound(panel,'quill-scratch');
  }

  const leaves = court?.mountLeaves(stage, (opener, index, label) => {
    verb = 'Talk';
    write('Read the leaf’s report.');
    action.textContent = 'Talk · ' + label;
    openPanel(opener, label, [], 'leaf', index);
    if (panel.open && controller?.kind === 'court' && controller.current().plaques[index]?.leaves.some(l => l.up && l.received)) {
      stationSound(panel,'scroll-unfurls');
    }
  }) ?? [];
  room.onkeydown = event => {
    if (panel.open) { containWindowTab(event, panel); return; }
    if (!isPlainShortcut(event) || !(event.target instanceof Element) || isEditingControl(event.target)
      || room.closest('[hidden],[inert]') || !room.isConnected) return;
    const key = event.key.toUpperCase();
    const selected = [...actions, target, job, speaker, desk, files, practice, hearing?.witness, ...leaves].find(el => !el?.hidden && el?.getAttribute('aria-keyshortcuts') === key);
    if (!selected) { routeKey(exits, event); return; }
    event.preventDefault();
    selected.focus();
    selected.click();
    if (doc.activeElement === selected) selected.scrollIntoView({ block: 'nearest' });
  };
  write(signedCue ?? hearing?.prompt ?? lesson?.prompt() ?? 'Choose a sign to leave, or select an action and press 5.');
  draw();
  title.focus();
  if (reviewService?.fromRetry && hearing) job?.click();
  return () => {
    docket?.dismiss();
    if (panel.open) panel.close();
    demonstration?.dispose();
    stationModel?.dispose();
    room.remove();
  };
}
