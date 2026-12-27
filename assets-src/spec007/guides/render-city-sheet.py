# Copyright 2026 John Capobianco and Network Quest contributors.
# Code: Apache-2.0. Original writing and illustrations: CC BY 4.0.
# /// script
# requires-python = ">=3.11"
# dependencies = ["reportlab==5.1.3", "pillow==13.0.0"]
# ///
"""Compose the three-realm edition from the approved Volume II printing plates.

uv run --offline assets-src/spec007/guides/render-city-sheet.py [output.pdf]
The original plate, its standalone PDF and the T134 review stay together.
"""
import os
from pathlib import Path
import runpy
import sys

from reportlab.pdfgen.canvas import Canvas

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "public/guides/combined/iron-city-field-sheet.pdf"
press = runpy.run_path(str(ROOT / "assets-src/spec002/guides/render-field-sheet.py"))


class CityPress(Canvas):
    """Substitute the four changed lines before printing, preserving their type and measure."""

    def __init__(self, path, boundary):
        super().__init__(str(path), pagesize=(press["W"], press["H"]), invariant=1,
                         pageCompression=1, lang="en", initialFontName=press["ROMAN"])
        self.lines = {
            "Fourteen two-way streets and a door to the Underworld.":
                "Fourteen two-way streets. Two doors between worlds.",
            boundary["name"] + " · " + boundary["notice"] + ".":
                boundary["roomId"][-3:] + " to W01 · " + boundary["name"] + ". Sign for service, then file the handover.",
            "Either crew can choose “Sign The Closed Postern” instead.":
                "Either crew can choose “Sign The Closed Postern” (IC-E3).",
            "That isolates the messenger segment without local service.":
                "That seals the road to W01. The messenger has no local service.",
        }

    def drawString(self, x, y, text, *args, **kwargs):
        if text in self.lines:
            text = self.lines.pop(text)
            if x + self.stringWidth(text) > (380 if x < 396 else 760):
                raise ValueError(f"Recompose the Postern line {text!r}")
        return super().drawString(x, y, text, *args, **kwargs)


def render(path):
    os.environ["SOURCE_DATE_EPOCH"] = "1798286400"  # 2026-12-26 12:00 UTC
    world = press["load"]("world.json")
    path.parent.mkdir(parents=True, exist_ok=True)
    c = CityPress(path, world["boundary"])
    c.setTitle("The Switchmaster’s field sheet | Network Quest, The Iron City")
    c.setAuthor("John Capobianco and Network Quest contributors")
    c.setSubject(f"{press['EDITION']}. Walk map, Canopy cables and a blank repair ticket. CC BY 4.0.")
    c.setCreator("Network Quest | The Switchmaster’s Field Guide")
    press["furniture"](c, "A", "WALK MAP & CABLES", "REPAIR TICKET")
    press["streets"](c, world)
    press["cables"](c)
    press["dispatch"](c, world)
    if c.lines:
        raise ValueError(f"Volume II layout changed. Check {list(c.lines)}")
    c.showPage()
    press["ticket"](c)
    c.showPage()
    c.save()


if __name__ == "__main__":
    render(Path(sys.argv[1]) if len(sys.argv) == 2 else OUT)
