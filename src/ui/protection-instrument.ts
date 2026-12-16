// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import quest from '../../content/spec002/quests/protection-desk.json';
import type { ProtectionFile } from '../domain/protection-desk';
import { residents } from '../state/city-companions';
import type { ProtectionDesk } from '../state/protection-desk';
import { addCameo } from './resident-portraits';
import { benchParts } from './exchange-instruments';
import { protectionGlass } from './protection-glass';
import './guard-instrument.css';
import './protection-instrument.css';

const inspector = residents.find(person => person.id === quest.speakerId)!;
type Records = NonNullable<ReturnType<ProtectionDesk['read']>>;
type Options = Record<string,string>;
type Dial = [name:string,label:string,options:Options];

function questions(card: ProtectionFile): Dial[] {
  if (card.kind === 'admission') return [
    ['source','Port security',{ permitted:'Permit this source', 'drop-restrict-port-up':'Drop frame · port stays up', disabled:'Shut the port down' }],
    ['ordinaryDataAtControlledPort','802.1X data',{ admitted:'Admitted', withheld:'Withheld', 'insufficient-evidence':'Insufficient evidence' }],
    ['person','Person known?',{ 'secure-mac':'Yes, from the secure MAC', session:'Yes, from the session', unestablished:'Unestablished' }],
  ];
  if (card.kind === 'inspection') return [
    ['disposition','DAI decision',{ permit:'Permit after check', drop:'Drop', 'insufficient-evidence':'Insufficient evidence', 'pass-without-inspection':'Pass without inspection' }],
    ['basis','Deciding record',{ press:'Current DHCP binding', pressPermit:'Matching ARP ACL', 'no-applicable-permit':'No applicable permit', 'acl-page-unavailable':'ACL page unavailable', 'ingress-trust':'Trusted ingress', ticket:'Inventory ticket alone' }],
    ['response','Next step',{ 'record-local-check':'Record the local check', 'request-approved-policy':'Request approved static policy',
      'request-binding':'Request a current binding', 'request-vlan-acl':'Obtain missing VLAN ACL page',
      'request-asset-ticket':'Obtain the asset ticket', 'record-trust':'Record trust only' }],
  ];
  const { start,end } = card.records.counters;
  const options = Object.fromEntries([0,start,end,end-start].map(n=>[String(n),String(n)]));
  return [
    ['trail','Paper trail',{ 'tap-fdb-cache':'Mirror and MAC table agree', 'cache-fdb-tap':'Cache and MAC table agree', 'same':'All three agree' }],
    ['inputErrorDelta','New errors',options],
    ['destinationReceipt','Quay receipt',{ received:'Confirmed delivery', lost:'Confirmed loss', unobserved:'Unobserved' }],
    ['cause','Who and why?',{ 'proved-arp':'The sender caused the errors', 'insufficient-evidence':'Insufficient evidence' }],
  ];
}

function explanation(card: ProtectionFile) {
  if (card.kind === 'admission') {
    const source = card.answer.source === 'permitted' ? 'The source matches stamp-1’s secure MAC.'
      : 'The list is full. Restrict drops this frame and leaves stamp-1 up.';
    const access = card.session === null ? 'The missing seal-2 record leaves data admission unknown.'
      : card.session === 'authenticated-authorized' ? 'The 802.1X record admits ordinary data at seal-2.'
      : 'While authorization is pending, seal-2 withholds ordinary data.';
    return source + ' ' + access + ' Neither exhibit identifies a person.';
  }
  if (card.kind === 'witnesses') return 'The Hall learned the source it saw. The Quay’s older cache differs. ' +
    'The ' + card.answer.inputErrorDelta + ' new errors identify no sender or cause. Request a Quay receipt, a fresh cache page and a frame-specific diagnostic.';
  if (card.trust === 'trusted') return 'DAI lets the ARP pass here without validating the mapping. Record the trust setting only.';
  if (card.missing) return 'The approved static Press may have a permit. Obtain the VLAN 20 ACL page before claiming a permit or a drop.';
  if (card.answer.basis === 'pressPermit') return 'The VLAN 20 ARP ACL permits the Press by IP and MAC. A static host can have no DHCP lease.';
  if (card.answer.basis === 'press') return 'The unexpired DHCP binding matches the IP, MAC, VLAN and port. It supplies the local check.';
  if (!card.ticket) return 'The complete registers explain the drop. Ask for the asset ticket to learn how the address was assigned.';
  if (card.ticket.assignment === 'approved-static') {
    const reason = card.acl ? 'The VLAN ' + card.acl.appliedVid + ' permit does not apply here.' : 'Neither register authorizes this arrival.';
    return 'The Press is a legitimate static host. ' + reason + ' Request approved VLAN 20 ARP policy for it.';
  }
  const reason = card.binding && card.binding.vid !== card.arp.vid ? 'The lease belongs to another VLAN.'
    : card.binding && card.binding.mac !== card.arp.senderMac ? 'The lease names another MAC.' : 'The binding does not cover this arrival.';
  return reason + ' Request a current binding for this VLAN and port. A drop alone proves no hostile intent.';
}

function hint(card: ProtectionFile, level: number) {
  if (level === 3) {
    const answer: Record<string,string> = card.answer;
    return questions(card).map(([key,label,options])=>label + ' · ' + options[answer[key]!]).join('. ') + '. ' + explanation(card);
  }
  if (card.kind === 'admission') return level === 1
    ? 'Use one record per door. Match the source on stamp-1. Read the separate session on seal-2.'
    : 'The frame ends in ' + card.mac.slice(-2) + '. The secure list ends in ' + card.listed.slice(-2) + '. Compare every pair. Then look for actual authorization.';
  if (card.kind === 'witnesses') return level === 1
    ? 'Read each observer’s name, time and MAC. Count the change over the interval. Look for a receipt from the destination.'
    : 'The Hall heard the claim at ' + card.records.tap.sec + ' s. The Quay page is ' +
      (card.records.tap.sec-card.records.cache.sec) + ' seconds older. It cannot report the fate of that later letter.';
  if (level === 1) return 'Read ingress trust, then look for an applicable VLAN permit or a current binding. Use the ticket to decide what to request.';
  if (card.trust === 'trusted') return 'On a trusted entrance this profile skips DAI validation. Distinguish a pass from a checked permit.';
  if (card.missing) return 'The empty binding page is present. The ARP permit page is missing. Only one of those pages tells you it contains zero rows.';
  if (card.acl) return 'The permit covers VLAN ' + card.acl.appliedVid + '. The claim arrived on VLAN ' + card.arp.vid + '. Compare the addresses too.';
  if (card.binding) return 'Compare ' + card.binding.port + ' in VLAN ' + card.binding.vid + ' with ' + card.arp.ingress +
    ' in VLAN ' + card.arp.vid + '. An address match alone is insufficient.';
  return 'Both registers are present and empty. The ticket tells you what the Press needs next, if the ticket is available.';
}

function showRecord(sheet: HTMLElement, guide: HTMLDetailsElement, card: ProtectionFile, mode: string) {
  const { element,octets } = benchParts(sheet.ownerDocument);
  const addresses: string[] = [];
  const row = (title: string, text: string) => {
    const entry = element('p');
    entry.append(element('b',title + ' · '), text);
    sheet.append(entry);
  };
  const notes: string[] = [];
  sheet.replaceChildren();
  const heading = card.kind === 'admission' ? 'Port security and 802.1X' : card.kind === 'inspection' ? 'Dynamic ARP Inspection' : 'Four witnesses';
  sheet.append(element('h3',heading));
  if (mode === 'illustrated') sheet.append(protectionGlass(sheet.ownerDocument,card));
  const stamp = 'Hall · VLAN 20 · ';
  if (card.kind === 'admission') {
    addresses.push(card.mac,card.listed);
    sheet.append(element('p',stamp+'two independent ports','watch-mark'));
    row('Frame source',card.mac);
    row('stamp-1','Restrict · secure list 1 of 1 · ' + card.listed);
    row('seal-2','Single-host 802.1X · ' + (card.session === null ? 'Session page unavailable'
      : card.session === 'authenticated-authorized' ? 'Authenticated and authorized' : 'Authenticating · unauthorized'));
    notes.push('One source fits the secure list. In restrict mode an unlisted source at capacity loses the frame. The port remains up.',
      'The separate 802.1X port requires a successful session for ordinary data. There is no guest or voice exception here. A pending session differs from an unavailable record. Neither file names a person.');
  } else if (card.kind === 'inspection') {
    const { arp,ticket,binding,acl } = card;
    addresses.push(arp.senderMac);
    if (binding) addresses.push(binding.mac);
    if (acl) addresses.push(acl.permitMac);
    sheet.append(element('p',stamp+arp.ingress+' · '+card.trust+' · '+card.tick+' s','watch-mark'));
    row('ARP sender',arp.senderIp+' · '+arp.senderMac);
    row('Asset ticket',ticket ? 'Press · ' + (ticket.assignment === 'approved-static' ? 'approved static host' : 'DHCP client')
      + ' · same port, VLAN and addresses' : 'Unavailable');
    row('DHCP snooping',binding ? binding.ip + ' · ' + binding.mac + ' · VLAN ' + binding.vid + ' · ' + binding.port + ' · expires at ' + binding.expiresSec + ' s' : 'Empty register');
    row('ARP ACL',card.missing ? 'Page unavailable' : acl ? 'Permit in VLAN ' + acl.appliedVid + ' · ' + acl.permitIp + ' · ' + acl.permitMac : 'Empty permit list');
    notes.push('Dynamic ARP Inspection (DAI) is active on VLAN 20. This switch checks Address Resolution Protocol (ARP) claims on untrusted arrivals. Trusted arrivals bypass this check. All other checks pass in these files.',
      'Read the ARP access control list (ACL) first. A permit must match the VLAN, Internet Protocol (IP) address and MAC. On an implicit miss this profile checks the Dynamic Host Configuration Protocol (DHCP) snooping register for a current binding with matching IP, MAC, VLAN and port.',
      'A complete inspection with no applicable permit or current binding drops the ARP. A missing policy page leaves the decision open. A static host can use an approved ARP ACL without a lease. An asset ticket describes the assignment. It cannot authorize a frame.');
  } else {
    const { tap,fdb,cache,counters } = card.records;
    addresses.push(tap.senderMac,fdb.mac,cache.mac);
    sheet.append(element('p','VLAN '+tap.vid+' · '+tap.frame+' · input observations','watch-mark'));
    row('Hall mirror',tap.port+' · '+tap.sec+' s · '+tap.senderIp+' claims '+tap.senderMac);
    row('Hall MAC table',fdb.port+' · '+fdb.sec+' s · dynamic · '+fdb.mac);
    row('Quay ARP cache',cache.port+' · '+cache.sec+' s · '+cache.ip+' → '+cache.mac);
    row('Hall input errors',counters.port+' · '+counters.start+' at '+counters.startSec+' s → '+counters.end+' at '+counters.endSec+' s');
    notes.push('Read-only IOS-style exhibits for VLAN 20. The ingress mirror at the Hall captures a sender’s Address Resolution Protocol (ARP) claim. Compare the switch’s forwarding database with a host’s earlier cache.',
      'Hall · show mac address-table · '+fdb.port+' at '+fdb.sec+' s · '+fdb.mac+' learned dynamically.',
      'Quay · show ip arp · '+cache.port+' at '+cache.sec+' s · '+cache.ip+' mapped to '+cache.mac+'.',
      'Hall · show interfaces · '+counters.port+' at '+counters.startSec+' and '+counters.endSec+' s · input errors '+counters.start+' and '+counters.end+'.',
      'A changing cache can prompt a check for ARP spoofing. Excess learned addresses can prompt a check for MAC flooding. Unexpected VLAN traffic warrants a fresh trace. Each symptom has several possible causes.');
  }
  guide.open = false;
  guide.replaceChildren(element('summary','Read the field guide'),element('p',quest.platform+' · authored snapshots · revision '+quest.revision+'.'),
    ...notes.map(note=>element('p',note)),octets(addresses));
}

const tally = (records: Records) => records.filter(r=>r.attempt).length+' of '+records.length+' filed';

export function inspectorDesk(desk: ProtectionDesk) {
  let selected: string | undefined;
  function notebook(parent: HTMLElement) {
    const records = desk.read();
    if (!records) return;
    const { element,disclosure } = benchParts(parent.ownerDocument);
    const notes = element('div','','protection-notes');
    notes.tabIndex = 0;
    notes.setAttribute('role','region');
    notes.setAttribute('aria-label','Protection notes');
    notes.append(element('h3','Protection desk · P'),element('p','Optional · '+tally(records)+'. Separate from the hearing.'));
    for (const [kind,title] of Object.entries({ admission:'Two doors', inspection:'ARP inspection', witnesses:'Four witnesses' })) {
      const group = records.filter(r=>r.card.kind===kind);
      if (!group.some(r=>r.attempt || r.hints.length)) continue;
      const leaf = disclosure(title+' · '+tally(group));
      for (const { card,attempt,hints } of group) {
        if (attempt) leaf.append(element('h4',card.title+' · attempt '+attempt),element('p',explanation(card)));
        for (const use of hints) leaf.append(element('p',card.title+' · '+['Method','Worked step','Solution'][use.level-1]+' · attempt '+use.attempt));
      }
      notes.append(leaf);
    }
    parent.append(notes);
  }
  function open(panel: HTMLDialogElement, mode: string) {
    const { element,button,disclosure,update } = benchParts(panel.ownerDocument);
    const records = desk.read();
    if (!records) {
      panel.append(element('p','The Hall needs a corrected case file. Nothing was filed. Close the desk to return.'));
      return;
    }
    const spread = element('div','','watch-desk protection-roll');
    const left = element('div','','watch-roll'), right = element('div','','watch-stamp');
    spread.append(left,right);
    panel.append(spread);
    const sheet = element('section','','watch-sheet'), guide = disclosure('Read the field guide');
    sheet.setAttribute('aria-live','polite');
    sheet.setAttribute('aria-atomic','true');
    const cameo = element('div','','watch-speaker'), words = element('div'), speech = element('p');
    if (mode !== 'text') addCameo(cameo,inspector);
    words.append(element('h3',inspector.name),speech);
    cameo.append(words);
    const inputs = element('div'), feedback = update('Filing result'), progress = element('strong');
    feedback.className = 'watch-feedback';
    const help = element('div'), handle = element('div','','watch-handle');
    const active = () => panel.open && spread.isConnected && !spread.closest('[inert],[hidden]');
    function dial(parent: HTMLElement, [name,label,options]: Dial) {
      const wrap = element('label','','watch-lever');
      const selector = element('select'), echo = element('span','','watch-echo');
      selector.name = name;
      selector.setAttribute('aria-label',label);
      echo.setAttribute('aria-hidden','true');
      if (name!=='case') selector.append(new Option('Choose…',''));
      for (const [key,value] of Object.entries(options)) selector.append(new Option(value,key));
      wrap.append(element('span',label),selector,echo);
      parent.append(wrap);
      const print = () => { echo.textContent = selector.selectedOptions[0]?.text ?? ''; };
      selector.addEventListener('change',()=>{ print(); feedback.textContent=''; });
      return { selector,print };
    }
    const label = ({ card,attempt }: Records[number],i: number) => (i+1)+' · '+card.title+(attempt?' · filed':'');
    const cases = dial(left,['case','Case',Object.fromEntries(records.map((r,i)=>[r.card.id,label(r,i)]))]);
    left.append(sheet,guide);
    const controls = new Map<string,HTMLSelectElement>();
    function load(index: number) {
      const { card,attempt } = records![index]!;
      selected = card.id;
      cases.selector.value = card.id;
      cases.print();
      showRecord(sheet,guide,card,mode);
      speech.textContent = '“'+card.speech+'”';
      controls.clear();
      inputs.replaceChildren();
      for (const question of questions(card)) controls.set(question[0],dial(inputs,question).selector);
      progress.textContent = tally(records!);
      feedback.textContent = attempt ? '✓ Filed. Try this case again any time.' : 'Optional · Compare the records and file your answers. The field guide explains the rules.';
      help.replaceChildren();
      let parent: HTMLElement = help;
      for (const level of [1,2,3] as const) {
        const fold = disclosure(['Ask for a hint','Worked step','Read the solution'][level-1]!);
        const answer = element('p');
        fold.append(answer);
        fold.ontoggle = () => {
          if (fold.open && active() && fold.isConnected && desk.hint(card.id,level)) answer.textContent = hint(card,level);
        };
        parent.append(fold);
        parent = fold;
      }
    }
    cases.selector.onchange = () => { if (active()) load(cases.selector.selectedIndex); };
    const submit = button('File finding',()=>{
      if (!active() || !selected) return;
      const answer = Object.fromEntries([...controls].map(([name,input])=>[name,input.value]));
      const result = desk.file(selected,answer);
      if (!result) return;
      if (result.ok) {
        const i = cases.selector.selectedIndex;
        const row = desk.read()![i]!;
        records[i] = row;
        cases.selector.options[i]!.text = label(row,i);
        cases.print();
        progress.textContent = tally(records);
        feedback.textContent = '✓ Filed · '+explanation(row.card);
        if (records.every(r=>r.attempt)) feedback.append(' All fourteen filed. The Inspector closes the ledger.');
      } else feedback.textContent = 'Try again · '+result.message;
      feedback.scrollIntoView({block:'nearest'});
    });
    const next = button('Next case',()=>{
      if (!active()) return;
      load((cases.selector.selectedIndex+1)%records.length);
      cases.selector.focus();
      panel.scrollTop=0;
    });
    handle.append(submit,next,progress);
    right.append(cameo,inputs,handle,feedback,help);
    const resume = records.findIndex(r=>selected ? r.card.id===selected : !r.attempt);
    load(Math.max(0,resume));
  }
  return { open, notebook, speaker:inspector.name };
}
