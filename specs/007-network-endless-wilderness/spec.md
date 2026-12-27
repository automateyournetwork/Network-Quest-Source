# Spec007 · The Endless Wilderness

## The Network Layer · Network Quest III · The Legend of the Lost Routes

**Feature branch** `007-network-endless-wilderness` · **Created** 2026-12-16 · **Status** The owner approved the [December 19 review](#session-2026-12-19--exploration-and-pacing) following the [50 planning passes](plan.md#planning-review-log--50-passes). EW-T002 records any remaining defaults. **Local implementation initiated December 19, 2026.**

> *Every destination has a path. But does it have a way home?*

The design is for the third episode of **Network Quest**. The apprentice steps through the Iron City's Wilderness Postern still carrying the letter that left the Underworld. The Seal has stamped the gateway's local receipt, but the far address is still written on the letter: `198.51.100.7`. Beyond the gate an enchanted wilderness opens out, with forests, kingdoms, buried temples, floating islands and a glowing civilization beyond the northern mountains. The **Great Atlas**, the living book of every known route, is fading. Villages vanish from its pages. Roads lead back to themselves. Messengers leave and never return.

Layer 1 taught the apprentice to build a connection, and Layer 2 taught them to cross a city. Layer 3 teaches them to connect a world. The central actions are to:

- ride a packet across a router and watch it get a new Ethernet envelope at every hop;
- read a routing table and predict the next hop;
- bring cartographers (routing protocols) to agreement;
- prove that a path exists *and* that there is a way back;
- do all of this in two addressing civilizations, IPv4 and IPv6.

This is the largest Network Quest adventure so far: **24 rooms** in seven regions, against 12 in each earlier level. Five rooms form a separate IPv6 civilization. The proposed first main route takes 180–300 minutes after the apprentice crosses the Postern. Optional fieldwork adds time.

The following govern inherited behavior:

- the [constitution](../../.specify/memory/constitution.md);
- the [shipped Underworld contract](../../SPEC.md) and [build contract](../../PLAN.md);
- the [Iron City specification](../002-data-link-iron-city/spec.md);
- the [player library](../001a-player-guides/spec.md);
- the commerce precedents in [Spec003](../003-layer-one-monetization/spec.md) and [Spec005](../005-iron-city-commerce/spec.md);
- the combined edition in [Spec006](../006-combined-web-launch/spec.md).

Spec007 uses its own IDs, and its release evidence starts empty. Writing this specification and its [plan](plan.md) does not start implementation (C2, C3, C15).

## Clarifications

### Session 2026-12-16 · owner direction

The owner's direction for Layer 3, and the answers to four intake questions, are listed below. Each item says where the specification applies it.

- **Scope of this feature's documents.** Spec007 produces `spec.md` and `plan.md` through 50 documented refinement passes. The intake named Astra GPT6.3 for subsequent implementation. The owner separately initiated a local build on December 19. Publication and commerce require separate authority.
- **Layer 3 matters most among the lower layers.** Routing happens here. Cover IPv4 and IPv6. Put IPv6 together in its own separate region. Give **static routing, RIP, RIPv2, OSPF, EIGRP, IS-IS and BGP** each one or more dedicated rooms. Applied in the [room table](#the-wilderness-and-its-walk-map) and [scored rules](#scored-learning-rules-and-paper-cases). Every scored IPv6 lesson lives in Region VI (W19–W23). IPv6 appears elsewhere only as a labeled signpost that teaches no IPv6 rule of its own: the W17 6in4 portal (IPv4 carrying IPv6, scored under NW17 as encapsulation), the IPv6 half of X6 (scored at W23), IPv6CP in optional X8, and the EW-E3 check at W24, which reuses Region VI tools.
- **The ARP Seal returns**, and the Layer 2/Layer 3 connection must be clear. Applied in NW01, NW03, NW21 and X2, and in the Seal's arc from W01 to W24.
- **One new Layer 1/2/3 quest, several Layer 2/3 integrations, and set-up for future Layer 3/4 integrations.** Applied in X1 (L1+L2+L3), X2–X5 and X8 (L2/L3), X6–X7 (L2/L3/L4) and the [forward contract](#forward-contract-for-the-great-crossing).
- **24 rooms maximum.** The theme is The Endless Wilderness, *The Cartographers of the Lost World*: exploration, wilderness, kingdoms, ancient magic, cartography, diplomacy, and competing and lost civilizations.
- **Canon reconciliation (C8), owner choice "Blend".** **The Lost** is this realm's manifestation of the Outage: it erases destinations from the Atlas. **The Black Hole** is a misunderstood Null0 discard route who first appears guilty and later becomes an ally in summarization. The **Border Guardian Phoenix** is the Pathfinder's legendary helper and guards the kingdom borders at the BGP rooms. **Baron von BGP** hosts the Bazaar. The prefix-shifting phoenix at W23 is an explicit crystal variant of the Border Guardian Phoenix, not a second identity. No constitutional amendment is required.
- **Count Downula.** The vegetarian candle bat who extinguishes one TTL candle per router hop keeps his pun name. He gets an original catchphrase and does not imitate a counting-vampire character from television (C1, C13).
- **Price.** The owner's target for this much larger level is **US$9.99** before tax. Level 1 remains US$4.99 and Level 2 US$6.99, as Spec003 and Spec005 record; the US$7.99 in the intake table was a mistake. SKUs, bundles, refunds and checkout belong to a separate commerce feature, as with Spec003 and Spec005. This specification defines the gameplay boundary that commerce consumes: the free rooms, scenic rooms and the direct start. **Engineering default, following Spec005 L2-02, L2-08 and L2-13:** without Level 3, W01–W03 are free and fully playable, with O01–O03 (including X2 and its W03 loan station) and no binding choice. W04–W24 are a scenic tour that leaves the campaign, the wilderness ledger, the notebook and any save unchanged. A Level 3 owner who loses Level 1 or 2 keeps the wilderness playable and saveable (EW-SAVE). The commerce feature may move this line only with the owner's approval.
- **Branch.** The owner directed closing the Spec006 working state and starting Spec007 on its own branch. The publication hold at intake was superseded by the [Spec006 release record](../../docs/implementation/spec006/HANDOFF.md).

### Session 2026-12-19 · exploration and pacing

- **“Allow exploration, require all 23 core proofs to sign.”** The four walking gates stand. Players may reach W24 with gaps, inspect the hearing and return to the field. Every final signature, including Responsible Closure, needs O01–O23. The earlier EW-B1 decision still follows O09.
- **“Adventure first, with deeper engineering challenges at optional stations.”** Each room gives the apprentice a problem to solve for someone. Its core proof comes from the outcome of that work. Deeper exercises are available separately. The dedicated protocol rooms, Dominion, crossover requirements, media quantities and 180–300 minute first-route target stay in scope.
- **Choices lead to different paths to the ending.** Carry the consequences of the city verdict into playable fieldwork, the accord and the final hearing. The [four routes](#how-the-letter-reaches-the-harbor) include a new investigation after a later city shutdown. All four endings stay reachable on either accord.

**Review disposition.** On December 19, after the review opened in Chrome, the owner wrote “approve the review”. The approved design uses four origins, two accords and four verdicts, with separate checks for movement and signing. The [batch plan](plan.md#december-19-assessment--approved-loop-budget) forecasts 345 assignments with a ceiling of 360. W05 and W21 will test the two art directions. Production review, play evidence and publication remain separate decisions.

**Local start.** The owner separately selected “Begin Spec007 locally under the approved 360-loop ceiling”. Follow the [implementation tasks](tasks.md) and keep the earlier release evidence intact.

### Intake resolutions recorded as engineering defaults

These were defaults at intake. The December 19 decisions take precedence where they overlap.

- **Feature numbering.** The constitution's C8 table lists the Network realm as a "future Network Layer feature". Spec002 says inter-VLAN routing and route choice "belong to Spec003", but feature numbers 003–006 were later used for commerce, polish and launch. **Spec007 is that Network Layer feature.** Spec002's forward references resolve here. The stale C8 table numbering for later realms needs a separate PATCH-level correction, which this feature does not perform.
- **Room 01 naming.** Iron City C12 is already the *Wilderness Postern*. Layer 3 begins on the other side of that gate, at **W01 · The Outer Postern**, joined to `spec002:C12` by a two-way episode door.
- **Duplicate cast names in the intake design were made unique** so that stable IDs, captions and the compendium stay unambiguous:
  - the link-local frog becomes **Effie Eighty**;
  - the unspecified-address ghost becomes **Nil**;
  - the anycast axolotl becomes **Andi**;
  - the route-map moose becomes **Maple the Route-Mapping Marten**, so that Atlas stays the only moose;
  - Professor "OSPFre y" becomes **Professor Osprey**.
- **Variant identities.** The crystal and IPv6 twins of Sir Static, Echo, Natalie the Newt, Sid the caterpillar, Eddie and the Phoenix are declared variants of one character. Each has a shared compendium identity and a variant ID.
- **Curriculum baseline.** Use **CCNA 200-301 v2.0** as the forward-looking curriculum for this episode. [Cisco's February 3, 2027 date](https://blogs.cisco.com/learning/stay-on-track-get-certified-before-the-ccna-refresh) governs exam availability. The owner decides when implementation begins. CompTIA Network+ N10-009 remains the second lens. Depth beyond the CCNA is labeled engineer depth.
- **Media envelope.** Quantities scale from the Spec002 per-room envelope to 24 rooms. See [EW-MEDIA](#presentation-source-assets-and-access).
- **Replay points.** Replaying all 24 rooms to change one choice is too costly. The wilderness therefore offers **Replay the Wilderness** from W01 and a narrower **Return to the Observatory** from W09. See [Critical choices and replay](#critical-choices-and-replay).
- **Defaults added during refinement.** These are also for owner confirmation at EW-T002:
  - Return to the Observatory retires O09 and X4–X7, keeps X1, X2, X3 and X8, and never withdraws recruited companions ([replay points](#critical-choices-and-replay));
  - every ticket, required or optional, has a loan station, so a direct-start player is never blocked ([cross-realm quests](#cross-realm-quests));
  - the free and scenic line follows Spec005: W01–W03 free, W04–W24 scenic (Price, above);
  - same-name and same-species pairs from the intake keep the owner's names with full epithets and distinct silhouettes (EW-MEDIA);
  - the X1 repairs may be made in any order (NW04);
  - every player forms one OSPFv3 adjacency at W22 on either accord (NW22);
  - the region budgets were rebalanced to sum to 180–300 minutes.
  - room-transition budget: 8 MiB per room, interactive within 5 s (EW-PERF).
  - discovery allocation: one per room plus two per Region I–VI, totaling 36.

## User scenarios and acceptance

Qualify imported outcomes as Underworld E01–E03 and city IC-E1–IC-E3, and new outcomes as wilderness EW-E1–EW-E4. Each piece of evidence identifies the realm, room, attempt, configuration and address family that produced it.

The same apprentice, notebook, inventory, compendium and account slot cross the Postern. The normal entrance requires a **signed IC-E1 or IC-E2** in the current city run and a filed handover. IC-E3 closes the gate. Replay Iron City can still earn a service ending. An earlier service verdict may supply the [Dead Letter investigation](#how-the-letter-reaches-the-harbor) while the gate stays closed. Following Spec005, **Start Level 3 · The Endless Wilderness** at the title offers W01 with a recap and a supplied letter. That start needs no earlier purchase or completion.

| Journey | Given and action | Player-visible acceptance |
| --- | --- | --- |
| US1 · P1 · The letter crosses a router | At W01 hand the Postern frame to Gary the Gateway and watch him remove the Ethernet envelope. Inspect the IP letter, ask the Seal to resolve the next hop on the far link, then prepare a new envelope for it. | The player can explain that the destination IP stayed `198.51.100.7`, that TTL fell by one and that both MAC addresses changed. The two envelopes and one letter are inspectable side by side. |
| US2 · P1 · Read the Atlas | At W05 compare competing cartographers for overlapping prefixes, then send three packets. | For each packet the player names the installed route and why. Administrative distance chooses between sources for the *same* prefix. Longest prefix match chooses between *installed* prefixes. |
| US3 · P1 · Make cartographers agree | In the routing forest, form an OSPF adjacency, run SPF after a branch collapses and test an EIGRP feasible successor. | The player predicts the new path or paths before stepping, and sees the predicted packet take them. A non-feasible backup is correctly refused. |
| US4 · P1 · Diplomacy between kingdoms | At W13–W14 bring a BGP session to Established, then choose the path that the treaty requires. | The player explains why the selected path is not the shortest AS path. A route with its own ASN in the path is rejected. |
| US5 · P1 · Enter the Hexadecimal Dominion | Through the Labyrinth tunnel, decode addresses, select address scopes, resolve a neighbor with NDP and rebuild routing for IPv6. | The player explains why the Seal cannot answer in IPv6 and why a link-local next hop is valid but a link-local destination does not leave its link. |
| US6 · P1 · The Three-Layer Disaster | Follow Barry's excavation from a fiber reading through switching to routing. | Repairing the fiber alone does not restore service, and neither does any single repair. All three faults are repaired in any order, and each layer's evidence is attributed to its own observer. |
| US7 · P1 · Deliver and prove the way home | Visit W24, check the docket for missing fieldwork, and return with O01–O23 to certify a path or file a responsible closure. | The player can explore and leave before the docket is complete. Each signature needs all 23 core proofs, the chosen accord, the evidence for that verdict and a warning. The Great Crossing remains a future boundary. |
| US8 · P2 · Return to earlier realms | Take an optional cross-layer ticket back to the Underworld or the Iron City, or use the local loan station. | Observations name their layer, room and time. Passing at a lower layer alone cannot close a routing ticket. |
| US9 · P2 · Consult the boxed game | From an unsaved wilderness room open Volume III at that room, find its spoiler entry and return by keyboard. | Room, note and focus survive. Opening a guide does not write to the save. |

## The wilderness and its walk map

Use stable IDs `spec007:W01` through `spec007:W24` and objectives `spec007:O01` through `spec007:O24`. Apply the episode qualifier to every persisted identifier. The **walking map** shows places the apprentice can visit. A separate **network overlay** for each exercise names routers, links, subnets, autonomous systems and address families. A road on the walking map may carry no route at all.

**The Atlas mechanic.** On arrival the Great Atlas is nearly blank. Each verified observation adds to it:

- an established adjacency draws a road;
- a learned prefix lights a settlement;
- a withdrawn route fades a destination;
- a VRF opens another dimension;
- an IPv6 prefix lights the northern sky.

The Atlas is a view of the player's evidence and the authored routing state, not a source of truth. Fast travel by Atlas lets the player move between rooms they have discovered. It does not count as walking a link and it grants no evidence.

| Room | Region · place · field puzzle | Evidence the player takes away |
| --- | --- | --- |
| W01 | I · **The Outer Postern**. Gary the Gateway, a Galápagos tortoise, receives the Postern frame. Puzzle: *Two Envelopes, One Letter*. | Re-encapsulation across one router hop. Local vs remote decision. TTL and checksum change. |
| W02 | I · **The Valley of Four Numbers**. Fenced farms and numbered cottages. Puzzle: *The Great Land Dispute*, with magical fences. | VLSM plan with network, broadcast and usable ranges. Private, loopback and `/31` and `/32` cases. |
| W03 | I · **The Three-Headed Gatehouse**. HSRP hippos, VRRP vulture, GLBP llamas, SVI iguana, router-on-a-stick flamingo, routed-port rhino. Puzzle: *The King Is Sleeping*. | Virtual IP and virtual MAC, election and preemption, gratuitous ARP effect on the switch, inter-VLAN routing forms. |
| W04 | I · **The Broken Bridge of Three Worlds**. Barry the Backhoe Beaver's excavation. Puzzle: *The Three-Layer Disaster* (X1). | Three independent faults: fiber, trunk allowed list, DHCP relay. Each fault is repaired and verified at its own layer. |
| W05 | II · **The Hall of Living Maps**. Professor Ribbit, Fibber, Adjacent Annie, Lady Ada, Metrick, Longshot, Recursey, the Identical Eels. Puzzle: *The Routing Tribunal*. | RIB vs FIB vs adjacency. AD vs metric vs longest prefix match. Recursive resolution, ECMP. |
| W06 | II · **The Stone Road of Sir Static**. Puzzle: *The Road That Never Changes*. | Static, default, host and floating static routes. IP SLA tracking, BFD, Null0. Why an untracked static route keeps pointing at a fallen bridge. |
| W07 | II · **Ripley's Crooked Creek**. Puzzle: *The Village Sixteen Hops Away*. | RIPv1 distance-vector behavior. Count to infinity stopped by split horizon and poison reverse. Hop 16 means unreachable. |
| W08 | II · **The Masquerade of RIP the Second**. Puzzle: *The Missing Masks*. | RIPv2 classless updates to 224.0.0.9, authentication, discontiguous networks, summarization, passive interfaces. |
| W09 | III · **The Observatory of the Open Shortest Path**. Neutral ground where the forest's cartographers convene. Puzzle: *The Spider's Perfect Web*. After O09, the **Cartographers' Accord** (EW-B1). | OSPFv2 adjacency states, router ID, cost and reference bandwidth, SPF tree before and after a link loss, equal-cost result. |
| W10 | III · **The Council of Area Zero**. Puzzle: *The Election Nobody Wanted*. | DR/BDR election without preemption, priority 0. Areas, LSA types, stub/NSSA filtering, E1 vs E2. |
| W11 | III · **The Valley of DUALity**. Puzzle: *The Mountain Pass Collapse*. | EIGRP FD/RD, feasibility condition, successor, feasible successor, query, variance, stuck in active. |
| W12 | III · **The Lost Temples of IS-IS**. Puzzle: *Hieroglyphic TLV tablets*. | NET decoding, L1/L2/L1-L2 adjacency rules, attached bit, DIS, TLVs. IS-IS control traffic carried directly in Layer 2 frames. |
| W13 | IV · **The Border Gateway Bazaar**. Baron von BGP hosts. The Border Guardian Phoenix keeps the gates. Puzzle: *International Relations*. | BGP finite-state machine to Established, eBGP vs iBGP, next-hop reachability, AS_PATH loop rejection. |
| W14 | IV · **The Parliament of a Thousand Paths**. Puzzle: *The Long Way Is the Right Way*. | Best-path order with Weight, LOCAL_PREF, AS_PATH, ORIGIN and MED. Communities, route reflector, prepending, RPKI origin validity. |
| W15 | IV · **The Ministry of Magical Transportation**. Puzzle: *The Two Villages With the Same Address*. | VRF-Lite with overlapping addresses, NAT/PAT translation table, ACL first match, redistribution with tags, PBR, uRPF. |
| W16 | IV · **The Forest of a Thousand Echoes**. Puzzle: *The Concert Nobody Asked For*. | IGMP and snooping, multicast MAC mapping, PIM-SM shared and source trees, RPF check, SSM, MSDP. |
| W17 | V · **The Labyrinth Beneath the Mountains**. Puzzle: *The Secret Passage*. Its northern portal is the 6in4 passage into the Dominion. | GRE overhead and MTU, IPsec ESP/AH/IKE roles, DMVPN with NHRP, LISP EID/RLOC. Encapsulation alone is not encryption. |
| W18 | V · **The Legendary Label Express**. Puzzle: *Push, Swap, Pop*. | MPLS label stack and PHP, L3VPN RD/RT, SR-MPLS node SID, VXLAN/EVPN overhead and VNI, pseudowire, IRB. |
| W19 | VI · **The Gates of Hexadecimal**. Puzzle: *Speak the Ancient Language*, with runestones. | 128-bit notation, RFC 5952 compression, the `::` rule, prefix and /64, modified EUI-64. |
| W20 | VI · **The Five Kingdoms of Addressing**. Puzzle: *The Frog Who Couldn't Leave His Island*. | GUA, link-local, ULA, multicast, anycast, loopback, unspecified. Scope. No broadcast. Several addresses on one interface. |
| W21 | VI · **The Neighbourhood of Glowing Lanterns**. Puzzle: *The Retirement of the ARP Seal*. | NDP NS/NA/RS/RA, solicited-node multicast and its MAC, SLAAC, DAD, DHCPv6 flags, RA guard, MLD. |
| W22 | VI · **The Crystal Routing Citadel**. Puzzle: *The Great Recalculation*. | IPv6 static routes with link-local next hops, OSPFv3, EIGRP for IPv6, IS-IS for IPv6, RIPng, MP-BGP. Hop Limit, Packet Too Big, no router fragmentation. |
| W23 | VI · **The Bridge Between Two Universes**. Puzzle: *The Impossible Friendship*. | Dual stack, NAT64/DNS64 address synthesis, NPTv6 caveat, SRv6 view, PMTUD and MSS. |
| W24 | VII · **The Last Router and the Great Crossing**. Puzzle: *The Letter That Finally Arrived*. Final verdict EW-B2. | End-to-end delivery and return path in both families. Traceroute evidence. Reachability vs service. The Layer 4 handoff. |

**Internal walk edges, bidirectional (29):** W01–W02, W01–W03, W02–W03, W03–W04, W04–W05, W05–W06, W05–W07, W06–W08, W07–W08, W08–W09, W09–W10, W09–W11, W10–W12, W11–W12, W12–W13, W13–W14, W13–W15, W14–W16, W15–W16, W15–W17, W17–W18, W17–W19, W19–W20, W20–W21, W20–W22, W21–W22, W22–W23, W23–W24, W18–W24.

The episode door connects `spec002:C12` and W01 in both directions. Cross-layer tickets use existing Underworld and Iron City corridors.

**Region gates.** The walking map has four story gates:

- W04–W05 opens when the Broken Bridge is repaired (O04);
- W08–W09 opens after O08;
- W17–W19 opens when the 6in4 passage is built (O17);
- W23–W24 and W18–W24 both stay closed until O18 **and** O23 are complete. Then both roads into W24 open together.

The edges inside a region are open, so free walking can reveal rooms early. Credit for an objective needs fresh evidence from that room's lesson. When a gate is closed, Talk or Look names the missing objective and gives directions back to it. The two roads into W24 allow an early visit. The [hearing](#critical-choices-and-replay) checks the remaining fieldwork when the apprentice wants to sign.

**First route budget.** These are proposed targets:

| Region | Rooms | Minutes |
| --- | --- | ---: |
| I | W01–W04 | 25–40 |
| II | W05–W08 | 30–50 |
| III | W09–W12 | 35–60 |
| IV | W13–W16 | 35–60 |
| V | W17–W18 | 15–25 |
| VI | W19–W23 | 30–50 |
| VII | W24 | 10–15 |

The region ranges sum to 180–300 minutes. Time the first route from W01 through one verdict, including O01–O23, X2 at W03, X1 at W04, the chosen accord's assignment and any return trips for missing proofs. Include X6 on an EW-E3 route. Record optional tickets, engineering stations, side quests, discoveries and practices separately. There is no in-game deadline.

## Requirements and teaching scope

Use the December 2026 baseline of **Cisco CCNA 200-301 v2.0** (Cisco exam topics PDF, 3 pages, created 2026-05-14) and **CompTIA Network+ N10-009**. This is an adventure informed by those objectives. The player need not pass an exam or memorize vendor commands. CCNA v2.0 weights IP Routing at 20%. Its objectives cover:

- routing-table interpretation (3.1);
- IPv4 and IPv6 static routes (3.2a–d);
- single-area OSPFv2 and OSPFv3 (3.3a–d);
- the operational status of HSRP and VRRP (3.4);
- IPv4 and IPv6 addressing (1.3, 1.4);
- DHCPv4 relay (1.7);
- Layer 2/3 interfaces, 802.1Q subinterfaces and SVIs (2.1a, 2.1b, 2.1d);
- ping, traceroute and capture (2.4);
- NAT/PAT (4.3);
- IPsec VPN description (4.5);
- IPv4 ACLs: standard, extended, numbered and named (4.6);
- DHCP snooping, DAI and RA guard (4.7a, 4.7b, 4.7d).

RIP, EIGRP, IS-IS, BGP, multi-area OSPF, multicast, MPLS, segment routing, VXLAN/EVPN, LISP and DMVPN go beyond CCNA v2.0. They are taught as **engineer depth** with a CCNP Enterprise reference lens whose objective numbers are pinned at G0. The main path requires each protocol room's core lesson and keeps the deepest material in optional stations. [Cisco CCNA v2.0 exam topics](https://learningcontent.cisco.com/documents/marketing/exam-topics/200-301_CCNA_v2.0_Exam_Topics_PDF.pdf) · [CompTIA Network+](https://www.comptia.org/certifications/network)

| Curriculum responsibility | Where and how deeply it is taught | Exam lens |
| --- | --- | --- |
| IPv4 addressing and the L2/L3 boundary | Required W01–W04. Default gateway, local vs remote, re-encapsulation, VLSM, private and special ranges, FHRP, SVI, subinterfaces, routed ports, DHCP relay, DAI. | CCNA 1.3, 1.6, 1.7, 2.1a/b/d (routed ports, router-on-a-stick 802.1Q subinterfaces, SVIs), 3.4, 4.7a/b (the DAI red herring depends on DHCP snooping bindings). Network+ addressing and routing objectives, pinned at G0. |
| Route selection | Required W05–W06. RIB/FIB/adjacency, AD, metric, longest prefix match, recursion, ECMP, static/default/host/floating routes, tracking, BFD, Null0. | CCNA 3.1, 3.2a–d. |
| Distance-vector routing | Required W07–W08. RIPv1/v2, loops and their remedies, classful vs classless operation. W11 EIGRP DUAL. | Engineer depth. Network+ routing protocols. |
| Link-state routing | Required W09–W10 and W12. OSPFv2 single area as the CCNA core, multi-area and LSA filtering as depth. IS-IS levels and TLVs. | CCNA 3.3a–d. Engineer depth for multi-area OSPF and IS-IS. |
| Inter-domain routing and policy | Required W13–W15. BGP sessions and attributes, RPKI. NAT/PAT, ACLs, VRF, redistribution, PBR, uRPF. | CCNA 4.3, 4.6. Engineer depth for BGP and VRF. |
| Multicast, tunnels and label switching | Required core lessons at W16–W18, with depth in optional stations. | CCNA 4.5 (IPsec description). Engineer depth for the rest. |
| IPv6 | Required W19–W23. Notation, address types, NDP/SLAAC/DHCPv6, IPv6 routing for every protocol family taught in IPv4, transition and MTU behavior. | CCNA 1.4, 3.2 (IPv6), 3.3 (OSPFv3), 4.7d. |
| End-to-end diagnosis | Required W24. Ping, traceroute, return path, asymmetric routing, reachability vs service, transport identification. | CCNA 2.4. |

Ethernet framing, MAC learning, VLANs, STP and ARP basics belong to Spec002. This episode reapplies them and does not re-teach them. TCP/UDP behavior, ports, sequencing and reliability belong to the Layer 4 realm. Spec007 identifies the protocol field and stops there. Wireless RF, WAN carrier provisioning, router hardware internals and full protocol state machines beyond the declared models are outside the episode.

### Declared models and labeling

Every scored exercise uses a **declared model**: an authored topology, a starting state, and a bounded set of protocol behaviors stepped in virtual time. Protocol exercises are finite authored traces and bounded calculations. They are not general protocol implementations. A Cisco IOS XE profile supplies default values such as administrative distance, timers and HSRP MACs. Values that come from a vendor carry that vendor's name, and standards-defined values cite their RFC. Fictional balancing or travel-cost numbers are labeled fictional. Use only documentation and private address space:

- IPv4 `192.0.2.0/24`, `198.51.100.0/24` and `203.0.113.0/24` (RFC 5737), plus RFC 1918 space;
- IPv6 `2001:db8::/32` (RFC 3849);
- documentation ASNs 64496–64511 and 65536–65551 (RFC 5398).

### Scored learning rules and paper cases

Each **NW** rule is an observable product requirement. The worked cases are candidate expected answers. An independent reviewer verifies correct, incorrect, boundary and equivalent answers against the cited section before evaluator construction (C10). Every exercise specifies its initial tables, topology, address family, profile and eligible actions. Ambiguous or unsupported input stops the exercise with a content error and never becomes a learner failure. A wrong prediction shows the observed result, permits inspection and invites another attempt.

**NW01 · Two envelopes, one letter (W01).** Continue the [Iron City Postern letter](../../docs/evidence/spec002/T100/letter.json). The 30-byte IPv4 packet carries the two bytes `NQ` in UDP. A direct start supplies the same example with its origin labeled and grants no city credit.

- Messenger `192.0.2.31/24`, MAC `02:00:00:00:10:31`, VLAN 10 after repair.
- Gateway `192.0.2.1`, MAC `02:00:00:00:10:01`, on Alder A3.
- Destination `198.51.100.7`.

The arriving frame has destination MAC `02:00:00:00:10:01`. Gary checks the frame against his interface, removes the Ethernet header and FCS, validates the IPv4 header and looks up `198.51.100.7`. The W01 table selects `198.51.100.0/24 via 203.0.113.2` out Gi0/1 on the `203.0.113.0/30` link. Gary decrements TTL from 64 to 63 and updates the header checksum. The Seal resolves `203.0.113.2` on that link. Adjacent Annie writes the new frame with source `02:00:00:00:30:01` and destination `02:00:00:00:30:02`, the illustrative MACs already shown at Iron City C12. The source IP `192.0.2.31` and destination IP `198.51.100.7` are unchanged in this no-NAT profile.

Grade four things:

1. the arriving destination MAC;
2. the departing destination and source MACs;
3. the unchanged IP addresses;
4. the TTL value.

Incorrect candidates are:

- "the destination MAC is the remote host's";
- "the IP destination becomes the next hop";
- "TTL is unchanged".

At the boundary, a TTL-1 packet arriving at Gary is discarded and generates ICMP Time Exceeded. This is Count Downula's last candle. A packet for `192.0.2.20`, on-link at the messenger, never reaches Gary. [RFC 1812 §§5.2–5.3](https://www.rfc-editor.org/rfc/rfc1812.html) · [RFC 791](https://www.rfc-editor.org/rfc/rfc791.html) · [RFC 826](https://www.rfc-editor.org/rfc/rfc826.html)

**The Seal's limit.** When the player asks her to resolve `198.51.100.7` from W01, she unfolds her beach chair. ARP resolves only addresses on the local link. The exhibit compares this refusal with the next-hop resolution she can do. The optional Proxy ARP station uses a separate lab. A host `10.20.0.31` configured with `/16` instead of `/24` ARPs for `10.20.1.7`. Gary has a route out a different link and Proxy ARP enabled. He answers with his own ingress MAC for the off-subnet target. Correct the mask and observe the host resolve its gateway instead. The case is labeled a workaround that masks a configuration error. [RFC 1027](https://www.rfc-editor.org/rfc/rfc1027.html)

**NW02 · The Great Land Dispute (W02).** Address block `10.20.0.0/24`. The five families need 100, 50, 25, 10 and 2 hosts. Allocate largest first, on aligned boundaries:

| Family | Need | Prefix | Network | Usable range | Broadcast |
| --- | ---: | --- | --- | --- | --- |
| Badgers | 100 | /25 | 10.20.0.0 | .1–.126 | .127 |
| Herons | 50 | /26 | 10.20.0.128 | .129–.190 | .191 |
| Voles | 25 | /27 | 10.20.0.192 | .193–.222 | .223 |
| Wrens | 10 | /28 | 10.20.0.224 | .225–.238 | .239 |
| Bridge link | 2 | /30 or /31 | 10.20.0.240 | .241–.242 (/30) or .240–.241 (/31) | .243 (/30) or none (/31) |

What remains is `10.20.0.244/30` and `10.20.0.248/29` with the /30 link, or `10.20.0.242/31`, `10.20.0.244/30` and `10.20.0.248/29` with the /31 link. Both are graded remainders.

- **Accepted alternatives:** any non-overlapping aligned plan that meets every need.
- **Incorrect:** overlaps, misaligned networks such as `10.20.0.100/26`, and assigning `.127` to a cottage in the shown `/25`. Determine the role of each address from the submitted layout. On a point-to-point `/31`, both endpoints count.
- **Boundaries:** a /25 holds 126 usable hosts and 126 Badgers fit exactly; 127 would not. /31 on a point-to-point link has no broadcast (RFC 3021). /32 is a host route or loopback.

Exhibits distinguish RFC 1918 ranges, `127.0.0.0/8` loopback, `169.254.0.0/16` link-local and `100.64.0.0/10` shared space. [RFC 1918](https://www.rfc-editor.org/rfc/rfc1918.html) · [RFC 4632](https://www.rfc-editor.org/rfc/rfc4632.html) · [RFC 3021](https://www.rfc-editor.org/rfc/rfc3021.html) · [RFC 6890](https://www.rfc-editor.org/rfc/rfc6890.html)

**NW03 · The King Is Sleeping (W03, X2).** VLAN 30 is `10.30.0.0/24` with virtual IP `10.30.0.1`.

- **HSRPv1 group 30:** Henry `10.30.0.2` with priority 110 and preempt, Harriet `10.30.0.3` with priority 100. The virtual MAC is `0000.0c07.ac1e`, because 30 is `0x1e`. Henry is active.
- **The failure.** When Henry stops sending hellos, Harriet becomes active after the hold time. The Cisco profile default is hello 3 s and hold 10 s. She sends a gratuitous ARP for `10.30.0.1` from the same virtual MAC.
- **What changes.** Hosts' ARP entries for the gateway keep the same IP-to-MAC mapping. The **switch's MAC table** moves the virtual MAC to Harriet's port because it learns from the gratuitous frame's source. That is the X2 lesson: the hosts change nothing, and the switch relearns.
- **Recovery.** Henry returns with preempt and takes over again. Without preempt he would stay standby.
- **Comparison stations.** IPv4 VRRP group 30 uses `0000.5e00.011e` (RFC 9568 §7.3). GLBP gives one virtual IP several virtual forwarder MACs, so an AVG can hand different hosts different MACs.
- **Inter-VLAN routing forms.** Sir Vector shows an SVI (`interface Vlan30`). Dot the flamingo shows router-on-a-stick subinterfaces `g0/0.10` and `g0/0.30` with dot1q tags. Rudy shows a routed port (`no switchport`).
- **Incorrect:** "every host must re-ARP after failover" and "the virtual MAC changes on failover" (HSRP within one group).

[RFC 9568 §7.3](https://www.rfc-editor.org/rfc/rfc9568.html#section-7.3) · [RFC 2281](https://www.rfc-editor.org/rfc/rfc2281.html) · [Cisco HSRP configuration guide, IOS XE](https://www.cisco.com/c/en/us/td/docs/ios-xml/ios/ipapp_fhrp/configuration/xe-16/fhp-xe-16-book/fhp-hsrp.html)

**NW04 · The Three-Layer Disaster (W04, X1).** Barry has dug through the span between the wilderness distribution switch and its router. The incident has three independent faults:

1. **Layer 1:** a severed fiber. The receive reading is below sensitivity under the reused Spec001 optical profile, and there is no carrier.
2. **Layer 2:** the replacement trunk omits VLAN 40 from its allowed list.
3. **Layer 3:** the replacement SVI for VLAN 40 lacks its DHCP relay (`ip helper-address`).

**Repair and verification.** The player may make the three repairs in any order, for example configuring the helper while the fiber is still cut. A layer's proof can be observed only once the layers below it work, so the evidence arrives bottom-up. In that observation sequence, repairing fault 1 restores carrier. STP reconverges and VLAN 10 works, but VLAN 40 hosts still cannot reach their gateway. Repairing fault 2 restores ARP to the gateway, and the OSPF adjacency and connected route return. The VLAN 40 hosts that hold leases recover. A new host still cannot obtain an address. Repairing fault 3 makes the relay unicast DISCOVER to the server. The relay sets giaddr to the SVI address `10.40.0.1`, and the server picks the `10.40.0.0/24` pool. A DORA exchange completes. The player must prove each layer with its own observer: optical reading, trunk and MAC table, then routing table and DHCP binding.

**Red herring.** Deputy DAI the Bloodhound reports a dropped ARP from a static host that has no DHCP snooping binding. The correct finding is "needs an ARP ACL or approved binding, unrelated to the outage".

**Incorrect:** declaring service restored after carrier returns, and adding a static IP to work around the missing relay. [RFC 2131 §4.1](https://www.rfc-editor.org/rfc/rfc2131.html) · [RFC 1542 §4](https://www.rfc-editor.org/rfc/rfc1542.html) · [Cisco DHCP relay](https://www.cisco.com/c/en/us/td/docs/ios-xml/ios/ipaddr_dhcp/configuration/xe-16/dhcp-xe-16-book/config-dhcp-relay-agent.html)

**NW05 · The Routing Tribunal (W05).** R5's connected links are `203.0.113.4/30` (R5 `.5`), `203.0.113.8/30` (`.9`), `203.0.113.12/30` (`.13`) and `203.0.113.24/30` (`.25`). Each next hop below is the far end of one of them. The router R5 holds these candidates:

- `198.51.100.0/24`: static via `203.0.113.6`, AD 1. OSPF via `203.0.113.10`, AD 110. eBGP via `203.0.113.14`, AD 20.
- `198.51.100.0/25`: OSPF via `203.0.113.10` and via `203.0.113.26`, cost 20 on each path.
- `0.0.0.0/0`: static via `203.0.113.14`.

**Lady Ada** installs the static route for the /24, because the lowest AD wins among sources for the *same* prefix. The /25 and the default have one source each.

**Longshot** forwards three packets:

- `198.51.100.7` matches the /25 through OSPF, because the longest match among installed prefixes wins;
- `198.51.100.200` matches the /24 through the static route, because the /25 covers only `.0`–`.127`;
- `192.0.2.99` matches the default.

**Metrick** compares only within one protocol. The two OSPF paths of cost 20 to `198.51.100.0/25` are both installed (ECMP). In this [per-destination profile](https://www.cisco.com/c/en/us/td/docs/ios-xml/ios/ipswitch_cef/configuration/xe-16-6/isw-cef-xe-16-6-book/isw-cef-load-balancing.html), Fibber sends repeated packets for the same source and destination along the same path while the table is stable. Use a second host pair chosen to exercise the other path.

**Recursey** resolves `203.0.113.6` through the connected route `203.0.113.4/30`. Adjacent Annie shows the prebuilt rewrite for that next hop. The Cisco profile's AD values are 0, 1, 5, 20, 90, 110, 115, 120, 170, 200 and 255, labeled vendor defaults.

**Incorrect:** "the static route wins for `198.51.100.7` because AD 1 is lowest" (it confuses AD with prefix length), and comparing an OSPF cost with an EIGRP metric. [RFC 1812 §5.2.4.3](https://www.rfc-editor.org/rfc/rfc1812.html) · [Cisco, route selection](https://www.cisco.com/c/en/us/support/docs/ip/enhanced-interior-gateway-routing-protocol-eigrp/8651-21.html)

**NW06 · The Road That Never Changes (W06).** The primary route is `ip route 198.51.100.0 255.255.255.0 203.0.113.2 track 1`. Track 1 follows an IP SLA ICMP echo to `198.51.100.254`. The floating backup is `ip route 198.51.100.0 255.255.255.0 203.0.113.18 10`.

- **The fallen bridge.** A far link fails but `203.0.113.2` stays up. The *untracked* version of the primary keeps the route installed, and packets are lost beyond it. That is Sir Static's sign pointing at the fallen bridge.
- **With tracking,** direct the [SLA probe only over the primary](https://www.cisco.com/c/en/us/td/docs/ios/dial/configuration/guide/15_0s/dia_15_0s_book/dia_rel_stc_rtg_bckup.pdf#page=3) even when the tracked /24 is withdrawn. Let ordinary traffic to `.7` use the floating route at AD 10 while the probe to `.254` still fails. Repair the bridge, observe the primary probe recover and verify that the primary route returns.
- **Single-hop BFD** (Biff the hummingbird) detects a failure to the adjacent peer quickly. In this case the peer remains reachable when the far bridge fails.
- **Null0** (the Black Hole) holds `10.20.0.0/16`. The summary's unused space is discarded instead of following the default back out, which prevents a loop.
- **Kinds of route:** default `0.0.0.0/0`, network route, host route `/32`, fully specified route.
- **Boundary:** a "floating" route left at AD 1 ties the primary, so both install as equal-cost paths and the backup carries traffic while the primary is healthy. A floating route must have a higher AD than the primary. AD 10 is above static 1 and below every dynamic default except connected (0) and EIGRP summary (5).

[RFC 5880](https://www.rfc-editor.org/rfc/rfc5880.html) · [Cisco, IP SLA object tracking](https://www.cisco.com/c/en/us/td/docs/ios-xml/ios/ipsla/configuration/xe-16/sla-xe-16-book/sla-icmp-echo.html)

**NW07 · The Village Sixteen Hops Away (W07).** Routers A–B–C sit in a line, and network N is behind C, one hop from C. In the RIPv1 profile each router advertises its full table every 30 s by broadcast to UDP 520. Metric 16 means infinity.

**Without split horizon:** N fails at C. Before C's poisoned update arrives, B advertises N at metric 2 to C. C then believes N is at 3 via B, B believes 4 via C, and so on. The bounded trace steps in virtual time until the metric reaches 16. The sixteenth lily pad sinks.

**With split horizon** (B does not advertise N back toward C) **and with poison reverse,** C's route poisoning ends the loop at once. The player marks the update that breaks the cycle.

**Timers:** update 30, timeout 180, garbage collection 120 (RFC 2453 values for RIPv2, used identically here). **Classful behavior:** RIPv1 carries no mask.

**Incorrect:** "RIP picks the faster path" (it counts hops), and "hop 16 is reachable". [RFC 1058](https://www.rfc-editor.org/rfc/rfc1058.html) · [RFC 2453 §3.4](https://www.rfc-editor.org/rfc/rfc2453.html)

**NW08 · The Missing Masks (W08).** The subnets `172.16.1.0/24` and `172.16.2.0/24` are separated by `10.0.0.0/30`.

- **RIPv1 and classful auto-summary** advertise only the classful `172.16.0.0` across the `10.0.0.0` boundary, and RIPv1 carries no mask. Neither router learns the other's /24, so the two subnets cannot reach each other. In the optional three-router variant, the middle router receives two equal `172.16.0.0/16` summaries and sends some traffic to the wrong side.
- **RIPv2 with auto-summary disabled** advertises both /24s with masks. Updates go to multicast `224.0.0.9`.
- **Authentication:** MD5 authentication with a key mismatch rejects the update.
- **Passive interfaces** suppress updates toward hosts while the subnet is still advertised.
- **Summarization:** Summy shows a manual summary at a boundary.

**Incorrect:** "RIPv2 uses broadcast", and "a passive interface removes its subnet". [RFC 2453](https://www.rfc-editor.org/rfc/rfc2453.html) · [RFC 4822](https://www.rfc-editor.org/rfc/rfc4822.html)

**NW09 · The Spider's Perfect Web (W09).** OSPFv2 runs directly over IP protocol 89. **Router ID selection:** a manual value, else the highest loopback, else the highest active interface address. **Adjacency progress:** Down, Init, 2-Way, ExStart, Exchange, Loading, Full. **Requirements for an adjacency:**

- matching area;
- matching hello and dead timers (10/40 on broadcast);
- the same subnet and mask on broadcast networks;
- matching authentication;
- matching stub flags;
- matching MTU, since a mismatch stalls at ExStart/Exchange.

**Cost** is the reference bandwidth divided by the interface bandwidth (RFC 2328 leaves the interface cost to configuration). At the Cisco profile's default reference of 100 Mb/s, labeled a vendor default, both 1 and 10 Gb/s interfaces cost 1. With `auto-cost reference-bandwidth 100000` they cost 100 and 10.

**SPF case.** Five routers are joined by these links, all point-to-point: A–B 10, A–C 5, C–B 3, B–D 1, C–D 9, D–E 4, C–E 2.

From A, the shortest costs are C 5, E 7, B 8 and D 9. The SPF tree is A→C, C→B, C→E, B→D.

Then C–B collapses. Now C is 5, E 7 and B 10. D is 11 by two paths, A–B–D and A–C–E–D, and both are installed as ECMP. Dijkstra's silver thread splits in two.

**Incorrect:** "D via C–D at 14", and keeping the pre-failure path. [RFC 2328 §§10, 16](https://www.rfc-editor.org/rfc/rfc2328.html) · [Cisco, OSPF cost](https://www.cisco.com/c/en/us/support/docs/ip/open-shortest-path-first-ospf/7039-1.html)

**NW10 · The Election Nobody Wanted (W10, engineer depth beyond single-area).** **DR/BDR election** on a broadcast segment: highest priority, then highest router ID. Priority 0 is never eligible.

**Election case.** Routers with RIDs `1.1.1.1`, `2.2.2.2` and `3.3.3.3`, all at priority 1, elect DR `3.3.3.3` and BDR `2.2.2.2`. Dora has priority 0 and is furious. Bruno joins later with priority 200 and does **not** preempt. He becomes DR only after the existing DR and BDR fail or the OSPF processes restart.

**Areas and LSAs.**

- Area 0 is the backbone.
- ABRs connect areas, and ASBRs inject externals.
- LSA types: 1 router, 2 network, 3 summary, 4 ASBR summary, 5 external, 7 NSSA external.
- A stub area blocks types 4 and 5 and receives a default. Totally stubby also blocks type 3 except the default.
- An NSSA carries type 7. Its elected translator converts an eligible external to type 5. In the comparison case a clear P-bit prevents translation.
- An E2 external keeps its seed metric (20 for most redistributed sources in the Cisco profile, labeled a vendor default). An E1 external adds the internal cost to the ASBR.

[RFC 2328 §§9.4, 12](https://www.rfc-editor.org/rfc/rfc2328.html) · [RFC 3101](https://www.rfc-editor.org/rfc/rfc3101.html)

**NW11 · The Mountain Pass Collapse (W11).** Destination N is reached through three neighbors. Costs are in scaled illustrative metric units:

| Neighbor | Reported distance (RD) | Link | Computed distance | Role |
| --- | ---: | ---: | ---: | --- |
| X | 20 | 10 | 30 | **Successor**. FD = 30. |
| Y | 25 | 15 | 40 | **Feasible successor**, because 25 < 30. |
| Z | 35 | 10 | 45 | Not feasible, because 35 ≥ 30 might loop. |

When X fails, Y is installed immediately with no query. If Y were absent, N would go **active** and queries would go out (Query the quokka). A neighbor that never replies is stuck in active (SIA the sloth).

**Variance 2** installs Y (40 < 60) for unequal-cost sharing but never Z, which is not feasible. The **engineer view** computes one classic metric: 1 Gb/s minimum bandwidth over three hops of 10 µs gives 256 × (10⁷/10⁶ + 30/10) = 256 × 13 = **3,328**. The wide metric of named mode is a labeled comparison.

**Boundary:** RD equal to FD is **not** feasible.

**Incorrect:** "Z is a backup because its total is close", and "variance installs any route within the multiplier". [RFC 7868 §§3.3, 3.5, 5.6.1](https://www.rfc-editor.org/rfc/rfc7868.html)

**NW12 · The Lost Temples (W12).** Decode the NET `49.0001.1921.6800.1001.00`: AFI 49 (private), area `0001`, system ID `1921.6800.1001`, NSEL `00`.

- **Adjacency rules.** L1 adjacencies require the same area. L2 adjacencies do not.
- **The attached bit.** In this [IS-IS profile](https://www.cisco.com/c/en/us/td/docs/routers/ios-xe/ip-routing/b-ip-routing/m_irs-ovrvw-cf.html), the Double-Crowned Sphinx advertises attachment in its L1 LSP 0 while it has L2 connectivity into another area. L1 routers can use the nearest attached router as their default. Test the loss of the last such connection.
- **DIS election.** Highest priority wins (default 64), then highest SNPA MAC. The election is preemptive and there is no backup DIS.
- **Metrics.** Narrow metrics allow at most 63 per interface. Wide metrics extend this (RFC 5305). The Cisco profile default is 10 per interface.
- **The Layer 2 revelation.** IS-IS PDUs ride in 802.2 LLC frames (DSAP/SSAP `0xFE`) **without an IP header**. The Iron City frame view returns and shows that no IPv4 EtherType is present.

**Incorrect:** "two routers in different areas can form an L1 adjacency", and "IS-IS runs over IP". [ISO/IEC 10589:2002](https://www.iso.org/standard/30932.html) · [RFC 1195](https://www.rfc-editor.org/rfc/rfc1195.html) · [RFC 5305](https://www.rfc-editor.org/rfc/rfc5305.html)

**NW13 · International Relations (W13).** Kingdom A is AS 64496 and Kingdom B is AS 64497. **Session states:** Idle, Connect, Active, OpenSent, OpenConfirm, Established, over TCP 179. Porter the pigeon insists on his three-step greeting first, as a Layer 4 teaser that is not scored.

**Diagnosis.** B's neighbor statement uses `remote-as 64498`. TCP 179 connects, but A's OPEN carries AS 64496, so B sends a NOTIFICATION (OPEN Message Error, subcode 2 Bad Peer AS, RFC 4271 §6.2) and the session drops to Idle and retries. The Cisco profile's summary shows Idle or Active and never Established. Correcting the AS reaches Established. OPEN, UPDATE, KEEPALIVE and NOTIFICATION messages are visible. The Cisco profile's default keepalive and hold time are 60 and 180 s, labeled as vendor defaults. RFC 4271 §10 suggests a hold time of 90 s with keepalives at one third of it. The negotiated hold time is the lower of the two peers' values (§4.2).

**Rules shown:**

- An eBGP peer is normally directly connected. The Cisco default eBGP TTL is 1 unless multihop is configured.
- iBGP keeps the eBGP next hop by default. An iBGP route whose next hop is unreachable is not used until `next-hop-self` or an IGP route fixes it.
- AS_PATH loop prevention: A rejects a route whose AS_PATH contains 64496.

**Incorrect:** "BGP chooses the shortest geographic path", and "iBGP rewrites the next hop by default". [RFC 4271 §§8, 9.1](https://www.rfc-editor.org/rfc/rfc4271.html) · [RFC 4456](https://www.rfc-editor.org/rfc/rfc4456.html)

**NW14 · The Long Way Is the Right Way (W14).** **Cisco best-path order** (abridged; AIGP is omitted, and the engineer view expands step 10):

1. a reachable next hop;
2. highest Weight (Cisco-local);
3. highest LOCAL_PREF (default 100);
4. locally originated;
5. shortest AS_PATH;
6. lowest ORIGIN (IGP < EGP < incomplete);
7. lowest MED (compared by default only between paths from the same neighbor AS);
8. eBGP over iBGP;
9. lowest IGP metric to the next hop;
10. tie-breakers: oldest eBGP path, lowest BGP router ID, shortest cluster list, lowest neighbor address.

**Case.** `198.51.100.0/24` is originated by AS 64498.

- Path P has AS_PATH `64497 64498` and LOCAL_PREF 100.
- Path Q has AS_PATH `64499 64510 64498` and LOCAL_PREF 200, set by the treaty's inbound policy.

Q wins at LOCAL_PREF, before AS_PATH is compared.

**Variants:**

- Removing the policy makes P win on AS_PATH.
- Preston prepends 64499 three times outbound to influence *others'* inbound choice.
- Communities tag routes for policy.
- A route reflector passes iBGP routes without a full mesh.
- The Phoenix checks origin with RPKI. A ROA `198.51.100.0/24 maxLength 24 AS64498` makes the /24 from AS 64498 **Valid**, a /25 from AS 64498 **Invalid** (it exceeds maxLength) and a /24 from AS 64511 **Invalid** (wrong origin). A prefix with no covering ROA is **NotFound**.

[RFC 4271 §9.1.2](https://www.rfc-editor.org/rfc/rfc4271.html) · [RFC 6811](https://www.rfc-editor.org/rfc/rfc6811.html) · [RFC 1997](https://www.rfc-editor.org/rfc/rfc1997.html) · [Cisco, BGP best path](https://www.cisco.com/c/en/us/support/docs/ip/border-gateway-protocol-bgp/13753-25.html)

**NW15 · The Two Villages With the Same Address (W15).** Two villages both use `10.1.1.0/24`.

- **VRF-Lite.** VRF RED and VRF BLUE hold independent tables, and the same prefix appears in each.
- **Shared service.** The shared library `192.0.2.50` is reached by leaking its route into both VRFs and translating each village through its own NAT pool. That keeps the return traffic unambiguous.
- **NAT/PAT translation table.** RED's pool is `203.0.113.20` and BLUE's is `203.0.113.21`. RED's inside local `10.1.1.10:51000` becomes inside global `203.0.113.20:1024`. BLUE's host with the *same* inside local `10.1.1.10:51000` becomes `203.0.113.21:1024`. Each translation row carries its VRF, so the library's replies to the two globals return to the right village. Outside local and outside global are both `192.0.2.50` here (no outside NAT).
- **ACLs.** Matching is first match with an implicit deny at the end. Standard ACLs match source only, extended ACLs match source, destination, protocol and port. A permit placed after a broader deny never matches. Numbered lists (standard 1–99 and 1300–1999, extended 100–199 and 2000–2699, Cisco profile) and named lists match identically. Named lists can be edited by sequence number. A standard ACL belongs near the destination and an extended ACL near the source.
- **Redistribution.** Rita the raven redistributes and tags routes to prevent feedback.
- **PBR.** Polly sends one source's traffic to another next hop.
- **uRPF.** In strict mode, a packet is dropped if its source's best route does not point back out its ingress interface. Loose mode accepts any route except, by default, the default route.

[RFC 3022](https://www.rfc-editor.org/rfc/rfc3022.html) · [RFC 3704](https://www.rfc-editor.org/rfc/rfc3704.html) · [RFC 4364](https://www.rfc-editor.org/rfc/rfc4364.html) · [Cisco NAT](https://www.cisco.com/c/en/us/td/docs/ios-xml/ios/ipaddr_nat/configuration/xe-16/nat-xe-16-book/iadnat-addr-consv.html)

**NW16 · The Concert Nobody Asked For (W16, X5).** **Multicast MAC mapping:** the prefix `01:00:5e` plus the low 23 bits of the group address. Group `239.1.1.1` maps to `01:00:5e:01:01:01`, and so does `239.129.1.1`. Five bits are lost, so 32 groups share one MAC.

**Hosts and switches.** Hosts signal membership with IGMP reports. In this [snooping profile](https://www.rfc-editor.org/rfc/rfc4541.html#section-2.1.2), known data groups reach member ports and multicast-router ports in the VLAN, excluding ingress. Flood non-IGMP traffic to `224.0.0.x` within the VLAN. For X5 the switch sends unregistered group data only toward multicast-router ports. Compare the alternative flood policy before diagnosing missing traffic.

**PIM-SM.** Rupert is the rendezvous point (RP) and builds the shared tree (\*,G). The last-hop router can switch to the source tree (S,G). **The RPF check** accepts multicast only on the interface the router would use to reach the source (or the RP, for the shared tree). A copy arriving on another interface is dropped.

**Other modes.** Dense mode floods and prunes. SSM uses `232.0.0.0/8` with IGMPv3. MSDP shares sources between RPs over TCP 639.

**Incorrect:** "multicast is a broadcast that every switch port receives", and "one MAC identifies one group". [RFC 1112 §6.4](https://www.rfc-editor.org/rfc/rfc1112.html) · [RFC 7761](https://www.rfc-editor.org/rfc/rfc7761.html) · [RFC 4541](https://www.rfc-editor.org/rfc/rfc4541.html) · [RFC 4607](https://www.rfc-editor.org/rfc/rfc4607.html) · [RFC 3618](https://www.rfc-editor.org/rfc/rfc3618.html)

**NW17 · The Secret Passage (W17, X6).** **GRE** adds 24 bytes (outer IPv4 20 + GRE 4). On a 1,500-byte path the tunnel's IP MTU is **1,476** and a TCP MSS of **1,436** fits.

**The big messenger.** A 1,500-byte packet with DF set triggers ICMP Fragmentation Needed (type 3, code 4) carrying next-hop MTU 1476. If a filter drops that ICMP, the large messenger vanishes. That is the X6 lesson.

**GRE is not private.** Gregory proves this when everyone outside overhears him. **IPsec** adds confidentiality and integrity: ESP is IP protocol 50 and AH is protocol 51. AH authenticates the outer header and so cannot pass NAT. IKEv2 runs on UDP 500, and on 4500 with NAT traversal.

**Declared overhead profile.** ESP tunnel mode with AES-CBC-128 and HMAC-SHA1-96 adds 58–73 bytes, depending on padding. The figure is verified at G0. The exhibit recommends a conservative tunnel MTU and an MSS clamp.

**Other tunnels.**

- **DMVPN:** spokes register their tunnel-to-NBMA mapping with NHRP at the hub. Spoke-to-spoke resolution then builds a direct tunnel.
- **LISP:** separates EIDs from RLOCs through a mapping system.
- **The northern portal:** a 6in4 tunnel (IP protocol 41) carries IPv6 across the IPv4 mountain. That is the first passage into the Dominion.

[RFC 2784](https://www.rfc-editor.org/rfc/rfc2784.html) · [RFC 1191](https://www.rfc-editor.org/rfc/rfc1191.html) · [RFC 4303](https://www.rfc-editor.org/rfc/rfc4303.html) · [RFC 7296](https://www.rfc-editor.org/rfc/rfc7296.html) · [RFC 2332](https://www.rfc-editor.org/rfc/rfc2332.html) · [RFC 9300](https://www.rfc-editor.org/rfc/rfc9300.html) · [RFC 4213 §3](https://www.rfc-editor.org/rfc/rfc4213.html)

**NW18 · Push, Swap, Pop (W18, X4).** **The MPLS shim** is 4 bytes: label 20 bits, TC 3, S 1, TTL 8.

**Label operations.** The ingress LER pushes, each LSR swaps, and the penultimate hop pops when the egress advertises implicit null (label 3). The explicit-null labels are 0 for IPv4 and 2 for IPv6. Implicit null is signaled to the preceding router and never placed on the wire. LDP distributes labels and RSVP-TE reserves engineered paths. **L3VPN:** the RD makes overlapping customer prefixes unique in MP-BGP, and RTs control which VRFs import them. The two W15 villages ride the train without merging.

**SR-MPLS.** Node SID index 1 in the Cisco default SRGB 16000–23999 gives label **16001**.

**VXLAN.** It encapsulates a full Ethernet frame in UDP 4789 with a 24-bit VNI. Over an IPv4 underlay without an outer tag it adds **50 bytes** on the wire (outer Ethernet 14 + IPv4 20 + UDP 8 + VXLAN 8). The underlay's *IP* MTU must be at least **1,550** to carry inner frames that hold 1,500-byte IP packets: inner frame 1,514 (without FCS) + VXLAN 8 + UDP 8 + IPv4 20. The outer Ethernet header is not part of the IP MTU. EVPN route type 2 advertises MAC/IP bindings.

**Other services.** Pseudowires (L2TPv3, AToM) carry L2 frames across an L3 or MPLS core. IRB/BVI attaches a routed interface to a bridge domain. Vex, Evan, Perry and Bridget each have a station.

**Incorrect:** "LSRs look up the destination IP at every hop" in the pure label-switched path, and "the RD decides which VRF imports a route". [RFC 3031](https://www.rfc-editor.org/rfc/rfc3031.html) · [RFC 3032](https://www.rfc-editor.org/rfc/rfc3032.html) · [RFC 4364](https://www.rfc-editor.org/rfc/rfc4364.html) · [RFC 8402](https://www.rfc-editor.org/rfc/rfc8402.html) · [RFC 7348](https://www.rfc-editor.org/rfc/rfc7348.html) · [RFC 7432](https://www.rfc-editor.org/rfc/rfc7432.html)

**NW19 · Speak the Ancient Language (W19).** An IPv6 address is 128 bits written as eight hextets. RFC 5952 canonical form uses lowercase hexadecimal and suppresses leading zeros. It replaces the *longest* run of two or more zero hextets with `::`, taking the leftmost run if two are equally long.

| Input | Canonical | Teaching point |
| --- | --- | --- |
| `2001:0DB8:0000:0000:0000:FF00:0042:8329` | `2001:db8::ff00:42:8329` | Lowercase, leading zeros, longest run. |
| `2001:db8:0:0:1:0:0:1` | `2001:db8::1:0:0:1` | Tie, so the leftmost run. |
| `2001:db8:0:1:1:1:1:1` | `2001:db8:0:1:1:1:1:1` | A single zero hextet is not compressed. |
| `2001:db8::1::1` | invalid | Two `::`. Colonel Colon faints. |

**Modified EUI-64.** MAC `00:00:5e:00:53:0a` gives interface ID `0200:5eff:fe00:530a`: flip the U/L bit and insert `fffe`. On prefix `2001:db8:19::/64` the address is `2001:db8:19:0:200:5eff:fe00:530a`. Its fourth hextet is a single zero, so RFC 5952 §4.2.2 keeps it, and Colonel Colon rejects `2001:db8:19::200:5eff:fe00:530a` as a canonical answer. It is still a valid way to *write* the same address (RFC 4291 §2.2), so it parses to the same value. The exhibit notes that stable-privacy and temporary IIDs are now preferred for hosts (RFC 8064). **The /64 convention for SLAAC subnets** compares 2³² IPv4 addresses with 2⁶⁴ interface IDs per subnet. [RFC 4291](https://www.rfc-editor.org/rfc/rfc4291.html) · [RFC 5952 §4](https://www.rfc-editor.org/rfc/rfc5952.html) · [RFC 8064](https://www.rfc-editor.org/rfc/rfc8064.html)

**NW20 · The Frog Who Couldn't Leave His Island (W20).** Address kinds:

- global unicast in `2000::/3`;
- link-local `fe80::/10`, conventionally used as `fe80::/64`;
- ULA `fc00::/7`, with `fd00::/8` locally assigned;
- multicast `ff00::/8`;
- loopback `::1`;
- unspecified `::`;
- anycast, which is allocated from unicast space.

**Effie's case.** Effie Eighty sends from `fe80::e1` to `2001:db8:20::7`. The router must not forward a packet with a link-local *source* beyond the link, so it is dropped. The player gives Effie her GUA for the journey and keeps the link-local address for neighbor and router conversations.

**Other points.** One interface holds several addresses at once (a link-local plus one or more GUAs and ULAs). IPv6 has **no broadcast**. Its all-nodes multicast is `ff02::1`. **Zone indices** such as `fe80::1%eth0` disambiguate link-local addresses.

**Incorrect:** "ULA is routable on the public internet", and "IPv6 broadcast is ff02::1". [RFC 4291 §§2.4–2.8](https://www.rfc-editor.org/rfc/rfc4291.html) · [RFC 4193](https://www.rfc-editor.org/rfc/rfc4193.html) · [RFC 4007](https://www.rfc-editor.org/rfc/rfc4007.html)

**NW21 · The Retirement of the ARP Seal (W21).** **The Seal and Nadia compare notes.** The Seal's ARP request goes to the broadcast MAC with EtherType 0x0806. Nadia's Neighbor Solicitation is ICMPv6 type 135, sent to the **solicited-node multicast** address of the target.

| Target | Solicited-node group | Ethernet destination |
| --- | --- | --- |
| `2001:db8:21::abcd:1234` | `ff02::1:ffcd:1234` | `33:33:ff:cd:12:34` |

The group is `ff02::1:ff00:0/104` plus the target's low 24 bits. The MAC is `33:33` plus the group's low 32 bits.

**The answer.** In the ordinary address-resolution case the target replies with a Neighbor Advertisement (136). Routers advertise with RA (134) both periodically and in response to RS (133).

**Addressing and protection.**

- **SLAAC** builds an address from an RA prefix with the A flag set.
- **DAD** sends an NS from `::` to the tentative address's solicited-node group before the address is used.
- The RA **M flag** signals DHCPv6 address configuration. With M clear, **O** signals other DHCPv6 information (UDP 546/547). These flags do not override the prefix's A flag. Only the RA supplies the default-router lifetime here.
- **RA guard** drops RAs from untrusted ports.
- **MLD** is the IPv6 counterpart of IGMP, with MLD snooping as the counterpart of IGMP snooping.
- **Neighbor Unreachability Detection.** A [STALE entry](https://www.rfc-editor.org/rfc/rfc4861.html#section-7.3.3) is still usable. Sending a packet changes it to DELAY. Without confirmation, probe the neighbor after the delay. Only failed probes remove this mapping in the exercise.

**Incorrect:** "NDP sends NS to ff02::1 for every lookup", "IPv6 uses ARP", and "SLAAC assigns the default gateway through DHCPv6". The default router comes from RAs.

**Payoff.** The Seal and Nadia earn the joint ability **Compare Neighbours**, which shows the IPv4 and IPv6 resolutions side by side. [RFC 4861 §§4, 7.2](https://www.rfc-editor.org/rfc/rfc4861.html) · [RFC 4862](https://www.rfc-editor.org/rfc/rfc4862.html) · [RFC 2464 §7](https://www.rfc-editor.org/rfc/rfc2464.html) · [RFC 6105](https://www.rfc-editor.org/rfc/rfc6105.html) · [RFC 9915](https://www.rfc-editor.org/rfc/rfc9915.html)

**NW22 · The Great Recalculation (W22).** The crystal replica uses the same physical topology as the IPv4 kingdoms, with IPv6 prefixes from `2001:db8:22::/48`.

**Static routes.** An IPv6 static route to `::/0` with a link-local next hop must name the exit interface: `ipv6 route ::/0 Gi0/1 fe80::2`.

**Protocols.**

- **OSPFv3** forms adjacencies over link-local addresses and still needs a 32-bit router ID. With no IPv4 address present, the ID must be configured.
- **RIPng** uses UDP 521 and `ff02::9`.
- **EIGRP for IPv6** is labeled engineer depth beyond CCNA. On the DUAL Accord it carries the W22 backbone recalculation and is required for O22. On the Link-State Accord it is an optional exhibit.
- **IS-IS** carries IPv6 reachability TLVs. Multi-topology appears as an engineer-depth station.
- **MP-BGP** carries the IPv6 unicast address family.

**Forwarding.** **Hop Limit** decrements like TTL. Routers do not fragment IPv6. A forwarded packet larger than the next link's MTU is dropped. In this exercise the source receives a valid ICMPv6 Packet Too Big (type 2), updates its path MTU and sends smaller packets. The source can use a Fragment header when fragmentation is needed. The IPv6 minimum link MTU is 1,280 bytes.

**The accord.** The SPF result from W09 recurs in IPv6 for players on the Link-State Accord, and the feasible-successor result from W11 for players on the DUAL Accord. Either way, routing fundamentals are separated from address-family details. **CCNA 3.3 core on both accords:** every player forms one single-area OSPFv3 adjacency at W22 over link-local addresses, with a configured router ID. The accord decides only which IGP carries the backbone recalculation.

**Incorrect:** "the router fragments the large IPv6 packet", and "OSPFv3 uses the global address for adjacency". [RFC 8200 §§4.5, 5](https://www.rfc-editor.org/rfc/rfc8200.html) · [RFC 5340](https://www.rfc-editor.org/rfc/rfc5340.html) · [RFC 2080](https://www.rfc-editor.org/rfc/rfc2080.html) · [RFC 5308](https://www.rfc-editor.org/rfc/rfc5308.html) · [RFC 4760](https://www.rfc-editor.org/rfc/rfc4760.html) · [RFC 8201](https://www.rfc-editor.org/rfc/rfc8201.html) · [RFC 4443](https://www.rfc-editor.org/rfc/rfc4443.html)

**NW23 · The Impossible Friendship (W23, X6).** An IPv6-only village must reach the IPv4-only server `198.51.100.7`.

**Synthesis.** In the isolated exercise DNS64 embeds the example server's A record in a network-specific documentation prefix `2001:db8:23:64::/96`. The synthesized AAAA is `2001:db8:23:64::c633:6407` (c6 = 198, 33 = 51, 64 = 100 and 07 = 7). The IPv6 client initiates. Stateful NAT64 records the binding and uses it to translate the reply. Show `64:ff9b::/96` separately as the well-known prefix. [RFC 6052 §3.1](https://www.rfc-editor.org/rfc/rfc6052.html#section-3.1) excludes non-global IPv4 addresses such as this [documentation address](https://www.rfc-editor.org/rfc/rfc5737.html#section-3) from its use in translation.

**Dual stack** is the comparison. A dual-stack host prefers its native path and needs no translation.

**Caveats.** NPTv6 (RFC 6296, Experimental) rewrites prefixes one-to-one without port state and is labeled experimental. SRv6 is a labeled view of segments encoded as IPv6 addresses. Max the mammoth compares IPv4 router fragmentation with IPv6 source fragmentation. Mister MSS clamps TCP MSS across the translator.

**Incorrect:** "NAT64 lets an IPv4-only host initiate to any IPv6 host" in this stateful profile, and "dual stack requires translation". [RFC 6052 §2.1](https://www.rfc-editor.org/rfc/rfc6052.html) · [RFC 6146](https://www.rfc-editor.org/rfc/rfc6146.html) · [RFC 6147](https://www.rfc-editor.org/rfc/rfc6147.html) · [RFC 6296](https://www.rfc-editor.org/rfc/rfc6296.html) · [RFC 8986](https://www.rfc-editor.org/rfc/rfc8986.html)

**NW24 · The Letter That Finally Arrived (W24).** **Delivery evidence.** Deliver the Postern letter to `198.51.100.7` and its IPv6 counterpart to `2001:db8:24::7`.

- **Echo the bat** sends ICMP Echo (8/0) and ICMPv6 Echo (128/129).
- **Count Downula's traceroute** raises TTL or Hop Limit one candle at a time and collects Time Exceeded (ICMP 11, ICMPv6 3) from each hop. **The trace ends** when the destination itself answers. UDP probes draw Port Unreachable (ICMP type 3 code 3, ICMPv6 type 1 code 4), because no service listens on the probe port. ICMP probes draw an Echo Reply. Port Unreachable is Layer 3 delivering a Layer 4 verdict, and the Quartermaster notes it as a lead without credit (F3).
- **The return path is proved separately** with a reply observed at the source. The final incident includes an asymmetric path whose forward and return hops differ, which is valid only when both directions are verified.
- **A silent hop** that rate-limits or filters ICMP is "insufficient evidence", not "down".

**The handoff to Layer 4.** The Quartermaster reads the IPv4 Protocol field and the IPv6 Next Header field, 6 for TCP and 17 for UDP. These are where Layer 3 hands off. **X7** separates reachability from service: ping succeeds, the service is unreachable, and the cause is a filtered port or an absent listener.

**Not scored.** The cliffhanger is not a scored rule: bundles 1, 3 and 4 plus a duplicate 3 arrive and bundle 2 is missing. It matches the existing Great Crossing dispatch. It must never be presented as a working transport simulation (C3, C10). [RFC 792](https://www.rfc-editor.org/rfc/rfc792.html) · [RFC 4443](https://www.rfc-editor.org/rfc/rfc4443.html) · [RFC 1812 §4.3.2.8](https://www.rfc-editor.org/rfc/rfc1812.html) · [IANA protocol numbers](https://www.iana.org/assignments/protocol-numbers/protocol-numbers.xhtml)

### Field terminology the apprentice can use

| Term on the instrument | Meaning in this episode | Evidence to point to |
| --- | --- | --- |
| Packet, frame, TTL, Hop Limit | A packet is carried inside a new frame on each link. TTL (IPv4) and Hop Limit (IPv6) fall by one per router. | W01 side-by-side envelopes. Count Downula's candles. |
| Prefix, mask, CIDR, VLSM | A prefix length counts network bits. Variable-length allocation fits subnets to needs. | W02 fence plan and the address table. |
| RIB, FIB, adjacency | The routing table holds selected routes. The forwarding table and adjacency table hold what the data plane uses, including prebuilt link headers. | W05 ledger, Fibber's card, Annie's envelope rack. |
| AD, metric, longest match | AD compares sources for one prefix. A metric compares paths within one protocol. Longest match chooses among installed prefixes per packet. | W05 tribunal record. |
| Neighbor, adjacency, LSA/LSP, update | How routers discover peers and exchange information. | W07–W13 protocol cards. |
| AS, eBGP, iBGP, path attribute | An autonomous system is a routing-policy domain. BGP exchanges reachability between them according to policy. | W13–W14 treaty table. |
| VRF, NAT, ACL, PBR, uRPF | Separate tables, address translation, packet filtering, policy forwarding and source validation. | W15 passport office records. |
| Underlay, overlay, tunnel, label | One network carried inside another. A label forwards without reading the inner destination. | W17–W18 stations. |
| GUA, LLA, ULA, NDP, SLAAC, RA | IPv6 address kinds and how IPv6 finds neighbors and routers. | W19–W21 lanterns and runestones. |
| Reachability, return path, service | A reply proves a two-way path. A reply does not prove an application is listening. | W24 docket and X7 ticket. |

**Engineer view.** Read-only exhibit cards pair the player's language with IOS-XE-style displays, each scoped to its fixture.

- `show ip route` and `show ipv6 route` (NW05, NW06, NW22);
- `show ip cef` (NW05);
- `show ip arp` (NW01, X2: the Seal's cache);
- `show ip interface brief` (NW04, X1);
- `show ip dhcp binding` (NW04);
- `show standby brief` and `show vrrp brief` (NW03);
- `show ip rip database` (NW07–NW08);
- `show ip ospf neighbor` and `show ip ospf interface` (NW09–NW10, DR/BDR);
- `show ip eigrp topology` (NW11);
- `show isis neighbors` (NW12);
- `show ip bgp summary` and `show ip bgp` (NW13–NW14: session state, then paths);
- `show ip nat translations` and `show ip access-lists` (NW15, X7);
- `show ip mroute` (NW16);
- `show mpls forwarding-table` (NW18);
- `show ipv6 neighbors` and `show ospfv3 neighbor` (NW21–NW22);
- `ping` and `traceroute` (NW24, CCNA 2.4).

Layer 2 proofs in X1–X3, such as `show interfaces trunk` and `show mac address-table`, reuse the Spec002 cards.

The command, observer, VRF or address family, and virtual timestamp appear above every card.

### Cross-realm quests

| Ticket | Player journey | Positive, negative and recovery evidence |
| --- | --- | --- |
| X1 · The Three-Layer Disaster · **required** (O04) | W04 → Underworld `spec001:R11` Backhoe Rift and `spec001:R06` Prism Vault for the fiber reading. Then Iron City `spec002:C06` Tagbridge for the trunk, back at W04 for routing and DHCP. G0 confirms each room's evaluator. | Carrier alone does not restore VLAN 40. The trunk fix alone leaves new hosts without a lease. All three repairs and a fresh DORA complete the quest. A W04 loan station teaches the same lesson to a player without access to earlier realms. |
| X2 · The Seal and the Sleeping Hippo · **required** (O03) | W03 ↔ Iron City `spec002:C03` Brass Address Exchange. | After failover, the switch table moves the virtual MAC and the host ARP mappings stay the same. A stale host entry for a *physical* router MAC is a distinct finding. |
| X3 · The Village on the Wrong Island · optional | W03 ↔ `spec002:C05` District Dyers. Two hosts share `10.30.0.0/24` but sit in VLANs 30 and 31. | ARP is unanswered across VLANs. Inter-VLAN routing cannot fix a host whose mask makes the other host look on-link. Moving the access VLAN or readdressing both succeed. |
| X4 · The Mysterious Missing Tenant · optional | W18 ↔ W15. VLAN 50 is mapped to VNI 10050 at one VTEP and 10051 at the other. | The underlay ping succeeds while the tenant fails. Aligning the VNI so that both VTEPs map VLAN 50 to the same VNI fixes it; either end may be changed as long as they agree. Correcting the VRF association does **not** fix a VNI mismatch. That fix belongs to the optional variant, in which the L2 VNI matches but the tenant VRF's L3 VNI association is missing, so bridged traffic works and routed traffic fails. |
| X5 · The Concert Across the Kingdoms · optional | W16 ↔ `spec002:C03`. Snooping is active on a VLAN with no querier. | Membership expires. Under the NW16 policy the unregistered stream stops reaching listener ports. A querier with renewed reports or an approved static join restores it. Identify the MAC overlap and compare flooding. |
| X6 · The Messenger Who Was Too Large · required for EW-E3 | W17 → W23. A large DF-set packet vanishes in the tunnel. Its IPv6 counterpart draws Packet Too Big. | Small packets pass and large ones fail. Filtered ICMP explains the black hole. A correct MTU or MSS clamp, verified both ways, closes the ticket. |
| X7 · The Kingdom That Answers But Never Speaks · optional | W24. Ping succeeds and the service fails. | The cause is an extended ACL denying the service port or an absent listener, both supplied records. Recorded as the first Layer 4 lead. |
| X8 · The Ancient WAN Crossing · optional | W06 ↔ `spec001:R03` Copper Warrens. PPP and PPPoE. | LCP opens, then IPCP assigns `203.0.113.30`. IPv6CP negotiates only an interface identifier. PPPoE's 8-byte overhead gives an MTU of 1,492. A failed LCP leaves the NCPs closed. |

As in Spec002, every ticket, required or optional, offers a local **loan station** in the wilderness for the same lesson. A player who has never visited, owned or finished an earlier realm can therefore complete it. This includes a direct-start player who must finish the required X1 (O04) and X2 (O03), or X6 for EW-E3. Loan stations are W04 for X1, W03 for X2 and X3, W16 for X5, and W06 for X8, each in the ticket's own wilderness room. An actual return visit uses the named old room and a separate wilderness ticket. Earlier achievements keep their meaning. A lower layer's pass never closes a higher layer's finding.

### Forward contract for The Great Crossing

Spec007 must leave the Layer 4 realm a stable starting point while staying finishable without it (C8):

- **F1 · The Postern lead.** Show the original “Gateway received locally; onward route unknown” beside a Wilderness follow-up when that receipt exists. On EW-E1–E3 close the onward question for the tested source and destination with the verified path and reply. On EW-E4 leave it open and attach the report. On a copied or supplied letter, report only the field test. A closed city stays closed. Store the follow-up in Spec007 so locked city history and earlier receipts remain unchanged.
- **F2 · The Quartermaster's lead.** `spec007:lead-great-crossing` records:
  - the source and destination for each address family the player verified: IPv4 on EW-E1–E3, and IPv6 on EW-E3 or after an optional IPv6 check. An unverified family, including either family on EW-E4, is recorded as "not verified" and never inferred;
  - the Protocol and Next Header values observed;
  - the bundles received (1, 3, 4, 3);
  - the missing bundle 2;
  - a blank line labeled "Who makes sure everything arrives?"
- **F3 · Transport questions parked.** The X6 MSS observation and the X7 port finding each produce a lead tagged `layer4-question`. Those leads grant no Layer 3 credit and require no Layer 4 content.
- **F4 · The harbor door.** W24 shows the harbor and the Quartermaster's ship as a labeled **future boundary**, using the same pattern as the Iron City Postern. The Quartermaster's Invitation is an inventory item granted when any EW-B2 verdict is signed, and a later episode may read it. X7 adds a `layer4-question` lead (F3) but no item. Its absence, for example in a save from before O24, never blocks Spec007.

### Story progression and consequences

**Opening.** For thousands of years the creatures of the wilderness kept the Great Atlas. Now **The Lost**, a pale fog in the shape of a map with its roads missing, erases destinations. It leaks routes that should stay home, withdraws villages that still exist and eats the way back. Everyone blames **The Black Hole**, a round creature with enormous eyes who swallows anything sent toward him ("You sent it to me. What exactly did you expect me to do?"). The investigation reveals two things. The Black Hole is a deliberate discard route that *prevents* loops when summaries cover unused space. The Lost is a combination of real faults the apprentice can diagnose. Beyond the northern mountains, the **Hexadecimal Dominion** has awakened with an address system that has never known broadcast.

**Core fieldwork and optional depth.** The table defines the minimum evidence for each room. Show it through Walk, Look, Talk and Use, a prediction, and a visible consequence the player can check. Let the player inspect the same evidence in text. For example, at W11 the apprentice chooses a safe detour for a stranded party and sees which alternate qualifies. Calculating the full classic metric belongs at Eddie's optional station. At W22 everyone forms the OSPFv3 adjacency and restores the chosen backbone. Comparing every other IPv6 protocol is optional. No separate exam, station visit, command recall or practice score gates a proof. All scored exercises, including optional ones, still require independent cases under C10.

| ID | Objective and unlock | Proof required |
| --- | --- | --- |
| O01 | Hand the letter across Gary's counter (W01). | NW01 graded fields. Seal's beach-chair refusal observed. |
| O02 | Settle the Great Land Dispute (W02). | Valid VLSM plan. Broadcast and /31 boundary cases answered. |
| O03 | Keep the king's gate open (W03, X2). | Failover with the virtual MAC unchanged. Switch table moved. Preemption result. |
| O04 | Repair the Broken Bridge (W04, X1). Opens W05. | Three faults repaired in any order. Each is proven with fresh evidence at its own layer, and the proofs become observable bottom-up. |
| O05 | Win the Routing Tribunal (W05). | Correct installed route and forwarding choice for three packets, ECMP and recursion. |
| O06 | Teach Sir Static to watch the road (W06). | Tracked primary, floating backup and Null0 summary verified through a failure and a recovery. |
| O07 | Stop the frogs' loop (W07). | The breaking update identified. Metric-16 boundary. |
| O08 | Restore the masks (W08). Opens W09. | Discontiguous networks reachable under RIPv2. Authentication mismatch diagnosed. |
| O09 | Rebuild the spider's web (W09). Then sign EW-B1. | Adjacency fault fixed. SPF before and after the failure, including ECMP. |
| O10 | Hold the Council's election (W10). | DR/BDR outcome without preemption. Correct LSA filtering for the chosen area type. On the Link-State Accord: ABR summary with a Null0 discard. |
| O11 | Find a way through the pass (W11). | FS/non-FS classification, the failover result and variance. On the DUAL Accord: a stub router and summary that stop query flooding. |
| O12 | Decode the temples (W12). | NET fields, the adjacency rules, the attached bit and the L2-encapsulation observation. |
| O13 | Open the Bazaar (W13). | Established session. Next-hop and AS_PATH cases. |
| O14 | Settle the Parliament (W14). | Policy-selected path, attribute order and RPKI states. |
| O15 | Separate the twin villages (W15). | Both VRFs reach the shared service with correct translation and ACL order. uRPF and redistribution cases. |
| O16 | Quiet the concert (W16). | Correct listener and multicast-router egress set, RPF and tree cases. MAC overlap identified. |
| O17 | Open the Secret Passage (W17). Opens W19. | Tunnel up with an MTU that fits. Confidentiality need stated. 6in4 portal established. |
| O18 | Run the Label Express (W18). With O23, opens both roads into W24. | A working LSP with PHP. Two customers carried without merging. VXLAN overhead. |
| O19 | Open the Gates of Hexadecimal (W19). | Canonical forms and EUI-64 cases. |
| O20 | Free Effie from her island (W20). | Correct address choice for each journey. Scope cases. |
| O21 | Teach the Seal the lanterns (W21). | NS/NA mapping, SLAAC/DAD, RA flags. Compare Neighbours unlocked. |
| O22 | Recalculate the Citadel (W22). | IPv6 static routes, one OSPFv3 adjacency on either accord, and the accord's IGP recalculation in IPv6. Packet Too Big case. |
| O23 | Build the Bridge Between Universes (W23). With O18, opens both roads into W24. | DNS64 synthesis, an IPv6-initiated request and the translated reply on the same NAT64 binding. Dual-stack comparison. |
| O24 | Sign a delivery verdict or file a responsible closure (W24). | O01–O23, EW-B1 and the selected EW-B2 verdict's evidence. |

**The final incident (W24).** The Lost strikes once more as the apprentice arrives. The incident has three faults:

- AS 64510 leaks a bogus more-specific `198.51.100.0/25`. It draws traffic through longest prefix match, not through the BGP decision process, and RPKI marks it **Invalid** against the NW14 ROA because a /25 exceeds maxLength 24;
- the IGP backbone loses a link;
- the return path from `198.51.100.7` points to a withdrawn summary.

The player repairs each fault with tools they have earned:

- **The leak:** RPKI and prefix filtering at the border (the Phoenix's watch).
- **The lost link:** convergence on the accord's IGP. On the Link-State Accord that is the SPF recompute with BFD. On the DUAL Accord it is the feasible-successor failover with BFD.
- **The return path:** restoring the summary with its Null0 discard (the Black Hole's redemption).

The player then verifies IPv4 delivery and the return path. For EW-E3 they verify IPv6 too.

**The ARP Seal's arc (the Layer 2/Layer 3 seam).** Each beat shows that a router needs a link-layer address for its *next hop* and never for the remote destination:

- **W01:** she resolves `203.0.113.2` on Gary's far link and refuses `198.51.100.7` with her beach chair;
- **W03 (X2):** the gratuitous ARP after failover keeps hosts' mappings while the switch relearns;
- **W04 (X1):** her requests reach the gateway again only once the trunk carries VLAN 40, and she helps clear the DAI red herring;
- **W05:** Adjacent Annie's envelope rack is filled from her cache;
- **W21:** her "retirement" is only from the Dominion. She hands IPv6 neighbor resolution to Nadia, and they earn Compare Neighbours;
- **W24:** she resolves the last router's IPv4 next hop for the delivery while Nadia resolves the IPv6 one, side by side.

### How the letter reaches the harbor

**Approved routes.** The letter's origin changes who needs help, which evidence the apprentice handles first and who receives the answer. Each variation uses an existing objective and instrument. All four routes visit the same 24 rooms on a complete playthrough.

| Origin and route | What the apprentice does differently | What comes back at W24 |
| --- | --- | --- |
| IC-E1 · **The Spare Road** | The Root Bailiff sends the record of the restored city span. At W06, break the distant bridge on the rehearsal map while Gary's local link stays up. Choose the observation that detects the distant loss. | The Bailiff asks for the before-and-after paths. Show a working detour or mark the gap in the closure report. The city's spare span proves only local resilience. |
| IC-E2 · **The Last Courier** | The Seal sends a courier over Birch, the surviving city path. At W05, match the courier's destination to the installed prefix and prepare the next envelope before releasing the dispatch. | The courier waits at the return desk. Trace the reply to the sender, or bring back a report showing where evidence ended. Even a successful delivery leaves the city's missing span on the next shift's list. |
| Current IC-E3 with earlier signed service · **The Dead Letter** | At the title, take the Postmistress's archived case to W01. The gate stays barred. Separate the old stamp from a fresh field transmission on a self-contained Wilderness test link. If only a compact verdict survives, the Postmistress labels the supplied example and leaves the old receipt blank. | Send the field result or closure report to the Postmistress. The notebook shows the tested round trip, if any, beside the still-sealed gate. No packet travels through the isolated city. |
| Independent direct start · **The Blank Atlas** | Atlas lends an unstamped letter. At W01, identify the sender, choose the local gateway and have the Seal demonstrate exactly where her authority ends. | Fill the blank page with the verified outward and return observations, or mark the unverified journey. The page belongs to this expedition and grants no earlier-realm achievement. |

At W09 **every** origin can sign either accord. At W10 or W11 the player does the chosen assignment, uses its IGP at W15 and W22, then faces that backbone's failure at W24. A courier who chose DUAL can send the reply over a feasible successor. The same courier under Link-State must trace the recalculated paths to claim dynamic recovery. Either may instead prove the tracked static remedy, extend dynamic recovery to both families, or document why service cannot be certified.

Show the consequence while the player is still preparing. Changing a repair changes the eligible verdicts. Evidence and the final signature decide which ending plays. The origin determines the return scene and outstanding obligations. Four origins × two accords × four verdicts gives **32 combinations of four endings**. None adds a binding fork, required side quest, room, purchase or fifth ending.

### Critical choices and replay

The owner requires advance warnings, lasting changes and a replay to choose differently, carrying forward the Iron City rule (Spec002, Clarifications).

**EW-B1 · The Cartographers' Accord (W09, after O09).** The forest's cartographers can agree on one compact to govern the backbone for the rest of this run. Both compacts are correct engineering. Both rooms' main lessons stay required on either compact. The compact decides three things: an exclusive assignment, which IGP is redistributed at W15, and which IGP is rebuilt in IPv6 at W22.

| Accord | Exclusive assignment | Effect later in the run |
| --- | --- | --- |
| **Link-State Accord** | At W10 the Council asks Abraham the ABR to summarize area 1 toward Area 0, with a Null0 discard. At W12 the temples become the IS-IS core. | OSPF redistribution at W15. OSPFv3 at W22. The final incident's link failure is solved by SPF recompute with BFD. The EIGRP stub assignment at W11 closes. |
| **DUAL Accord** | At W11 Eddie asks the player to make the spoke kingdoms EIGRP stubs and summarize at the hub, with a Null0 discard, so that queries stop at the boundary. | EIGRP redistribution at W15. EIGRP for IPv6 at W22. The final incident's link failure is solved by feasible-successor failover with BFD. Abraham's summarization assignment at W10 closes. |

**EW-B2 · The verdict at the Last Router (W24, O24).** The apprentice can inspect the docket, try the incident and leave with work outstanding. Show the missing proofs by room, what to observe and how to return, including a text list. Visiting a room, reading the guide or collecting an item earns no proof.

Before **any** EW-B2 signature, require a signed accord and the complete set of distinct, valid O01–O23 proofs for this run. After Return to the Observatory, count only the O01–O08 proofs actually kept and O09–O23 earned in the new segment. Duplicate, stale or retired evidence cannot fill a gap. Signing one verdict closes the hearing for this run.

- **EW-E1 · The Long Road Home.** The player restores IPv4 delivery and return over a tracked static path with a floating backup. The dynamic convergence check has not passed, or the player chooses not to depend on it. The leak still matters: a static `198.51.100.0/24` loses to the leaked `/25` by longest prefix match, so E1 also needs the leak filtered, or a static route at least as specific as the leak, such as the host route `198.51.100.7/32`. Delivery is then proved by observation. The kingdoms still depend on manual stewardship. This is an honest, workable ending.
- **EW-E2 · The Living Wilderness.** IPv4 delivery and return are verified over the accord's IGP and BGP, after a rehearsed backbone failure with convergence observed. The leak is filtered.
- **EW-E3 · The Master of Two Worlds.** Everything in EW-E2 plus IPv6 end-to-end delivery and return over the accord's IPv6 IGP, the NAT64 friendship verified both ways, and X1, X2 and X6 complete. The Atlas becomes a living globe with the Seal and Nadia on its cover.
- **EW-E4 · The Responsible Closure.** The player identifies an unsafe or unverified forwarding condition and refuses to declare the wilderness restored. Examples: a filtered silent hop on the only return path, or an unresolved leak. They deliver a complete report to Atlas instead. Continue opens a safe debrief. This ending rewards an evidence-based engineering decision and is never framed as failure (C9).

Once the shared requirements are met, EW-E1–EW-E3 each require their stated delivery evidence. EW-E4 is available with the closure report even when delivery cannot be verified. The apprentice can always back out without signing. A failed check leaves preparation intact, explains what to retest and grants neither O24 nor the Invitation.

**Advance warning at each signature.** The Spec002 warning rules carry over:

- A separate, untimed screen names the action, what closes, the lasting change and the replay cost.
- Default focus is **Back to preparation**.
- Escape and cancel restore focus and change nothing.
- The affirmative control names its action. A previous click, held key, timed animation or skipped dialogue cannot confirm it.
- An account-backed run states when the choice is recorded.

> **Sign the DUAL Accord?** Eddie's kingdoms will become stubs and the hub will summarize. Abraham's summarization assignment at the Council of Area Zero will close for this run, and the Citadel will rebuild with EIGRP for IPv6. To choose the Link-State Accord instead, return to the Observatory (W09) or replay the Wilderness from W01.
> **Back to preparation** · **Sign the DUAL Accord**

> **Sign The Long Road Home?** You are certifying delivery and return over a tracked static path. The Last Router's hearing will close. The Living Wilderness, The Master of Two Worlds and The Responsible Closure will close for this run. You can still explore. To choose another verdict, return to the Observatory (W09) or replay the Wilderness from W01.
> **Back to preparation** · **Sign The Long Road Home**

The **Sign the Link-State Accord**, **Sign The Living Wilderness**, **Sign The Master of Two Worlds** and **Sign The Responsible Closure** controls follow the same pattern. Each states exactly which assignment or endings close.

**Replay points.** Both appear from a safe location after the first signature. Each shows the progress it retires and needs a separate confirmation.

- **Return to the Observatory** starts a new run segment at W09. It retires the accord, O09–O24, the completions of X4, X5, X6 and X7 (whose rooms lie in the retired segment) and the verdict. O09 is retired because the accord may be signed only on O09 proof that is fresh in the current segment. It keeps O01–O08, Regions I–II evidence, X1, X2, X3 and X8, the Underworld and the Iron City. Companions recruited after W09 stay recruited, because help is never withdrawn (C9). This is an engineering default.
- **Replay the Wilderness** starts at W01 with O01–O24 reset and keeps earlier realms.

> **Return to the Observatory?** Your accord, objectives O09–O24, tickets X4–X7 and your verdict will be retired for this run and kept as labeled history. You will restart at W09 and must prove the Spider's Perfect Web again before choosing an accord. You keep O01–O08, X1, X2, X3 and X8, every item, every companion, the Underworld and the Iron City.
> **Back to preparation** · **Return to the Observatory**

> **Replay the Wilderness?** This whole wilderness run, objectives O01–O24, every ticket, the accord and the verdict will be retired and kept as labeled history. You will restart at W01. You keep every item, every companion, the Underworld and the Iron City.
> **Back to preparation** · **Replay the Wilderness**

Under both, earlier signed outcomes, discoveries, notes and assistance remain labeled history. They confer no fresh proof. Return to the Observatory keeps the letter's origin. A full Wilderness replay previews the currently eligible dispatch before confirmation. If city play has left no new dispatch available, replay the original field setup as a historical exercise with the present restrictions shown. A replay never opens a closed gate or resets an earlier realm. Restore Save, Retry, revisiting rooms and reading the guides cannot reopen a signed choice.

### Companions, recruitment and help

| Companion | Role and limitation | Recruit and abilities |
| --- | --- | --- |
| **Atlas the Antlered Moose** · the Pathfinder | Routing itself. His signpost antlers rearrange when the table changes. He sometimes gets stuck in doorways. "I know the way to almost everywhere. Unfortunately, yesterday's everywhere was considerably different." | He joins at W01. Show the routing table. Compare candidate routes. Earned at O13: identify missing return paths. |
| **The ARP Seal** · returning | IPv4 neighbor resolution on the local link only. Her beach chair comes out whenever she is asked to cross a router. | She returns at W01. Resolve the next hop. Inspect and age caches. Gratuitous ARP. Proxy ARP. At O21, the joint ability Compare Neighbours with Nadia. |
| **Photon the Firefly** · returning | The physical reality underneath. "Before we declare war on the neighbouring kingdom, perhaps we should check whether the bridge is still there." | Points to a physical check when an adjacency drops. The physical evidence still comes from the instrument. |
| **Nadia the Narwhal** | IPv6 neighbor discovery. Has no IPv4 powers. | Joins at O21. NS/NA/RS/RA inspection. Compare Neighbours. |
| **Count Downula** | A vegetarian bat with a chandelier of TTL candles. Original catchphrase: "Snuff! One candle fewer, one road further." | Joins at W07. Traceroute candles. Shows the TTL and Hop Limit at each hop. |
| **Echo the Bat** | ICMP diagnostics. "Silence is interesting. It just doesn't tell us everything." | Joins at W05. Ping, unreachable, time exceeded, fragmentation needed, packet too big. |
| **The Black Hole** | Null0. First a suspect, then an ally. | Redeemed at O06. Earned at the accord assignment: show what a summary discards. |
| **The Border Guardian Phoenix** · legendary helper | Guards the kingdom borders. Rises again when a session resets. Its crystal variant appears at W23 for NPTv6. | Appears at W13. Joins at O14. Inspect a session's state and NOTIFICATION. Earned: RPKI origin check. |

Professor Ribbit, Fibber and Adjacent Annie are fixed residents of the Hall, and their abilities appear as exhibits there. **Active party places:** two, shared with earlier recruits, as in Spec002. Every companion ability exposes evidence that a solo player can also reach. Three graduated hints go from method, to worked step, to explicit solution. Assistance and discovery are recorded separately. No quiz wording, countdown, practice score, prior recruit or sound cue gates a main objective.

**Optional play.** The optional activities include deeper engineering stations and the following fieldwork.

- **24 field-puzzle practices**, one per room, each untimed with practice, evidence-backed feedback, retry and immediate exit;
- X3, X4, X5, X7 and X8, plus X6 for players pursuing a verdict other than EW-E3. X1 and X2 are core fieldwork.
- **16 side quests**. Proposed list:
  - The Lost Lease (DHCP options);
  - The Proxy Imposter (Proxy ARP);
  - Slash's CIDR Relay (supernetting);
  - Private Penny's Census (RFC 1918 vs public);
  - The Identical Eels' Shuffle (ECMP per-flow hashing; unequal-cost sharing stays with EIGRP variance at W11);
  - Recursey's Doll Within a Doll (three-level recursion);
  - Biff's Heartbeat (BFD timers);
  - The Passive Pond (passive interfaces);
  - The Totally Stubby Squirrel;
  - Nessa's NSSA Swim;
  - SIA the Frozen Sloth;
  - The Pseudonode Mirage;
  - The Confederated Crabs;
  - Community Stickers;
  - The Redistribution Feedback Loop;
  - Lizzie's Teleport (LISP).

The design also places **36 hidden discoveries**. Each one is technically truthful and never required. **Allocation (engineering default):** one in every room (24), plus two more in each of Regions I–VI (12). Each discovery records its room, its trigger (Look, Talk or Use), the networking fact it reveals, a cited source and its compendium entry. The list is frozen at G0 with the cast and props.

### Collectible inventory

Thirty items have stable IDs `spec007:item-*`:

- The Great Atlas (routing table)
- The Pathfinder's Compass (next-hop choice)
- Professor Ribbit's Ledger (RIB)
- Fibber's Running Shoes (FIB)
- The ARP Seal's Stamp (IPv4 neighbor resolution)
- Nadia's Glowing Lantern (NDP)
- The Chisel of Configuration (static routes)
- The Mask of Many Sizes (VLSM)
- The Crown of Redundancy (FHRP, X2)
- The Sixteen-Hop Charm (RIP)
- Dijkstra's Silver Thread (SPF)
- The Amulet of Area Zero (OSPF backbone)
- The Twin Compass of DUAL (EIGRP)
- The Sacred TLV Tablet (IS-IS)
- The Diplomatic Passport (BGP)
- The Ambassador's Treaty (policy)
- The Cloak of Translation (NAT)
- The Book of Forbidden Addresses (ACLs)
- The Multidimensional Key (VRF)
- The Flute of Selective Delivery (multicast, X5)
- Gregory's Golden Shovel (GRE)
- The Armoured Scales (IPsec)
- The Enchanted Luggage Label (MPLS)
- The Necklace of Segments (segment routing)
- The Crystal Hexadecimal Decoder (IPv6)
- The Compass of Two Worlds (dual stack)
- Count Downula's Candle (TTL)
- Echo's Tuning Fork (diagnostics)
- The Enchanted Measuring Tape (MTU, X6)
- The Quartermaster's Invitation (Layer 4 boundary; granted at O24 on any verdict, including EW-E4, and never by X7 alone)

The Spectacles of Broadcast Domains (X3), the Cloak of Overlay Vision (X4) and the Ancient Serial Compass (X8) are additional ticket rewards. Items are evidence tools. No item substitutes for a fresh observation. No required unique item can be lost or consumed. Return to the Observatory and Replay the Wilderness keep every item already earned (C8), because an item confers no proof and a retired objective must be re-proved regardless.

### Player library · Volume III, The Pathfinder's Field Guide

Volume III ships alongside Volumes I and II as one edition. It contains:

- an illustrated manual;
- the **Illustrated Wilderness Atlas**;
- a stand-alone spoiler FAQ;
- printable field-engineering worksheets.

The existing volumes' contents, title page, guide menu, glossary, credits and edition notes are revised. Readers with old bookmarks or downloaded editions must still recognize what those editions describe. [Published GUIDE-01–08](../001a-player-guides/spec.md)

| Contract | Volume III requirement and example content | Acceptance on the combined candidate |
| --- | --- | --- |
| GUIDE-01 | Illustrated cover, an opening letter from Atlas, accessible chapter list, page turn, continuous reading and print. | All three volumes can be reached from the title and a direct relative URL. Back, Forward and bookmarks reopen the same place. |
| GUIDE-02 | Chapters on the packet across a router, addressing, gateways, the Atlas, each protocol kingdom, the Dominion, tunnels and labels, companions, both accords, endings, saving, glossary and credits. Example tip: "Before you trust a signpost, ask two questions. Who painted it, and is the road behind it still there?" | Explains both warning screens and both replay points without revealing answers. Worked answers live in the spoiler FAQ. |
| GUIDE-03 | Wilderness walk atlas W01–W24, with exits, landmarks, regions, cast and scene plates. Switchable overlays: physical links, IPv4 routing domains and ASes, the IPv6 Dominion, and pre/post-failure paths. | Matches all 29 internal walk edges and the Postern door. Region gates and the harbor future boundary are labeled. The in-game map respects discovery and labels the chosen accord. |
| GUIDE-04 | Searchable printable ASCII walkthrough: room jump codes such as `[EW13] W13 THE BORDER GATEWAY BAZAAR`, both accords, every verdict warning, both replay points, every NW case answer, optional work, direct start and recovery. | Every room and optional activity has a unique index target. LF line endings, printable ASCII, 77-column maximum. Solutions rehearsed from visible controls. |
| GUIDE-05 | Stable Volume I and II links. Base-relative Volume III guide, FAQ and worksheets carrying build, edition and attribution. | Content hashes, offline extraction and direct URLs are verified at the nested base. |
| GUIDE-06 | Game, title and open notebook open the correct room guide. Proposed bookmark: `manual/wilderness/#atlas/W21`. | Older bookmarks preserved. Keyboard focus, room and unsaved note survive. Opening a guide causes zero save writes and grants no in-game evidence. |
| GUIDE-07 | Two-sided landscape Letter foldout. Front: region map with AS and VRF insets. Reverse: a blank **route ticket** asking: "Which prefix matched? Which source installed it? What is the next hop and its link address? What changed after the failure? How does the reply come home?" | Inspect printed or rendered pages, all 24 labels and the legends at normal size. |
| GUIDE-08 | Inspection bench with a rotatable IPv4 header, an IPv6 header with an extension chain, and an MPLS label stack. Each has a placed model, still image, text description and revealable question. | Pointer and keyboard rotation and reset, a no-WebGL still, reduced motion, zoom, narrow view and print each keep the clue. |

### Presentation, source assets and access

**Art direction.** Carry the Underworld's amber light and the Iron City's ironwork into open country. The apprentice, Photon and the Seal stay recognizable, with consistent scale and the same compact illustrated verb rail. Fill the frame with the room. Each region has its own palette and music:

- the Borderlands keep warm medieval stone and iron;
- the Cartographer's Kingdom is parchment and brass;
- the Forest is green-gold canopy and starlight;
- the Sovereign Realms are banners and marketplace color;
- the Hidden Highways are lantern-lit tunnels and Victorian rail;
- **the Hexadecimal Dominion** is a separate **bioluminescent crystalline** world, with its own alphabet of glowing runes, translucent aerial jellyfish and aurora;
- the Edge of the World is a cliffside harbor at dusk.

**Staging the adventure.** Keep a clear lead in each encounter and reveal other specialists as the player needs them. Let players recognize the region by its silhouette and the action that changes the scene, even with color or sound unavailable. The C12 arch seen from the opposite side can frame a long road at W01. Keep the two-byte NQ strip recognizable inside changing envelopes. At W24 show an outgoing signal and a separate reply. Give Responsible Closure a distinct, equally complete scene for filing the report.

**W05 and W21 set the references.** The Hall of Living Maps is the reference for IPv4 rooms: floating maps, the tribunal, and the RIB/FIB/adjacency stations as places. The Neighbourhood of Glowing Lanterns is the reference for the Dominion. Each shows distinct labels and shapes alongside color for route source, installed state and observed reply. A route in the RIB is never presented as proof of delivery.

**EW-MEDIA.** The envelope scales the Spec002 per-room figures to 24 rooms. This is an engineering default the owner can adjust.

- **Furnished rooms:** 24.
- **Character models:** at least **50** distinct new placed 3D character models. Returning Titan, Photon, Switchmaster and ARP Seal assets are credited separately.
- **Portraits:** at least **75** distinct character portraits, so that the full supporting cast can appear through portraits, talking props and practices without a full model each.
- **Props:** at least **300** distinct new reusable placed props, about 12–14 per room. The per-room allocation is frozen at G0.
- **Images:** at least 72 original scene image layers (three per room) and at least 48 inventory and diagnostic illustrations.
- **Audio:** at least 16 music cues, including a separate Dominion suite. 24 room ambience profiles, at least 80 purposeful effects, and at least 120 selected voice lines.

Every character needs a discoverable role, a limitation, art and a reason to meet them. Count distinct deliverables. Record actual generation jobs and derivatives. Audit:

- credits and public source retrieval;
- editable Blender scenes and models, saved and reopened;
- aligned exports;
- MIDI, recordings or audio projects where used;
- runtime placements, loops and actual listening (C5, C11).

The proposed model roster is fixed at G0 from the named cast. **Look-alike pairs** keep the owner's names but always use full epithets in text, captions and stable IDs, and their models must differ in silhouette, palette and pose at thumbnail size. The pairs are Hector the Helpful Heron and Hexadecimal Hector the Sixteen-Horned Stag; SIA the Frozen Sloth and Slaac the Self-Dressing Sloth; and the two stags, Zero and Hexadecimal Hector. The first 50 candidates are:

1. Atlas
2. The Lost
3. The Black Hole
4. Border Guardian Phoenix
5. Nadia
6. Count Downula
7. Echo
8. Gary the Gateway
9. Professor Ribbit
10. Fibber
11. Adjacent Annie
12. Lady Ada
13. Longshot
14. Maskwell
15. Henry and Harriet, one shared hippo rig with two distinct models
16. Victor the VRRP vulture
17. Barry the Backhoe Beaver
18. Deputy DAI
19. Hector the Helpful Heron (DHCP relay)
20. Sir Static
21. Biff
22. Ripley
23. Prince Ripley II
24. Professor Osprey
25. Dijkstra the spider
26. Dora the DR dragon
27. Abraham the ABR ram
28. Zero the White Stag
29. Eddie the EIGRP kangaroo
30. Felix the Feasible Fox
31. SIA the Frozen Sloth
32. Isidora the Ibis
33. The Double-Crowned Sphinx
34. Baron von BGP
35. Porter the pigeon
36. Lord Local Preference
37. Natalie the Newt
38. Veronica the VRF rabbit
39. Pimothy the PIM penguin
40. Rupert the RP red panda
41. Gregory the GRE mole
42. Ipsum the IPsec pangolin
43. Montgomery the MPLS platypus
44. Hexadecimal Hector the Sixteen-Horned Stag
45. Colonel Colon
46. Effie Eighty
47. Raymond the RA anglerfish
48. Slaac the Self-Dressing Sloth
49. Janus the Jaguar
50. The Quartermaster

The Quartermaster is shared with the future realm and credited once.

**EW-ACCESS.** Every required observation and action has a native labeled keyboard/text path, focus return and touch equivalent. Present addresses as selectable, pronounceable groups: IPv4 octets and IPv6 hextets, read aloud hextet by hextet with the `::` expansion available on demand. Read a routing table as ordered rows. Read a topology as an adjacency list with costs. Read a packet as ordered header fields. Provide:

- pause, step, skip and replay for traces and captions;
- 200% text zoom, reduced motion, quiet and low-detail modes;
- separate volume controls and asset retry.

The Dominion's glow and runes must never be the only carrier of information. **The Atlas and walking map** have a text equivalent: a navigable list of discovered rooms grouped by region, with exits, closed gates and the objective each gate needs. Every Atlas state (road drawn, settlement lit, destination faded, VRF dimension, IPv6 sky) carries a text label and a non-color marker. Fast travel works from that list. **Animated traces** such as the SPF "silver thread", the frogs' count to infinity, the label train and the candle traceroute each have a step table that teaches the same rule with motion off (C14). Keep controls legible at 320 and 390 CSS pixels and usable with sound or WebGL unavailable. Test desktop Chromium, Firefox and real Mac Safari with recorded versions.

**EW-PERF.** The Spec002 budgets carry over per room:

- cold shell at most 5 MiB compressed;
- first playable wilderness room at most 15 MiB;
- interactive within 12 s at 20 Mb/s and 50 ms on the recorded laptop;
- at least 30 FPS in ordinary play;
- at most 500,000 visible triangles and 128 MiB estimated texture residency per scene.

Load wilderness assets per room and release retired scenes. A 24-room episode must not raise the shell budget. **Room transitions (engineering default):** each room's incremental assets are at most 8 MiB compressed. A walk or Atlas fast travel into an uncached room is interactive within 5 s on the recorded 20 Mb/s, 50 ms profile, with a labeled progress state and a text-scene fallback if loading fails. Prefetching adjacent rooms is allowed but counts toward neither the shell nor the first-room budget. Measure controlled save p95 below 2 s for 20 concurrent sessions with the enlarged campaign state.

### Campaign state and edge cases

**EW-SAVE.** Derive the [origin](#how-the-letter-reaches-the-harbor) from durable evidence when starting a Wilderness run. The current signed service verdict and filed handover open the ordinary gate. Under IC-E3 an earlier validated IC-E1 or IC-E2 in the same adventure can supply an archived investigation from the title. IC-E3 alone grants neither crossing nor archive. A separate direct start uses the Spec005 L2-10 pattern with pristine, unearned earlier realms. Preserve the explicit load or replace decision for an occupied slot.

- Earlier-realm progress, caveats, notebook, active party, inventory and endings survive the crossing.
- Keep the origin attached to its own Wilderness run. A subsequent city replay cannot rewrite it or strand the player. Offer resume from the title at the saved safe location, honoring current access and the one slot. Show current city restrictions separately. No origin grants a proof, entitlement or automatic save.
- Wilderness data has episode-qualified IDs and its own evidence history, keyed by address family where relevant.
- Account-backed EW-B1 and EW-B2 signatures and replay operations live in the server-owned choice record introduced by Spec002. They survive the restoration of an older snapshot of the same adventure.
- A signature records only the confirmed choice and its receipt. It never silently saves.
- Guests follow the same rules in memory.
- Sign-in, the single slot, manual replace at safe moments, default-off autosave, logout, deletion, conflict and receipts all follow C6, C12 and SAVE01–13.
- Reading an old adventure or browsing the library has no side effects.
- A player who owns Level 3 but loses access to Level 1 or 2 keeps their wilderness progress. Return visits to unowned rooms are scenic only, and loan stations still teach every lesson.

**Key entities.**

- **Campaign:** one active location and a ledger for each realm.
- **Scenario:** routers, interfaces, links, subnets, VRFs, ASes, address families and allowed observations.
- **Packet:** ordered IPv4 or IPv6 header fields, optional extension headers or labels, and payload description.
- **Router:** for each VRF and address family, a RIB with route sources and AD, a FIB, an adjacency table and protocol neighbor tables.
- **Protocol state:** a finite authored trace for each declared model.
- **Evidence entry:** who observed what, where, on which attempt and configuration, under which address family and profile.
- **Atlas:** a derived, read-only view of evidence and scenario state.
- **Guide lookup:** joins an episode, stable room ID, bookmark and FAQ heading.

## Success criteria and release evidence

| ID | Observable acceptance on a named combined candidate | Inherited contract |
| --- | --- | --- |
| EW-A01 | Guests reach W01 through both filed service endings, a direct start and the eligible archived investigation. Under IC-E3 the Postern stays closed, including after prior success. Check refusal without a qualifying archive and safe resume of an existing expedition. Earlier caveats survive. Traverse all 29 edges and the eligible door both ways. Each region gate (O04, O08, O17, and O18 with O23) stays closed until its objective and names it when closed. Atlas travel reaches only discovered rooms and grants no evidence. | NQ-01/08/12, AC01/02/07/13, IC-A01 |
| EW-A02 | Across NW01–NW08, independently checked correct, incorrect, boundary and equivalent cases match every re-encapsulation, allocation, FHRP, three-layer, route-selection, static and RIP result. Invalid authored fixtures earn no player failure. | NQ-03/04/13, AC03/04/21 |
| EW-A03 | NW09–NW14 show adjacency, SPF/ECMP, election, LSA filtering, DUAL feasibility, IS-IS levels and BGP session and best-path results in text and graphics from the same trace. | AC03/14/21 |
| EW-A04 | NW15–NW18 policy, multicast, tunnel and label cases pass, including the MTU arithmetic and the encapsulation-is-not-encryption distinction. | AC03/21 |
| EW-A05 | NW19–NW23 IPv6 cases pass. Every IPv4 protocol family taught has its IPv6 counterpart demonstrated at W22. The Seal and Nadia comparison is accurate. | AC03/21 |
| EW-A06 | Complete and exit X1–X8, the 24 practices, 16 side quests, engineering stations and companion progressions independently. Every ticket works without earlier purchases. Finish on both accords with optional work skipped, including a direct start using loan stations. X1 and X2 count through O04 and O03. Only EW-E3 also needs X6. No optional item gates O24. | NQ-05/06, AC05/06, IC-A04 |
| EW-A07 | Visit W24 with incomplete fieldwork and leave freely. On both accords reject every EW-B2 signature with any one O01–O23 proof missing, including EW-E4. Confirm all eight eligible accord/verdict pairs with complete proofs and the appropriate delivery evidence or report. Across all 32 combinations check the origin-specific action, return scene and unresolved obligations. Warn before commitment, cancel without side effects and reject closed assignments and verdicts through every entry path. Both replay points start where specified and require fresh proof for all retired objectives. | NQ-02/07/08, AC02/07, IC-A05 |
| EW-A08 | Save, migration and ownership checks pass across supported old and new states, both real providers, direct start, the one-slot conflict, receipts, deletion and logout. Older snapshots are restored after a signature. | NQ-10–12, AC11–13/17/19, SAVE01–13, IC-A06 |
| EW-A09 | All 24 rooms and the EW-MEDIA quantities pass source, placement, uniqueness, retrieval, visual and listening review. The owner inspects both representative rooms and the full episode. | NQ-09, AC08–10/16/18, IC-A07 |
| EW-A10 | Every essential puzzle, map and guide works with the EW-ACCESS alternatives. Measurements meet the EW-PERF budgets, and failures offer recovery. | AC14/15/20, IC-A08 |
| EW-A11 | All three volumes meet GUIDE-01–08, with correct art, landmarks, bookmarks, searchable ASCII, printable foldouts, the bench and zero guide-induced writes. | Spec001a GUIDE-01–08, IC-A09 |
| EW-A12 | Observe a first-time beginner over the 180–300 minute target route from W01, with time, hints and transfer attempts recorded separately. Transfer questions: predict the next hop for a new packet, explain why the destination MAC changes and the destination IP does not, and choose an IPv6 address for a journey off the link. A technical reviewer validates the declared cases and the owner reviews the episode. | C1/C3/C9/C10/C14, AC03/18, IC-A10 |
| EW-A13 | A clean public checkout and legally retrievable sources reproduce the combined build. Isolated restore and rollback keep all three realms' saves, all guide editions and unrelated arcade assets. | C2/C6/C12/C13, AC16/17/19, IC-A11 |
| EW-A14 | The forward contract F1–F4 is present and readable. A build without any Layer 4 content completes every Spec007 outcome. | C3/C8 |

Record planned, executed, passed, failed and unverified checks separately. Freeze the exact artifact under review. Name the reviewer and method for every human observation, and attribute owner dispositions separately. The lasting success is being able to trace a packet on a new topology, and to name its way home, after the story has ended.

## Design assumptions

The [December 19 owner decisions](#session-2026-12-19--exploration-and-pacing) govern core proof requirements and optional depth. The following design choices remain subject to review.

- the 24-room route, seven regions and 29 walk edges;
- the region gates and the eight tickets;
- room, cast and item names, with the uniqueness renames above;
- the data profiles, the media envelope and the volume URL scheme;
- the accord and verdict structure and the two replay points.

The following are **owner requirements, not defaults**, and no later pass or implementation may weaken them: the 24-room maximum; IPv4 and IPv6 coverage with IPv6 in its own region; one or more dedicated rooms each for static routing, RIP, RIPv2, OSPF, EIGRP, IS-IS and BGP; the returning ARP Seal and a clear Layer 2/Layer 3 connection; a new Layer 1/2/3 quest (X1); several Layer 2/3 integrations; set-up for Layer 3/4 integration (F1–F4); the Blend canon; Count Downula's pun name with an original bit; and the US$9.99 target with commerce deferred ([owner direction](#session-2026-12-16--owner-direction)). Cisco IOS XE names identify a vendor profile, and every observable behavior also gets a plain-language label. The game keeps the independent build, existing GoDaddy hosting and private dedicated save service. Original writing and art use CC BY 4.0 to the extent the project controls the rights, and code uses Apache-2.0. Commerce for Level 3, at a target of US$9.99, requires its own feature. Planning grants no new operating or publishing authority.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
