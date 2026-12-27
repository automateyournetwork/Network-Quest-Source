// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { CharacterId } from '../../domain/types.ts';
import { own, policy, sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../city-outcomes.ts';
import type { ActiveAllies } from '../types.ts';
import type { WildernessSnapshot } from './campaign-types.ts';
import type { FieldworkHost } from './fieldwork.ts';
import { earnedItems, inventoryView } from './items.ts';
import { partyReading, type Instrument } from './party-instruments.ts';
import { admitWildernessCampaign } from './postern.ts';

const seal = 'spec002:CHAR-arp-seal', nadia = 'spec007:CHAR-nadia-the-narwhal';
const { recruits, partyLimit } = policy.collection;
type Companion = keyof typeof recruits;
type Skill = readonly [id: Instrument, label: string, milestone?: string];
const compare = ['compare','Compare Neighbours','O21'] as const;
const cast: Record<Companion,{name:string; meet:string; skills:readonly Skill[]}> = {
  'spec007:CHAR-atlas-the-antlered-moose': {
    name:'Atlas', meet:'W01', skills:[['routes','Route book'],['return','Return path check','O13']],
  },
  [seal]: {
    name:'The ARP Seal', meet:'W01', skills:[['cache','Neighbour cache clock'],['proxy','Proxy ARP'],
      ['gratuitous','Gratuitous ARP'], compare],
  },
  'spec001:CH03': {
    name:'Photon', meet:'W01', skills:[['span','Carrier check'],['meter','Optical meter','O04']],
  },
  [nadia]: {
    name:'Nadia', meet:'W21', skills:[['lanterns','NS, NA, RS and RA cards'],compare],
  },
  'spec007:CHAR-count-downula': {
    name:'Count Downula', meet:'W07', skills:[['ttl','Traceroute candles'],['limit','Hop Limit candles','W19']],
  },
  'spec007:CHAR-echo-the-bat': {
    name:'Echo the Bat', meet:'W05', skills:[['echo','Ping and probe replies'],['size','Size errors','O17']],
  },
  'spec007:CHAR-the-black-hole': {
    name:'The Black Hole', meet:'W06', skills:[['discard','Null0 lookup'],['summary','Summary gap check','accord assignment']],
  },
  'spec007:CHAR-border-guardian-phoenix': {
    name:'Border Guardian Phoenix', meet:'W13', skills:[['session','BGP session log'],['origin','RPKI origin check','O14']],
  },
};
const earlierNames = {
  'spec002:CHAR-ledger-moth':'Ledger Moth', 'spec001:CH04':'Copperhead', 'spec001:CH05':'Unicorn',
  'spec001:CH06':'Hydra', 'spec001:CH07':'Thunderbird', 'spec001:CH16':'Hermit Crab',
  'spec001:CH19':'Electric Eel', 'spec001:CH20':'Echo Bat · Underworld', 'spec001:CH22':'Chameleon',
};

// An ability is a view over admitted history. The v3 guide record has
// exactly one level and no client-writable upgrade flags. An archived
// achievement can preserve a lesson but never supplies a new objective.
function progress(image: WildernessSnapshot) {
  const ledger = image.episodes.spec007;
  const achievements = new Set<string>();
  let assignment: 'Link-State'|'DUAL'|undefined;
  for (const run of [...ledger.archivedRuns,ledger.activeRun!]) {
    for (const segment of [...run.archivedSegments,run.activeSegment]) {
      for (const room of segment.journal.mapRoomIds) achievements.add(room);
      for (const id of Object.keys(segment.proofs)) achievements.add(id);
      if (segment.choices['spec007:EW-B2']) achievements.add(policy.choices.verdictObjective);
      const accord = segment.choices['spec007:EW-B1'];
      if (!accord) continue;
      const {subjectId,stepId} = policy.choices.accords[accord.option].assignment;
      const rows = segment.journal.evidence;
      const proof = rows.find(row => sameId(row.id,segment.proofs[subjectId]));
      if (proof && rows.some(row => sameId(row.id,proof.basisIds[0]) && row.stepId===stepId && !row.staleReason))
        assignment = accord.option;
    }
  }
  return { achievements, assignment };
}

// Rebuild any missing invitations when an older, already valid v3 image
// enters play. Neither a visitor nor a shared character ID can create a
// recruit, item or page in either earlier record.
function invite(image: WildernessSnapshot, activeAllyIds: ActiveAllies, retained?: readonly string[]) {
  const ledger = image.episodes.spec007, before = ledger.collection;
  const { achievements } = progress(image);
  const itemIds = earnedItems(before.itemIds,achievements,retained);
  if (!itemIds) return null;
  const members = [...before.recruits], pages = new Set(before.compendiumIds);
  for (const key of Object.keys(cast) as Companion[]) {
    const {availableAt,compendiumId,maxLevel} = recruits[key];
    const eligible = achievements.has(availableAt);
    if (eligible || achievements.has('spec007:'+cast[key].meet)) pages.add(compendiumId);
    const characterId = key as CharacterId;
    if (eligible && !members.some(m => m.characterId===characterId)) {
      members.push({characterId, level:maxLevel, abilityIds:[], progressFlags:[]});
    }
  }
  if (itemIds===before.itemIds && members.length===before.recruits.length && pages.size===before.compendiumIds.length
    && agrees(activeAllyIds,image.player.activeAllyIds)) return image;
  const collection = {...before, itemIds, recruits:members, compendiumIds:[...pages]};
  return admitWildernessCampaign({...image, player:{...image.player,activeAllyIds},
    episodes:{...image.episodes,spec007:{...ledger,collection}}});
}

// Prepare the collection on the isolated arrival image. An aborted load
// discards these invitations along with the scene. No party writes occur
// while mounting against a read-only staging host.
export function partyArrival(image: WildernessSnapshot) {
  const checked = admitWildernessCampaign(image);
  return checked?.episodeId === 'spec007' && checked.episodes.spec007.activeRun
    ? invite(checked, checked.player.activeAllyIds) : null;
}

function roster(image: WildernessSnapshot) {
  const {player,episodes} = image, {collection} = episodes.spec007;
  const { achievements,assignment } = progress(image);
  const members = new Set<string>([...player.recruits,...episodes.spec002.activeRun.recruits,
    ...collection.recruits].map(r => r.characterId));
  const active = (id:string) => player.activeAllyIds.some(member => member===id);
  const order = [...new Set([...Object.keys(cast),...members])];
  return order.map(id => {
    const guide = own(cast,id), rule = own(recruits,id);
    const joined = members.has(id);
    const discovered = joined || !!rule && collection.compendiumIds.includes(rule.compendiumId);
    const skills = !guide || !discovered ? [] : guide.skills.map(([key,label,milestone]) => {
      const unlocked = !milestone || (milestone==='accord assignment' ? !!assignment : achievements.has('spec007:'+milestone));
      const guided = unlocked && active(id) && (key!=='compare' || active(seal) && active(nadia));
      return { key,label,milestone,unlocked,guided };
    });
    return { id, name:guide?.name ?? own(earlierNames,id) ?? id, joined, active:active(id),
      discovered, meet:guide?.meet, available:rule?.availableAt.slice(8), skills };
  });
}

/** One adapter per successfully installed playable room. Give the scene
 * field, and the Party panel this controller. The scene keeps the same
 * immutable attempt identity over local swaps. Any other writer, travel,
 * lost access or disposal fences both. No persistence or automatic saves. */
export function createWildernessParty(host: FieldworkHost, onMount: 'invite' | 'preserve' = 'invite') {
  let installed = host.current();
  let checked = installed && admitWildernessCampaign(installed);
  const roomId = checked?.episodes.spec007.activeRun?.roomId;
  let disposed = false;
  function live() {
    return !disposed && !!roomId && checked?.episodeId==='spec007' && host.access.play?.roomId===roomId
      && installed===host.current() && agrees(installed,checked);
  }
  function install(next:WildernessSnapshot|null) {
    if (!installed || !next || !live()) return false;
    if (next===checked) return true;
    if (!host.replace(installed,next)) return false;
    installed = checked = next;
    return true;
  }
  // Staged rooms have already prepared the arrival or restored a saved
  // party. The detached host must never receive a second installation.
  if (!checked || !live() || (onMount === 'invite' && !install(invite(checked,checked.player.activeAllyIds)))) disposed = true;
  let view = checked;
  // Rooms can propose the Invitation only as part of a valid signature.
  // All other inventory edits belong to the same transition as the proof.
  const ordinary = (image: WildernessSnapshot) =>
    image.episodes.spec007.collection.itemIds.filter(id => id !== policy.collection.invitation);
  const field:FieldworkHost = {
    access:{
      get play() { return live() ? host.access.play : null; },
      canVisitStation(expected,source) {
        return expected===view && live() && !!installed && !!host.access.canVisitStation?.(installed,source);
      },
    },
    current:() => live() ? view : null,
    replace(expected,next) {
      if (!live() || expected!==view || !checked || !agrees(next.player,expected.player)) return false;
      const candidate = admitWildernessCampaign(next);
      const prior = expected.episodes.spec007.activeRun!, run = candidate?.episodes.spec007.activeRun;
      if (!candidate || !run || !agrees(ordinary(candidate),ordinary(expected))
        || candidate.episodeId!=='spec007' || candidate.adventureId!==expected.adventureId
        || run.roomId!==roomId || run.runId!==prior.runId || run.activeSegment.segmentId!==prior.activeSegment.segmentId
        || !install(invite(candidate,checked.player.activeAllyIds,checked.episodes.spec007.collection.itemIds))) return false;
      view = next;
      return true;
    },
  };
  function choose(ids:readonly string[]) {
    if (!live() || !checked || !Array.isArray(ids) || ids.length>partyLimit || new Set(ids).size!==ids.length) return false;
    const members = roster(checked).filter(m => m.joined);
    if (!Array.from(ids).every(id => members.some(m => m.id===id))) return false;
    if (agrees(ids,checked.player.activeAllyIds)) return true;
    const [first,second] = ids as CharacterId[];
    return install(invite(checked,!first ? [] : !second ? [first] : [first,second]));
  }
  function inspect(id:string, ability:string, mode:'guided'|'solo') {
    if (!live() || !checked || !['guided','solo'].includes(mode)) return null;
    const skill = roster(checked).find(m => m.id===id)?.skills.find(s => s.key===ability);
    if (!skill?.unlocked || mode==='guided' && !skill.guided) return null;
    return partyReading(skill.key, progress(checked).assignment);
  }
  return Object.freeze({field,choose,inspect,active:()=> live() && checked ? checked.player.activeAllyIds : null,
    inventory:()=>live() && checked ? inventoryView(checked,progress(checked).achievements) : null,
    roster:()=>live() && checked ? roster(checked) : null,
    dispose() { disposed=true; }});
}
export type WildernessParty = ReturnType<typeof createWildernessParty>;
