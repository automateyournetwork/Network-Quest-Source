# Copyright 2026 John Capobianco. Code: Apache-2.0; writing and artwork: CC BY 4.0.
# /// script
# requires-python = ">=3.11"
# dependencies = ["reportlab==5.1.3", "pillow==13.0.0"]
# ///
"""Regenerate the web and Steam two-sided Letter field sheets with uv run assets-src/spec001a/render-field-sheet.py.

Room records and passages come from the playable episode. The room views are the
field guide's Blender plates. To revise their composition, see render-atlas.py.
Print landscape, duplex, short-edge binding, then fold at the center ticks.
"""
import json
import os
from datetime import datetime, timezone
from io import BytesIO
from math import cos, pi, sin
from pathlib import Path

from PIL import Image, ImageOps
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import landscape, letter
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen.canvas import Canvas

ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / "content/spec001"
GUIDES = ROOT / "public/guides"
WIDTH, HEIGHT = landscape(letter)
INK = "#223632"
TEAL = "#215852"
COPPER = "#884125"
TAN = "#A99A7F"
RULE = "#C4BCAB"
PALE = "#FCFAF4"
WHITE = "#FFFFFF"
LAND = "#DDD8C9"

# These coordinates compose the illustrated sheet. Connections are read from the registry.
POSITIONS = {
    "R01": (92, 448), "R02": (92, 286), "R03": (277, 448),
    "R04": (492, 448), "R05": (277, 341), "R06": (492, 341),
    "R07": (277, 234), "R08": (492, 234), "R09": (92, 118),
    "R10": (311, 118), "R11": (699, 286), "R12": (699, 118),
}
# The stamps describe the free route. Passage styles are independent story rules.
PLAYABLE = frozenset(("R01", "R02", "R03"))
PROMPTS = [
    "What did you observe?",
    "Which two endpoints did you test?",
    "What did you change?",
    "What did the repeat measurement show?",
    "Did the endpoint service respond?",
]


def load(filename):
    return json.loads((CONTENT / filename).read_text())


def text(c, x, y, value, size=12, font="Helvetica", color=INK, align="left"):
    c.setFillColor(HexColor(color))
    c.setFont(font, size)
    if align == "right":
        c.drawRightString(x, y, value)
    elif align == "center":
        c.drawCentredString(x, y, value)
    else:
        c.drawString(x, y, value)


def rule(c, x1, y1, x2, y2, color=RULE, weight=0.7, dash=()):
    c.setStrokeColor(HexColor(color))
    c.setLineWidth(weight)
    c.setDash(dash)
    c.line(x1, y1, x2, y2)
    c.setDash([])


def rectangle(c, x, y, w, h, fill, stroke=None, weight=0.7):
    c.setFillColor(HexColor(fill))
    if stroke:
        c.setStrokeColor(HexColor(stroke))
        c.setLineWidth(weight)
    c.rect(x, y, w, h, fill=1, stroke=int(bool(stroke)))


def image(c, path, x, y, w, h):
    with Image.open(path) as im:
        area = ImageOps.fit(im.convert("RGB"), (round(w * 3), round(h * 3)),
                            method=Image.Resampling.LANCZOS)
    encoded = BytesIO()
    area.save(encoded, "JPEG", quality=88, optimize=True)
    encoded.seek(0)
    c.drawImage(ImageReader(encoded), x, y, w, h)


def footer(c, title):
    rule(c, 29, 48, WIDTH - 29, 48, TEAL, 0.9)
    text(c, 30, 31, "NETWORK QUEST  /  LAYER 1", 9, "Courier-Bold", TEAL)
    text(c, WIDTH / 2, 31, "© 2026 John Capobianco  ·  CC BY 4.0", 8.5,
         color=INK, align="center")
    text(c, WIDTH - 30, 31, title, 9, "Courier-Bold", TEAL, "right")
    for y, end in [(12, 18), (HEIGHT - 12, HEIGHT - 18)]:
        rule(c, WIDTH / 2, y, WIDTH / 2, end, TAN, 0.9)


def heading(c, label, title, subtitle, reverse):
    text(c, 30, 575, label, 10, "Courier-Bold", TEAL)
    text(c, WIDTH - 30, 575, reverse, 9, "Courier-Bold", TEAL, "right")
    rule(c, 30, 567, WIDTH - 30, 567, TEAL, 1)
    text(c, 29, 526, title, 39, "Times-Bold")
    text(c, 31, 504, subtitle, 12)


def contour(c, x, y, rx, ry):
    # Fine nested contour marks around terrain help the route ink stand apart.
    c.setLineWidth(0.45)
    c.setStrokeColor(HexColor(LAND))
    for ring in (0.64, 0.82, 1):
        path = c.beginPath()
        for step in range(73):
            angle = step * pi / 36
            k = ring * (1 + 0.14 * sin(3 * angle + 1) + 0.07 * cos(5 * angle))
            px = x + cos(angle) * k * rx
            py = y + sin(angle) * k * ry
            if step == 0:
                path.moveTo(px, py)
            else:
                path.lineTo(px, py)
        path.close()
        c.drawPath(path)


def map_page(c, world, desktop):
    heading(c, "THE TITAN’S FIELD SHEET  /  SIDE A", "Passages of the Underworld",
            "Start at the lift. Play three rooms for free and take scenic walks through the other nine.",
            "REPAIR TICKET ON REVERSE")
    rule(c, 529, 498, 529, 555, TAN, 0.9)
    if desktop:
        text(c, 543, 545, "STEAM  /  BASE GAME", 10, "Courier-Bold", COPPER)
        text(c, 543, 530, "Play through the Copper Warrens.", 11, "Helvetica-Bold")
        text(c, 543, 516, "Finish the briefing in the Workshop.", 10.5)
        text(c, 543, 503, "The other nine rooms stay scenic.", 10.5)
    else:
        text(c, 543, 545, "EPISODE 1  /  WEB", 10, "Courier-Bold", COPPER)
        text(c, 543, 530, "US$4.99 once, plus applicable tax.", 11, "Helvetica-Bold")
        text(c, 543, 516, "The purchasing web account can play", 10.5)
        text(c, 543, 503, "the full story across all twelve rooms.", 10.5)
    rectangle(c, 29, 69, WIDTH - 58, 418, PALE, TAN)
    c.saveState()
    bounds = c.beginPath()
    bounds.rect(30, 70, WIDTH - 60, 416)
    c.clipPath(bounds, stroke=0, fill=0)
    for terrain in ((77, 480, 85, 45), (381, 435, 57, 44), (612, 467, 70, 36),
                    (190, 180, 68, 44), (538, 117, 76, 37), (728, 163, 62, 33)):
        contour(c, *terrain)
    c.restoreState()
    for edge in world["walkEdges"]:
        start_id = edge["from"].split(":")[-1]
        end_id = edge["to"].split(":")[-1]
        gated = edge["forwardPrerequisite"]["kind"] != "always"
        points = [POSITIONS[start_id]]
        # Keep the Clockworks passage visibly clear of the Observatory plate.
        if {start_id, end_id} == {"R10", "R11"}:
            points.append((562, 143))
        points.append(POSITIONS[end_id])
        for start, end in zip(points, points[1:]):
            rule(c, *start, *end, COPPER if gated else TEAL, 2, (5, 3) if gated else ())
    for branch in world["branches"]:
        left, right = (POSITIONS[room_id.split(":")[-1]] for room_id in branch["roomIds"])
        text(c, (left[0] + right[0]) / 2, left[1] + 7, branch["id"].upper(), 8.5,
             "Courier-Bold", TEAL, "center")
    for room in world["rooms"]:
        rid = room["shortId"]
        x, y = POSITIONS[rid]
        w, h = 116, 62
        rectangle(c, x - w/2, y - h/2, w, h, WHITE, TEAL, 1)
        image(c, GUIDES / "rooms" / (rid + ".webp"), x - w/2 + 2,
              y - 12, w - 4, 41)
        stamp = "PLAY" if rid in PLAYABLE else "VISIT"
        rectangle(c, x - w/2 + 2, y + 16, 23, 13, TEAL)
        text(c, x - w/2 + 13.5, y + 19, rid, 8.3, "Courier-Bold", WHITE, "center")
        # Contrast and words both survive a monochrome print.
        paper, ink = (TEAL, WHITE) if rid in PLAYABLE else (WHITE, COPPER)
        rectangle(c, x + w/2 - 37, y + 16, 35, 13, paper)
        text(c, x + w/2 - 19.5, y + 19, stamp, 8.8, "Courier-Bold", ink, "center")
        name = room["name"]
        size = min(12, 12 * (w - 9) / stringWidth(name, "Times-Bold", 12))
        text(c, x, y - 25, name, size, "Times-Bold", INK, "center")
    # Legend stays outside the map so lines passing near it cannot look like doors.
    rule(c, 32, 58, 53, 58, TEAL, 2)
    text(c, 59, 55, "Story passage", 9.5)
    rule(c, 158, 58, 181, 58, COPPER, 2, (5, 3))
    text(c, 188, 55, "Story progress required", 9.5)
    text(c, WIDTH - 31, 55, "A visit leaves your tools and evidence where you last played.", 9.5,
         "Times-Italic", INK, "right")
    footer(c, "VOL. I   /   ROUTE MAP")
    c.showPage()


def ticket(c, titan):
    heading(c, "THE TITAN’S FIELD SHEET  /  SIDE B", "Workshop repair ticket",
            "Keep the first reading, change one thing, then record what happened when you tested again.",
            "ILLUSTRATED MAP ON REVERSE")
    right_x = 539
    rule(c, right_x - 17, 479, right_x - 17, 69, TAN, 0.8)
    for i, prompt in enumerate(PROMPTS):
        y = 462 - i * 82
        text(c, 31, y, f"{i + 1:02d}", 10, "Courier-Bold", COPPER)
        text(c, 58, y - 1, prompt, 16, "Times-Bold")
        for line in (y - 24, y - 46):
            rule(c, 58, line, right_x - 35, line, RULE, 0.72)
    text(c, right_x, 465, "AT THE WORKBENCH", 10, "Courier-Bold", TEAL)
    rectangle(c, right_x, 274, 190, 179, PALE, TAN)
    image(c, ROOT / titan["compendium"]["portraitBinding"]["exportPath"],
          right_x + 4, 278, 182, 171)
    text(c, right_x, 244, "“If all you saw was a light,", 17, "Times-Italic", TEAL)
    text(c, right_x, 221, "write down ‘a light.’ Good", 17, "Times-Italic", TEAL)
    text(c, right_x, 198, "notes start there.”", 17, "Times-Italic", TEAL)
    text(c, right_x, 173, "The Titan", 12, "Times-Bold", INK)
    rule(c, right_x, 153, right_x + 190, 153, TAN)
    text(c, right_x, 132, "Room", 11, "Helvetica-Bold", TEAL)
    rule(c, right_x + 37, 131, right_x + 193, 131, RULE)
    text(c, right_x, 102, "Date", 11, "Helvetica-Bold", TEAL)
    rule(c, right_x + 32, 101, right_x + 193, 101, RULE)
    footer(c, "VOL. I   /   REPAIR TICKET")
    c.showPage()


def main():
    world = load("world.json")
    titan = next(person for person in load("characters.json")["records"] if person["id"] == "spec001:CH02")
    if set(POSITIONS) != {room["shortId"] for room in world["rooms"]}:
        raise ValueError("Place the updated room roster on the sheet before printing.")
    if len(world["walkEdges"]) != 14 or len(PROMPTS) != 5 or len(POSITIONS) - len(PLAYABLE) != 9:
        raise ValueError("Check the passage count, free route and repair questions before printing.")
    edition = datetime(2026, 12, 12, 12, tzinfo=timezone.utc)
    os.environ.setdefault("SOURCE_DATE_EPOCH", str(int(edition.timestamp())))
    for desktop, folder in [(False, GUIDES), (True, ROOT / "desktop/guides")]:
        folder.mkdir(parents=True, exist_ok=True)
        export = folder / "titans-field-sheet.pdf"
        c = Canvas(str(export), pagesize=(WIDTH, HEIGHT), invariant=1, pageCompression=1)
        c.setCreator("Network Quest Field Guide")
        c.setAuthor("John Capobianco")
        c.setTitle("Titan’s Field Sheet | Network Quest, The Underworld")
        access = "Steam base game" if desktop else "Web episode access"
        c.setSubject(f"{access}, free route, illustrated passages and apprentice’s repair ticket")
        map_page(c, world, desktop)
        ticket(c, titan)
        c.save()


if __name__ == "__main__":
    main()
