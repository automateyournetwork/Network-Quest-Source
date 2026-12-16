# Instruments of the Court, Aviary and Canopy

John Capobianco / Network Quest, 2026. Original Codex-assisted scripted Blender artwork under [CC BY 4.0](../../../LICENSE-ASSETS). The Python workshops use Apache-2.0. The engraved alphabet adapts the project's own T107 strokes. The studio uses no outside fonts, textures, packs or scripts embedded in the files.

[The register](../asset-manifest.json) assigns the identities. [The native and export index](C07-C09.json) records the actual 39 instruments, credit, use, room and camera, surface mounting, local bounds, lettering, bevels, materials, shutter groups, triangle counts and both file digests. [In-game review](../../../docs/evidence/spec002/T117/verification.md) covers the same exports.

## Editing a piece

Open a numbered master such as [PR105, the BPDU leaf](C09/PR105.blend) in Blender 5.2.1 LTS. The file opens at its own bench camera. Orbit to see the folded enamel shell, pin sockets and reverse impression. The registered camera in the helpers collection reproduces its position in the room. The intentional space around the instrument in that shot belongs to the set.

Each file has a local pivot at the origin. East, north and height are Blender X, Y and Z in metres. The 1200 × 540 drawing uses 60 units per metre at a 29° elevation. The saved room socket and camera have already been translated into the local frame. Keep their transforms together when moving a part to another point on the same support. The exporter subtracts the saved socket from its surveyed room position to recover the pivot. It writes a centred GLB with a glTF X, Z, −Y displacement from that socket. The camera and helpers stay in the source.

The body, lamps and shutter faces use named meshes, node materials and editable bevel modifiers. Each mesh belongs to one collection. Its collection's `shutter` property selects a Boolean room reading. Empty names mean fixed parts. Hide the other shutter collections while editing a particular state. Keep one material per part, with a linear diffuse colour, metallic, roughness and `glow` setting for the game bake. The material's Principled node provides the studio preview. The export evaluates modifiers and lights the surface with an amber key, a cool rim, highlights and self-shadow. The static body casts the occlusion rays. A moving needle must leave no trace in the unread position.

## Reopening and export

From the repository root, use the pinned Blender binary and command-line Python with audio and autorun disabled.

```sh
BL=/Applications/Blender.app/Contents/MacOS/Blender
"$BL" --background --factory-startup --disable-autoexec -noaudio -t 2 \
  --python-exit-code 1 --python assets-src/spec002/props/prop_studio.py -- C07-C09 --verify
```

- `--verify` reopens all masters, recomputes geometry and registration, compares every GLB byte and index field, and reimports the exports to count triangles and colour attributes.
- Omitting `--verify` exports from the current native files and refreshes the batch index. This is the path after editing a saved mesh.
- `--make` **replaces the native masters** from [C07_C09.py](C07_C09.py) and [metalwork.py](metalwork.py). Use an isolated copy when changing the construction drawings. For an individual trial, add `--only 105`. A partial run leaves the full index untouched. Run a complete export and verification before review.

## Mounting and reuse

The room owns the request, cancellation and disposal of each GLB. [The loader](../../../src/ui/iron-props.ts) checks the identity and registration before placement. `PRnnn_prop` is the reusable centred pivot. `PRnnn_body` is the fixed mesh, `PRnnn_contact` an optional feathered floor contact and `PRnnn_if_key` a conditional part. Consumers drawing the asset outside a registered room can use the local origin and ignore its installation offset. In particular PR105 can turn freely about its local pivot in a field guide. That guide is separate work.

- C07 and C08 use the dedicated sockets from the T109 sets. Wax records the current election only. The Span Works sheet depends on the actual order. The Rooftop register, needle and map stay unread until inspected, and the receipt hook is independent of the air acknowledgment.
- C09 retains the approved set and camera. Existing station, leaf and deck sockets support the instruments. The C2 carrier lamp, role clasp, Cedar cost drum, prediction pin, C3 receipt and ratchet read the same observation as the native leaves and table. The pin moves with a prediction. The stamp appears only on a confirmed return. No ornament decides a state transition.
