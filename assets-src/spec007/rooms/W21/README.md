# W21 · The Neighbourhood of Glowing Lanterns

[Editable Blender scene](room.blend) · [registered GLB](../../../../public/assets/spec007/rooms/W21/room.glb) · [joint and camera survey](survey.json) · [live frame checks](../../../../docs/evidence/spec007/T088/verification.md)

Open the saved camera in Blender 5.2.1 LTS. The cutaway follows the old harbour's
warm brass and lacquered wood through the darkness of a suspended street.
Nadia greets the apprentice by the public book. The shoal listens at left.
Raymond lights the canopy and Slaac works beside the loom at right.

## Materials and marks

The Dominion palette carries abyssal ink `#101332`, deep blue `#172350`,
amethyst `#50429e`, opal `#39bdc7` and pearl `#b3f6db`. Lamp hearts
use `#ffdd86`, the writing wire `#62ffeb` and coral sparks `#ff7776`.
Preserve the material's diffuse colour, alpha, metallic value and
`radiance` together with the Principled BSDF node when adjusting the
vertex bake and Cycles preview.

The engraved key runs from 0 to 7 on the left post and 8 to F on the right.
Each plain hexadecimal digit precedes its rune. The saved scene's
`alphabet` and the survey's `runes` hold the paths for all 16 cuts. Read
the digits of a path in order, joining centres in this grid.

```text
0 1 2
3 4 5
6 7 8
```

For example 0 follows 06354. Use `letter` and `rune` in [lagoon.py](lagoon.py)
to reuse the same geometry. The plain station names, numeric displays and
text instructions carry all decisions.

## Editing and rebaking

Use one metre per 60 drawing units. Blender positive Y points upstage and
positive Z points up. The 1200 × 500 master has a 20 metre camera width.
The camera is orthographic, centred in the web frame with extra space
as needed. Keep the named empties and their translation-only parenting.
Their collection names match their joints. The seventeen focal roots carry
their [production IDs](../../../../content/spec007/production.json).
The chair is the W01 prop placed here. Keep the neutral references in
`99 · Scale guides · excluded from export`. They let you frame the cast
against the original models while preserving separate runtime loading.

From the repository root, use this command after saving edits.

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
  --disable-autoexec --offline-mode -noaudio --threads 2 --python-exit-code 17 \
  --python assets-src/spec007/rooms/W21/export.py
```

[export.py](export.py) reopens the source, checks the camera, contacts,
references and asset roster, bakes light and occlusion and updates the GLB
and survey. Web coordinates have positive Y up and positive Z towards the
viewer. To rebuild from the drawing script, run the same command with
`lagoon.py` first **in a disposable copy**. It replaces the saved source,
including any manual edits. Blender file headers and native serialisation
can change with each save. Keep the reviewed file and its recorded digest.

## Credit

Copyright 2026 John Capobianco. Original W21 models, lettering, palette and
scenery under [CC BY 4.0](../../../../LICENSE-ASSETS) for controlled rights.
Applied neutral positions and removed animation from reference copies of
[CH01](../../../../public/assets/models/CH01.glb),
[CH03](../../../../public/assets/models/CH03.glb) and the
[ARP Seal](../../../../public/assets/spec002/characters/arp-seal/rig.glb)
by the same author. Their original files retain their existing terms and
remain unchanged. See the [provenance record](../../../../docs/evidence/spec007/T006/provenance.md).
Model and export code under [Apache 2.0](../../../../LICENSE), adapted
from the Spec002 workshop reference setup and vertex baker and the local
W05 exporter. Changes include new lofts, rig pivots, light fields, air
perspective, transparent jellyfish, the etched alphabet and local checks.
