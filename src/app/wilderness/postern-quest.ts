// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { proxyLab, testProxyArp } from '../../domain/network/proxy-arp.ts';
import type { QuestPage } from './quest.ts';

export function proxyImposter(): QuestPage {
  const { host, remote, gateway, ingressMac, egressMac, remoteMac } = proxyLab;
  function repair(arpFor: string): QuestPage | null {
    const trial = testProxyArp('repair', { arpFor, replyMac: ingressMac, reason: 'gateway-resolved-directly' });
    if (trial.outcome === 'rejected') return { heading: 'A tug on the old string', lines: [
      'The host selects a route before checking its cache. With /24 the distant puppet lies beyond the local link. Look for the gateway instead.',
    ] };
    if (trial.outcome !== 'accepted') return null;
    return { complete: true, heading: 'The curtain rises', lines: [
      'With /24 the host ignores the old entry for ' + remote + '. It asks for ' + gateway + ' and learns ' + ingressMac + ' directly.',
      'Gary bows with both feet in view. “My proxy hid the mask error. The corrected mask lets me answer for myself.”',
      'Every ARP request stayed on its local link. This test sent no data to the distant puppet.',
    ] };
  }
  function identify(replyMac: string): QuestPage | null {
    const trial = testProxyArp('proxy', { arpFor: remote, replyMac, reason: 'proxy-masks-wrong-prefix' });
    if (trial.outcome === 'rejected') return { heading: 'Check the riverbank', lines: [
      replyMac === remoteMac ? 'The distant host cannot hear the broadcast across Gary.'
        : 'Gi0/1 faces the distant puppet. The request arrived on Gi0/0.',
      'Gary answers a proxy request on the link where he heard it. Check his near foot.',
    ] };
    if (trial.outcome !== 'accepted') return null;
    return { heading: 'Trim the mask to /24 · 1 ms', lines: [
      'Gary used his Gi0/0 MAC to answer for ' + remote + '. Proxy ARP made the distant host seem local despite the bad mask.',
      'Now the host wears /24. The old entry for the distant puppet is still in its cache. Which address will it look up to reach the puppet?',
    ], actions: {
      'Ask for 10.20.1.7': () => repair(remote),
      'Ask for 10.20.0.1': () => repair(gateway),
    } };
  }
  const pull = () => ({ heading: 'Proxy ARP on · 0 ms', lines: [
    'The /16 host broadcasts “Who has ' + remote + '?” Gary has a route to that host out Gi0/1. The ARP reply on the near bank shows ' + ingressMac + '.',
    'Near foot · Gi0/0 · ' + ingressMac + '. Far foot · Gi0/1 · ' + egressMac + '. Distant puppet · ' + remoteMac + '.',
    'Whose MAC will the host learn on this link?',
  ], actions: {
    'Distant puppet': () => identify(remoteMac),
    'Gary’s near foot': () => identify(ingressMac),
    'Gary’s far foot': () => identify(egressMac),
  } });
  return { heading: 'Two banks · two /24 links', lines: [
    'On the near bank, ' + host + '/16 thinks ' + remote + ' is local. The puppet actually lives across Gary. The near gateway is ' + gateway + '.',
    'Test this little stage with or without the proxy. The NQ letter stays on the counter.',
  ], actions: {
    'Unhook Proxy ARP': () => {
      const off = testProxyArp('off');
      if (off.outcome !== 'observed') return null;
      return { heading: 'The curtain hangs still', lines: [
        'The same /16 host asks for ' + remote + '. No local answer arrives in the ' + off.residual.atMs + ' ms test window. ARP broadcasts stop at the bank.',
      ], actions: { 'Pull the proxy string': pull } };
    },
    'Pull the proxy string': pull,
  } };
}
