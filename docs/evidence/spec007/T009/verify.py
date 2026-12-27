# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Independent checks for the bounded NW02 deck. No game, network or save access."""

import argparse
from collections import Counter
from copy import deepcopy
from hashlib import sha256
from ipaddress import IPv4Address as IP, IPv4Network as Net, collapse_addresses
from itertools import product
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[4]
DECK = ROOT / "tests/fixtures/spec007/T009/cases.json"
PARENT = Net("10.20.0.0/24")
DEMAND = {"Badgers": 100, "Herons": 50, "Voles": 25, "Wrens": 10, "Bridge": 2}
PROBE = IP("10.20.0.127")
O02 = "spec007:O02"
MASKS = {str(Net((0, n)).netmask): n for n in range(33)}
RANGES = {
    "10.0.0.0/8": "private-use", "172.16.0.0/12": "private-use",
    "192.168.0.0/16": "private-use", "127.0.0.0/8": "loopback",
    "100.64.0.0/10": "shared", "169.254.0.0/16": "link-local",
}


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"))


def collapse(addresses):
    return list(map(str, collapse_addresses(addresses)))


def facts(block):
    hosts = list(block.hosts())
    return dict(prefix=str(block), mask=str(block.netmask),
                usable=[str(hosts[0]), str(hosts[-1])], capacity=len(hosts),
                directedBroadcast=str(block[-1]) if block.prefixlen < 31 else None)


def plans_by_search():
    """Search every aligned block at every length, filtering by capacity and occupancy."""
    blocks = [b for n in range(24, 33) for b in PARENT.subnets(new_prefix=n)]
    members = {b: set(b) for b in blocks}
    table = {b: facts(b) for b in blocks}
    candidates = {f: [b for b in blocks if table[b]["capacity"] >= count]
                  for f, count in DEMAND.items()}
    layouts = {}

    def visit(chosen, free):
        if len(chosen) < len(DEMAND):
            family = list(DEMAND)[len(chosen)]
            for b in candidates[family]:
                if members[b] <= free:
                    visit({**chosen, family: b}, free - members[b])
            return
        owner = next((f for f, b in chosen.items() if PROBE in b), None)
        if owner is None:
            role = "unused"
        elif PROBE in chosen[owner].hosts():
            assert owner == "Bridge" and chosen[owner].prefixlen == 31
            role = "endpoint"
        else:
            assert PROBE == chosen[owner][-1]
            role = "directed-broadcast"
        key = tuple(map(str, chosen.values()))
        assert key not in layouts
        layouts[key] = dict(rows={f: table[b] for f, b in chosen.items()},
                            unused=collapse(free), probe=dict(address=str(PROBE), role=role, owner=owner))

    visit({}, set(PARENT))
    return layouts


def plans_by_halving():
    """Construct the placements by binary splits and integer offsets. No IP library."""
    def ip(x):
        return f"10.20.0.{x}"

    def cidr(x, size):
        return f"{ip(x)}/{33 - size.bit_length()}"

    def interval(x, size):
        pad = int(size != 2)
        end = x + size - 1
        return dict(prefix=cidr(x, size), mask=f"255.255.255.{256 - size}",
                    usable=[ip(x + pad), ip(end - pad)], capacity=size - 2 * pad,
                    directedBroadcast=ip(end) if pad else None)

    layouts = {}
    for choices in product((0, 1), repeat=4):
        base = 0
        lans = {}
        for name, size, side in zip(DEMAND, (128, 64, 32, 16), choices):
            lans[name] = interval(base + size * side, size)
            base += size * (1 - side)
        for size in (2, 4, 8, 16):
            for start in range(base, base + 16, size):
                rows = {**lans, "Bridge": interval(start, size)}
                # The unchosen sibling at each split is a maximal free block.
                siblings = []
                width = size
                while width < 16:
                    siblings.append(((start // width * width) ^ width, width))
                    width *= 2
                unused = [cidr(x, n) for x, n in sorted(siblings)]
                owner = next((f for f, row in rows.items() if row["directedBroadcast"] == ip(127)), None)
                role = "directed-broadcast" if owner else "unused"
                if start == 126 and size == 2:
                    owner, role = "Bridge", "endpoint"
                key = tuple(r["prefix"] for r in rows.values())
                assert key not in layouts
                layouts[key] = dict(rows=rows, unused=unused,
                                    probe=dict(address=ip(127), role=role, owner=owner))
    return layouts


def check_input(c):
    """Strict dotted quads. ipaddress alone would silently admit wildcard masks."""
    raw = c["action"]["text"].strip(" ")
    mode = c["initial"]["mode"]
    expected = c["expected"]
    if mode == "address":
        assert c["action"]["type"] == "enter-address"
        try:
            ip = IP(raw)
        except ValueError:
            return refusal(c, [], "text", "invalid-address")
        assert expected["outcome"] == "accepted"
        assert expected["events"] == [dict(type="address.normalized", address=str(ip), octets=list(ip.packed))]
        return
    assert mode in ("network", "interface") and c["action"]["type"] == "enter-prefix"
    parts = re.split(r"/| +", raw)
    reason = None
    detail = {}
    if len(parts) != 2:
        reason = "invalid-form"
    else:
        addr, mask = parts
        try:
            IP(addr)
        except ValueError:
            reason = "invalid-address"
        if not reason and ("/" not in raw or mask.count(".") == 3):
            try:
                IP(mask)
            except ValueError:
                reason = "invalid-mask"
            else:
                if mask not in MASKS:
                    reason = "noncontiguous-mask"
                else:
                    bits = MASKS[mask]
        elif not reason:
            if not re.fullmatch(r"[0-9]+", mask) or int(mask) > 32:
                reason = "invalid-length"
            else:
                bits = int(mask)
    if not reason:
        block = Net((addr, bits), strict=False)
        if mode == "network" and IP(addr) != block[0]:
            reason = "host-bits-set"
            detail["containing"] = str(block)
    if reason:
        refusal(c, [], "text", reason, **detail)
    else:
        dotted = str(block.netmask)
        assert expected["outcome"] == "accepted"
        assert expected["events"] == [dict(type="prefix.normalized", address=addr,
                                           length=bits, mask=dotted, network=str(block))]
        assert expected["alternatives"] == [dict(forms=[f"{addr}/{bits}", f"{addr} {dotted}", f"{addr}/{dotted}"])]


def refusal(c, observations, field, reason, **details):
    expected = c["expected"]
    assert expected["outcome"] == "rejected"
    assert expected["alternatives"] == []
    assert expected["events"] == observations + [
        dict(type="submission.rejected", field=field, reason=reason, **details),
        dict(type="retry.offered", inspect=True)]


def check_fences(c, layouts):
    a = c["action"]
    expected = c["expected"]
    chosen = {}
    for family, need in DEMAND.items():
        field = "fences." + family
        if family not in a["fences"]:
            return refusal(c, [], field, "missing-fence", need=need)
        raw = a["fences"][family].replace(" ", "/")
        ip, mask = raw.split("/")
        if "." in mask and mask not in MASKS:
            return refusal(c, [], field, "noncontiguous-mask", mask=mask)
        block = Net(raw, strict=False)
        if IP(ip) != block[0]:
            return refusal(c, [], field, "host-bits-set", containing=str(block), blockSize=block.num_addresses)
        if not block.subnet_of(PARENT):
            return refusal(c, [], field, "outside-parent", parent=str(PARENT))
        if family != "Bridge" and block.prefixlen == 31:
            return refusal(c, [], field, "point-to-point-only", linkKind="lan")
        count = len(list(block.hosts()))
        if count < need:
            return refusal(c, [], field, "insufficient-capacity", need=need, capacity=count)
        for name, prior in chosen.items():
            if block.overlaps(prior):
                return refusal(c, [], field, "overlap", withFamily=name, intersection=collapse(set(block) & set(prior))[0])
        chosen[family] = block

    assert chosen.keys() == a["fences"].keys()
    layout = layouts[tuple(map(str, chosen.values()))]
    shown = [dict(type="layout.shown", **layout)]
    if a["type"] == "inspect-plan":
        assert expected["outcome"] == "observed" and expected["events"] == shown
        return
    free = set(PARENT).difference(*chosen.values())
    claim = set()
    for index, text in enumerate(a["unused"]):
        block = Net(text, strict=False)
        if IP(text.split("/")[0]) != block[0]:
            return refusal(c, shown, f"unused[{index}]", "host-bits-set",
                           containing=str(block), blockSize=block.num_addresses)
        claim.update(block)
    if claim != free:
        diff = {}
        if free - claim:
            diff["missing"] = collapse(free - claim)
        if claim - free:
            diff["extra"] = collapse(claim - free)
        reason = "different" if len(diff) == 2 else next(iter(diff))
        return refusal(c, shown, "unused", reason + "-addresses", **diff)

    cottage = a["cottage"]
    family = cottage["family"]
    b = chosen[family]
    ip = IP(cottage["address"])
    role = "outside" if ip not in b else "network" if ip == b[0] else "directed-broadcast" if ip == b[-1] else "host"
    shown.append(dict(type="cottage.shown", family=family, address=str(ip), role=role, directedBroadcast=str(b[-1])))
    if role != "host":
        return refusal(c, shown, "cottage.address", role, usable=facts(b)["usable"])
    if cottage["directedBroadcast"] != str(b[-1]):
        return refusal(c, shown, "cottage.directedBroadcast", "incorrect-broadcast", actual=str(b[-1]))

    half = Net((chosen["Bridge"][0], 31))
    pair = dict(prefix=str(half), endpoints=list(map(str, half.hosts())), directedBroadcast=None)
    shown.append(dict(type="bridge31.shown", **pair))
    predict = a["bridge31"]
    if not predict:
        return refusal(c, shown, "bridge31", "missing-proof", actual=pair)
    assert predict["prefix"] == pair["prefix"]
    if sorted(predict["endpoints"]) != sorted(pair["endpoints"]):
        return refusal(c, shown, "bridge31.endpoints", "incorrect-endpoints", actual=pair["endpoints"])
    if predict["directedBroadcast"] is not None:
        return refusal(c, shown, "bridge31.directedBroadcast", "no-directed-broadcast", actual=None)
    assert expected["outcome"] == "accepted" and expected["alternatives"]
    assert expected["residual"]["plan"] == {f: str(b) for f, b in chosen.items()}
    assert expected["events"] == shown + [dict(type="proof.recorded", objective=O02, attempt=c["initial"]["attempt"])]


def check_station(c):
    p, i, a = c["profile"], c["initial"], c["action"]
    expected = c["expected"]
    error = None
    if p == "capacity":
        n = Net(i["prefix"].replace(" ", "/"))
        allowed = i["linkKind"] == "point-to-point" or n.prefixlen < 31
        hosts = list(n.hosts()) if allowed else []
        fits = len(hosts) >= i["need"]
        obs = dict(type="capacity.shown", usable=[str(hosts[0]), str(hosts[-1])] if hosts else [],
                   capacity=len(hosts), directedBroadcast=facts(n)["directedBroadcast"], fits=fits, eligible=allowed)
        if fits != a["fits"]:
            assert not fits
            error = "fits", "insufficient-capacity" if allowed else "point-to-point-only"
    elif p == "host":
        single, link = Net(i["hostRoute"].replace(" ", "/")), Net(i["pointToPoint"])
        assert (single.prefixlen, link.prefixlen) == (32, 31)
        obs = dict(type="addresses.shown", hostAddresses=list(map(str, single.hosts())),
                   endpoints=list(map(str, link.hosts())), directedBroadcast=None,
                   limitedBroadcast31=str(IP(2**32 - 1)))
        assert sorted(a["endpoints"]) == sorted(obs["endpoints"])
        if a["hostAddresses"] != obs["hostAddresses"]:
            error = "hostAddresses", "single-address"
        elif a["limitedBroadcast31"] != obs["limitedBroadcast31"]:
            error = "limitedBroadcast31", "limited-broadcast-still-applies"
    elif p == "ranges":
        rows = []
        assert set(i["addresses"]) == set(a["purposes"])
        for ip in i["addresses"]:
            (prefix,) = [p for p in RANGES if IP(ip) in Net(p)]
            rows.append(dict(address=ip, block=prefix, purpose=RANGES[prefix]))
            if a["purposes"][ip] != RANGES[prefix] and not error:
                error = "purposes." + ip, "incorrect-range"
        obs = dict(type="ranges.shown", rows=rows)
    else:
        assert p == "summary"
        (actual,) = collapse_addresses(map(Net, i["members"]))
        obs = dict(type="summary.shown", prefix=str(actual), addresses=actual.num_addresses)
        claim = Net(a["prefix"].replace(" ", "/"))
        if claim != actual:
            assert claim.overlaps(actual)
            error = "prefix", "extra-addresses" if actual.subnet_of(claim) else "missing-addresses"
    if error:
        return refusal(c, [obs], *error)
    assert expected["outcome"] == "accepted"
    assert expected["events"] == [obs, dict(type="answer.checked", correct=True)]


def check_content(c):
    d, expected = c["initial"]["definition"], c["expected"]
    details = {}
    if d["exercise"] == "summary":
        count = len(collapse(map(Net, d["members"])))
        assert count > d["exactPrefixes"] == 1
        field, reason = "members", "no-exact-single-prefix"
        details["required"] = count
    elif len(d["parents"]) > 1:
        assert len(set(d["parents"])) > 1
        field, reason = "parents", "ambiguous-parent"
    elif " " in d["parents"][0]:
        assert d["parents"][0].split()[1] not in MASKS
        field, reason = "parents[0]", "noncontiguous-mask"
    else:
        seen = set()
        minimum = 0
        for j, link in enumerate(d["links"]):
            if link["name"] in seen:
                field, reason = f"links[{j}].name", "duplicate-family"
                details["name"] = link["name"]
                break
            if "kind" not in link:
                field, reason = f"links[{j}].kind", "missing-link-kind"
                break
            seen.add(link["name"])
            smallest = 2 if link["kind"] == "point-to-point" else link["need"] + 2
            minimum += 1 << (smallest - 1).bit_length()
        else:
            available = Net(d["parents"][0]).num_addresses
            assert minimum > available
            field, reason = "links", "impossible-requirements"
            details = dict(minimum=minimum, available=available)
    assert c["kind"] == expected["outcome"] == "authoring-error" and expected["reason"] == reason
    assert expected["events"] == [dict(type="exercise.refused", reason=reason, field=field, **details),
                                  dict(type="return.offered", room="spec007:W02")]


def check_case(c, profiles, layouts):
    profile, i, expected = c["profile"], c["initial"], c["expected"]
    action = c["action"]["type"]
    assert action in profiles[profile]["allowedActions"]
    assert c["model"] == "NW02" and c["version"] == 1
    assert i["plan"] is i["proof"] is None and i["saveWrites"] == 0
    core = profile in ("input", "fences") or (profile == "content" and i["definition"]["exercise"] == "fences")
    assert c["scope"] == ("core" if core else "station")
    residual = dict(attempt=i["attempt"], plan=None, proof=None, saveWrites=0)
    if profile == "input":
        check_input(c)
    elif profile == "fences":
        check_fences(c, layouts)
        if expected["outcome"] == "accepted":
            residual.update(plan=expected["residual"]["plan"], proof=O02)
    elif profile == "content":
        check_content(c)
        residual.update(opened=False, learnerFailures=0)
    else:
        check_station(c)
    assert expected["residual"] == residual


def check_mutations(cases, profiles, layouts):
    # Change only disposable copies. Each deliberate corruption must fail.
    attacks = [
        ("plan.classic", lambda c: c["expected"]["events"][0]["rows"]["Badgers"].update(capacity=127)),
        ("plan.pair", lambda c: c["expected"]["events"][0]["unused"].pop(0)),
        ("plan.endpoint127", lambda c: c["expected"]["events"][0]["probe"].update(role="directed-broadcast")),
        ("plan.decomposed", lambda c: c["action"]["unused"].pop()),
        ("plan.full28", lambda c: c["expected"]["events"].reverse()),
        ("plan.inspect", lambda c: c["expected"]["residual"].update(proof=O02)),
        ("fence.unaligned", lambda c: c["expected"]["events"][0].update(reason="overlap")),
        ("input.wildcard", lambda c: c["expected"].update(outcome="accepted")),
        ("capacity.exact", lambda c: c["expected"]["events"][0].update(fits=False)),
        ("host.loopback", lambda c: c["expected"]["events"][0]["hostAddresses"].clear()),
        ("ranges.all", lambda c: c["expected"]["events"][0]["rows"][-1].update(purpose="private-use")),
        ("summary.pair", lambda c: c["expected"]["events"][0].update(prefix="10.20.0.0/24")),
        ("author.kind", lambda c: c["expected"]["residual"].update(learnerFailures=1)),
    ]
    for name, corrupt in attacks:
        case = deepcopy(cases["NW02." + name])
        corrupt(case)
        try:
            check_case(case, profiles, layouts)
        except AssertionError:
            continue
        raise AssertionError("undetected mutation in " + name)
    return len(attacks)


def main():
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--layouts", action="store_true", help="emit one JSON record per valid placement")
    group.add_argument("--masks", action="store_true", help="emit every dotted netmask and length")
    args = parser.parse_args()
    deck = json.loads(DECK.read_text())
    profiles = deck["profiles"]
    for p in profiles.values():
        assert (p["family"], p["version"], p["observer"], p["timeMs"]) == ("ipv4", 1, "spec007:W02", 0)
    assert profiles["fences"]["topology"] == dict(parents=[str(PARENT)], links=[
        dict(name=f, need=n, kind="point-to-point" if f == "Bridge" else "lan") for f, n in DEMAND.items()])
    assert profiles["fences"]["tables"]["probe"] == str(PROBE)
    cases = {c["id"]: c for c in deck["cases"]}
    assert len(cases) == len(deck["cases"])
    layouts = plans_by_search()
    assert layouts == plans_by_halving()
    assert len(layouts) == 240
    records = [dict(fences=dict(zip(DEMAND, key)), **layouts[key]) for key in sorted(layouts)]
    layout_bytes = "".join(canonical(r) + "\n" for r in records)
    count = Counter(r["rows"]["Bridge"]["prefix"].split("/")[1] for r in records)
    assert count == {"28": 16, "29": 32, "30": 64, "31": 128}
    masks = [dict(length=n, mask=d) for d, n in MASKS.items()]
    for row in masks:
        bits = "".join(format(int(x), "08b") for x in row["mask"].split("."))
        assert bits == "1" * row["length"] + "0" * (32 - row["length"])
    for c in cases.values():
        try:
            check_case(c, profiles, layouts)
            if "previousRejection" in c["initial"]:
                prior = cases[c["initial"]["previousRejection"]]
                assert prior["expected"]["outcome"] == "rejected"
                assert prior["initial"]["attempt"] + 1 == c["initial"]["attempt"]
                assert prior["expected"]["events"][0] == c["expected"]["events"][0]
        except Exception as exc:
            raise AssertionError(c["id"]) from exc
    mutations = check_mutations(cases, profiles, layouts)
    if args.layouts:
        print(layout_bytes, end="")
    elif args.masks:
        print(canonical(masks))
    else:
        print("Deck", sha256(DECK.read_bytes()).hexdigest())
        print("Cases", len(cases), dict(Counter(c["expected"]["outcome"] for c in cases.values())))
        print("Two methods agree on", len(records), "placements by bridge length", dict(sorted(count.items())))
        print("Probe", dict(Counter(r["probe"]["role"] for r in records)))
        print("Layouts", sha256(layout_bytes.encode()).hexdigest())
        print("Masks", len(masks), "Rejected mutations", mutations)


if __name__ == "__main__":
    main()
