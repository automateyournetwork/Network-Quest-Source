# At the foot of Iron City

John Capobianco / Network Quest, 2026. Original Codex-assisted scripted Blender art under [CC BY 4.0](../../../LICENSE-ASSETS), with Apache-2.0 Python and TypeScript. All machining, engraving, contact shadows and shutter mechanisms use the project's own tools. No outside files, fonts, add-ons or textures are required.

[The T106 register](../asset-manifest.json) assigns PR001–041. The [workshop index](C01-C03.json) records each instrument's identity, editable master, in-game export, physical use, mounting, camera and digests. [The review](../../../docs/evidence/spec002/T115/verification.md) follows them from a copper bypass on the R12 balcony to the first brass switch.

## What to look for

At Customs, follow the letter from the L1 stamp across the trolley to the two rollers. The loupe picks out the 51 end of the 4E 51 strip. A validated crossing impresses the seal. A temporary E02 bypass also leaves a loan tag in the clip. Neither operation sets the bench. Read the LINK aperture on the signal cage independently of the wiremap or optical measurement. The punch clock dates the current ticket. NEW also appears for a fresh failure. Changing the lead or starting another attempt makes prior observations OLD. A fresh reading takes the next ticket. The receiving trolley holds a letter once the receiver has seen a specimen on this bench, even if it rejected that copy.

At the Foundry, the little D and S sorts precede 08 00. The NQ tab belongs inside the 40-octet IPv4 packet. Count 6 + 6 + 2 + 40 + 6 + 4, from destination through FCS. The drummer marks time outside the 64-octet rule. PAD END shows just the last octet of the six-octet fill. Read the GIVEN and CALC banks down each column in capture order. On the nicked twin the last pad octet changes to 01 under the old seal. The receiver drops the letter into the basket. A later intact letter can leave a copy at the rollers while the reject stays in the basket. The comparison stamp still requires both records and the current passing physical checks.

At the Exchange, listen with your eyes. Follow the tongue of the live bell to the copy fan and A and B slips. B's learned port appears only after a B source. On the independent station-move plate, compare the physical p6 trolley with the B register. A destination lookup leaves B at p2. The next source observation moves that row to p6. The separate VLAN 20 drawer keeps its p3 slip. The Moth's bookmark backs up when the plate rewinds. The register clock shows the units digit after a step. The ageing plate loses a dynamic entry at its lifetime boundary while the FIXED clamp holds. Full readings, including every octet and the unreduced tick, remain in the keyboard instruments.

## Editing and export

[PR024](C02/PR024.blend) opens at its own bench camera. Inspect the comparator's folding stays, smoked windows and the shutters behind the mullion. Switch the visible collections to work on one reading. The [shared studio notes](heights.md) describe the materials, live bevels, registration and local axes. The 1200 × 540 drawing uses 60 units per metre. Keep the surveyed helper and registered camera together. The local pivot stays centred for reuse outside a room.

Run a read-only round trip from the repository root with Blender 5.2.1 LTS.

```sh
BL=/Applications/Blender.app/Contents/MacOS/Blender
"$BL" --background --factory-startup --disable-autoexec -noaudio -t 2 \
  --python-exit-code 1 --python assets-src/spec002/props/prop_studio.py -- C01-C03 --verify
```

Remove `--verify` to export edited native files and rebuild the batch index. In an isolated copy, `--make` **replaces the native files** using [C01_C03.py](C01_C03.py) and the shared [metalwork](metalwork.py). For an individual trial add `--only 24`. Export and verify the complete batch before review. The [loader](../../../src/ui/iron-props.ts) joins each centred model to its room socket. [The readings](../../../src/ui/workshop-props.ts) select the conditional groups without editing the ticket, journal or forwarding database.
