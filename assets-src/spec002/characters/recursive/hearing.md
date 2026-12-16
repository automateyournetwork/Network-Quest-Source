# The Recursive at the docket

**John Capobianco / Network Quest, 2026** · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) for the original art and rendered adaptation · Apache-2.0 for both Python scripts.

This is the [T106 additional rendition](../../asset-manifest.json#L7193) `spec002:ASSET-SPRITE-C11-witness`. Its parents are [CH04](rig.blend) and [the Hall of Echoes](../../rooms/C11/room.blend). It uses one reserved sprite sheet. It adds no character, architecture, prop, portrait or generation job to the inventory.

[Open the native take](hearing.blend) · [Check camera, contacts and frame positions](hearing.json) · [Inspect the sheet](../../../../public/assets/spec002/characters/recursive/hearing.webp) · [See the demonstration in play](../../../../docs/evidence/spec002/T121/verification.md)

## Editing

In Blender 5.2.1 LTS, use **Camera View** with `C11_camera`. The saved scene is on exposure 20. Scrub frames 1 to 20 at 12 fps. The four timeline markers land on the written poses. All 201 CH04 meshes remain editable. The Hall’s planks and survey references stay out of the transparent render. The amber bounce light rakes the brim and the envelope folds.

The head follows the first seal, turns toward the reflected hand and finally addresses the player. The two wing pivots carry the envelopes. `CH04_wrist` rolls the second envelope out of the glass, with the copied folds and seal becoming visible on Blender frame 10. The two inset lamp materials each have their own keyed emission. The lamp exposures, envelope positions, bill positions and two contact shadows are recorded in [the survey](hearing.json). Keep the hands distinct at room scale. Keep the talons and mirror fixed on their supports.

| Blender frame | Sheet tile, zero based | Top left in pixels | Witness pin in pixels | Written pose |
|---|---|---|---|---|
| 1 | 0 | 0, 0 | 240, 456 | One sealed letter. Lamps dark. |
| 7 | 6 | 480, 512 | 720, 968 | Letter raised. Left lamp on. |
| 14 | 13 | 1440, 1024 | 1680, 1480 | The other wing offers a copy. |
| 20 | 19 | 1920, 1536 | 2160, 1992 | Two lights. One letter counted twice. |

The registered orthographic survey spans 1200 × 540. The 240 × 256 window starts at (870, 120), measured from the upper left. At double resolution each tile is 480 × 512 and `C11_CH04` at (990, 348) projects to (240, 456) within the tile. All 20 tiles run across five columns and down four rows. The player controls timing. The WebP itself stays still.

## Reopen and export

Run from the repository root with Blender 5.2.1 LTS (`9e2066aef7ef`), FFmpeg 9.0.1 and cwebp 1.6.0. Use a new output directory. The exporter reads both native parents, checks their surveys, then reopens the saved performance. It checks camera equality, world contacts, the cast, framing, lights and visible letters before recording the result. The two-thread CPU render uses Cycles with 24 samples, a fixed seed and OpenImageDenoise. FFmpeg tiles the RGBA frames. cwebp uses quality 90 and lossless alpha.

```sh
blender=/Applications/Blender.app/Contents/MacOS/Blender
source_dir=assets-src/spec002/characters/recursive
scratch="$(mktemp -d)"
"$blender" --background --factory-startup --disable-autoexec -noaudio -t 2 \
  --python-exit-code 1 --python "$source_dir/export_hearing.py" -- "$scratch/take"
cmp "$scratch/take/hearing.json" "$source_dir/hearing.json"
cmp "$scratch/take/hearing.webp" public/assets/spec002/characters/recursive/hearing.webp
```

[build_hearing.py](build_hearing.py) reconstructs the original keyframes from the two masters. Use it only in a disposable source copy. It replaces `hearing.blend`, including any later manual edits. For a normal edit and export, save the native take and use [export_hearing.py](export_hearing.py). The survey binds the specific saved file by SHA-256. A newly saved Blender file can have a different digest.

## Reading the scene

The act demonstrates the witness’s false claim that two lights imply two customers. The player must still trace the request, its C5 copies and the gateway reply at the messenger station. A copy count alone cannot identify a fault. The demonstration neither reads nor writes the station’s observations. See the [presentation controller](../../../../src/presentation/iron-city-scenes.ts) for the held poses and equivalent text.
