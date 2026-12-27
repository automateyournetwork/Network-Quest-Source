# Assembling a Wilderness room

The room owns the stage, light, contacts and empty attachment points.
Each separate rig or prop owner adds a file like
`src/presentation/wilderness/scenery/library/cast-1a.ts`. Use one unique
file per batch or part. Add one row per design. No glob of public files is
needed. Each library describes only the assemblies it has actually shipped.

```ts
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
export default {
  'spec007:MODEL-gary-the-gateway': 'assets/spec007/characters/gary-the-gateway/rig.glb',
  'spec007:PROP-postern-saddle-counter': 'assets/spec007/props/W01/props.glb',
} satisfies import('../library.ts').Library;
```

Use the qualified **source ID**, e.g. `spec007:PROP-seals-beach-chair`
for the W21 subset. The same URL can supply many roots. Give every new
export an independently selectable root named by the register with
`extras.assetId` equal to that ID. Centre its floor or contact pivot at
local (0, 0, 0). Face downstage (Blender −Y). Keep primitives, motion joints
and bones beneath the root. Author and export in metres with no baked
stage translation. The room's `extras.mountId` matches `extras.assetId`.
The mount supplies all world placement, once. Use Blender +Z up, +Y upstage,
Three.js +Y up and +Z downstage. Native (x, y, z) becomes web (x, z, −y).
For the W05 projection, x pixel = 600 + 60x, y pixel = 424.8 − 24y − 54.991z.
The survey records the actual hits and the local footprint available.
A silhouette that extends outside it can cover a neighbour or the toolbar.
Use the room survey as the sole world placement.

## Room recipe

Follow [the Borderlands example](../region-1/borderlands.py). Call
`begin('W01')` once in a fresh Blender process before creating materials.
The default 1200 × 552 frame uses a 20 m span, 23.58° downward pitch and
projected ground origin at (600, 424.8). The survey records the live camera
and the four softboxes and local lamps. Fill in the scene behind all four
edges for variable aspect ratios.

1. Call `marks(entry, stations, placements)`. Entry is a floor pair (x, y).
   Stations map the exact action keys to (walk x, walk y, caption x in px,
   caption y in px, hit x, hit y, hit z, width in m, height in m). Origins
   start at the top left of the plate. The main captions and their transparent
   physical extensions belong to the same native buttons. A smaller view puts
   those buttons in a separate grid. Test the label, the physical centre and
   the ends of any moving target. The companion gets its own offset anchor
   in addition to its native flight height.
2. Use [Region I's placement convention](../region-1/mounts.json). Each
   qualified model or prop ID gets one (x, y, z, width, depth, height,
   station key) row. The last three numbers are the nominal working space.
   Confirm actual projected coverage and contacts. The original ARP Seal,
   for example, extends farther downstage than upstage from her pivot.
3. Start each architectural element with `frame('local_name', (x, y, z))`.
   The following meshes use coordinates local to that frame. Use
   `replaceWith='spec007:PROP-…'` on a part that a separate assembly will
   supersede. The runtime hides that part only after the requested export
   loaded and its matching ID was found. Leave functional scenery such as
   a crossing arm attached independently if it remains part of the room.
4. Optional detail contacts use `frame('near_name', (x,y,z), nearby=id,
   size=[width,height])` for a pre-existing Nearby action with that exact
   qualified ID. Leave these off regular station hits.
5. End with `save()` and run the [separate exporter](export.py) on the
   saved native source. Inspect the actual scale pair in the master and
   preserve the original animation clips for runtime. The export checks the
   floor at each stop, bakes light and occlusion into vertex colours, and
   keeps the camera, assembly origins and metadata in the GLB.
6. In the room controller replace its picture call with
   `roomView('W01', art, targets, guide)`. The art host is a direct child
   of the room section and contains the ordinary static SVG. Keep a real
   header and each existing station button. Call the returned
   `visit(place, verb)` on Walk and `dispose()` on departure. Preserve the
   original illustration, text guide, settings, captions and action handlers.
   Room-specific wrapper styles may need adjustments when `.nq-scenery`
   is present.

### Observed changes

Keep an event-linked attribute on the room section such as `data-sent`.
Compare that attribute to a string value in the frame metadata. For example,
`frame('postmark', p, cue='sent', value='true', effect='raise', by=.88)`
lifts the strip 0.88 m after the send. The renderer also accepts `across`
(metres along the horizontal axis), `turn` (radians about screen depth),
`reveal` and `retire`. The latter two switch visibility without a distance.
Separate assemblies can supply these fields in GLB node extras. Use simple
lowercase attribute names. Keep the meaningful still, hearing, evidence and
retry tied to the encounter's last disclosed step. Reopening a room applies
its current pose immediately. The presentation never advances the exercise.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
