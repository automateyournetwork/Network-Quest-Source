// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing: CC BY 4.0.
import { rooms } from '../../../content/spec002/world.json';
import type { ManualChapter } from '../chapters';
import { bookLink, colophon, mapKey, node, referenceBody, volumes, volumesTitle } from '../reference';
import { chapters as manuscript } from './chapters';

// A comparison belongs beside an actual observation. Some terms describe a
// contrast with the city profile, never an extra case for the player to solve.
type Station = {
  readonly room: string;
  readonly entries: readonly (readonly [term: string, meaning: string, observation: string])[];
};

export const glossary: readonly Station[] = [
  { room: 'C01', entries: [
    ['Carrier', 'The physical link indication at the receiving end. It says nothing about the contents of a letter.',
      'Fit a lead. Compare the lamp with a fresh reading from the bench meter.'],
    ['Bit, byte and octet', 'A bit can be zero or one. A byte here holds eight bits, one octet.',
      'Read the two groups on Photon’s NQ strip. How much of a letter can you see?'],
    ['Data Link Layer', 'Layer 2 organises data into frames for local delivery over a physical link.',
      'Follow the strip from the receiving bench to the Frame Foundry. Which information does the press add?'],
  ] },
  { room: 'C02', entries: [
    ['Ethernet frame', 'One local envelope. Here a store-and-forward receiver checks the complete frame before passing it on.',
      'Read the strip from the destination address to the seal. Count only the fields inside those boundaries.'],
    ['Preamble, start frame delimiter and interpacket gap', 'The preamble helps the receiver synchronise. The delimiter marks the start. The gap is time between transmissions.',
      'Find the first counted address on the frame layout. Which marks are outside that count?'],
    ['Packet, payload and padding', 'An Internet Protocol (IP) packet forms the payload in this specimen. The press adds padding to meet the minimum Ethernet frame length.',
      'Compare the packet length with Data and pad on the press. Where do the extra octets sit?'],
    ['MTU · Maximum transmission unit', 'Here the MTU limits payload size. A larger or jumbo packet needs support along its path.',
      'Compare the payload with the whole frame. Which number includes the addresses and seal?'],
    ['EtherType', 'The type field names the protocol inside an Ethernet II frame.',
      'Read the field after the two addresses. Compare it with the protocol printed on the inner packet.'],
    ['FCS · Frame check sequence', 'This four-byte field carries a cyclic redundancy check (CRC). A mismatch detects damage. A match cannot authenticate the sender or guarantee delivery.',
      'Compare Received FCS with Calculated FCS for each die. Check the highlighted bytes separately.'],
    ['LLC and SNAP', 'Logical Link Control is an IEEE 802 sublayer above Media Access Control. In a length-based frame, LLC with a Subnetwork Access Protocol extension can identify the carried protocol.',
      'The Foundry uses Ethernet II. Find its EtherType in place of a length followed by LLC and SNAP.'],
    ['PPP and HDLC', 'Point-to-Point Protocol and High-Level Data Link Control are other ways to frame data. PPP can use HDLC-like framing on a serial link.',
      'Count the two Ethernet address plates. Would every link technology need that same pair of plates?'],
  ] },
  { room: 'C03', entries: [
    ['MAC and NIC', 'Media Access Control governs access to a medium. A network interface controller connects a station. Its Ethernet MAC address here has six octets, written as pairs of hexadecimal digits.',
      'Choose Read MACs by octet and compare the complete source and destination.'],
    ['OUI · Organizationally Unique Identifier', 'An assigned prefix can identify an organisation. A locally chosen or randomised address gives no reliable vendor or personal identity.',
      'Read the administration bit on the address die before interpreting a prefix.'],
    ['Unicast, multicast and broadcast', 'Unicast names one interface. Multicast addresses a group. A broadcast addresses everyone in the local broadcast domain.',
      'In Stamp Sort compare the group mark with all six octets. How would you recognise an address with every bit set?'],
    ['Bridge and switch', 'A bridge joins network segments and filters or forwards frames. The city’s Ethernet switches are multiport bridges.',
      'Read the five doors. Compare each port’s district and forwarding state.'],
    ['Ingress and egress', 'Ingress is the arrival port. An egress is an output chosen for a copy.',
      'Compare In and Out on a bell receipt. How many outgoing copies carry the original destination?'],
    ['FDB and CAM', 'The forwarding database is the switch’s MAC address table. It maps a VLAN and MAC to a port. Content-addressable memory is a lookup technology that lends the table its nickname.',
      'Compare Register before with Register after. Match the arriving source to a row in its district.'],
    ['Learning, movement and ageing', 'An eligible source arrival can create, refresh or move a dynamic entry. A timer can retire it. A static entry follows a separate rule.',
      'Step Clock & register. Check the port and last seen tick before and after the clock advances. The interval belongs to this exercise.'],
    ['Flooding and filtering', 'For an unknown unicast the bridge floods copies to eligible exits in that VLAN except the ingress. Filtering withholds a copy, for example when the destination is behind the arrival port.',
      'Compare a cold send with a later one. Read the address on a wire copy before deciding whether it was a broadcast.'],
    ['Collision domain and duplex', 'On a shared half-duplex hub segment, senders take turns and can collide. Legacy Ethernet uses carrier sense multiple access with collision detection (CSMA/CD). Switched full-duplex peers can send simultaneously.',
      'Look at the separate switch doors and then the two ends of one Canopy span. Compare those dedicated links with a shared hub.'],
    ['LLDP and CDP', 'Link Layer Discovery Protocol and Cisco Discovery Protocol advertise information to directly connected neighbours.',
      'In Neighbor delivery compare the local port, neighbour, far port and observation age. An empty slip alone cannot settle whether a cable exists.'],
  ] },
  { room: 'C04', entries: [
    ['ARP · Address Resolution Protocol', 'On this Ethernet link ARP asks for the MAC of a local IPv4 neighbour. The host cache stores the IPv4-to-MAC mapping for an interface.',
      'Try Empty cache and Usable entry. Look for the broadcast question, individual answer and data envelope in each run.'],
    ['IPv4 · Internet Protocol version 4', 'The packet names an IP destination. The transmitted Ethernet frame names the recipient on this link.',
      'Compare the inner address on Far shore with the next hop on the supplied delivery card.'],
    ['IPv6 and Neighbor Discovery', 'Internet Protocol version 6 uses Neighbor Discovery here. Its solicitation and advertisement are Internet Control Message Protocol for IPv6 (ICMPv6) messages.',
      'Open the IPv6 lantern. Read the solicited-node multicast destination on the question and the neighbour’s reply.'],
  ] },
  { room: 'C05', entries: [
    ['LAN, VLAN and broadcast domain', 'A local area network can be divided into virtual LANs. Each VLAN sets a boundary for ordinary bridged broadcasts here.',
      'Compare the two district counts after one send. Record even a count of zero.'],
    ['Access port', 'A plain access port assigns incoming untagged data to its configured VLAN.',
      'Follow the actual lead to the occupied jack and read its number beside the station’s number.'],
    ['Voice and data VLANs', 'In this phone profile one switch port carries tagged voice and untagged workstation data.',
      'Follow both paths on the phone bench. Compare what each device sends on the same lead.'],
  ] },
  { room: 'C06', entries: [
    ['Trunk and allowed list', 'A trunk can carry several VLANs. The allowed list limits which ones can cross at that port.',
      'Read both stencils. Follow the same swatch from access to span to landing.'],
    ['802.1Q, TCI and VID', 'An 802.1Q tag carries tag control information (TCI). Its VLAN identifier (VID) marks the district in this exercise.',
      'Turn over a tagged frame and read the VID bits. Compare the frame lengths at the three taps.'],
    ['PCP and DEI', 'The priority code point marks priority. The drop eligible indicator marks drop eligibility. Neither field chooses the district or guarantees service.',
      'Read the two markings beside the VID on a span capture.'],
    ['Native, default and management VLANs', 'Native identifies how the trunk handles untagged traffic here. Default describes an initial setting. Management describes a use.',
      'Compare native treatment at both ends. Would a native number alone identify a management network?'],
    ['SVI · Switch virtual interface', 'An SVI is a logical interface for a VLAN. Forwarding between VLANs needs a Layer 3 function.',
      'Read the district before and after the span. A change in the tag’s presence alone cannot show a routed crossing.'],
  ] },
  { room: 'C07', entries: [
    ['STP and RSTP', 'Spanning Tree Protocol prevents a forwarding loop by selecting a loop-free active topology. Rapid Spanning Tree Protocol changes how roles and states settle.',
      'Compare the three bridges’ reports. The Tree retells them. The bridges make the decisions.'],
    ['BID · Bridge identifier', 'In this profile the priority field includes the VLAN extension. The full identifier also includes a bridge MAC. The lowest complete identifier wins the root election.',
      'On the scales compare the priority fields before comparing the addresses.'],
    ['Root bridge', 'The bridge used as the reference for computing tree paths. A local exchange can stay on one bridge.',
      'Read the claimed root and sender separately on a report. Which name belongs to the speaker?'],
    ['BPDU · Bridge Protocol Data Unit', 'A control message between bridges. A report can travel where ordinary data cannot.',
      'Read the root ID, advertised cost, sender ID and sending port on one leaf.'],
  ] },
  { room: 'C08', entries: [
    ['WLAN and AP', 'An access point bridges this wireless local area network onto a wired uplink according to its configured policy.',
      'Compare Read policy with the uplink tag. Which district reaches the wired desk?'],
    ['SSID and BSSID', 'A service set identifier names a wireless network. A basic service set identifier distinguishes a radio cell in this exercise.',
      'Choose Read beacons. Compare both names and identifiers with the Swift’s own address.'],
    ['Association and authorisation', 'Association records a station’s relationship with an access point. Authorisation is a separate decision about access.',
      'Choose Check register. Read the row for this station alongside the radio measurement.'],
    ['CSMA/CA and ACK', 'Carrier sense multiple access with collision avoidance helps stations share airtime. An acknowledgement covers this radio transmission.',
      'Compare the radio ACK for the 802.11 data frame with the wired desk receipt. Check the two address layouts too.'],
  ] },
  { room: 'C09', entries: [
    ['Rapid PVST+ and MST', 'Cisco Rapid Per-VLAN Spanning Tree Plus runs a rapid tree for each VLAN. Multiple Spanning Tree can group several VLANs into one instance.',
      'Read the selected VLAN on the Port table. Its reports belong to the rapid per-VLAN exercise.'],
    ['Root cost and port ID', 'A bridge adds the receiving port’s cost to the advertised root cost. Port identifiers distinguish interfaces when earlier comparisons tie.',
      'Open the Field notebook. Compare Sending port ID with Local port ID. Which cost travelled in the report?'],
    ['Root, designated and alternate ports', 'A root port offers the bridge its best path to the root. A designated port advertises the best path on a segment. An alternate offers another way towards the root.',
      'Read Role at both ends of a span. Then check State on a separate line.'],
    ['Backup port', 'On a shared segment, a second port of the same bridge can back up that bridge’s designated port.',
      'Read both bridge names on each span. The city uses point-to-point links. Compare that with two ports from one bridge on a shared hub.'],
    ['Discarding, learning and forwarding', 'A discarding port withholds ordinary frames. A learning port can record sources without forwarding data. A forwarding port can carry eligible frames.',
      'Compare Processes BPDUs, Learns data sources and Ordinary transit on span for one end.'],
    ['Blocking and listening', 'Classic STP separates blocking and listening. Neither forwards ordinary data or learns its sources. Listening prepares for a possible transition. RSTP covers both with discarding.',
      'Read the rapid state on a quiet end. Is a control report still available?'],
    ['Loop and reconvergence', 'A forwarding cycle can repeat ordinary frames, which lack a bridge hop count. Reconvergence is the settling of tree decisions after a change.',
      'Step a loss. Compare the earlier report with the settled record, then look for a fresh reply. The steps set no real-time guarantee.'],
  ] },
  { room: 'C10', entries: [
    ['EtherChannel and port-channel', 'The Ferry groups compatible links to one peer into one logical Layer 2 port. Spanning tree sees the operational bundle as one port.',
      'Choose Check members, then Read Po7. Compare the gangways with the one logical crossing.'],
    ['LACP and static aggregation', 'Link Aggregation Control Protocol negotiates a bundle. Active can initiate and passive can answer. Static aggregation instead relies on configured membership.',
      'Compare both partner modes. The capstans here use LACP. Which partners can start an exchange?'],
    ['Minimum links and flow hash', 'The bundle needs enough carrying members to operate. A hash selects a member for a flow. One conversation can stay on one link.',
      'Read the effective minimum beside the member count. Send the marked frames and compare their crossings with the nominal capacity.'],
    ['PortFast and BPDU Guard', 'In this Cisco profile PortFast allows prompt edge forwarding while STP remains active. BPDU Guard can disable a protected edge on receiving a BPDU.',
      'In the Inspector’s guard files compare the edge setting and the arrival log.'],
    ['Root Guard and Loop Guard', 'Root Guard protects against superior root claims on a designated port. Loop Guard responds to lost expected control reports on a protected non-designated port.',
      'Compare the recorded role, the advertised priorities and whether a report expired. A lamp alone cannot name the cause.'],
    ['BPDU Filter', 'This feature can suppress control traffic. The global edge default and explicit interface mode behave differently.',
      'Read the effective configuration beside the wire mirror. Can a mirror alone show local processing?'],
  ] },
  { room: 'C11', entries: [
    ['Port security and 802.1X', 'A port can restrict source MACs. The separate 802.1X admission record here concerns an authenticated and authorised session.',
      'Compare Frame source, the secure list and the session record. Which evidence could identify a person?'],
    ['DHCP snooping', 'Dynamic Host Configuration Protocol supplies network configuration. Snooping can record a lease binding for an IP address, MAC, VLAN and port.',
      'Read the binding and its expiry. Compare the recorded interface with the arrival.'],
    ['DAI and ARP ACL', 'Dynamic ARP Inspection checks ARP claims on untrusted entrances in this profile. An ARP access control list can supply an approved static mapping.',
      'Read the trust setting, permit page and current binding. Check whether a missing page means the same thing as an empty list.'],
    ['Port mirror, capture and counter', 'A mirror supplies copies at an observation point. A capture records what was seen there. A counter totals events.',
      'In Four witnesses compare dates or times, the captured claim and the change in count. Look for independent evidence of receipt.'],
    ['Failover', 'A surviving path takes over after a failure. Proving local service and proving a working spare are separate tests.',
      'Read the signed crew order. Compare its service promise with the evidence on the Hall’s retest slip.'],
  ] },
  { room: 'C12', entries: [
    ['Next hop and default gateway', 'The next hop receives a packet for this leg. A default gateway is a local router used when no more specific route applies. The city supplies the next hop.',
      'After a service verdict, compare the remote IP, local next hop and gateway MAC on the handover. Which observer could fill in the next blank?'],
  ] },
];

const terms: ManualChapter = {
  id: 'glossary', title: 'Words on the brass dies', section: 'Glossary',
  render() {
    const body = referenceBody('iron-city',
      node('p', 'The clerk files words by station. Use Find for a term, then take the question to the named room. The examples belong to the profiles on those instruments.'),
      node('p', 'For directions and the meaning of a closed job, see the ', bookLink('#map-key', 'notebook and map key'), '.'),
    );
    for (const { room, entries } of glossary) {
      const station = rooms.find(candidate => candidate.id === 'spec002:' + room)!;
      const place = room + ' · ' + station.name;
      const list = node('dl');
      body.append(node('h3', place), list);
      for (const [term, meaning, observation] of entries) {
        const example = node('p', bookLink('#atlas/' + room, place), ' · ', observation);
        example.className = 'field-example';
        list.append(node('div', node('dt', term), node('dd', meaning, example)));
      }
    }
    body.append(node('p', 'Back to ', bookLink('#ethernet', 'Two bytes in an envelope'), ' or ', bookLink('#volumes', volumesTitle), '.'));
    return body;
  },
};

export const chapters: readonly ManualChapter[] = [
  volumes('iron-city'), ...manuscript, mapKey('iron-city'), terms, colophon('iron-city'),
];
