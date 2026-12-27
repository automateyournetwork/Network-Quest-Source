# The Sovereign Realms · W13–W16

[Stage workshop](../stage/README.md) · [Mounts](mounts.json) · [Receipt](inventory.json) · [Room sheets](../../../../docs/evidence/spec007/T170/stations.md) · [In-game comparison](../../../../docs/evidence/spec007/T170/comparison.md)

Each sibling Wxx directory contains an editable Blender room, its Cycles
entry plate and its camera and contact survey. The browser loads the
matching GLB from `public/assets/spec007/rooms/Wxx/`. All four use the
Hall's orthographic framing with a 20 m span, 1200 × 552 entry view and
a 0.4 camera slope. The rig faces the walkable apron. Its three axes are
right, upstage and up. A native point (x,y,z) becomes (x,z,−y) in Three.js.
Keep labels and object pivots in their own named collections.

## Rebuilding in a disposable local copy

The first process creates a **new** master and overwrites previous manual
edits. Omit this step when exporting a manually edited master. The second
process reads that saved file, checks the camera and contact surfaces,
evaluates the geometry and writes the public GLB, private plate and survey.
Use Blender 5.2.1 LTS, one operation at a time, from the project root.

```sh
blender=/Applications/Blender.app/Contents/MacOS/Blender
for id in W13 W14 W15 W16
do
  for script in region-4/sovereign stage/export
  do
    "$blender" --background --factory-startup --disable-autoexec --offline-mode \
      -noaudio --threads 2 --python-exit-code 17 \
      --python "assets-src/spec007/rooms/$script.py" -- "$id" || exit 1
  done
done
```

## Fitting the stage

[The recipe](sovereign.py) extends the shared workshop with folded cloth,
faceted birds and animals, carved lettering, lamps, foliage and musical
instruments. The rooms share dyed silks, enamel, dark lacquer and gilt.
The cast collection locates the apprentice and Photon for scale and boot
contact. The game loads their animated files separately.

The dimensions in `mounts.json` describe **available space** in metres,
measured around the base of each separately authored assembly. A qualified
`mountId` and its station remain in the GLB. Matching `replaceWith`
geometry retires when the renderer receives a registered assembly for
that position. These built-in furnishings and figures belong to the four
room meshes. They earn no separate cast or prop credit. W13 has two
striped canopies for one double awning. W14 uses the Phoenix from W13 at
the same scale, on a different perch. The independently registered
Phoenix can therefore appear in play while the architecture plate still
shows the stage sculpture.

- **W13** frames the caravan with lamps and satellite spice stalls. The
  two roof clasps draw together at establishment. Keep the red clapper,
  large OPEN and UPDATE envelopes, sand sample and inverted cup clear.
  Porter rests on the greeting stair.
- **W14** descends from a rose window and public galleries to a
  horseshoe of banners, staircase, roller and central lectern. The
  loose ribbon ends have separate pivots. The apprentice and Photon
  flank the ballot so the lower seal stays visible.
- **W15** places Veronica and Natalie at the ends of two library queues.
  The return chute has two shutters, two landing ramps and a separate
  proof seal. The village names and the flags on the books distinguish
  the queues without colour.
- **W16** opens a stage of forked branches over a moonlit river. Keep
  Rupert on the west dais. The score marker, paired light trails,
  duplicate and X5 harmonium answer different observations. The north
  route stays hidden until Lyre actually conducts the source tree.
  Leave the shell audience clear when moving the conductors' stops.

After any change, repeat the [source, camera and gameplay checks](../../../../docs/evidence/spec007/T170/verification.md).
Review which library assemblies were mounted during the run. New cast and
prop exports can change the visible silhouettes, contacts and cost.

Original art © 2026 John Capobianco / Network Quest, CC BY 4.0. Scripts
under Apache-2.0. Code-assisted Blender production by Codex using the
Network Quest stage workshop, with the existing W05 and Iron City
export conventions. No third-party image, font or sound inputs.
