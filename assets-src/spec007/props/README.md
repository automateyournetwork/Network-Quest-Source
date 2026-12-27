# Borderlands prop workshop

[Inventory](../inventory.json) · [T179 receipt](region-1.json) · [Stage](../rooms/stage/README.md) · [In game](../../../src/presentation/wilderness/scenery/library/props-1.ts) · [Evidence](../../../docs/evidence/spec007/T179/verification.md)

Each room has a Blender 5.2.1 LTS master, a survey and a self-contained GLB.
Start in the native camera or isolate a named collection to edit a detail.
The camera, contact and depth limits come from the installed room survey.
The saved projects keep the mesh pieces, editable materials, independent
mechanisms and lights. The web version shares one request for a room's
new props. W01 also uses a small derivative from the Seal's W21 seat.

## Verify without replacing an asset

Use these commands from the repository root. Each invocation is a separate
muted background process. The checks reopen the masters, recalculate the
bake and compare the complete GLB and survey. The optional `--sheet` argument
renders a temporary close-up arrangement at the gameplay pitch in register
order. Its individual scales aid inspection. See the in-game captures for
actual sizes, contacts and cues.

```sh
b=/Applications/Blender.app/Contents/MacOS/Blender
p=assets-src/spec007/props
export VECLIB_MAXIMUM_THREADS=2 OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1
out=$(mktemp -d .local/spec007/props.XXXXXXXX)
python3 -IB "$p/subset.py" W01 --check
"$b" --background --factory-startup --disable-autoexec --offline-mode \
  -noaudio --threads 2 --python-exit-code 17 --python "$p/W01/chair.py"
for id in W01 W02 W03 W04
do
  "$b" --background --factory-startup --disable-autoexec --offline-mode \
    -noaudio --threads 2 --python-exit-code 17 --python "$p/bake.py" \
    -- "$id" --check --sheet "$out/$id.png" || exit 1
done
```

## Author a room

Run the following only for a new bench or in a disposable copy. The first
step **replaces the native master**. Skip it for edits made inside Blender.
The second replaces the room's prop GLB and prop survey. Preserve the controls,
room plate and native stage files. Repeat the depth and browser checks on
the resulting assemblies, including every linked part at both limits of motion.

```sh
for recipe in W01/postern W02/valley W03/gatehouse W04/bridge
do
  id=${recipe%/*}
  for script in "$recipe" bake
  do
    "$b" --background --factory-startup --disable-autoexec --offline-mode \
      -noaudio --threads 2 --python-exit-code 17 --python "$p/$script.py" -- "$id" || exit 1
  done
done
python3 -IB "$p/subset.py" W01
```

1. Start a recipe like [the valley](W02/valley.py). Call `prop(slug, marks)`
   once per planned local prop. The slug follows `spec007:PROP-`. The new
   collection contains a removable layout guide at the native contact.
   Its child holds the exact registered node name and asset ID. The assembly
   root stays at zero. The stage alone owns the mount ID.
2. Model in metres with X right, Y upstage and Z up. Keep geometry above
   zero with the foot or base on zero. Stay within half the width and
   depth of the assigned contact on either side. Keep every piece under its
   prop root. Use `stage.col` or the workshop palette for a single finish per
   mesh. The mesh helper keeps bevels and evaluates them at bake time.
3. Use `with joint(name, p)` for a subassembly with local geometry.
   Use unit scale and neutral rotation on the parent empties. A disclosed
   state can drive a joint by supplying `cue`, `effect`, optional `by` and
   `value`. See [pose.ts](../../../src/presentation/wilderness/scenery/pose.ts)
   for the live dataset. The compiled coordinates are X, Z, −Y. A raised
   part moves along web Y, a lateral part along web X. Visibility is
   conditional on the matching value. Keep the root available for mounting.
4. Call `save()` at the end. `bake.py` checks the editable file and camera,
   strips guides and studio objects and writes one indexed surface per
   moving group. Light, ambient occlusion and material response are baked
   to linear vertex colour. This finish assumes the original fixed camera.
   Check the markings at real size and read every caption with each verb.
   Register the qualified ID and URL in the dedicated region library.

## The Kingdom benches

[T180 receipt](region-2.json) · [In game](../../../src/presentation/wilderness/scenery/library/props-2.ts) · [Evidence](../../../docs/evidence/spec007/T180/verification.md)

The recipes are [road](W06/road.py), [creek](W07/creek.py) and
[masquerade](W08/masquerade.py). They use the same workshop, bake and
commands as the Borderlands. Pass `W06`, `W07` or `W08` with the matching
recipe. The fourteen Hall props stay in the W05 room master.

- **Packets in front.** The room keeps a raised NQ packet before the
  tracing slate, the mail stencil and the minuet floor. Put their meaning
  above or beside it. Check the result in play.
- **Room mechanisms.** The pad's mount sinks by itself. The upper semaphore
  arm, the red cross on the span, the round hand and the raised stair belong
  to the rooms. A prop repeats none of them.
- **Undecided readings.** The causeway and tether reel stay still. While
  Gary waits for the probe, the game asks which route is installed. Movement
  there would give away or contradict the answer.
- **Travel.** The far leaf turns about the original hinge and clears its own
  base. The two estates stay inside the ballroom volume when apart.

## The Forest benches

[T181 receipt](region-3.json) · [In game](../../../src/presentation/wilderness/scenery/library/props-3.ts) · [Evidence](../../../docs/evidence/spec007/T181/verification.md)

The recipes are [canopy](W09/canopy.py), [parliament](W10/parliament.py),
[pass](W11/pass.py) and [temples](W12/temples.py). Pass `W09`, `W10`, `W11`
or `W12` with the matching recipe to the commands above. Modeling and code
assistance by Claude, under the same credit and licenses as below.

- **Things in front.** Dora's baton pot covers the middle of the flour sifter,
  so its numbers sit on the box below. Hanging leaves cross the torc, so its
  1 and 0 sit beside Abraham's horns. The raised link row covers the middle of
  the excavation tray. Keep marks out of those places.
- **Room mechanisms.** The silver web, the promotion key, the gold bow, the
  bridge, the packs, the crowns, the sun and the byte row belong to the rooms.
  The bronze disk stays behind the room sun and leaves its centre plain.
- **Small changes.** The harp's C–B string, the slate block and the shaft of
  sun swap at the same reading as the room beside them. They do not animate,
  so they add no extra redraws. Nothing in W10 changes by itself.
- **Open questions.** The two Hello clocks match, the three shelter doors
  match and no query loop has a partner. Do not mark an answer on them.
- **Core relief.** The room mount shows it only on the Link-State route.
  Give the model no cue of its own.

## The Sovereign Realms benches

[T182 receipt](region-4.json) · [In game](../../../src/presentation/wilderness/scenery/library/props-4.ts) · [Evidence](../../../docs/evidence/spec007/T182/verification.md)

The recipes are [bazaar](W13/bazaar.py), [parliament](W14/parliament.py),
[ministry](W15/ministry.py) and [concert](W16/concert.py). All four use
[atelier.py](W13/atelier.py) for plinths, cloth and stroke letters. Pass
`W13`, `W14`, `W15` or `W16` with the matching recipe to the commands above.
Modeling and code assistance by Claude, under the same credit and licenses
as below.

- **Letters.** The atelier's O is an eight-sided ring and its D has square left
  corners, so they stay apart at gameplay size. Read each new word in play.
- **Things in front.** The room sign hangs just above the Baron's awning, so
  the canopy stays low. The rejection clapper hides the foot of the gangplank.
  Leaves and a lantern hide most of the flood curtain.
- **Room mechanisms.** The sliding clasps, the clapper arm, the packets, the
  ballot letters, the seals, the shutters, the books and the score belong to
  the rooms. A prop repeats none of them.
- **Small changes.** The astrolabe, clapper and brazier in W13 and the sash in
  W14 swap at a reading the room already shows. Nothing in W15 or W16 changes
  by itself.
- **Open questions.** The two sand bowls match. The letters e, ? and i float
  level and out of rank order. The dye pot carries both 77 and 88.

## The Hidden Highways benches

[T183 receipt](region-5.json) · [In game](../../../src/presentation/wilderness/scenery/library/props-5.ts) · [Evidence](../../../docs/evidence/spec007/T183/verification.md)

The recipes are [labyrinth](W17/labyrinth.py) and [express](W18/express.py).
Both use [depot.py](W17/depot.py) for castings, open glass, faces and the
letters F and K, on top of the [atelier](W13/atelier.py). Pass `W17` or `W18`
with the matching recipe to the commands above. Modeling and code assistance
by Claude, under the same credit and licenses as below.

- **Travellers in front.** The two 10 tags sit high on the outer ends of the
  trunks, the only place clear of both travellers at every stop and of the
  ticks above. MTU and BLUE sit to the right for the same reason. Repeat
  [marks.mjs](../../../docs/evidence/spec007/T183/marks.mjs) after moving a mark.
- **Things in front.** The open case covers the top of the bottom shoe. The
  engine covers the lower right of the signal cabinet's mount, so its 24
  windows stand to the left. The outer packet covers the middle of the
  clearance gauge, so 20 and 4 hang high. The X4 plaque covers the roundhouse
  roof, so RED and BLUE sit below it.
- **Room mechanisms.** The NQ letter, its outer packet, the notes, the 41 disc,
  the ticks, the refusal bar, the seal, the tags in the open case and the W24
  arm belong to the rooms. A prop repeats none of them.
- **Small changes.** Only the northern shutter changes. It leaves when the
  room shows the open road. Nothing in W18 changes by itself.
- **Open questions.** The two switches and their keys match. The spokes form
  four equal pairs. The tags, tickets, scales and Ethernet frame are blank.
- **Six helpers.** Lizzie, Vex, Evan, Perry, Bridget and Sid have no other
  model. They are part of these props and must stay recognizable.

## The Hexadecimal Dominion benches

[T184 receipt](region-6.json) · [In game](../../../src/presentation/wilderness/scenery/library/props-6.ts) · [Evidence](../../../docs/evidence/spec007/T184/verification.md)

The recipes are [gates](W19/gates.py), [kingdoms](W20/kingdoms.py),
[citadel](W22/citadel.py) and [bridge](W23/bridge.py). Pass `W19`, `W20`, `W22`
or `W23` with the matching recipe to the commands above. The W21 props stay in
their own accepted room file. Modeling and code assistance by Claude, under the
same credit and licenses as below.

- **Crystal.** All four use [crystal.py](W19/crystal.py), on top of the
  [atelier](W13/atelier.py). Every stone is solid, with a light, middle and
  dark finish chosen by the slope of each facet. Nothing depends on
  transparency.
- **Letters and runes.** `word` refuses a character it has no strokes for. The
  key takes its runes from the W21 survey. Repeat
  [alphabet.py](../../../docs/evidence/spec007/T184/alphabet.py) after any
  change to it.
- **Things in front.** Hector covers the middle of the rune gate, and the room
  sign hangs just above its digits. Janus's paws and the room's own spans cover
  half of the Friendship bridge.
- **Room mechanisms.** The lamps, bolts, parcels, joints, packets, moving spans,
  binding and clear cab belong to the rooms. A prop repeats none of them.
- **Small changes.** Only Effie's ferry moves, when the room shows it free.
- **Open questions.** The two webs in W22 have equal rods. The mirror basins,
  chime tongues, hour sockets and size hoops favour no side.
- **Sid and Max.** Sid matches his W18 ladder, with a conductor's cap. Max has
  no other model.

## The harbor and the header bench

[T185 receipt](region-7.json) · [In game](../../../src/presentation/wilderness/scenery/library/props-7.ts) · [W24's own files](../../../src/presentation/wilderness/scenery/library/rooms/W24.ts) · [Evidence](../../../docs/evidence/spec007/T185/verification.md)

The recipe is [harbor](W24/harbor.py). Pass `W24` to the commands above. It
holds eleven harbor props and three header models for the Volume III bench.
Modeling and code assistance by Claude, under the same credit and licenses as
below.

- **After every bake.** Run `python3 -IB assets-src/spec007/props/W24/reuse.py`.
  It cuts the two reused props and the three bench files. Add `--check` to
  compare only.
- **Reused props.** The discard funnel is T180's W06 model and the return
  witness press is T087's W05 model. W24 loads each from its own small file.
  The press carries the harbor's OK mark, because the room hides its own mark
  together with its study of the press.
- **Header fields.** [fields.json](W24/fields.json) lists each field's node,
  bits, offset and pull direction. One pip is one bit. Keep the node names,
  because T204 addresses them.
- **Things in front.** The net's chart is narrow so that it clears the router's
  board and the buoy. The buoy's float rides high, above the quay edge. The
  breakwater blocks sit low and near the open berth. In the Living Wilderness
  ending the room's vines cross them.
- **Cues.** A prop repeats the cues of the study it replaces, since the room
  hides that study. The lamps, beam, vines, lanterns and verdict emblems belong
  to the room.
- **Open questions.** The lantern's ruler has no number, both sounding ropes
  have a gap, and the hatch does not show whether the latch or the tube failed.

## Existing masters

The W01 chair belongs to [W21](../rooms/W21/survey.json). The chair's two
existing nodes include the hinged canvas. The native inspection checks the
floor and both pivots. [chair.json](W01/chair.json) identifies the six
original geometry streams and the new mount-relative pivot. Only the chair
appears on refusal. Its rest offset is 23/60 m above the feet.

For another authorized fixed-camera subtree, use `subset.extract` with its
own registered derivative row, contact offset and explicit extras. It
checks both parent hashes. Use `check=True` for a read-only comparison.
It expects a single untextured indexed subtree with local transforms,
without animations, skins or cameras. Inspect inherited transforms,
contact and ownership for each original. Keep the parent and its credit.

Original art and documentation © 2026 John Capobianco and Network Quest
contributors, CC BY 4.0. W21 chair © 2026 John Capobianco, CC BY 4.0.
Code-assisted modeling, assembly, extraction and checks by Codex for W01–04
and by Claude for W06–08. Code under
Apache-2.0, adapted from the Network Quest room workshop, W05 and Iron City.
No downloaded materials, fonts, textures or third-party models were added.
