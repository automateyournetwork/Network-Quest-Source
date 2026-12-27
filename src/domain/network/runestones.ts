// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { formatIpv6Address, parseIpv6Address, parseIpv6CanonicalReference, parseIpv6Prefix } from './ipv6.ts';

// NW19 v1 · offline hexadecimal exercises. Syntax, value and spelling
// have separate prompts. Only a full visit can combine core contributions.
export type StoneAction =
  | {type:'inspect'|'validate'}
  | {type:'classify';valid:boolean}
  | {type:'compare';equal:boolean}
  | {type:'render';answer:string}
  | {type:'construct';iid:string;address:string}
  | {type:'count';expanded:string;ipv4:string;iids:string}
  | {type:'match-methods';pairs:readonly {mode:string;method:string}[]};

type Proof = 'syntax'|'equal'|'render'|'modified'|null;
type Fields = Record<string,unknown>;
export type StoneEvent =
  | {type:'address.read';text:string;valid:false;reason:string}
  | {type:'address.read';text:string;valid:true;hex128:string;expanded:string;canonical:string;isCanonical:boolean}
  | {type:'spelling.compared';sameBits:boolean;exact:boolean}
  | {type:'bits.compared';equal:boolean}
  | {type:'iid.derived';firstOctet:string;inserted:string;iidHex:string;iid:string}
  | {type:'iid.compared';sameBits:boolean}
  | {type:'space.shown';expanded:string;prefixBits:number;iidBits:number;ipv4Bits:number;iids:string;ipv4:string}
  | {type:'methods.shown';pairs:Readonly<Record<string,string>>;macRequiredForAllHosts:false;temporaryIsSeparateExtension:true}
  | {type:'exercise.unavailable';reason:string;recoverable:true}
  | {type:'submission.rejected';reason:string}
  | {type:'submission.accepted'};
export interface StoneResult {
  outcome:'accepted'|'rejected'|'observed'|'authoring-error';
  events:readonly Readonly<StoneEvent>[];
  residual:{assessed:boolean;proof:Proof;saveWrites:0;retry:boolean;returnToRoom?:true};
  alternatives:Fields[];
  reason?:string;
}

const methods = Object.freeze({ethernet:'derive-from-mac',stable:'opaque-per-network',temporary:'rotate-with-lifetimes'});
function record(item:unknown):item is Fields {
  return !!item && typeof item === 'object' && !Array.isArray(item) &&
    (Object.getPrototypeOf(item) === Object.prototype || Object.getPrototypeOf(item) === null);
}
function keys(o:Fields,...names:string[]) {
  return Reflect.ownKeys(o).length === names.length && names.every(n => Object.hasOwn(o,n));
}
const text = (s:unknown):s is string => typeof s === 'string' && s.length > 0 && s.length <= 128;
function unavailable(reason:string):StoneResult {
  return {outcome:'authoring-error',reason,events:[{type:'exercise.unavailable',reason,recoverable:true}],
    residual:{assessed:false,proof:null,saveWrites:0,retry:false,returnToRoom:true},alternatives:[]};
}
function read(literal:string) {
  const parsed = parseIpv6Address(literal);
  const type = 'address.read' as const;
  return parsed.outcome !== 'accepted' ? {type,text:literal,valid:false as const,reason:parsed.reason}
    : {type,text:literal,valid:true as const,hex128:parsed.hex128,expanded:parsed.expanded,
      canonical:parsed.address,isCanonical:parsed.isCanonical};
}
function mixed(literal:string) {
  return literal.includes('.') && parseIpv6Address(literal).outcome === 'accepted';
}
const unsupported = 'outside-hexadecimal-profile';
const bad = 'unsupported-exercise';

export function runStoneTrial(initial:unknown,action:unknown):StoneResult {
  if (!record(initial) || !record(action)) return unavailable(bad);
  const events:StoneEvent[] = [], alternatives:Fields[] = [];
  function finish(proof:Proof,reason?:string):StoneResult {
    events.push(reason ? {type:'submission.rejected',reason} : {type:'submission.accepted'});
    return {outcome:reason ? 'rejected':'accepted',events,alternatives,
      residual:{assessed:true,proof:reason ? null:proof,saveWrites:0,retry:!!reason}};
  }
  function spell(proof:Proof,source:string,answer:string,priorError?:string) {
    if (mixed(answer)) return unavailable(unsupported);
    const before = read(source), after = read(answer);
    if (!before.valid) return unavailable(bad);
    const sameBits = after.valid && before.hex128 === after.hex128;
    const exact = answer === before.canonical;
    events.push(before,after,{type:'spelling.compared',sameBits,exact});
    return finish(proof,priorError ?? (!after.valid ? 'invalid-syntax' : !sameBits ? 'different-bits' :
      !exact ? 'noncanonical' : undefined));
  }
  const prompt = initial['prompt'], type = action['type'], literal = initial['text'];
  switch (prompt) {
    case 'valid-syntax': {
      if (!keys(initial,'prompt','text') || !text(literal)) return unavailable(bad);
      if (mixed(literal)) return unavailable(unsupported);
      const address = read(literal);
      events.push(address);
      if (type === 'inspect' && keys(action,'type')) {
        return {outcome:'observed',events,alternatives,residual:{assessed:false,proof:null,saveWrites:0,retry:false}};
      }
      if (type !== 'classify' || !keys(action,'type','valid') || typeof action['valid'] !== 'boolean') return unavailable(bad);
      return finish('syntax',address.valid === action['valid'] ? undefined:'syntax-mismatch');
    }
    case 'equal-bits': {
      const {left,right} = initial;
      if (!keys(initial,'prompt','left','right') || !text(left) || !text(right)) return unavailable(bad);
      if (mixed(left) || mixed(right)) return unavailable(unsupported);
      const a = read(left), b = read(right);
      if (!a.valid || !b.valid || type !== 'compare' || !keys(action,'type','equal') || typeof action['equal'] !== 'boolean') {
        return unavailable(bad);
      }
      const equal = a.hex128 === b.hex128;
      events.push(a,b,{type:'bits.compared',equal});
      return finish('equal',equal === action['equal'] ? undefined:'different-bits');
    }
    case 'exact-canonical': {
      const reference = parseIpv6CanonicalReference(literal,initial['referenceHex128']);
      if (reference.outcome !== 'accepted') return unavailable(reference.reason);
      if (!keys(initial,'prompt','text','referenceHex128') || !text(literal) ||
        type !== 'render' || !keys(action,'type','answer') || !text(action['answer'])) return unavailable(bad);
      return spell('render',literal,action['answer']);
    }
    case 'iid-value-and-exact-address': {
      const prefix = parseIpv6Prefix(initial['prefix'],'network','author'), mac = initial['mac'];
      if (prefix.outcome !== 'accepted' || prefix.length !== 64 || prefix.mixed) return unavailable('requires-64');
      if (!keys(initial,'prompt','prefix','mac') || typeof mac !== 'string' || !/^(?:[a-f\d]{2}:){5}[a-f\d]{2}$/i.test(mac)) {
        return unavailable('invalid-mac');
      }
      const {iid:given,address} = action;
      if (type !== 'construct' || !keys(action,'type','iid','address') || !text(given) || !text(address)) return unavailable(bad);
      // RFC 4291 Appendix A. Invert the universal/local bit at weight 2.
      const bytes = mac.toLowerCase().split(':');
      const firstOctet = (parseInt(bytes[0]!,16) ^ 2).toString(16).padStart(2,'0');
      bytes[0] = firstOctet;
      bytes.splice(3,0,'ff','fe');
      const iidHex = bytes.join(''), iid = iidHex.match(/.{4}/g)!.join(':');
      const canonical = formatIpv6Address(prefix.first | BigInt('0x' + iidHex))!;
      const sameBits = /^(?:[a-f\d]{1,4}:){3}[a-f\d]{1,4}$/i.test(given) &&
        given.toLowerCase().split(':').map(word => word.padStart(4,'0')).join('') === iidHex;
      events.push({type:'iid.derived',firstOctet,inserted:'fffe',iidHex,iid},{type:'iid.compared',sameBits});
      alternatives.push({iidHex,iidComparison:'four-fields-by-value',addressExact:canonical});
      return spell('modified',canonical,address,sameBits ? undefined:'iid-mismatch');
    }
    case 'expand-and-count-all-bit-patterns': {
      const {prefix:literalPrefix,numbers} = initial;
      const prefix = parseIpv6Prefix(literalPrefix,'network','author');
      if (prefix.outcome !== 'accepted' || prefix.length !== 64 || prefix.mixed) return unavailable('requires-64');
      if (!keys(initial,'prompt','prefix','numbers') || !Array.isArray(numbers) || numbers.length !== 2 ||
        !numbers.includes('decimal') || !numbers.includes('power-of-two') || !text(literalPrefix)) return unavailable(bad);
      const {expanded:given,ipv4:four,iids:six} = action;
      if (type !== 'count' || !keys(action,'type','expanded','ipv4','iids') || !text(given) || !text(four) || !text(six)) return unavailable(bad);
      const expanded = prefix.expanded + '/64', prefixBits = prefix.length, iidBits = 128-prefixBits, ipv4Bits = 32;
      const iids = String(prefix.last-prefix.first+1n), ipv4 = String(2**ipv4Bits);
      const iidCounts = [iids,'2^'+iidBits], ipv4Counts = [ipv4,'2^'+ipv4Bits];
      events.push(read(literalPrefix.split('/')[0]!),{type:'space.shown',expanded,prefixBits,iidBits,ipv4Bits,iids,ipv4});
      alternatives.push({expanded:'eight-padded-fields-case-insensitive-with-length',iids:iidCounts,ipv4:ipv4Counts});
      return finish(null,given.toLowerCase() !== expanded ? 'not-fully-expanded' :
        six === '2^128' || six === String(1n<<128n) ? 'iid-width' :
          !iidCounts.includes(six) || !ipv4Counts.includes(four) ? 'counts-are-bit-patterns':undefined);
    }
    case 'match-exhibit-stable-default-and-temporary-extension': {
      const labels = initial['labels'], pairs = action['pairs'];
      if (!keys(initial,'prompt','labels') || !Array.isArray(labels) || labels.length !== 3 ||
        !Object.values(methods).every(m => labels.includes(m)) || type !== 'match-methods' ||
        !keys(action,'type','pairs') || !Array.isArray(pairs) || pairs.length !== 3) return unavailable(bad);
      const given = new Map<string,string>();
      for (const pair of pairs) {
        if (!record(pair) || !keys(pair,'mode','method') || !text(pair['mode']) || !Object.hasOwn(methods,pair['mode']) ||
          !text(pair['method']) || !labels.includes(pair['method']) || given.has(pair['mode'])) return unavailable(bad);
        given.set(pair['mode'],pair['method']);
      }
      events.push({type:'methods.shown',pairs:methods,macRequiredForAllHosts:false,temporaryIsSeparateExtension:true});
      alternatives.push({anyOrder:true,pairs:methods});
      return finish(null,given.get('stable') !== methods.stable ? 'stable-default-opaque' :
        given.get('temporary') !== methods.temporary ? 'temporary-regenerates' :
          given.get('ethernet') !== methods.ethernet ? 'ethernet-exhibit':undefined);
    }
    default:return unavailable('ambiguous-grading-mode');
  }
}
