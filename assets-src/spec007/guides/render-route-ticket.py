# Copyright 2026 John Capobianco and Network Quest contributors.
# Code: Apache-2.0. Writing and vector art: CC BY 4.0.
# /// script
# requires-python = ">=3.11"
# dependencies = ["reportlab==5.1.3", "pillow==13.0.0"]
# ///
"""Run uv run assets-src/spec007/guides/render-route-ticket.py [output.pdf].

Letter landscape, short-edge duplex, fold at x = 396 points. Reuse the
engraved linework, type, margins and winged letter of Volume II. Atlas
coordinates and the field guide insets are checked against the live book
by tests/content/wilderness-route-ticket.test.ts. No remote resources.
"""
import json
import math
import os
from pathlib import Path
import runpy
import sys

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import landscape, letter
from reportlab.pdfgen.canvas import Canvas

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "public/guides/wilderness/route-ticket.pdf"
W, H = landscape(letter)
WEB = json.loads((ROOT / "content/spec007/map.json").read_text("utf-8"))
KEY = json.loads((HERE / "route-ticket.json").read_text("utf-8"))

# The city module has no side effects on import. Its main() is not called.
press = runpy.run_path(str(ROOT / "assets-src/spec002/guides/render-field-sheet.py"))
draw, line, box, plaque, wing, outline, roundel, arch = (
    press[name] for name in "draw line box plaque wing outline roundel arch".split()
)
INK, TEAL, GREEN, RUST, BRASS, LIGHT, DAY, PAPER, RULE, ROMAN, BOLD, ITALIC, SMALL, LABEL, CREDIT = (
    press[name] for name in "INK TEAL GREEN RUST BRASS LIGHT DAY PAPER RULE ROMAN BOLD ITALIC SMALL LABEL CREDIT".split()
)
EDITION = "Volume III  ·  Layer 3  ·  December 2026  ·  Campaign data 3.0.0  ·  Base build a7c9308a"


def furniture(c, front):
    c.setLineCap(1)
    c.setLineJoin(1)
    for y, delta in ((20, 8), (H-20, -8)):
        line(c, W/2, y, W/2, y + delta, BRASS, 1.1)
    for x in (32, 412):
        for y in (47, 560):
            line(c, x, y, x+348, y, TEAL, 1.05)
            line(c, x, y+2.2, x+348, y+2.2, BRASS, .55)
            for u in (x, x+348):
                roundel(c, u, y+1, 1.7, LIGHT, RUST, .7)
    wing(c, 49, 36, .48)
    draw(c, 74, 39, "NETWORK QUEST", 10, SMALL, TEAL)
    draw(c, 379, 39, "THE PATHFINDER’S FIELD GUIDE", 9.3, SMALL, RUST, "right")
    draw(c, 412, 39, "SIDE A   /   WALK MAP" if front else "SIDE B   /   ROUTE TICKET", 10, SMALL, TEAL)
    draw(c, 760, 39, "REVERSE   /   " + ("ROUTE TICKET" if front else "WALK MAP"), 9.3, SMALL, RUST, "right")
    draw(c, 32, 579, EDITION, 9.6, ROMAN, TEAL, limit=347)
    draw(c, 760, 579, CREDIT, 9.6, ROMAN, TEAL, "right", 347)


def rose(c, x, y, r):
    """Eight-point compass. Draw the pale half of each arm first."""
    roundel(c, x, y, r*.74, PAPER, BRASS, .75)
    for i in range(32):
        a = i * math.pi / 16
        line(c, x + r*.65*math.cos(a), y + r*.65*math.sin(a),
             x + r*.74*math.cos(a), y + r*.74*math.sin(a), RUST, .45)
    for i in (1, 3, 5, 7, 0, 2, 4, 6):
        a = math.pi*i/4
        u, v = math.cos(a), math.sin(a)
        reach = r * (.58 if i % 2 else 1)
        for side, fill in ((-1, DAY), (1, TEAL)):
            outline(c, [x, y, x+u*reach, y+v*reach,
                        x+r*(u-side*v)*.19, y+r*(v+side*u)*.19], fill, TEAL, .65)
    roundel(c, x, y, r*.09, LIGHT, RUST, .65)


def pines(c, x, y, s=1):
    for i in (-1, 1, 0):
        xx, yy = x + s*i*7, y + (0 if i else s*3)
        line(c, xx, yy, xx, yy-5*s, TEAL, .8)
        outline(c, [xx, yy-17*s, xx-4*s, yy-9*s, xx-2*s, yy-9*s,
                    xx-6*s, yy-3*s, xx+6*s, yy-3*s, xx+2*s, yy-9*s,
                    xx+4*s, yy-9*s], "#abc896" if not i else "#dee6b7", TEAL, .6)


def stamp(c, x, y, region):
    """Small waymarks for the printed register. The ink carries no state."""
    c.saveState()
    c.translate(x, -y)
    if region == "I":
        for i in (-13, 7):
            box(c, i, -6, 6, 15, LIGHT)
            box(c, i-1, -10, 8, 5, DAY)
            for j in (0, 5):
                box(c, i-1+j, -12, 3, 3, BRASS)
            line(c, i+3, -2, i+3, 1, TEAL, 1.2)
        arch(c, -7, 6, 14, 10, TEAL, 2.5)
        line(c, -15, 9, 15, 9, TEAL, 1.2)
        line(c, 0, 4, 0, 8, TEAL)
        line(c, -2, 6, 2, 6, TEAL)
    elif region == "II":
        rose(c, 0, 0, 12)
    elif region == "III":
        pines(c, 0, 6, 1.22)
    elif region == "IV":
        outline(c, [-10, 4, -14, -8, -6, -2, 0, -10, 6, -2, 14, -8, 10, 4], LIGHT)
        box(c, -10, 4, 20, 4, BRASS)
        for i in (-1, 0, 1):
            roundel(c, 14*i, -10+abs(i)*2, 1.6, DAY)
        outline(c, [-2, 0, 0, -3, 2, 0, 0, 3], GREEN)
    elif region == "V":
        outline(c, [-14, 6, -7, -8, -3, -3, 4, -12, 15, 6], "#dfcca2")
        outline(c, [-8, 6, -8, 1, -5, -3, 5, -3, 8, 1, 8, 6], TEAL)
        for i in (-1, 1):
            line(c, i*2, 3, i*9, 10, BRASS, 1.4)
        line(c, -10, 8, 10, 8)
        roundel(c, 0, .25, 1.35, LIGHT, BRASS, .5)
    elif region == "VI":
        for i in (-1, 1, 0):
            u, v = i*8, abs(i)*5
            outline(c, [0, 9, u-5, -4+v, u, -12+v, u+5, -4+v], "#c1e4de")
            outline(c, [u, -12+v, u+5, -4+v, 0, 9], GREEN)
            line(c, u-4, -4+v, u+4, -4+v, DAY, .7)
    else:
        outline(c, [-15, 4, 14, 4, 9, 9, -9, 9], LIGHT)
        line(c, -2, -12, -2, 4, TEAL, 1.5)
        outline(c, [0, -10, 11, 1, 0, 1], DAY)
        outline(c, [-4, -6, -12, 1, -4, 1], BRASS)
        line(c, -15, 10.2, 15, 10.2, GREEN, 1.2)
    c.restoreState()


def register(c):
    draw(c, 412, 79, "Seven regions", 24, BOLD)
    draw(c, 760, 77, "24 STOPS   /   W01 TO W24", 10, LABEL, RUST, "right")
    draw(c, 412, 99, "Find the same room code in the Illustrated Wilderness Atlas.", 11.7, ITALIC, RUST)
    y = 110
    for group, name in KEY["regions"].items():
        rooms = [r for r in WEB["rooms"] if r["region"] == group]
        h = max(46, 8 + 14.5*len(rooms))
        mid = y + h/2
        line(c, 412, y, 760, y, BRASS, .6)
        stamp(c, 469, mid - 8 - (len(name)-1)*8.5, group)
        for i, part in enumerate(name):
            draw(c, 469, mid + 17 + (i-len(name)+1)*11.7, part, 11.4, BOLD, TEAL, "center", 105)
        draw(c, 416, mid+3, group, 10, BOLD, RUST)
        for i, room in enumerate(rooms):
            v = mid + 3.45 + 14.5*(i-(len(rooms)-1)/2)
            draw(c, 531, v, room["id"][-3:], 10.5, LABEL, RUST)
            draw(c, 557, v, room["name"], 11.1, ROMAN, limit=203)
        y += h
    assert y == 546.5


def gate(c, a, b, kind):
    x, y = a
    u, v = b
    line(c, x, y, u, v, PAPER, 4.2)
    if kind == "door":
        for offset in (-1.25, 1.25):
            line(c, x+offset, y, u+offset, v, TEAL, .94)
    elif kind == "proof":
        line(c, x, y, u, v, RUST, 1.9, (2.4, 3.45))
    else:
        line(c, x, y, u, v, TEAL, 1.65)


def region_map(c):
    draw(c, 32, 80, "The Endless Wilderness", 27.5, BOLD, limit=348)
    draw(c, 32, 99, "Twenty-nine roads for boots. Your letter needs its own map.", 11.8, ITALIC, RUST)
    box(c, 32, 109, 348, 218, "#fff9e9", BRASS, .75, 3)
    # Proportions and landmarks follow the in-game Atlas. Keep this stream
    # pale so the printable network of roads stays legible in greyscale.
    for width, ink in ((7, "#a4b9a3"), (5.5, "#d3e5dc")):
        c.setStrokeColor(HexColor(ink))
        c.setLineWidth(width)
        path = c.beginPath()
        path.moveTo(199, H-113)
        path.curveTo(180, H-171, 235, H-212, 179, H-216)
        path.curveTo(118, H-220, 142, H-264, 120, H-323)
        c.drawPath(path)
    rose(c, 64, 143, 21)
    for x, y in ((116, 135), (104, 228), (145, 237), (136, 307), (248, 294), (313, 309), (359, 147)):
        pines(c, x, y, .62)
    for x, y in ((199, 192), (278, 144), (356, 295)):
        outline(c, [x-15,y, x-6,y-16, x-1,y-9, x+5,y-21, x+17,y], "#eed5a9", "#b28047", .7)
        outline(c, [x-4,y-4, x-1,y-9, x+5,y-21, x+17,y, x+4,y], "#d9bd8d", "#b28047", .6)
        outline(c, [x+1,y-13, x+5,y-21, x+10,y-13, x+6,y-14, x+4,y-11], DAY, RUST, .55)
    points = {r["id"]: (32+r["x"]*348/810, 110+r["y"]*.465) for r in WEB["rooms"]}
    locks = {(a,g["to"]) for g in WEB["gates"] for a in g["from"]}
    assert len(points) == 24 and len(WEB["edges"]) == 29 and WEB["bidirectional"]
    assert len(locks) == 5 and WEB["door"] == {"from": "spec002:C12", "to": "spec007:W01"}
    for link in WEB["edges"]:
        pair = link["from"], link["to"]
        gate(c, points[pair[0]], points[pair[1]], "proof" if pair in locks else "road")
    x, y = points[WEB["door"]["to"]]
    gate(c, (x,y), (x,314), "door")
    plaque(c, x, 314, "C12", 37, RUST)
    for key, (x,y) in points.items():
        box(c, x-13, y-7, 26, 14, TEAL, INK, .8, 3)
        box(c, x-11.6, y-5.6, 23.2, 11.2, None, LIGHT, .55, 2)
        draw(c, x, y+3.15, key[-3:], 10.4, LABEL, DAY, "center", 22)
    # Match the seven regional emblems with printed Roman numerals.
    for group, (x, y) in zip(KEY["regions"], ((46,264), (180,266), (289,266),
            (329,166), (238,189), (171,122), (56,198)), strict=True):
        roundel(c, x, y, 9.3, DAY, BRASS, .75)
        draw(c, x, y+3.3, group, 10, BOLD, RUST, "center")
    gate(c, (33,340), (55,340), "road")
    draw(c, 62, 344, "Two-way road", 11.2)
    gate(c, (143,340), (166,340), "proof")
    draw(c, 173, 344, "Proof gate", 11.2)
    for j in (-1.25, 1.25):
        line(c, 241, 340+j, 264, 340+j, TEAL, .94)
    draw(c, 271, 344, "Iron City door", 11.2)
    draw(c, 32, 360, "File O04 for W05, O08 for W09 and O17 for W19.", 11.4, BOLD, TEAL)
    draw(c, 32, 375, "W24 needs O18 and O23. File all 23 proofs to sign. No sailings yet.", 11.4)
    draw(c, 32, 390, "C12 needs a signed service ruling and filed handover. IC-E3 seals it.", 11.4, limit=348)


def arrow(c, x, y, end):
    line(c, x, y, end, y, GREEN, 1.2)
    outline(c, [end-4, y-2.4, end, y, end-4, y+2.4], GREEN, TEAL, .65)


def insets(c):
    offers = KEY["W14"]
    line(c, 32, 401, 380, 401, BRASS, .7)
    draw(c, 32, 416, "W14   /   Autonomous systems (AS)", 12.6, BOLD, TEAL)
    draw(c, 380, 415, offers["prefix"], 10.7, LABEL, RUST, "right")
    for i, (name, path) in enumerate(offers["offers"].items()):
        y = 431 + i*19
        draw(c, 32, y+3.25, "Offer " + name, 11.2, BOLD)
        last = None
        for x, number in zip(([118,349] if i == 0 else [118,233,349]), path, strict=True):
            if last:
                arrow(c, last+31, y, x-31)
            plaque(c, x, y, str(number), 57)
            last = x
    draw(c, 32, 471, "Read from the nearest AS to the origin. Check delivery separately.", 11.2, ITALIC, RUST, limit=348)

    vpn = KEY["W18"]
    line(c, 32, 479, 380, 479, BRASS, .7)
    draw(c, 32, 494, "W18   /   Two routing tables (VRFs)", 12.6, BOLD, TEAL)
    draw(c, 380, 493, vpn["prefix"], 10.7, LABEL, RUST, "right")
    for i, (name, table) in enumerate(vpn["tables"].items()):
        y = 508 + i*18.5
        draw(c, 32, y+3.5, name, 11, LABEL, TEAL)
        arrow(c, 85, y, 153)
        draw(c, 163, y+3.5, "Service label " + str(table["service"]), 11.2, BOLD, INK)
        arrow(c, 248, y, 310)
        plaque(c, 346, y, table["port"], 65)
    draw(c, 32, 548, "On the Express the same prefix can lead to a different exit.", 11.2, ITALIC, RUST)


def ticket(c):
    draw(c, 31, 84, "Route ticket", 34, BOLD)
    draw(c, 32, 105, "Follow one letter. Keep the router’s view beside your own.", 12, ITALIC, RUST)
    draw(c, 412, 83, "The road home", 27, BOLD)
    rose(c, 729, 81, 25)
    draw(c, 412, 105, "Record a fresh reading after the change.", 12, ITALIC, RUST)
    for x, y, key, start, end in (
        (32,141,"Room",71,153), (167,141,"Router",213,378),
        (32,171,"VRF",64,153), (167,171,"Attempt / tick",251,378),
        (32,201,"From",68,193), (205,201,"To",225,378)
    ):
        draw(c, x, y, key, 11, SMALL, TEAL)
        line(c, start, y+1, end, y+1, RULE, .85)
    entries = (
        (32, 236, 3, "Write the destination and the matching prefix length."),
        (32, 354, 2, "Name the connected network, static route or protocol."),
        (32, 453, 3, "Record the exit interface. Mark any missing neighbour evidence."),
        (412, 148, 5, "Compare the route and the delivery test before and after."),
        (412, 322, 7, "Trace the return route. Where did you last see the reply?"),
    )
    for n, ((x, y, count, tip), prompt) in enumerate(zip(entries, KEY["prompts"], strict=True), 1):
        plaque(c, x+16, y-5, f"{n:02d}", 32)
        draw(c, x+40, y, prompt, 16 if n == 3 else 18, BOLD, limit=308)
        draw(c, x+40, y+16, tip, 11.3, ITALIC, RUST, limit=308)
        for i in range(count):
            line(c, x+1, y+42+i*22.5, x+346, y+42+i*22.5, RULE, .72)
    line(c, 413, 517, 759, 517, BRASS, .65)
    draw(c, 413, 538, "“Leave room for the reply. It may take the scenic route.”", 12.1, ITALIC, TEAL)


def render(path):
    os.environ["SOURCE_DATE_EPOCH"] = "1798286400"  # 26 December 2026 12:00 UTC
    c = Canvas(str(path), pagesize=landscape(letter), invariant=1, pageCompression=1,
               lang="en", initialFontName=ROMAN)
    c.setTitle("The Pathfinder’s route ticket | Network Quest, The Endless Wilderness")
    c.setAuthor("John Capobianco and Network Quest contributors")
    c.setSubject(f"{EDITION}. Walk map, AS and VRF readings and a blank route ticket. CC BY 4.0.")
    c.setCreator("Network Quest | The Pathfinder’s Field Guide")
    furniture(c, True)
    region_map(c)
    register(c)
    insets(c)
    c.showPage()
    furniture(c, False)
    ticket(c)
    c.showPage()
    c.save()


if __name__ == "__main__":
    render(Path(sys.argv[1]) if len(sys.argv) == 2 else OUT)
