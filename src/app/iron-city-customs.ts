// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { stationSound } from '../presentation/city-sounds';
import customs from '../../content/spec002/rooms/C01.json';
import foundry from '../../content/spec002/rooms/C02.json';
import type { createCustomsTicket, Bench, Specimen } from '../domain/customs-ticket';
import { containWindowTab, isEditingControl, isPlainShortcut } from '../ui/accessibility';
import { commandIcon, etchedTravellers } from '../ui/canopy-etching';
import { bindWalkMap } from '../ui/city-map-page';
import { cityKey, describeIndication, type CityTravel } from '../ui/city-passages';
import { mountIronModel } from '../ui/iron-model';
import { freightBench } from '../ui/customs-etching';
import { createLinkInspector } from '../ui/link-inspector';
import { createLinkTraceRide } from '../ui/packet-journey';
import skyline from '../ui/iron-skyline.svg?url';
import { priorLetterReadings, slipTitle, thresholdSlip, yardReceipts, type LetterContext } from '../ui/two-byte-letter';
import { customsProps, foundryProps } from '../ui/workshop-props';
import { speakingTube } from '../ui/speaking-tube';
import { workshopCalls } from '../ui/station-dialogue';
import './iron-city-customs.css';

export interface OpeningWalk extends LetterContext {
  readonly to: (roomId: string) => void;
  readonly stamped: () => void;
  readonly travel?: Pick<CityTravel, 'run'>;
  readonly view?: { mode: string };
}

type Ticket = ReturnType<typeof createCustomsTicket>;
const verbs = ['Walk', 'Look', 'Talk', 'Use'] as const;
type Verb = typeof verbs[number];
const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(' ');
const targets = {
  customs: ['Bench instrument', 'Carrier indicator', 'NQ strip'],
  foundry: ['Frame press', 'Frame ride', 'Receiving ledger'],
} as const;

function directions(ticket: Ticket) {
  if (ticket.certified) return 'The Exchange accepts this stamp. Follow the east stairs.';
  if (!ticket.reading) return 'Use the meter and inspect the lamp in Customs.';
  if (!ticket.passes) return 'Test a replacement lead or a matched pair at Customs.';
  if (!ticket.carrierReading) return 'Look at the lamp to check the carrier in Customs.';
  if (!ticket.stripLoaded) return 'Use the Foundry press to seat the NQ strip.';
  if (!ticket.trace) return 'Run the intact and nicked dies in the press.';
  const seen = new Set(ticket.trace.steps.map(step => step.reception?.outcome));
  if (!seen.has('accept') || !seen.has('drop')) return 'Use the other die and inspect both frames.';
  return 'Open the receiving ledger to compare both seals.';
}

/** The visit owns the ticket, including its attempt and the receiver's actual transcript. */
export function mountCustomsFoundry(host: HTMLElement, room: typeof customs | typeof foundry, ticket: Ticket, walk: OpeningWalk) {
  const doc = host.ownerDocument, atGate = room === customs;
  const names = atGate ? targets.customs : targets.foundry;
  const view = walk.view ?? { mode: 'illustrated' };
  const shortcuts = new Map<string, HTMLButtonElement>();
  const viewport = host.closest<HTMLElement>('.nq-city-visit');
  function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls = '', copy?: string) {
    const el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (copy) el.textContent = copy;
    parent.append(el);
    return el;
  }
  function button(parent: HTMLElement, name: string, action: (opener: HTMLButtonElement) => void, cls = '') {
    const b = add(parent, 'button', cls, name);
    b.type = 'button';
    b.onclick = () => {
      if (!b.isConnected || b.disabled || b.closest('[hidden],[inert]')) return;
      const modal = host.querySelector('dialog[open]');
      if (!modal || modal.contains(b)) action(b);
    };
    return b;
  }
  function shortcut(b: HTMLButtonElement, key: string, inside?: HTMLElement) {
    cityKey(b, key, inside);
    shortcuts.set(key, b);
  }
  host.replaceChildren();
  const scene = add(host, 'article','iron-room post-room');
  scene.dataset['room'] = room.id;
  const title = add(scene,'h1','canopy-heading',room.name);
  title.tabIndex = -1;
  const stage = add(scene,'div','post-stage');
  const header = add(stage,'div','post-header');
  const dial = add(header,'label','city-dial','Scene');
  const mode = add(dial,'select','city-view');
  for (const [value, label] of [['illustrated','Illustrated'], ['low','Low detail'], ['text','Text scene']] as const) {
    add(mode,'option','',label).value = value;
  }
  mode.value = view.mode;
  const feedback = add(header,'p','post-caption');
  feedback.setAttribute('role','status');
  feedback.setAttribute('aria-label','Investigation result');
  const textScene = add(stage,'p','post-scenery',room.scene);
  const art = add(stage,'div','post-view');
  art.setAttribute('aria-hidden','true');
  const sky = add(art,'img','city-sky');
  sky.alt = '';
  const actor = etchedTravellers(doc);
  actor.classList.add('post-travellers');
  art.append(freightBench(doc,atGate),actor);
  const retry = button(header,'Skyline unavailable · Retry', () => {
    retry.hidden = true;
    sky.src = new URL(skyline, doc.baseURI).href + '?retry=' + crypto.randomUUID();
    title.focus();
  },'post-retry');
  retry.hidden = true;
  sky.onerror = () => { sky.hidden = true; retry.hidden = false; };
  sky.onload = () => { sky.hidden = false; retry.hidden = true; };
  const recast = button(stage,'Model unavailable · Retry', () => {
    recast.hidden = true;
    model.retry();
    mode.focus();
  },'iron-recast');
  recast.hidden = true;
  const model = mountIronModel(art, atGate ? 'C01' : 'C02', () => { recast.hidden = false; });
  function fittings() {
    const lamp = scene.dataset['carrier'], meter = scene.dataset['meter'];
    model.draw({
      mode: view.mode, walk: actor.dataset['position'] ?? 'entry',
      switches: atGate ? {
        ...customsProps(ticket, walk.handover),
        meter_unread: meter === 'unread', meter_fail: meter === 'fail', meter_pass: meter === 'pass',
        glass_unread: lamp === 'unread', glass_up: lamp === 'up', glass_down: lamp === 'down',
      } : foundryProps(ticket),
    });
  }
  function draw() {
    view.mode = mode.value;
    scene.dataset['mode'] = view.mode;
    art.hidden = view.mode === 'text';
    textScene.hidden = !art.hidden;
    fittings();
    if (view.mode === 'illustrated' && !sky.hasAttribute('src')) sky.src = skyline;
  }
  mode.onchange = draw;
  const tray = add(stage,'div','post-tray');
  if (atGate) {
    const label = add(tray,'label','post-leads','Bench connection');
    const select = add(label,'select');
    for (const [key, connection] of Object.entries(customs.bench)) {
      add(select,'option','',connection.label).value = key;
    }
    select.value = ticket.bench;
    const connect = button(tray,'Use selected connection', () => {
      if (select.value === ticket.bench) { write('That connection is already fitted.'); return; }
      ticket.configure(select.value as Bench);
      selectAction('Use',0);
      write('Both ends fitted. Test the new connection and check its carrier before sending fresh specimens.');
      if (ticket.bench !== 'open') stationSound(scene,'latch-seats');
    },'post-fit');
    shortcut(connect,'F');
  } else tray.remove();

  const objects = add(stage,'div','post-targets');
  let verb: Verb = atGate ? 'Use' : 'Look', target = 0;
  const tools = names.map((name, index) => {
    const b = button(objects,'', opener => interact(index,opener),'post-object');
    const plaque = add(b,'span','post-plaque');
    const label = add(plaque,'span','post-label');
    const command = add(label,'span','canopy-heading');
    const noun = add(label,'span','post-noun',name);
    shortcut(b,String(index + 3),label);
    const mark = add(plaque,'small','post-mark');
    describeIndication(b, mark, 'post-indication-' + index);
    b.onfocus = () => selectAction(verb,index);
    b.onpointerenter = () => {
      if (!host.querySelector('dialog[open]')) selectAction(verb,index);
    };
    return { b, mark, command, noun };
  });

  const streets = add(stage,'nav','city-passages');
  streets.setAttribute('aria-label','City exits');
  function exit(key: string, name: string, id: string) {
    const b = button(streets,'',() => walk.to(id));
    b.append(commandIcon(doc,'Walk'));
    const label = add(b,'span');
    const small = add(label,'small','','Walk to ');
    if (id === 'spec002:C03') {
      describeIndication(b, small, 'post-onward');
      label.append('Walk to ' + name);
    } else label.append(name);
    shortcut(b,key);
    return { b, small };
  }
  if (atGate) exit('1',foundry.name,foundry.id);
  else exit('1',customs.name,customs.id);
  const onward = atGate ? null : exit('2','Brass Address Exchange','spec002:C03');
  const rail = add(scene,'div','canopy-rail');
  const commands = add(rail,'div','canopy-commands');
  commands.setAttribute('role','group');
  commands.setAttribute('aria-label','Actions');
  const actions = [...verbs,'Notebook' as const].map(name => {
    const b = button(commands,'',opener => {
      if (name === 'Notebook') { notebook(opener); return; }
      selectAction(name,target);
      write({ Walk:'Choose a street sign or walk up to an instrument.', Look:'Choose a plate to inspect it.',
        Talk:'Choose a plate to ask Photon about it.', Use:atGate ? 'Choose the meter to test the fitted connection.' : 'Choose the press to run a die, then compare both receipts.' }[name]);
    },'canopy-command');
    b.setAttribute('aria-label',name === 'Notebook' ? 'Field notebook' : name);
    b.append(commandIcon(doc,name));
    shortcut(b,name[0]!,add(b,'span','canopy-command-name',name));
    return b;
  });
  const output = add(rail,'div','canopy-output');
  const action = add(output,'strong','canopy-target');
  const prompt = add(output,'div','canopy-indicators');

  function selectAction(next: Verb, index: number) {
    verb = next;
    target = index;
    action.textContent = verb + ' · ' + (!atGate && index === 0 && verb === 'Look' ? 'Press plates' : names[index]);
    verbs.forEach((name,i) => actions[i]!.setAttribute('aria-pressed',String(name === verb)));
    tools.forEach(({b,command,noun},i) => {
      b.setAttribute('aria-current',String(index === i));
      const name = !atGate && i === 0 && verb === 'Look' ? 'Press plates' : names[i]!;
      const prefix = {
        Walk:'Walk to ', Talk:'Talk to Photon about ',
        Look:!atGate && i === 1 ? 'Look through the ' : 'Look at the ',
        Use:!atGate && i === 0 && !ticket.stripLoaded ? 'Use NQ strip in the ' : 'Use the ',
      };
      command.textContent = prefix[verb];
      noun.textContent = verb === 'Walk' || verb === 'Talk' || name === 'NQ strip' ? name : name.toLowerCase();
    });
  }
  function write(message: string) {
    feedback.textContent = message;
    const seen = ticket.carrierReading;
    const lamp = seen ? ticket.carrier ? 'up' : 'down' : 'unread';
    scene.dataset['carrier'] = lamp;
    scene.dataset['meter'] = ticket.passes === undefined ? 'unread' : ticket.passes ? 'pass' : 'fail';
    scene.dataset['loaded'] = String(ticket.stripLoaded);
    scene.dataset['printed'] = String(!!ticket.trace);
    scene.dataset['stamped'] = String(ticket.certified);
    fittings();
    const n = ticket.trace?.steps.length ?? 0;
    const marks = atGate ? [
      ticket.reading ? ticket.passes ? '✓ Passed' : '× Failed' : 'Untested',
      seen ? ticket.carrier ? '▲ Up' : '▬ Down' : 'Unread', 'Read slip · U 5',
    ] : [ticket.stripLoaded ? 'NQ seated' : 'Load NQ', n === 1 ? '1 observation' : n + ' observations',
      ticket.certified ? '✓ Stamped' : 'Compare'];
    tools.forEach(({mark},i) => { mark.textContent = marks[i]!; });
    if (onward) {
      onward.b.disabled = !ticket.awarded;
      onward.small.textContent = ticket.awarded ? 'O01 earned' : 'Needs O01 · Compare both receipts';
    }
    prompt.textContent = directions(ticket);
    selectAction(verb,target);
  }

  function popup(label: string, kind: string) {
    const panel = add(scene,'dialog','canopy-folio post-window');
    panel.dataset['kind'] = kind;
    panel.setAttribute('aria-label',label);
    const top = add(panel,'header','canopy-binding');
    add(top,'h2','canopy-book-label',label);
    button(top,'Close',() => panel.close(),'canopy-close');
    return panel;
  }
  function reveal(panel: HTMLDialogElement, opener: HTMLButtonElement) {
    opener.focus({preventScroll:true});
    panel.showModal();
    panel.scrollTop = 0;
  }
  function talk(opener: HTMLButtonElement) {
    const panel = popup('Photon the Firefly','speech');
    panel.onclose = () => panel.remove();
    const speech = add(panel,'div','post-speech');
    add(speech,'p','',room.photon[target]);
    if (view.mode !== 'text') {
      const portrait = add(speech,'img');
      portrait.alt = '';
      const source = import.meta.env.BASE_URL + 'assets/portraits/CH03-256.webp';
      const restore = button(speech,'Portrait unavailable · Retry', () => {
        restore.hidden = true;
        portrait.src = source + '?retry=' + crypto.randomUUID();
        panel.querySelector('button')?.focus();
      });
      restore.hidden = true;
      portrait.onerror = () => { portrait.hidden = true; restore.hidden = false; };
      portrait.onload = () => { portrait.hidden = false; };
      portrait.src = source;
    }
    reveal(panel,opener);
    speakingTube(panel,workshopCalls(atGate,target,ticket),view.mode);
  }
  function book(label: string, opener: HTMLButtonElement, fill: (left: HTMLElement,right: HTMLElement) => void) {
    const panel = popup(label,'book');
    if (walk.travel && label === 'Field notebook') bindWalkMap(panel, panel.querySelector('.canopy-binding')!, walk.travel);
    panel.onclose = () => panel.remove();
    const pages = add(panel,'div','canopy-pages');
    fill(add(pages,'section'),add(pages,'section'));
    reveal(panel,opener);
  }
  function readings(leaf: HTMLElement) {
    add(leaf,'h3','','C01 · Threshold Customs');
    add(leaf,'p','',`Attempt ${ticket.attempt} · Revision ${ticket.revision} · ${customs.bench[ticket.bench].label}`);
    add(leaf,'p','',ticket.reading ?? 'No current physical measurement.');
    add(leaf,'p','',ticket.carrierReading ?? 'Carrier indicator unread.');
  }
  function notebook(opener: HTMLButtonElement) {
    book('Field notebook',opener,(left,right) => {
      add(left,'h3','',slipTitle);
      thresholdSlip(left,walk.handover,true);
      add(left,'strong','',directions(ticket));
      if (atGate) left.append(model.closeup());
      readings(right);
      add(right,'h3','','C02 · Frame Foundry');
      add(right,'p','',ticket.stripLoaded ? 'NQ seated in the frame press.' : 'Photon’s NQ strip · 4E 51. Use the press to load the strip.');
      for (const record of ticket.trace?.steps ?? []) {
        add(right,'p','',record.stepId + ' · ' + record.reception?.reason);
      }
      add(right,'p','',ticket.certified ? 'O01 earned · Current ticket stamped.' : ticket.awarded
        ? 'O01 earned earlier · Fresh evidence needed for the current ticket.' : 'The Exchange clerk needs a stamp. Compare both receipts at the receiving ledger.');
      if (ticket.history.length) {
        const past = add(right,'details');
        add(past,'summary','','Historical readings from earlier attempts and configurations');
        for (const old of ticket.history) add(past,'p','',old);
      }
      priorLetterReadings(right,walk.earlier);
    });
  }
  function compare(opener: HTMLButtonElement) {
    const result = ticket.compare();
    if (ticket.awarded) walk.stamped();
    write(ticket.certified ? 'O01 earned · NQ appears in both. Only the intact frame passes the receiver’s check.' : result);
    book('Receiving ledger',opener,(left,right) => {
      const receipts = add(left,'div');
      receipts.setAttribute('role','region');
      receipts.setAttribute('aria-label','Compared receipts');
      add(receipts,'h3','','Compared receipts');
      const rows = add(receipts,'ol');
      for (const step of ticket.trace?.steps ?? []) {
        const rx = step.reception;
        if (!rx?.suppliedFcs || !step.capture || !rx.frame.highlight) continue;
        const mark = rx.frame.highlight.offset;
        const field = (id: string) => rx.frame.fields.find(f => f.id === id);
        const card = add(rows,'li');
        add(card,'strong','',step.stepId + ' · ' + (rx.outcome === 'drop' ? '× Dropped' : '✓ Accepted'));
        add(card,'p','',`${rx.frame.capturedOctets} captured octets · IPv4 packet ${field('ipv4')?.frameOctets} octets · NQ ${hex(step.capture.subarray(mark, mark+2)).toUpperCase()} at offset ${mark}`);
        add(card,'p','post-octets',`Padding ${field('padding')?.value}`);
        add(card,'p','post-octets',`Supplied FCS ${hex(rx.suppliedFcs)} · Calculated FCS ${hex(rx.computedFcs)}`);
      }
      if (!rows.childElementCount) add(receipts,'p','','No frame observed on this bench.');
      add(right,'h3','','O01 · ' + customs.ticket);
      add(right,'p','',result);
      readings(right);
      add(right,'p','','A matching Frame Check Sequence (FCS) is an error check. It cannot authenticate a sender, pinpoint a cable fault or guarantee a retry.');
    });
  }

  const ride = atGate ? undefined : createLinkTraceRide(scene,{ reducedMotion: () => {
    const preference = viewport?.dataset['motion'] ?? 'system';
    return preference === 'on' || (preference === 'system' && !!doc.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } });
  let inspector: ReturnType<typeof createLinkInspector> | undefined;
  let press: HTMLDialogElement | undefined;
  function operatePress(opener: HTMLButtonElement) {
    const loading = !ticket.stripLoaded;
    if (loading) ticket.loadStrip();
    write('NQ sits inside the IPv4 payload. Run both dies, then open the receiving ledger.');
    if (!press) {
      press = popup('Frame press','press');
      const face = add(press,'div','post-dies');
      face.append(model.closeup());
      const plates = add(face,'ol','post-plates');
      plates.setAttribute('aria-label','Ethernet II press plates in octets');
      for (const [name,count] of [['Destination',6],['Source',6],['Type',2],['IPv4 · NQ',40],['Padding',6],['FCS',4]] as const) {
        const plate = add(plates,'li','',name);
        add(plate,'strong','',String(count));
      }
      add(face,'p','','64 octets from destination through Frame Check Sequence (FCS). Both dies carry NQ. One nicks the last padding byte after sealing.');
      const parts = add(face,'details','post-foundry-notes');
      add(parts,'summary','','Inspect the address dies and frame size');
      add(parts,'p','','Destination then source. Each Media Access Control (MAC) address identifies an interface in this exercise.');
      const addresses = [['Destination',foundry.frame.destination],['Source',foundry.frame.source]] as const;
      for (const [name,address] of addresses) {
        const line = add(parts,'p','post-octets',name + ' · ');
        add(line,'code','',address);
      }
      const readings = add(parts,'details');
      add(readings,'summary','','Read addresses by octet');
      for (const [name,address] of addresses) {
        const octets = address.split(' ').map(byte => byte.toUpperCase().split('').join(' ')).join(', ');
        add(readings,'p','post-octets',name + ' · ' + octets);
      }
      add(parts,'p','','EtherType 08 00 identifies Internet Protocol version 4 (IPv4). The preamble and start delimiter precede the counted frame. The gap between transmissions is time.');
      add(parts,'p','','The maximum transmission unit (MTU) here is 1,500 payload octets. That gives 1,518 octets from destination through FCS, or 1,522 with one virtual local area network (VLAN) tag. Larger frames need support across the declared path.');
      const consoleHost = add(face,'div','post-levers');
      const retryAttempt = button(face,'Start a fresh Foundry attempt', () => {
        press?.close();
        ticket.retry();
        walk.to(customs.id);
      });
      retryAttempt.hidden = true;
      const specimens: Specimen[] = ['intact','damaged'];
      const labels = { intact:'Send intact letter', damaged:'Send nicked twin' };
      if (ticket.carrier) {
        inspector = createLinkInspector(consoleHost,{
          initialTrace:ticket.trace,
          predictions:[{label:'Receipt desk',portIds:['spec002:receipt-desk']},{label:'No egress',portIds:[]}],
          sends:specimens.map(key => ({ label:labels[key], send:() => {
            const result = ticket.send(key)!;
            retryAttempt.hidden = result.kind !== 'authoring-error';
            const observed = result.kind === 'link-trace' && result.steps.at(-1)?.reception;
            if (observed) stationSound(scene,observed.outcome === 'drop' ? 'basket-clatter' : 'forme-drops');
            write(result.kind === 'authoring-error' ? 'The press could not record this send. Try the other specimen or start a fresh Foundry attempt at Customs.'
              : 'Inspect the frame ride or compare both seals at the receiving ledger.');
            return result;
          }})),
        });
      } else {
        const reading = add(face,'p');
        reading.setAttribute('role','status');
        for (const key of specimens) button(consoleHost,labels[key],() => {
          reading.textContent = 'No reception at the Foundry. Carrier is down. FCS unobserved. Return to Customs to repair the bench.';
          write(reading.textContent);
        });
      }
    }
    reveal(press,opener);
    if (loading && ticket.stripLoaded) stationSound(scene,'tailor-snip');
  }
  function interact(index: number,opener: HTMLButtonElement) {
    selectAction(verb,index);
    if (verb === 'Walk') {
      actor.dataset['position'] = String(index);
      write('You reach the ' + names[index]!.toLowerCase() + '.');
    } else if (verb === 'Talk') {
      talk(opener);
    } else if (atGate) {
      if (index === 0) write(verb === 'Use' ? ticket.measure() : 'Meter fitted with ' + customs.bench[ticket.bench].label.toLowerCase() + '. Use the meter to test the physical path.');
      if (index === 1) write(ticket.lookCarrier());
      if (index === 2 && verb === 'Use') {
        book(slipTitle,opener,(left,right) => {
          thresholdSlip(left,walk.handover);
          readings(right);
          yardReceipts(right,ticket);
          add(right,'strong','',directions(ticket));
        });
        if (walk.handover) stationSound(scene,'seal-thump');
      } else if (index === 2) {
        write('Photon rolls out the Threshold strip. Two octets, 4E 51. Use the strip to open its slip. The strip alone has no frame seal.');
        stationSound(scene,'strip-rolls-out');
      }
    } else if (index === 0) {
      if (verb === 'Use') operatePress(opener);
      else write('Two address plates, type, 40 octets of IPv4, six of padding and four of FCS. Use the press to load NQ.');
    } else if (index === 1) {
      if (!ticket.trace) { write('The drum is empty. Use the press to send a frame first.'); return; }
      opener.focus({preventScroll:true});
      ride?.open(ticket.trace);
    } else compare(opener);
  }

  scene.onkeydown = event => {
    const panel = scene.querySelector<HTMLElement>('dialog[open]');
    if (panel) { containWindowTab(event,panel); return; }
    if (!isPlainShortcut(event) || !(event.target instanceof Element) || isEditingControl(event.target)
      || scene.closest('[hidden],[inert]') || !scene.isConnected) return;
    const b = shortcuts.get(event.key.toUpperCase());
    if (!b || b.disabled) return;
    event.preventDefault();
    b.focus();
    b.click();
    if (doc.activeElement === b) b.scrollIntoView({block:'nearest'});
  };
  draw();
  write(atGate ? 'Photon slides NQ through the grille. Can both letters cross the yard intact?' : 'Both dies stamp the same letter. Will the receiver accept them both?');
  title.focus();
  return () => {
    model.dispose();
    ride?.dispose();
    inspector?.dispose();
    scene.querySelectorAll('dialog[open]').forEach(panel => (panel as HTMLDialogElement).close());
    scene.remove();
  };
}
