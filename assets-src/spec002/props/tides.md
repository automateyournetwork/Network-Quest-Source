# Tools on the waterfront

John Capobianco · Network Quest · December 12, 2026 · CC BY 4.0

The [allocation](C04-C06.json) pairs the 39 native assemblies with the files drawn in the three rooms. Each record names its room survey, camera, placement anchor, registered translation, drawing point, materials, editable components, engraved characters, triangle groups and two file digests. [Field views](../../../docs/evidence/spec002/T116/verification.md) show them with the inhabitants and the player’s controls.

## At the bench

Open a PR file under C04, C05 or C06 with scripts disabled. Use the named bench camera for close inspection. Switch to the room camera for the in-game projection. It is orthographic, 20 metres wide at 29° elevation. The camera sits in the instrument’s local frame. The room survey stays in the room file. Toggle the named collections to inspect the shutters individually.

[C04_C06.py](C04_C06.py) is the construction drawing. A metre spans 60 drawing units. The baseline runs at row 430 on a 1200 × 540 plate. A wall fitting takes a horizontal position, row and northing. A floor fitting takes a horizontal position, row and height. The capstan and the book use explicit seats. The room sockets remain fixed. [prop_studio.py](prop_studio.py) registers each seat against its existing socket, retains native layers and bevels and exports the evaluated surfaces with vertex colours. The room renderer groups these into body, contact and movable parts. Each mesh named with `_if_` is a mechanical state selected by the [reader](../../../src/ui/waterfront-props.ts) and the room’s original readout. The assembly has no authority to file a receipt, move a cable or send a letter.

To recheck every saved source from the project root with Blender 5.2.1 LTS, run the following with a clean working tree.

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --disable-autoexec -noaudio -t 2 \
  --python-exit-code 1 --python assets-src/spec002/props/prop_studio.py -- C04-C06 --verify
```

In a disposable copy replace `--verify` with `--make` to rebuild the native assemblies and the game models. It overwrites both sets and rewrites the index. Blender can write different native bytes on a new save. For one changed drawing, use `--make --only 58`, for example. Run again without the last flags to refresh the full index and then verify it. Review any changed gameplay views before accepting an updated index. The scripts are Apache-2.0. The models and lettering use original procedural geometry and the project’s [asset licence](../../../LICENSE-ASSETS).

## Reading the fittings

**Seal’s Quay, PR042–054.** The bell fits the existing float, the launch sits on the moored keel and the split letter fits around the live wax. Read the last decimal IPv4 octet at left and the last hexadecimal MAC octet at right. A blank envelope window can coexist with a filled IP window. A learned sender mapping and an earlier archive tab can coexist too. The archive never populates the slate. The roller above the seal belongs to a separate signed Courier Escort job. The IPv6 plate illustrates the neighbouring exhibit. Neither it nor the 86DD leaf reports another ARP transaction.

**District Dyers, PR055–066.** The west plate follows the key in the plugged jack. A sun carries 10 and a diamond carries 20. A cable move and a key exchange act independently. Changing either returns the east glass to two dashes. A zero is a measured absence. The desk semaphore follows a measured east desk copy. The handset and voice jack describe the separate Voice Finch example, whose workstation sends plain data and whose phone uses tagged voice.

**Tagbridge, PR067–080.** An unread end has no cut list or native number. The forked warning compares two readings even when no letter travelled. On a tagged span the left die shows the type, the press exposes the two tag control octets and the drum displays the twelve VID bits. The ruler compares length with ingress. The wheels respond to the observed FCS change. The falling gate marks the end that refused a crossing. Only a plain access copy inks the landing ticket. The press and the optional practice shuttle keep independent records.

These abbreviations supplement the full field values in Look, Use and the notebook. The existing readings, order ledger and crossing records supply all changing values.
