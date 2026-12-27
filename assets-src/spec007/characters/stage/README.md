# Wilderness cast workshop

Use [the register](../../README.md) and [room conventions](../../rooms/stage/README.md).
The rig supplies a body at the origin and a reversible gesture. The room
supplies the floor or resting mark and the observation. The master and
GLB can serve several rooms. The G3 cast keeps its own sources.

## Make a master

Start from [Atlas](../atlas-the-antlered-moose/sculpt.py) or
[the Phoenix](../border-guardian-phoenix/sculpt.py). Specify the registered
slug, inspection span and centre, then the action, room conditions and direction.
The camera uses the W05 angle. All measurements in the recipe are metres in
the body's space, +Z up, −Y toward the audience. The base at frame 1 touches
Z = 0. Check the smallest available width, depth and height across every
appearance and every frame. The room owns the translation. Keep the root
at the origin with no keys.

1. Call `start(slug, span, focus, frames=19)` once per file. Call
   `subject(slug, clip, rooms, note)` once per registered ID. It looks
   up the native path, node and qualified ID, and starts a named collection.
   For Henry and Harriet start once with Henry and call the same skeleton
   builder for each subject. Give each body all its own meshes and a unique
   take name. Both collections share one file and the same local origin.
   Isolate one at a time in the Outliner for inspection and rendering.
   Export that file with the folder name `henry-and-harriet`.
2. Use `joint(key, xyz, parent=None)` to select a hinge for the following
   meshes. Parent defaults to the asset root. To resume building on an
   earlier part, call `select(part)`. Use short letters, digits and
   underscores in keys. Give each mesh one material made with `col` and
   parent it to the current hinge. The imported stage primitives, including
   `mesh`, do this automatically. Use contoured profiles and swept volumes
   from [puppet.py](puppet.py) to shape the silhouette from all directions.
   The coated eyes face the gameplay camera. Inspect individual expressions,
   folds, markings and hand positions under the actual light.
3. Call `action(hinge, (5,(0,-4,0)), (14,(0,15,0)), (19,(0,11,0)))`
   for a finger that winds back and points. Each key gives the frame,
   XYZ degrees, then an optional XYZ displacement. The first key is
   automatic. The last key must be at the final frame. Use several related
   hinges, follow through the gesture and leave a meaningful final pose.
   Motion is brief, 24 fps, and has no looping idle cost.
4. Call `save()` once. This moves the meshes into their parent spaces,
   builds the material nodes and saves the compressed original. Refine
   actions in the Dope Sheet or the recipe. Rebuilding from the recipe
   **replaces edits in the master**. Exporting reads the saved file with
   scripts and audio disabled. It does not rewrite the master.

Use a private disposable directory for inspection renders. Omit the final
directory argument to skip those renders. Preserve old hashes and decisions
before replacing any previously reviewed work.

```sh
export OPENBLAS_NUM_THREADS=2 VECLIB_MAXIMUM_THREADS=2 OMP_NUM_THREADS=2
s=assets-src/spec007/characters
d=$(mktemp -d .local/spec007/cast.XXXXXXXX)
slug=atlas-the-antlered-moose
run_cast_blender() {
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
    --disable-autoexec --offline-mode -noaudio --threads 2 --python-exit-code 17 "$@"
}
run_cast_blender --python "$s/$slug/sculpt.py"
run_cast_blender --python "$s/stage/export.py" -- "$slug" "$d"
```

## Play a gesture

For each room use an already disclosed, lowercase data attribute of its
scene section. For instance `{'W01':['sent','true'],'W06':['cut','true']}`
selects the final pose on those observations. Use string values. Earlier
deck readings, future assertions and hints stay outside the rig. A room
without a cue keeps the first pose. For an additional appearance inspect
the mount, support and need for an observation before changing any keys.
The static action remains available through the same station, caption
and text guide. Use [a separate library map](../../../../src/presentation/wilderness/scenery/library/cast-1a.ts)
only after the files exist. Never insert another row for the same ID.
Preserve a shared stage's independent items, such as the hippos' crown
and the Keeper medal.

[The exporter](export.py) bakes fixed vertex light and ambient occlusion,
combines meshes on each empty into one indexed primitive, then samples
local translations and XYZW quaternions from Blender on every frame.
The GLB has one clip per subject. `extras.performance` on the matching
asset root holds its clip name and room conditions. The local web axes
are (X, Z, −Y). [The player](../../../../src/presentation/wilderness/scenery/performance.ts)
checks the requested clip and restricts it to that subject's children.
It samples in reverse when a condition clears and holds the still on
re-entry and reduced motion. The illustration, text guide and Retry
remain available if a load fails. No additional requests or audio
come from this mechanism.

## Check the result

Use the [native readback](../../../../docs/evidence/spec007/T174/part-1/inspect.mjs)
and [browser checks](../../../../docs/evidence/spec007/T174/part-1/play.mjs)
as examples. Compare source/export hashes, triangle counts, bounds and
the WebGL joint matrices. Test at normal speed, at rest, on retry,
on a late return, at 200% type, on narrow screens and in both muted
engines. Compare W05 and W21. Retain the source, recipe, survey, runtime
binding, credit, observations and evidence in each assigned receipt.
Changing another batch's pinned dependency requires an explicit record
of both versions and a recheck. Do not edit historical reports.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
