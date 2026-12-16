// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { stationSound } from '../presentation/city-sounds';
import room from '../../content/spec002/rooms/C03.json';
import type { createAddressExchange } from '../domain/address-exchange';
import { createBellClerk } from '../state/bell-clerk';
import { createExchangeAssistance, exchangeHintLevels } from '../state/exchange-hints';
import type { ExchangeNotebook } from '../state/exchange-journal';
import { createExchangeNotebook } from '../state/notebook';
import type { CityRun } from '../state/types';
import { containWindowTab, isEditingControl, isPlainShortcut } from './accessibility';
import { mountPractice } from './city-practice';
import { commandIcon, etchedTravellers } from './canopy-etching';
import { bindWalkMap } from './city-map-page';
import { cityKey, cityPassages, routeKey, type CityTravel } from './city-passages';
import { mountIronModel } from './iron-model';
import type { NeighborDelivery } from '../state/neighbor-delivery';
import { deliveryDesk, deliveryNotebook } from './delivery-instrument';
import { letterMark } from './delivery-engraving';
import { exchangeHall } from './exchange-etching';
import { benchParts, envelopeLens, local, registerBench } from './exchange-instruments';
import { createBellNotebookView } from './exchange-notebook';
import { createLinkInspector } from './link-inspector';
import { createLinkTraceRide } from './link-trace-ride';
import skyline from './iron-skyline.svg?url';
import { canopyImage } from './canopy-art-index';
import { loadSpeaker } from './city-paintings';
import { exchangeProps } from './workshop-props';
import { speakingTube } from './speaking-tube';
import { exchangeCalls } from './station-dialogue';
import './brass-exchange.css';

type Exchange = ReturnType<typeof createAddressExchange>;
const verbs = ['Walk', 'Look', 'Talk', 'Use'] as const;
const instruments = ['Letter bells', 'Envelope bench', 'Clock & register'] as const;
const labels = ['A', 'B', 'Dyers', 'Quiet', 'Trunk'];

export function mountAddressExchange(host: HTMLElement, exchange: Exchange, returnToFoundry: () => void,
  notes: ExchangeNotebook = createExchangeNotebook(exchange), assistance = createExchangeAssistance(), travel?: CityTravel,
  clerk = createBellClerk(exchange), stamp?: () => CityRun | undefined, delivery?: NeighborDelivery) {
  const doc = host.ownerDocument, { element, button, update, disclosure, ports } = benchParts(doc);
  const addressKey = () => benchParts(doc).octets([room.stations.A.mac, room.stations.B.mac]);
  const scene = element('article', '', 'iron-room brass-exchange');
  scene.dataset['station'] = room.id;
  const title = element('h1', room.name, 'brass-name');
  title.tabIndex = -1;
  const stage = element('div', '', 'brass-stage'), art = element('div', '', 'brass-art');
  art.setAttribute('aria-hidden','true');
  const sky = element('img'), actors = etchedTravellers(doc), hall = exchangeHall(doc);
  sky.alt = '';
  actors.classList.add('brass-travellers');
  art.append(sky,hall,actors);
  const view = travel?.view ?? { mode: 'illustrated' };
  const dial = element('label','Scene ', 'brass-dial'), mode = element('select');
  for (const [value,label] of [['illustrated','Illustrated'],['low','Low detail'],['text','Text scene']] as const) {
    const option = element('option', label);
    option.value = value;
    mode.append(option);
  }
  mode.value = view.mode;
  dial.append(mode);
  const retry = button('Skyline unavailable · Retry', () => {
    retry.hidden = true;
    sky.src = new URL(skyline, doc.baseURI).href + '?retry=' + crypto.randomUUID();
    mode.focus();
  });
  retry.className = 'brass-retry';
  retry.hidden = true;
  sky.onerror = () => { sky.hidden = true; retry.hidden = false; };
  sky.onload = () => { sky.hidden = false; retry.hidden = true; };
  const recast = button('Model unavailable · Retry', () => {
    recast.hidden = true;
    model.retry();
    mode.focus();
  });
  recast.className = 'iron-recast';
  recast.hidden = true;
  const model = mountIronModel(art, 'C03', () => { recast.hidden = false; });
  let propReadings: Record<string, boolean> = {};
  function fittings() {
    const switches = { ...propReadings };
    Array.from(doors.children).forEach((door,i) => {
      const lamp = door.getAttribute('data-lamp');
      switches['in_' + i] = lamp === 'in';
      switches['out_' + i] = lamp === 'out';
    });
    model.draw({ mode:view.mode, walk: actors.dataset['place'] ?? 'entry', switches });
  }
  function draw() {
    view.mode = mode.value;
    scene.dataset['mode'] = view.mode;
    if (view.mode === 'illustrated' && !sky.hasAttribute('src')) sky.src = skyline;
    art.hidden = view.mode === 'text';
    fittings();
  }
  mode.onchange = draw;
  const doors = element('ul', '', 'brass-doors');
  doors.setAttribute('aria-label','Exchange doors');
  const rail = element('div', '', 'canopy-rail');
  const commands = element('div', '', 'canopy-commands');
  commands.setAttribute('role','group');
  commands.setAttribute('aria-label','Actions');
  const output = element('div', '', 'canopy-output');
  output.setAttribute('role','status');
  output.setAttribute('aria-atomic','true');
  const target = element('strong', '', 'canopy-target'), message = element('div','','canopy-indicators');
  output.append(target,message);
  rail.append(commands,output);
  const panel = element('dialog','','canopy-folio brass-panel');
  const binding = element('div','','canopy-binding');
  const heading = element('h2','','canopy-book-label');
  const close = button('Close', () => panel.close());
  const body = element('div','','brass-sheet');
  const status = update('Bell stamp');
  status.className = 'brass-tally';
  binding.append(heading,status,close);
  const mapTab = travel && bindWalkMap(panel, binding, travel);
  panel.append(binding,body);

  let awarded = travel?.run.completedObjectiveIds.includes('spec002:O02') ?? false;
  let exits = travel ? cityPassages(doc,travel) : element('nav','','city-passages');
  if (!travel) exits.append(button('Walk to Frame Foundry',returnToFoundry));
  let verb: typeof verbs[number] = 'Use', selected = 0;
  const ticket = button('', () => openBook(ticket));
  ticket.className = 'brass-ticket';
  const actions = [...verbs,'Notebook' as const].map(name => {
    const control = button('', () => {
      if (name === 'Notebook') { openBook(control); return; }
      verb = name;
      write({
        Walk: 'Pick a bench to walk to, or choose a street sign.',
        Look: 'Choose an instrument to read its plate.',
        Talk: 'Choose a bench to ask the Switchmaster.',
        Use: 'Choose the bells, envelope bench or register.',
      }[name]);
    });
    control.className = 'canopy-command';
    control.setAttribute('aria-label', name === 'Notebook' ? 'Field notebook' : name);
    const label = element('span',name,'canopy-command-name');
    control.append(commandIcon(doc,name),label);
    cityKey(control,name[0]!,label);
    commands.append(control);
    return control;
  });
  const instrumentsHost = element('div','','brass-instruments');
  const tools = instruments.map((label,i) => {
    const control = button(label + ' ', () => {
      selected = i;
      write(prompt());
      if (verb === 'Walk') {
        actors.dataset['place'] = String(i);
        fittings();
        write('You reach the ' + label.toLowerCase() + '. Choose Use to work here.');
      } else if (verb === 'Talk') talk(control);
      else if (verb === 'Look') look(control);
      else [bells,envelope,register][i]!(control);
    });
    control.onfocus = control.onpointerenter = () => {
      selected = i;
      target.textContent = verb + ' · ' + label;
    };
    cityKey(control, String(i+4));
    instrumentsHost.append(control);
    return control;
  });
  const post = button('Neighbor delivery ', () => {
    if (!delivery || panel.open) return;
    verb = 'Use';
    write('Read the Exchange register for the runner.');
    target.textContent = 'Use · Neighbor delivery';
    show(post,'Neighbor delivery','delivery',...deliveryDesk(doc,delivery,view.mode));
  });
  post.className = 'brass-post';
  post.prepend(letterMark(doc));
  post.setAttribute('aria-haspopup','dialog');
  cityKey(post,'D');
  stage.append(art,title,dial,retry,recast,ticket,doors,instrumentsHost);
  if (delivery) stage.append(post);
  const practice = mountPractice(scene,stage,'sort');
  stage.append(exits);
  scene.append(stage,rail,panel);
  host.replaceChildren(scene);

  function write(text: string) {
    verbs.forEach((name,i) => actions[i]!.setAttribute('aria-pressed', String(name === verb)));
    target.textContent = verb + ' · ' + instruments[selected];
    message.textContent = text;
    tools.forEach((tool,i) => tool.setAttribute('aria-label', verb + ' · ' + instruments[i]));
  }
  function prompt() {
    const work = clerk.ticket();
    if (awarded) return 'O02 stamped. Both district walks are open.';
    if (!work.cold) return exchange.current.trace ? 'To predict from empty, start a fresh Exchange attempt at the bells.'
      : 'Predict from empty, then ring A’s bell. Earn O02 to open both districts.';
    if (!work.hasReply) return 'Ring B’s bell to send a reply to A.';
    if (!work.inspected) return 'Inspect B’s reply on the envelope bench.';
    if (!work.warm) return 'Predict the learned delivery, then ring A’s bell again.';
    return 'At the register, explain step 4 on The shared segment or step 3 on The tenth tick.';
  }
  const notebook = createBellNotebookView(doc,notes);
  const goals = element('ul');
  function refresh() {
    const work = clerk.ticket();
    if (travel && work.ready && !awarded) {
      const run = stamp?.();
      if (run?.completedObjectiveIds.includes('spec002:O02')) {
        awarded = true;
        const nav = cityPassages(doc, { ...travel, run });
        exits.replaceWith(nav);
        exits = nav;
      }
    }
    const tasks = [
      [work.cold, 'Predict A to B from an empty register.'],
      [work.inspected, 'Send B to A and inspect the reply envelope.'],
      [work.warm, 'Predict A to B again with B learned.'],
      [work.identified, 'Explain a same-port or aged-out delivery on the clockwork mirror.'],
    ] as const;
    goals.replaceChildren(...tasks.map(([done,text]) => element('li',(done ? '✓ ' : '○ ') + text)));
    ticket.textContent = awarded ? 'O02 · Stamped' : 'O02 · ' + tasks.filter(([done]) => done).length + ' of 4';
    status.textContent = prompt();
    write(prompt());
    const latest = exchange.current.trace?.steps.at(-1);
    propReadings = exchangeProps(latest, clerk);
    doors.replaceChildren();
    Object.keys(room.doors).forEach((port,i) => {
      const direction = latest?.ingressPortId === port ? 'in' : latest?.egress.some(copy => copy.portId === port) ? 'out' : 'idle';
      const item = element('li', local(port) + ' · ' + labels[i]);
      item.append(element('span', direction === 'in' ? '↓ In' : direction === 'out' ? '↑ Copy' : latest ? '— Quiet' : '· Ready'));
      item.dataset['lamp'] = direction;
      doors.append(item);
      hall.querySelectorAll<SVGElement>('.brass-glass')[i]!.dataset['lamp'] = direction;
    });
    fittings();
    notebook.refresh(exchange.context);
  }
  const ride = createLinkTraceRide(scene);
  const rideButton = button('Look through the frame ride', () => {
    const trace = exchange.current.trace;
    if (trace) { rideButton.focus(); ride.open(trace); }
  });
  const hints = element('section');
  hints.setAttribute('aria-label','Exchange hints');
  const answer = update('Requested hint');
  const history = disclosure('Assistance history'), uses = element('ol');
  history.append(uses);
  function showAssistance() {
    uses.replaceChildren(...assistance.history.map(use => {
      const when = use.attempt === exchange.context.attempt ? 'Current' : 'Earlier';
      const kind = exchangeHintLevels.find(item => item.level === use.level)!;
      return element('li', when + ' attempt ' + use.attempt + ' · ' + kind.label);
    }));
    history.hidden = !uses.childElementCount;
  }
  hints.append(element('h3','Exchange hints'));
  for (const { key,label } of exchangeHintLevels) {
    hints.append(button('Show ' + label.toLowerCase(), () => {
      answer.textContent = assistance.reveal(key,exchange.context.attempt);
      showAssistance();
    }));
  }
  hints.append(answer,history);
  showAssistance();

  let release: (() => void) | undefined;
  function show(opener: HTMLButtonElement, label: string, kind: string, ...content: HTMLElement[]) {
    if (panel.open || !scene.isConnected || scene.closest('[hidden],[inert]')) return;
    panel.querySelector('.speaking-tube')?.remove(); // A native close event may still be queued.
    panel.dataset['kind'] = kind;
    if (mapTab) mapTab.hidden = kind !== 'book';
    panel.setAttribute('aria-label', label);
    heading.textContent = label;
    status.setAttribute('aria-label', kind === 'delivery' ? 'Delivery assignment' : 'Bell stamp');
    status.textContent = kind === 'delivery' ? 'Optional · Five lost parcels' : prompt();
    body.replaceChildren(...content);
    opener.focus();
    panel.showModal();
    panel.scrollTop = 0;
  }
  panel.onclose = () => {
    if (!panel.open) {
      if (panel.dataset['kind'] === 'delivery') write(prompt());
      release?.();
      release = undefined;
    }
  };
  function openBook(opener: HTMLButtonElement) {
    const pages = element('div','','canopy-pages');
    const first = element('section');
    first.append(element('h3', 'O02 · Find the address behind the bell'));
    if (awarded) first.append(element('p','O02 stamp earned. The checks below track this practice attempt.'));
    first.append(goals, element('p','Exchange attempt ' + exchange.context.attempt + ' · Configuration ' + exchange.context.configurationRevision));
    if (delivery) deliveryNotebook(first,delivery);
    first.append(addressKey(), notebook.preparation, hints);
    pages.append(first,notebook.section);
    show(opener,'Field notebook','book',pages);
  }
  const plates = [
    room.description + ' The first ring is tick 0. Each later ring advances one tick.',
    'Open the captured letter. Switch between incoming and outgoing wire copies. Read the destination on each envelope and the Internet Protocol address inside.',
    'Try a shared segment, a station move, a ten-tick lifetime or a learning port. Compare before and after at each tick.',
  ];
  function look(opener: HTMLButtonElement) {
    const plate = element('section');
    plate.append(element('p',plates[selected]),ports(),element('p',
      'A MAC is a media access control address. The forwarding database (FDB) pairs an address and virtual LAN (VLAN) with a port. A frame check sequence (FCS) tests integrity.'));
    show(opener,instruments[selected]!,'plate',plate);
  }
  function talk(opener: HTMLButtonElement) {
    const portrait = canopyImage('switchmaster');
    const words = element('section');
    words.append(element('h3',instruments[selected]),element('p',plates[selected]),
      element('p','“A letter tells me where its sender is. A name on the front only tells me where to look.”'), hints);
    const picture = element('img','','brass-portrait');
    picture.alt = '';
    const retryPortrait = element('button', 'Portrait unavailable · Retry');
    retryPortrait.type = 'button';
    if (view.mode !== 'text') loadSpeaker(picture, portrait, retryPortrait, close);
    else picture.hidden = retryPortrait.hidden = true;
    show(opener,'The Switchmaster','speech',picture,retryPortrait,words);
    speakingTube(panel,exchangeCalls(selected),view.mode);
  }

  const consoleHost = element('div','','brass-console');
  let inspector: ReturnType<typeof createLinkInspector> | undefined;
  const retryAttempt = button('Start a fresh Exchange attempt', () => {
    clerk.retry();
    answer.textContent = '';
    showAssistance();
    mountConsole();
    refresh();
    close.focus();
    panel.scrollTop = 0;
  });
  function mountConsole() {
    inspector?.dispose();
    inspector = createLinkInspector(consoleHost, {
      initialTrace: exchange.current.trace,
      predictions: [
        { label: 'Predict p1 only', portIds: ['spec002:p1'] },
        { label: 'Predict p2 only', portIds: ['spec002:p2'] },
        { label: 'Predict p2 and p5', portIds: ['spec002:p2','spec002:p5'] },
      ],
      sends: (['A','B'] as const).map(sender => ({
        label: sender === 'A' ? 'Send A to B' : 'Send B to A',
        send(prediction) {
          const result = exchange.send(sender,prediction);
          if (result.kind === 'link-trace') stationSound(scene,'ingress-peal');
          retryAttempt.disabled = rideButton.disabled = !exchange.current.trace;
          refresh();
          return result;
        },
      })),
    });
    const receipt = inspector.element.querySelector('section');
    if (receipt) receipt.tabIndex = 0;
    retryAttempt.disabled = rideButton.disabled = !exchange.current.trace;
  }
  function bells(opener: HTMLButtonElement) {
    const tray = element('div','','brass-tools');
    tray.append(rideButton,retryAttempt);
    const directions = element('p', 'A · p1 · ' + room.stations.A.mac + '   →   B · p2 · ' + room.stations.B.mac
      + '. Both in VLAN 10. A ring advances one tick after tick 0.');
    show(opener,'Letter bells','bells',directions,ports(),consoleHost,tray,addressKey());
  }
  function envelope(opener: HTMLButtonElement) {
    const steps = exchange.current.trace?.steps;
    if (!steps?.length) {
      show(opener,'Envelope bench','plate',element('p','No letter yet. Use the letter bells to send from A, then reply from B.'));
      return;
    }
    const { bench,inspect } = envelopeLens(doc);
    const selection = element('select');
    const label = element('label','Bell receipt ');
    label.append(selection);
    for (const step of steps) selection.append(element('option', 'Tick ' + step.tick + ' · ' + step.stepId));
    const replyButton = button('Inspect reply', () => {
      const reply = clerk.inspectReply();
      if (reply) {
        selection.selectedIndex = reply.traceIndex;
        inspect(reply);
        refresh();
        bench.focus({ preventScroll: true });
        panel.scrollTop = 0;
      }
    });
    replyButton.disabled = !clerk.ticket().hasReply;
    const tray = element('div','','brass-tools');
    tray.append(label,replyButton,rideButton);
    selection.selectedIndex = steps.length - 1;
    selection.onchange = () => inspect(steps[selection.selectedIndex]!);
    bench.tabIndex = -1;
    inspect(steps.at(-1)!);
    show(opener,'Envelope bench','letter',tray,model.closeup(),bench,addressKey());
  }
  function register(opener: HTMLButtonElement) {
    const plate = registerBench(doc,clerk,refresh);
    release = plate.dispose;
    show(opener,'Clock & register','clock',plate.bench);
  }
  scene.onkeydown = event => {
    if (scene.querySelector('dialog[open][aria-label="Frame ride"]')) return;
    if (panel.open) { containWindowTab(event,panel); return; }
    if (!isPlainShortcut(event) || !(event.target instanceof Element) || isEditingControl(event.target)
      || scene.closest('[hidden],[inert]') || !scene.isConnected) return;
    const key = event.key.toUpperCase();
    const control = [...actions,...tools,practice,...(delivery ? [post] : [])].find(el => el.getAttribute('aria-keyshortcuts') === key);
    if (!control) { routeKey(exits,event); return; }
    event.preventDefault();
    control.focus();
    control.click();
    if (doc.activeElement === control) control.scrollIntoView({ block: 'nearest' });
  };
  mountConsole();
  refresh();
  draw();
  title.focus();
  return () => {
    if (panel.open) panel.close();
    release?.();
    inspector?.dispose();
    model.dispose();
    ride.dispose();
    scene.remove();
  };
}
