# Copyright 2026 John Capobianco and Network Quest contributors.
# Code: Apache-2.0. Original writing and vector illustrations: CC BY 4.0.
# /// script
# requires-python = ">=3.11"
# dependencies = ["reportlab==5.1.3", "pillow==13.0.0"]
# ///
"""From the project root run uv run assets-src/spec002/guides/render-field-sheet.py.

Letter landscape, actual size, duplex, short-edge binding. The fold is at
x=396 pt. Shapes and positions are original pen drawings in points from the
top left. The fonts are PDF standard faces, as in Volume I. No font binaries,
external artwork, browser or private machine resources are required.
"""
import json
import os
from math import cos, pi, sin
from pathlib import Path

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import landscape, letter
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen.canvas import Canvas

ROOT = Path(__file__).resolve().parents[3]
DATA = ROOT / "content/spec002"
EXPORT = ROOT / "public/guides/iron-city-field-sheet.pdf"
W, H = landscape(letter)
INK, TEAL, GREEN = "#152f30", "#0d3839", "#216362"
RUST, BRASS, LIGHT = "#843e20", "#bf8545", "#efb66e"
WASH, PAPER, DAY = "#f8efda", "#fffcf4", "#fff0cb"
RULE = "#a19882"
ROMAN, BOLD, ITALIC = "Times-Roman", "Times-Bold", "Times-Italic"
SMALL, LABEL = "Helvetica-Bold", "Courier-Bold"
CREDIT = "© 2026 John Capobianco and Network Quest contributors  ·  CC BY 4.0"
EDITION = "Volume II  ·  Layer 2  ·  December 2026  ·  Campaign data 2.0.0  ·  Base build 3469dcc"
PROMPTS = (
    "Where did it enter?", "Which VLAN?", "Which source was learned?",
    "Which ports could forward?", "What changed on retest?",
)

# Keep the public atlas orientation. The coordinates are the room sign centres.
POS = {
    "C01": (77, 142), "C02": (163, 142), "C03": (249, 142), "C04": (335, 142),
    "R12": (77, 227), "C05": (249, 227), "C06": (335, 227),
    "C12": (77, 316), "C10": (163, 316), "C07": (249, 316), "C08": (335, 361),
    "C11": (77, 401), "C09": (249, 401),
}


def load(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def draw(c, x, y, value, size=11.5, face=ROMAN, ink=INK, align="left", limit=None):
    width = stringWidth(value, face, size)
    if limit and width > limit:
        raise ValueError(f"Recompose {value} ({width:.1f} pt > {limit} pt)")
    x -= {"left": 0, "center": width / 2, "right": width}[align]
    if x < 25 or x + width > W - 25 or x < W / 2 + 10 and x + width > W / 2 - 10:
        raise ValueError(f"Outside printed column: {value} at {x:.1f} + {width:.1f}")
    c.setFont(face, size)
    c.setFillColor(HexColor(ink))
    # Preserve the emphasis of the engraved titles even on readers whose
    # fallback serif has very fine strokes. The words remain selectable.
    if face == BOLD:
        c.saveState()
        c.setStrokeColor(HexColor(ink))
        c.setLineWidth(size * .015)
        c.drawString(x, H - y, value, mode=2)
        c.restoreState()
    else:
        c.drawString(x, H - y, value)


def pen(c, edge, width, fill):
    c.setStrokeColor(HexColor(edge))
    c.setLineWidth(width)
    if fill:
        c.setFillColor(HexColor(fill))


def line(c, x1, y1, x2, y2, edge=INK, width=.85, dash=()):
    pen(c, edge, width, None)
    c.setDash(dash)
    c.line(x1, H - y1, x2, H - y2)
    c.setDash([])


def outline(c, points, fill=None, edge=INK, width=.9):
    pen(c, edge, width, fill)
    path = c.beginPath()
    path.moveTo(points[0], H - points[1])
    for x, y in zip(points[2::2], points[3::2]):
        path.lineTo(x, H - y)
    if fill:
        path.close()
    c.drawPath(path, fill=int(bool(fill)))


def roundel(c, x, y, radius, fill=PAPER, edge=INK, width=.9):
    pen(c, edge, width, fill)
    c.circle(x, H - y, radius, fill=int(bool(fill)))


def box(c, x, y, w, h, fill=PAPER, edge=INK, width=.8, radius=0):
    pen(c, edge, width, fill)
    c.roundRect(x, H - y - h, w, h, radius, fill=int(bool(fill)))


def arch(c, x, y, w, rise, edge=INK, width=1):
    pen(c, edge, width, None)
    high = H - y + rise * 4 / 3
    c.bezier(x, H - y, x, high, x + w, high, x + w, H - y)


def plaque(c, x, y, tag, span=42, fill=TEAL):
    box(c, x - span/2, y-8, span, 16, fill, INK, 1, 3)
    box(c, x - span/2+1.5, y-6.5, span-3, 13, None, LIGHT, .6, 2)
    for sign in (-1, 1):
        roundel(c, x + sign*(span/2-4.8), y, 1, LIGHT, BRASS, .4)
    draw(c, x, y+3.5, tag, 11, LABEL, DAY, "center", span-14)


def wing(c, x, y, size=1):
    """The stamped winged envelope of the municipal post."""
    c.saveState()
    c.translate(x, H-y)
    c.scale(size, size)
    c.translate(0, -H)
    for sign in (-1, 1):
        for i in range(4):
            top = -13 + i*5
            outline(c, [sign*10, top+4, sign*(34-i*4), top,
                        sign*(29-i*4), top+5, sign*11, top+8], LIGHT, RUST)
    box(c, -14, -8, 28, 18, DAY, INK, 1.3, 1)
    outline(c, [-13, 9, 0, -1, 13, 9], None, RUST)
    outline(c, [-13, -7, 0, 4, 13, -7], None, INK, 1.25)
    roundel(c, 0, 3, 3, RUST)
    roundel(c, 0, 3, 1.1, LIGHT, BRASS, .5)
    c.restoreState()


def pigeon(c, x, y, scale):
    """The Switchmaster’s brass post pigeon carries its own envelope."""
    c.saveState()
    c.translate(x, H-y)
    c.scale(scale, scale)
    c.translate(0, -H)
    # The far wing, the splayed tail and the jointed brass breastplate.
    outline(c, [-4,2, -11,-17, 7,-29, 4,-19, 9,-21, 7,-12, 10,-13, 7,0], GREEN)
    outline(c, [-9,0, -30,1, -26,6, -30,8, -21,12, -22,16, -5,10], LIGHT)
    for px, py in [(-26,5), (-22,11)]:
        line(c, -10,5, px,py, RUST)
    outline(c, [-19,3, -9,-3, 5,-4, 11,-11, 21,-9, 19,1, 13,9, 4,13, -9,11], LIGHT)
    outline(c, [20,-7, 18,-1, 9,0, 4,-4, 9,-10], GREEN)
    outline(c, [16,4, 7,8, -6,9], None, RUST)
    roundel(c, 16, -10, 6.8, LIGHT)
    roundel(c, 17.5, -11.5, 3.5, TEAL)
    roundel(c, 18.5, -12, 1.1, DAY, DAY, .3)
    outline(c, [22,-11, 31,-7, 22,-6], BRASS)
    for px, py in [(-29,-24),(-33,-16),(-31,-8),(-26,-1)]:
        outline(c, [-2,5,px+6,py+6,px,py,px+12,py+2,5,-2], LIGHT)
    outline(c, [-14,-3,-6,-9,2,-5,5,1,-2,7,-13,4], GREEN)
    roundel(c, -4,-1,4.3, LIGHT)
    roundel(c, -4,-1,1.4, RUST)
    for i in (0,5):
        outline(c, [i,12,i-3,16,i-8,17], None, RUST, 1.4)
    # A wax seal, clipped by its thread to the bill.
    line(c, 26,-7, 26,1, RUST, .8)
    box(c, 18,1, 16,11, PAPER, TEAL, .85)
    outline(c, [19,2,26,7,33,2], None, TEAL)
    roundel(c, 26,7,1.4, RUST, RUST, .4)
    c.restoreState()


def furniture(c, side, label, other):
    c.setLineCap(1)
    c.setLineJoin(1)
    # Small fold ticks sit beyond the words on both faces.
    for y, dy in [(20, 8), (H-20, -8)]:
        line(c, W/2, y, W/2, y+dy, BRASS, 1.1)
    for x in (32, 412):
        for y in (47, 560):
            line(c, x, y, x+348, y, TEAL, 1.05)
            line(c, x, y+2.2, x+348, y+2.2, BRASS, .55)
            for u in (x, x+348):
                roundel(c, u, y+1, 1.7, LIGHT, RUST, .7)
    wing(c, 49, 36, .48)
    draw(c, 74, 39, "NETWORK QUEST", 10, SMALL, TEAL)
    draw(c, 379, 39, "THE SWITCHMASTER’S FIELD GUIDE", 9.3, SMALL, RUST, "right")
    draw(c, 412, 39, f"SIDE {side}   /   {label}", 10, SMALL, TEAL)
    draw(c, 760, 39, f"REVERSE   /   {other}", 9.3, SMALL, RUST, "right")
    draw(c, 32, 579, EDITION, 9.6, ROMAN, TEAL, limit=347)
    draw(c, 760, 579, CREDIT, 9.6, ROMAN, TEAL, "right", 347)


def stamp(c, x, y, code):
    """Miniature street signs drawn around the atlas instruments."""
    c.saveState()
    c.translate(x, -y)
    if code in ("C01", "C11", "C12", "R12"):
        box(c, -12, -10, 24, 11, WASH)
        if code == "C11":
            for i in (-10, -4, 3, 9):
                box(c, i, -10, 2, 11, LIGHT)
        else:
            box(c, -5, -7, 10, 8, TEAL)
            arch(c, -5, -7, 10, 3)
        if code == "C12":
            for i in (-12,-4,4):
                box(c, i, -15, 6, 5, LIGHT)
        elif code == "R12":
            box(c, -14, -15, 28, 5, LIGHT)
            line(c, 0, -6, 0, 0, LIGHT)
        else:
            outline(c, [-15,-10, 0,-17, 15,-10], LIGHT)
            roundel(c, 0, -13, 1.1, RUST)
        line(c, -15, 1, 15, 1, INK, 1.6)
    elif code == "C02":
        box(c, -11, -14, 22, 15, WASH)
        box(c, -14, -16, 28, 4, LIGHT)
        box(c, -2, -12, 4, 5, BRASS)
        box(c, -7, -8, 14, 4, LIGHT)
        box(c, -13, -2, 26, 4, TEAL)
    elif code == "C03":
        roundel(c, 0, -16, 1.7, BRASS)
        roundel(c, 0, 0, 2.4, RUST)
        roundel(c, 0, -8, 7, LIGHT)
        outline(c, [-7,-8, -8,-4, -12,0, 12,0, 8,-4, 7,-8], LIGHT)
        line(c, -6, -8, 6, -8, LIGHT, 1.6)
        for i in (-1, 1):
            line(c, i*11, -10, i*14, -13, RUST, 1.4)
            line(c, i*12, -7, i*16, -7, RUST, 1.25)
    elif code == "C04":
        roundel(c, 0, -14, 3, LIGHT)
        line(c, 0, -11, 0, 1, TEAL, 2)
        line(c, -7, -9, 7, -9, RUST, 2)
        outline(c, [-12,-6,-9,-1,0,2,9,-1,12,-6], None, TEAL, 2)
        for i in (-1, 1):
            outline(c, [i*8,-5, i*14,-8, i*13,-2], LIGHT)
    elif code == "C05":
        outline(c, [-13,-7, 13,-7, 10,1, -10,1], LIGHT)
        for i in (-6, 4):
            outline(c, [i,-17,i-3,-12,i,-9,i+3,-12], RUST)
        outline(c, [-10,-4,-6,-2,0,-4,6,-2,10,-4], None, TEAL)
    elif code == "C06":
        arch(c, -13, 0, 26, 9, RUST, 1.55)
        for i in (-11, 9):
            box(c, i, -14, 3, 15, LIGHT)
        outline(c, [-16,-5,-10,-14,0,-6,10,-14,16,-5])
        line(c, -16, -4, 16, -4, TEAL, 1.7)
    elif code == "C07":
        line(c, 0, -16, 0, 1, INK, 1.8)
        line(c, -12, -13, 12, -13)
        roundel(c, 0, -14, 2.2, LIGHT)
        for i in (-10,10):
            outline(c, [i-5,-5,i,-13,i+5,-5])
            outline(c, [i-5,-5,i+5,-5,i+3,-2,i-3,-2], LIGHT)
        line(c, -5, 1, 5, 1, TEAL, 2)
    elif code == "C08":
        outline(c, [-15,-15, -5,-12, 0,-8, 7,-16, 14,-17, 7,-8, 15,-7,
                    6,-4, -4,1, -1,-5, -9,-7], LIGHT)
        outline(c, [-9,-12, 2,-7, 9,-14], None, RUST)
    elif code == "C09":
        for i, top in [(-8,-8), (8,-8), (0,-12)]:
            roundel(c, i, top, 6, LIGHT)
        outline(c, [-7,2,-2,-3,-7,-10,0,-6,7,-10,2,-3,7,2], TEAL)
    elif code == "C10":
        box(c, -5, -15, 4, 7, BRASS)
        box(c, -10, -10, 17, 5, WASH)
        outline(c, [-15,-6, 15,-6, 9,0, -10,0], LIGHT)
        outline(c, [-14,2,-9,1,-4,2,1,1,6,2,11,1,15,2], None, GREEN)
    c.restoreState()


def streets(c, world):
    draw(c, 31, 81, "Streets of the Iron City", 31, BOLD)
    draw(c, 33, 100, "Fourteen two-way streets and a door to the Underworld.", 12, ITALIC, RUST)
    box(c, 31, 109, 350, 337, PAPER, BRASS, .7, 3)
    # Keep the postmark in the open square, clear of every street.
    for radius in (33, 31):
        roundel(c, 163, 230, radius, None, BRASS, .65)
    for i in range(36):
        theta = i*pi/18
        line(c, 163+28*cos(theta), 230+28*sin(theta),
             163+30*cos(theta), 230+30*sin(theta), RUST, .7)
    pigeon(c, 163, 233, .72)
    names = {stop["id"][-3:]: stop["name"] for stop in world["rooms"]}
    door = world["door"]
    names[door["from"][-3:]] = door["name"]
    if set(names) != POS.keys() or len(world["walkEdges"]) != 14:
        raise ValueError("Update the street survey before printing.")
    jobs = {job["roomId"][-3:] for job in world["charters"].values()}
    stamped = {}
    for edge in world["walkEdges"] + [door]:
        first, last = POS[edge["from"][-3:]], POS[edge["to"][-3:]]
        if edge.get("requires"):
            key = (edge["requires"][-3:], edge["from"][-3:])
            stamped.setdefault(key, []).append(edge["name"] + " to " + edge["to"][-3:])
            line(c, *first, *last, RUST, 2.35, (4, 3.8))
        elif edge == door:
            for d in (-1.7, 1.7):
                line(c, first[0]+d, first[1], last[0]+d, last[1], TEAL, 1.05)
        else:
            line(c, *first, *last, TEAL, 2.1)
    for code, (x, y) in POS.items():
        words = names[code]
        parts = [words]
        if stringWidth(words, BOLD, 11.5) > 72:
            parts = words.rsplit(" ", 1)
        width = max(45, max(stringWidth(part, BOLD, 11.5) for part in parts)+3)
        box(c, x-18, y-29, 36, 22, PAPER, PAPER)
        stamp(c, x, y-9, code)
        box(c, x-width/2, y+9, width, 11*len(parts)+3, PAPER, PAPER)
        for i, part in enumerate(parts):
            draw(c, x, y+19+11*i, part, 11.5, BOLD, INK, "center", 80)
        plaque(c, x, y, code, fill=RUST if code in jobs else TEAL)
        if code in jobs:
            # A brass rule marks the charter destinations in monochrome.
            line(c, x-20, y+10, x+20, y+10, RUST, 1.25)
    for i, (edge, dash, legend) in enumerate([
        (TEAL, (), "Walk either way. Streets show where your boots can go."),
        (RUST, (4, 3.8), "A stamp opens the way out. You can always walk back."),
    ]):
        y = 464 + 16*i
        line(c, 33, y-3, 57, y-3, edge, 2, dash)
        draw(c, 65, y, legend, 11.5, ROMAN)
    if len(stamped) != 2:
        raise ValueError("The stamp key needs a new line.")
    for i, ((objective, room), routes) in enumerate(stamped.items()):
        draw(c, 65, 495 + 14*i, f"{objective} from {room} on " + " or ".join(routes) + ".", 11, BOLD, RUST, limit=312)
    for d in (0, 3):
        line(c, 33, 521+d, 57, 521+d, TEAL, 1)
    draw(c, 65, 526, "R12 to C01 and back after a successful Underworld handover.", 11.5)
    boundary = world["boundary"]
    draw(c, 33, 545, boundary["name"] + " · " + boundary["notice"] + ".", 11, ITALIC, RUST, limit=345)


def tower(c, x, y, kind):
    """A clock, a boiler and a glass dome, as seen from the Canopy."""
    c.saveState()
    c.translate(x, -y)
    for i in range(3):
        box(c, -21+i*3, -i*3, 42-i*6, 3, LIGHT if i==1 else TEAL)
    box(c, -14, -21, 28, 15, WASH)
    for i in range(-12, 13, 4):
        line(c, i, -20, i, -8, BRASS, .6)
    if kind == "A":
        box(c, -16, -30, 32, 24, GREEN, INK, 1, 2)
        outline(c, [-20,-30, -10,-36, 0,-48, 10,-36, 20,-30], LIGHT)
        for i in (-1,1):
            line(c, 0, -45, i*9, -31, RUST, .8)
            line(c, 0, -48, i*4, -31, RUST, .8)
        roundel(c, 0, -49, 2.4, BRASS)
        roundel(c, 0, -18, 12, LIGHT)
        roundel(c, 0, -18, 10, DAY)
        for i in range(12):
            a=i*pi/6
            line(c, 7*cos(a), -18+7*sin(a), 9*cos(a), -18+9*sin(a), TEAL, .85)
        outline(c, [-3,-23,0,-18,5,-21], None, TEAL, 1.5)
    elif kind == "B":
        for i in (-10, 10):
            box(c, i-3, -38, 6, 27, LIGHT)
            line(c, i+1, -35, i+1, -19, RUST, 1.05)
            for yy in (-40,-35):
                box(c, i-5, yy, 10, 2.5, TEAL)
        roundel(c, 0, -19, 12, LIGHT)
        roundel(c, 0, -19, 8, RUST)
        roundel(c, 0, -19, 6, DAY)
        for i in (-3,0,3):
            line(c, i, -23, i, -15, RUST, 1.1)
    else:
        roundel(c, 0, -21, 16, "#b8dbcd")
        for i in (5,11):
            arch(c, -i, -20, 2*i, 17)
        box(c, -18, -21, 36, 5, LIGHT)
        box(c, -14, -16, 28, 10, GREEN)
        for i in (-8,0,8):
            roundel(c, i, -11, 2.5, DAY)
        line(c, 0, -44, 0, -37, TEAL, 1.4)
        roundel(c, 0, -45, 2.3, LIGHT)
    for sign in (-1,1):
        box(c, sign*18-1.5, -16, 3, 15, BRASS)
        roundel(c, sign*18, -17, 3, DAY, RUST, .9)
    c.restoreState()


def cables(c):
    profile = load("canopy-tree.json")
    canopy = next(t for t in load("topologies.json") if t["id"] == profile["topologyId"])
    sockets = {"A1": (548,131), "A2": (624,131), "B1": (450,161),
               "B2": (488,204), "C1": (722,161), "C2": (684,204)}
    ends = set(canopy["observationPortIds"])
    pairs = [[port[-2:] for port in link["ends"]] for link in canopy["links"]
             if set(link["ends"]) <= ends and link["medium"] == "copper"]
    if set(sockets) != {p[-2:] for p in ends} or pairs != [["A1","B1"],["A2","C1"],["B2","C2"]]:
        raise ValueError("The key needs a new Canopy survey.")
    draw(c, 412, 79, "Spanning Tree Canopy", 23.5, BOLD)
    draw(c, 760, 77, "C09  /  CABLES", 10, LABEL, RUST, "right")
    box(c, 412, 90, 348, 148, PAPER, BRASS, .75, 3)
    for x, y in sockets.values():
        # A short striped collar anchors each labelled end to its tower.
        if y == 161:
            box(c, x-3, y+5, 6, 17, LIGHT)
            for dy in (10, 13):
                line(c, x-3, y+dy, x+3, y+dy)
        else:
            toward = 1 if x in (548,684) else -1
            box(c, x+15*toward-5, y-2, 10, 4, LIGHT)
    towers = {bridge["bridgeId"][-1]: bridge["name"] for bridge in profile["bridges"]}
    for kind, x, y in [("A", 586, 150), ("B", 450, 219), ("C", 722, 219)]:
        tower(c, x, y, kind)
        draw(c, x, y+14, towers[kind], 13, BOLD, INK, "center", 68)
    # Each pair is one physical span. No plotted line certifies forwarding.
    for a, b in pairs:
        x, y = sockets[a]
        u, v = sockets[b]
        for colour, weight in [(INK, 4.5), (LIGHT, 2.5), (RUST, .75)]:
            pen(c, colour, weight, None)
            c.bezier(x, H-y, x+(u-x)*.3, H-y+7, x+(u-x)*.7, H-v+10, u, H-v)
        for port in (a,b):
            plaque(c, *sockets[port], port, 32)
    key = "    ·    ".join(f"{a} to {b}" for a, b in pairs)
    draw(c, 586, 184, key, 11.5, BOLD, RUST, "center")
    draw(c, 412, 255, "Each copper line pairs two ports. A live end can still discard data.", 11.7)
    draw(c, 412, 271, "For ordinary data, check forwarding at both ends on your VLAN.", 11.7)
    draw(c, 412, 287, "Verify the round trip with a matching reply from the local endpoint.", 11.7)


def dispatch(c, world):
    line(c, 412, 304, 760, 304, BRASS, .7)
    draw(c, 412, 332, "One crew, two charters", 23.5, BOLD)
    draw(c, 760, 331, "C11  /  VERDICTS", 10, LABEL, RUST, "right")
    draw(c, 412, 349, "At C09 after O05, confirm one job. The other job and its service", 11.8)
    draw(c, 412, 364, "verdict close for this run. Both rooms stay open.", 11.8)
    for index, (key, verdict, outcome) in enumerate([
        ("span-works", "The Quiet Crown", "Service restored. Failover verified."),
        ("courier-escort", "One Good Branch", "Local service. Spare span still out."),
    ]):
        job = world["charters"][key]
        code = job["roomId"][-3:]
        y = 386 + index*47
        plaque(c, 433, y-3, code, fill=RUST)
        draw(c, 462, y, job["name"], 13.5, BOLD, limit=108)
        draw(c, 760, y, job["job"], 11.8, ITALIC, RUST, "right", 180)
        draw(c, 462, y+16, "Sign " + verdict, 11.3, BOLD, limit=128)
        draw(c, 760, y+16, outcome, 10.8, ROMAN, INK, "right", 160)
    draw(c, 412, 475, "At C11, sign the service verdict only after its checks pass.", 11.8)
    draw(c, 412, 491, "Either crew can choose “Sign The Closed Postern” instead.", 11.8)
    draw(c, 412, 507, "That isolates the messenger segment without local service.", 11.8)
    draw(c, 412, 529, "Signing closes the hearing. To change either choice,", 12, BOLD, RUST)
    draw(c, 412, 545, "use Replay Iron City and start again at C01.", 12, BOLD, RUST)


def ticket(c):
    furniture(c, "B", "REPAIR TICKET", "WALK MAP & CABLES")
    draw(c, 31, 84, "Repair ticket", 34, BOLD)
    draw(c, 32, 105, "Follow one frame. Write down what you saw at this switch.", 12, ITALIC, RUST)
    draw(c, 32, 141, "Room", 11, SMALL, TEAL)
    line(c, 70, 142, 161, 142, RULE, .85)
    draw(c, 174, 141, "Observer", 11, SMALL, TEAL)
    line(c, 230, 142, 378, 142, RULE, .85)
    draw(c, 32, 171, "Attempt", 11, SMALL, TEAL)
    line(c, 82, 172, 161, 172, RULE, .85)
    draw(c, 174, 171, "Tick", 11, SMALL, TEAL)
    line(c, 204, 172, 378, 172, RULE, .85)
    draw(c, 32, 201, "Configuration", 11, SMALL, TEAL)
    line(c, 116, 202, 378, 202, RULE, .85)
    draw(c, 412, 83, "At the next bell", 27, BOLD)
    pigeon(c, 720, 82, .94)
    draw(c, 412, 105, "Keep predictions separate from observed copies.", 12, ITALIC, RUST)
    entries = [
        (32, 236, 3, "Name the switch and the arrival port."),
        (32, 354, 2, "Record the number the switch assigned on arrival."),
        (32, 453, 3, "Copy all six MAC octets or explain why no source was learned."),
        (412, 148, 5, "List the eligible ports and why you ruled the others out."),
        (412, 322, 7, "Note the change, the new tick, each copy and any reply."),
    ]
    for number, ((x,y,count,tip), prompt) in enumerate(zip(entries, PROMPTS), 1):
        plaque(c, x+16, y-5, f"{number:02d}", 32)
        draw(c, x+40, y, prompt, 18, BOLD)
        draw(c, x+40, y+16, tip, 11.3, ITALIC, RUST)
        for i in range(count):
            line(c, x+1, y+42+i*22.5, x+346, y+42+i*22.5, RULE, .72)
    line(c, 413, 517, 759, 517, BRASS, .65)
    draw(c, 413, 538, "“A receipt for the letter, please. The pigeon can sign for itself.”", 12.1, ITALIC, TEAL)


def main():
    world = load("world.json")
    os.environ["SOURCE_DATE_EPOCH"] = "1797163200"  # 2026-12-13 12:00 UTC, edition date
    c = Canvas(str(EXPORT), pagesize=landscape(letter), invariant=1, pageCompression=1,
               lang="en", initialFontName=ROMAN)
    c.setTitle("The Switchmaster’s field sheet | Network Quest, The Iron City")
    c.setAuthor("John Capobianco and Network Quest contributors")
    c.setSubject(f"{EDITION}. Walk map, Canopy cables and a blank repair ticket. CC BY 4.0.")
    c.setCreator("Network Quest | The Switchmaster’s Field Guide")
    furniture(c, "A", "WALK MAP & CABLES", "REPAIR TICKET")
    streets(c, world)
    cables(c)
    dispatch(c, world)
    c.showPage()
    ticket(c)
    c.showPage()
    c.save()


if __name__ == "__main__":
    main()
