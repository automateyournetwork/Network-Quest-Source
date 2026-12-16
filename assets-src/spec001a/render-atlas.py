# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Render the manual's room illustrations from the episode's editable Blender scenes.

Run from any directory with Blender 5.2 and cwebp on PATH:
blender -b --factory-startup --disable-autoexec -noaudio -t 3 --python-exit-code 1 --python assets-src/spec001a/render-atlas.py
Append -- --lift-only to replace R01 after checking all other sources and illustrations.
"""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / "content/spec001"
EXPORT = ROOT / "public/guides/rooms"
MANIFEST = ROOT / "assets-src/spec001a/room-plates.json"


def load(path):
    return json.loads(path.read_text())


def file_record(path):
    return {
        "path": path.relative_to(ROOT).as_posix(),
        "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
    }


def import_model(scene, path):
    before = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    added = set(scene.objects) - before
    if not any(obj.type == "MESH" for obj in added):
        raise ValueError(f"Missing geometry in {path.name}")
    return [obj for obj in added if obj.parent not in added]


def mount_fittings(scene):
    # Mirror the game. Import only the two batched exports, never the cast and
    # architecture already present in their editable reference scene.
    record = ROOT / "assets-src/spec004/detail.json"
    detail = load(record)
    master = ROOT / detail["master"]
    if file_record(master)["sha256"] != detail["masterSha256"]:
        raise ValueError("Re-export the edited Underworld master before rendering")
    sources = [record, master]
    parents = {obj.name: obj for obj in scene.objects}
    mounted = set()
    for item in detail["exports"]:
        path = ROOT / item["path"]
        if file_record(path)["sha256"] != item["sha256"]:
            raise ValueError(f"Stale detail export: {path.name}")
        sources.append(path)
        roots = import_model(scene, path)
        if sorted(obj.name for obj in roots) != sorted("trim__" + name for name in item["mounts"]):
            raise ValueError(f"Unexpected attachment roots in {path.name}")
        for obj in roots:
            name = obj.name.removeprefix("trim__")
            if (name not in parents or name in mounted or not obj.matrix_basis.is_identity
                    or not any(child.type == "MESH" for child in obj.children)):
                raise ValueError(f"Invalid joint-local fitting: {obj.name}")
            obj.parent = parents[name]
            mounted.add(name)
    if len(mounted) != 17 or sum(name.startswith("CH01_") for name in mounted) != 6:
        raise ValueError("Expected 11 lift and 6 apprentice fittings")
    return sources


def compose_lift(scene, stage, bindings):
    # The lift's shared native file contains its architecture and ten props.
    # The apprentice, Photon and three registered artwork layers ship separately.
    sources = []
    for model in stage["models"]:
        if not model["character"]:
            continue
        path = ROOT / bindings[model["assetId"]]
        sources.append(path)
        roots = import_model(scene, path)
        if len(roots) != 1 or roots[0].name != path.stem + "_ROOT":
            raise ValueError(f"Missing or duplicate character in {path.name}")
        x, y, z = model["position"]
        roots[0].location += Vector((x, -z, y))

    sources += mount_fittings(scene)

    # Keep the compass inlay and the apron readable together. A broad warm
    # return below the deck picks out the copper bracing, as in room-light.ts.
    key = scene.objects["warm_key"]
    key.location = (2, -8, 6.5)
    key.rotation_euler = (Vector((5, -3, 1)) - key.location).to_track_quat("-Z", "Y").to_euler()
    key.data.energy = 1000
    scene.objects["cool_fill"].data.energy = 750
    scene.objects["rim"].data.energy = 800
    light = bpy.data.lights.new("Lift reflected light", "AREA")
    light.shape = "RECTANGLE"
    light.size, light.size_y = 12, 2.2
    light.color, light.energy = (1, .64, .38), 160
    panel = bpy.data.objects.new(light.name, light)
    scene.collection.objects.link(panel)
    panel.location = (5, -10, -1.8)
    panel.rotation_euler = (Vector((5, -6, -.4)) - panel.location).to_track_quat("-Z", "Y").to_euler()
    scene.cycles.samples = 64

    nodes = bpy.data.node_groups.new("Atlas lift composition", "CompositorNodeTree")
    nodes.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    scene.compositing_node_group = nodes
    layers = {layer["plane"]: layer["assetId"] for layer in stage["layers"]}
    previous = None
    for plane in ("background", "midground", "models", "foreground"):
        if plane == "models":
            image = nodes.nodes.new("CompositorNodeRLayers").outputs["Image"]
        else:
            path = ROOT / bindings[layers[plane]]
            sources.append(path)
            source = nodes.nodes.new("CompositorNodeImage")
            source.image = bpy.data.images.load(str(path))
            scale = nodes.nodes.new("CompositorNodeScale")
            scale.inputs["Type"].default_value = "Render Size"
            nodes.links.new(source.outputs["Image"], scale.inputs["Image"])
            image = scale.outputs["Image"]
        if previous is not None:
            over = nodes.nodes.new("CompositorNodeAlphaOver")
            nodes.links.new(previous, over.inputs["Background"])
            nodes.links.new(image, over.inputs["Foreground"])
            image = over.outputs[0]
        previous = image
    nodes.links.new(previous, nodes.nodes.new("NodeGroupOutput").inputs[0])
    return sources


def render(room, work):
    code = room["shortId"]
    native = ROOT / f"assets-src/rooms/{code}.blend"
    presentation = CONTENT / f"presentation/{code}.json"
    stage = load(presentation)
    bpy.ops.wm.open_mainfile(filepath=str(native))
    scene = bpy.context.scene
    camera = scene.camera
    def native_point(xyz):
        x, y, z = xyz
        return Vector((x, -z, y))

    frame = stage["camera"]
    eye = native_point(frame["position"])
    forward = camera.matrix_world.to_quaternion() @ Vector((0, 0, -1))
    if (camera.data.type != "ORTHO" or abs(camera.data.ortho_scale - frame["plateSpan"][0]) > .001
            or (camera.matrix_world.translation - eye).length > .001
            or (forward - (native_point(frame["target"]) - eye).normalized()).length > .001):
        raise ValueError(f"{code} camera differs from the landmark projection")
    sources = [native, presentation]
    if code == "R01":
        room_file = CONTENT / "rooms/R01.json"
        sources.append(room_file)
        bindings = {item["assetId"]: item["exportPath"] for item in load(room_file)["mediaBindings"]}
        sources += compose_lift(scene, stage, bindings)

    scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    scene.render.resolution_percentage = 100
    png = work / f"{code}.png"
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(png)
    bpy.ops.render.render(write_still=True)
    files = []
    for name, resize in [(code, []), (code + "-thumb", ["-resize", "208", "117"])]:
        image = work / (name + ".webp")
        subprocess.run(["cwebp", "-quiet", "-q", "87", *resize, str(png), "-o", str(image)], check=True)
        files.append({"path": "public/guides/rooms/" + image.name, "sha256": hashlib.sha256(image.read_bytes()).hexdigest()})
    return {"room": room["id"], "sources": [file_record(path) for path in sources], "exports": files}


def verified_plates(world):
    prior = load(MANIFEST)
    if (prior["blender"] != bpy.app.version_string
            or [entry["room"] for entry in prior["rooms"]] != [room["id"] for room in world]):
        raise ValueError("Changed Blender version or room list. Render the full atlas.")
    retained = {}
    for room, entry in zip(world, prior["rooms"]):
        code = room["shortId"]
        if code == "R01":
            continue
        sources = [ROOT / f"assets-src/rooms/{code}.blend", CONTENT / f"presentation/{code}.json"]
        exports = [EXPORT / f"{code}.webp", EXPORT / f"{code}-thumb.webp"]
        if (entry["sources"] != [file_record(path) for path in sources]
                or entry["exports"] != [file_record(path) for path in exports]):
            raise ValueError(f"Stale {code} inputs or illustrations. Render the full atlas.")
        retained[entry["room"]] = entry
    return retained


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if args and args != ["--lift-only"]:
        raise ValueError("Expected no arguments or -- --lift-only")
    world = load(CONTENT / "world.json")["rooms"]
    retained = verified_plates(world) if args else {}
    EXPORT.mkdir(parents=True, exist_ok=True)
    # Stage all requested renders before replacing any published illustration.
    with tempfile.TemporaryDirectory(dir=MANIFEST.parent) as directory:
        work = Path(directory)
        rooms = [retained.get(room["id"]) or render(room, work) for room in world]
        for record in rooms:
            if record["room"] in retained:
                continue
            for image in record["exports"]:
                path = ROOT / image["path"]
                os.replace(work / path.name, path)
        manifest = {"blender": bpy.app.version_string, "credit": "Network Quest / John Capobianco",
                    "license": "CC BY 4.0 to the extent the project controls the source rights",
                    "generator": file_record(Path(__file__).resolve()), "rooms": rooms}
        path = work / "room-plates.json"
        path.write_text(json.dumps(manifest, indent=2) + "\n")
        os.replace(path, MANIFEST)


main()
