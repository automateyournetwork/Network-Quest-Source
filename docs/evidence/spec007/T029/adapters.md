# T029 · Earlier-room evaluators for Wilderness tickets

December 19, 2026 · G0 feasibility · US6 and US8 · EW-A06, with EW-A02, EW-A04,
EW-A07–08 and EW-SAVE dependencies · C6, C8–10, C12, C14–15.

**Result.** All six rooms have a usable measurement or a bounded replacement below.
None of the shipped room controllers can decide a Wilderness ticket. The [local probe](probe.mjs)
ran the existing functions on isolated copies. Its 44 paired calls agreed and left their
inputs unchanged. The [assignment record](../../../implementation/spec007/loops/008-T029.md)
contains reproduction commands and the separate 602-test result. These are capability
checks. Independent expected answers, implementation and player journeys remain open.

The [T003 baseline](../T003/baseline.json) pins the local game at
`24db66d3475b04a3763a515a881e9e8ca9211c26`, the December 19 client at
`b8b65da2` and the December 17 service at `ab6c0b77`. The tests used local development
sources. See the [six-room contract](../../../../specs/007-network-endless-wilderness/spec.md#cross-realm-quests),
[adapter plan](../../../../specs/007-network-endless-wilderness/plan.md#technical-design-and-project-structure)
and [save boundary](../../../../specs/007-network-endless-wilderness/data-model.md).

## What to call

The names in the last column are **proposals for T108**. They identify the closed
ticket-specific scope still needed. Room and loan paths must share each function.

| Earlier observer | Ticket and local station | Existing computation | Proposed Wilderness adapter |
| --- | --- | --- | --- |
| `spec001:R11` Backhoe Rift | X1 · W04 | [Repair scenario](../../../../src/state/repair-plan.ts) uses the optical predicate for two intact fiber plans. The encounter owns old objectives and service outcomes. | `observeRiftSpan` reads the ticket's supplied cut or restored span, intervention and separate carrier observation. |
| `spec001:R06` Prism Vault | X1 · W04 | [evaluateOptics](../../../../src/domain/optics.ts) checks receive level and reserve for a compatible pair. | `observePrismPower` binds the current span and supplied meter reading to the same incident. |
| `spec002:C06` Tagbridge | X1 · W04 | [replayLinkTrace](../../../../src/domain/link-trace.ts) handles the allowed list, tags, exclusion, forwarding and MAC learning. [settleSpanningTree](../../../../src/domain/spanning-tree.ts) checks a supported connected instance. | `observeTagbridgeTrunk` checks the current VLAN 10 control and VLAN 40 path, then the observed gateway exchange. |
| `spec002:C03` Brass Address Exchange | X2 · W03 | [createForwardingDatabase and stepForwardingDatabase](../../../../src/domain/forwarding-database.ts) learn, move, retain and expire per-VLAN entries. | `observeGatewayMove` pairs the NW03 gratuitous frame and switch trace with a separate host-cache reading. |
| `spec002:C03` Brass Address Exchange | X5 · W16 | [admitVlanFrame](../../../../src/domain/vlan-port.ts) can admit the data frame. Ordinary learning and forwarding reject multicast. | `observeSnooping` delegates group membership, expiry and recipient selection to T129's NW16 profile. |
| `spec002:C05` District Dyers | X3 · W03 | [encodeNeighborFrame](../../../../src/domain/neighbor-resolution.ts) plus the bridge trace tests ARP scope across access VLANs. | `observeDistrictArp` uses NW03 host masks, gateway decisions and target replies. T149 checks both fixes. |
| `spec001:R03` Copper Warrens | X8 · W06 | [evaluateCopper](../../../../src/domain/copper.ts) checks one compatible passive channel. | `observeWarrensLink` joins current physical evidence to T150's separate, finite PPP and PPPoE transcript. |

## X1 · Three independent faults

### R11 and R06

Use the fictional [Spec001 optical profile](../../../../content/spec001/sources.json)
`spec001:PROFILE-OPTICAL` (PHY03/06, S06 budget and margin, S07 tables 3–4).
R11's `createRepairScenarioResolver` supplies 8 or 9 dB passive loss and requires
earlier equipment and calibration. R06's [path selector](../../../../src/state/fiber-scenario.ts)
adds a 10 dB high-loss example. With −3 dBm transmit, the measured predicate outputs
−11, −12 and −13 dBm respectively. Only the first two meet the 2 dB reserve.

**T011 and T026 trap.** −13 dBm still exceeds the −14 dBm sensitivity. The
[shipped ferry](../../../../src/domain/optical-gangway.ts) even reports both carrier down
and carrier up with this same reading in `weak-member` and `low-margin-delivers`.
Its `measureGangway` and `testGangway` independently reproduce those facts. Neither
the high-loss path nor the reserve failure establishes a cut.

For the severed span supply a reading below sensitivity and an independently observed
absent carrier. Record a restored span, current carrier and fresh passing meter reading
after intervention. The probe used −15 dBm as a synthetic meter input. It gives
`below-receiver-sensitivity`. At −14 the reserve still fails. −12 and −1 pass, 0
overloads. These receive-only observations use `kind: optical-receive-range`, an
explicit compatibility premise, signed dBm, the reviewed sensitivity, maximum and
inclusive bounds, reserve in dB, and `measure-optics`. Retain the profile ID separately.
Keep all ticket metadata and carrier outside the challenge. An extra carrier field
returns `content-error`. Only use `optical-passive` for a consistent finite passive
calculation with the projected profile ID and parameters. A severed span needs no
invented ordinary passive-loss value. Neither predicate proves a route or service.

### C06

[fitLoom and crossLetter](../../../../src/domain/tagbridge.ts) reproduce a fixed
10/20/99 exercise. Their success checks require the swatch trial and VID 20.
Use a separate, validated topology and explicit per-VLAN states. The probe copied
the district topology, substituted 40 for 20, and used actual ARP captures with
`frameProfile: quay`. It tested the switching portion only.

| Observation | Result of local probe |
| --- | --- |
| West omits VLAN 40 | Local VID 40 source row learned. Span excluded as `outside-vlan`. No copy exists. A fabricated peer receive from that copy returns an authoring error. |
| East alone omits VLAN 40 | West sends a tagged copy. East reports `vid-omitted-on-ingress` without learning the source. |
| West omits 40 but allows 10 | The VID 10 control reaches the east office. |
| Both allow 40 | The exact tagged copy reaches East. East learns the source on its span, then emits a desk copy. A reply still needs its own observation. |

[forwardEthernetFrame](../../../../src/domain/ethernet-egress.ts) calls admission,
FDB learning and [selectOrdinaryEgress](../../../../src/domain/bridge-forwarding.ts).
Listed links are assumed up. Gate transmission on the current physical observation.
Inspect settings independently of traffic. Use `receive-copy` only for a real emitted
copy, once, and only where a bridge owns the peer. A router endpoint must separately
confirm its receive and reply. An old desk copy cannot serve as the SVI.

The probe settled a connected two-bridge instance on 10, then on restored 40.
Forcing the omitted port into the VLAN 40 tree returned an authoring error. Keep
an unavailable instance separate from the ordinary allowed-list failure. Declare
the actual bridging ports and STP transition to forwarding at W04. A routed peer
does not supply a second participating bridge. Use a scoped, authored reconvergence
event where only a routed endpoint is present. The [Canopy outage](../../../../src/domain/tree-events.ts)
requires a surviving receiving port and does not model this cut and restoration.

### W04 · What T011, T026 and T106–108 must prove

Exercise all six orders of fiber, trunk and helper repair. A change can be made
before its dependencies recover. A successful observation needs the lower layers
working at the same configuration. Retest from the bottom after changes. In the
usual order, require the following distinctions.

1. While cut, the low receive level and absent carrier explain why the link cannot
   carry a probe. A configured helper alone produces no observed relay exchange.
2. With carrier restored, record STP convergence and VLAN 10 service. While 40 is
   omitted the gateway ARP on that VLAN fails. A working control VLAN proves only
   its own path.
3. With 40 restored, record the permitted trunk, MAC tables, gateway ARP request
   and reply, SVI line state, connected route and OSPF neighbor on the declared
   topology. The existing lease works. With the helper missing a new host still
   cannot obtain a lease. A static address bypass cannot earn the relay proof.
4. With the helper present, observe relay unicast of DISCOVER, `giaddr 10.40.0.1`,
   selection of `10.40.0.0/24`, OFFER, REQUEST, ACK and the new matching binding.
   Keep the routing table and lease evidence at W04. T106 must supply the relay
   model. No lower evaluator supplies route state, DHCP success or the O04 award.

Record the unrelated static host separately. [readInspection](../../../../src/domain/protection-desk.ts)
correctly drops the C11 untrusted Press without a permit but rejects a changed
VID 40 profile with `null`. It requires Hall, VID 20 and `192.0.2.20`. Proposed
`observeStaticHostInspection` at W04 should compare the declared untrusted ingress,
static assignment, absent matching binding and inspected ACL page. An approved ARP
ACL or binding addresses that host. An unseen policy page leaves the basis unknown.
The drop is unrelated to the span, trunk and relay. Preserve three faults.

## Other return visits

### C03 · X2 and X5 need different models

**X2 · T010 and T026 timing trap.** The [opening exchange](../../../../content/spec002/rooms/C03.json)
ages dynamic entries at ten ticks. In the probe a VLAN 30 gratuitous ARP at tick 0
learned `00:00:0c:07:ac:1e` at p1. The same source at p2 at tick 10 gave the same
final table in these two runs, with different event histories.

| Supplied lifetime | Events at tick 10 |
| --- | --- |
| 10 ticks | `expire-dynamic`, `admit-vlan-30`, `learn-source`, broadcast and flood |
| 300 ticks | `admit-vlan-30`, `move-source`, broadcast and flood |

With a one-second tick the first row expires exactly at the NW03 hold time.
Pin the last valid hello, last source observation, expiry, virtual units and tie
order separately. Use a reviewed live dynamic row for the canonical move. The
300-tick value was a probe control. Test equality separately. A corrupt FCS on
the takeover frame left the live row on p1. [createAddressExchange](../../../../src/domain/address-exchange.ts)
uses A/B letters and [readRegister](../../../../src/domain/exchange-register.ts) uses
fixed mirror cases. Neither simulates a gateway election or host cache.

T104–105 supply HSRPv1 group 30, Henry and Harriet, the 3 s hello and 10 s hold in
the declared Cisco profile, before-expiry and at-expiry states, the gratuitous
frame from the virtual source, and return with and without preemption. Normalize
equivalent MAC notation with [parseMacAddress](../../../../src/domain/mac-address.ts)
before encoding. Prove the switch moved the virtual source while the host kept
`10.30.0.1 → 0000.0c07.ac1e`. Inspect a stale physical-MAC entry separately.
Do not infer a host rewrite from a switch event or require every host to re-ARP.

**X5 · T020, T026 and T129–130.** A VID 30 data frame for `239.1.1.1` passed VLAN
admission. Both ordinary FDB learning and egress selection returned authoring
errors for the multicast destination. T129 must use a separate NW16 profile
keyed by VLAN and IP group with member and multicast-router ports, ingress, report
and expiry times, querier and explicit unregistered policy. For ordinary known
group data check the eligible union excluding ingress. Without a querier, expire
the reports and show router-port-only delivery under this policy. Compare flooding,
including the special non-IGMP `224.0.0.x` case. Confirm restored listener reception
after renewed reports with a querier or an approved static join. `239.129.1.1`
shares `01:00:5e:01:01:01` with `239.1.1.1`. The MAC alone cannot select the group.
Keep W16's RPF and tree observations separate from C03 delivery. The old frame
viewer covers unfragmented IPv4 UDP and, under Quay, ARP. Use a declared membership
event for IGMP reports outside that wire profile.

### C05 · X3

[districtTopology and dyeLetter](../../../../src/domain/district-dyers.ts) use the
20/10/99 rack and a fixed unicast letter. A validated copy with VLANs 30 and 31
and an ARP request between two `10.30.0.0/24` hosts excluded the target access
port on 31. Moving that port to 30 delivered a copy. The [fixed Quay resolver](../../../../src/domain/neighbor-resolution.ts)
rejected this peer as an authoring error. Its frame encoder is reusable, while
its station, next-hop and cache logic is limited to the Quay.

For T026 and T149, declare hosts, prefixes, VLANs, ARP caches, gateway interfaces,
routes and return path. Prove direct ARP times out across VLANs while the mask
still says on-link. Adding a route alone leaves the request in the same VLAN.
Check the direct request, reply and delivery after moving the access VLAN.
For the readdressed case show correct off-link decisions, gateway ARP, routed
delivery and reply with appropriate gateways in separate subnets. A bridge
egress alone cannot demonstrate either host acceptance or a routed reply.

### R03 · X8

The [copper scenario](../../../../src/state/copper-scenario.ts) supplies the fictional
`spec001:PROFILE-COPPER-100` from S03–05. Use `copper-path` with explicit compatibility,
lengths in metres and required conductor states, then `test-path`. The probe observed
an open at 105 m, a length failure at 105 m with continuity, and passing 95 and
100 m alternatives. The 100 m inclusive maximum and four conductors belong to
this exercise. No result proves carrier or PPP. Both [frame profiles](../../../../src/domain/ethernet-frame.ts)
reject the PPPoE session EtherType at inspection.

T026 and T150 need a finite link transcript with observed physical availability,
LCP state, negotiated IPCP result, IPv6CP identification and encapsulation profile.
Show LCP failure with both NCPs closed even over working copper. With LCP open
show IPCP assigning `203.0.113.30`. IPv6CP negotiates an interface identifier only
and remains an unscored signpost outside the Dominion. With the declared 1,500-byte
Ethernet payload and 8 bytes of PPPoE/PPP overhead, compare 1,492 against 1,493.
Keep ordinary PPP distinct from the PPPoE size example.

## T108 · Boundary for both access paths

1. **Issue one Wilderness ticket.** Bind a unique issue to the adventure, Wilderness
   run and segment, qualified ticket ID, attempt, configuration revision, exact
   model and fixture versions or hashes, topology, VRF and family. Snapshot
   the instrument, layer, actual station and source room, action or step, virtual
   time and ordered event index. Preserve the initial tables and packet bytes by
   immutable reference or private copy. Record scope, readings with units, named
   exclusions, reasons and residual state separately for each observer. Pass
   only the fields supported by each evaluator.
2. **Validate first.** The [city schema](../../../../content/schemas/content.schema.json)
   requires `spec002:` topology identities. [validateTopologies](../../../../tools/validate-content.ts)
   rejects a direct W04 room substitution. Keep a validated, city-shaped input
   projection local to the simulation and the true W04 loan location in the outer
   record. Validate model identity, observer, family, assignment and topology
   before replay. Unknown content, invalid projections and unsupported frames are
   authoring errors with no penalty. A missing observation is unproven.
3. **Replay and recheck.** [createEvaluator](../../../../src/domain/evaluate.ts) rejects
   stale attempt and configuration commands. The city trace accepts a numeric
   attempt, configuration and ordered ticks, with no comparison to the active
   campaign. Bind both formats explicitly and recheck at submission and restore.
   Retire readings with reasons after a medium, port, VLAN, route, family or other
   configuration change, attempt retry, ticket replacement or applicable replay.
   Never revive a reading by switching a setting back. Compare timed events to
   their validity at observation. Preserve history, notes and assistance separately.
   Return to the Observatory retains X1–X3 and X8, retires X4–X7 and requires
   fresh evidence for retired work. Full replay retires every ticket.
4. **Keep earlier outcomes intact.** Use actual eligible R11 preparation, R06 and
   R03 entry, or the named city entry for return visits. Keep the ticket and any
   follow-up in Spec007. No dispatch of earlier objectives, equipment changes,
   encounter resets, swatch filing, choice writes, journal mutations or save
   calls from these reads. Preserve the active slot, generation one, rights,
   receipts, locked history and earlier awards. Unowned visits remain scenic.
   Respect IC-E3's closed door. The local station requires no old visit, item,
   receipt or unlock. The same model and actions run on a fresh copy with honest
   station provenance. A loan never fabricates an earlier visit.
5. **Reuse the cards with fresh data.** [createGangway](../../../../src/state/optical-gangway.ts)
   shows useful issue identity and ordered replay, but owns the city's
   `spec002:X2`, uses C10 and R06, appends observations and calls completion.
   [createTagLoom](../../../../src/state/tagbridge.ts) requires a
   [Dyers swatch](../../../../src/state/dyers.ts), city journal and award callback.
   Neither is an independent loan evaluator. In the [Tagbridge display](../../../../src/ui/tagbridge-instrument.ts)
   private `settings` and `counters` print “carrier up” and “before empty”.
   The [Quay register](../../../../src/ui/quay-instrument.ts) expects retained city
   fields. Reuse the card layout for `show interfaces trunk`, `show mac address-table`
   and `show ip arp`, deriving every row from its respective snapshot. Include
   command, observer, VRF or family, virtual timestamp and text/keyboard access.
   No live command, device or account is needed.

## Remaining evidence

T010, T011, T020 and T026 need independently derived positive, negative, boundary,
equivalent and malformed cases with exact event ordering, source editions and
reviewers. Consult [Spec002 DL03–05 and DL10](../../../../content/spec002/sources.json),
the [curriculum crosswalk](../../../../specs/007-network-endless-wilderness/research.md)
and [deck contract](../../../../specs/007-network-endless-wilderness/contracts/README.md).
Never generate their expected rows from this probe. T026 also covers the local
Wilderness journeys X4 (W18/W15), X6 (W17/W23) and X7 (W24). None depends on a
prior realm. Only X1 and X2 are mandatory for O04 and O03 respectively, with X6
also required for EW-E3.

T072, T108, T151 and T163 still need actual access, loan parity, exit, retry,
reload, cross-realm and old-history checks. Compare identical observations,
warnings and eligibility with distinct location metadata, including direct start,
lost earlier access and mixed access to the X1 stations. Verify prior ledger
and receipt equality across reads and aborts. Independent teaching review, G0
case locks, save validation, runtime integration and human verification remain open.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
