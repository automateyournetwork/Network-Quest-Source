# The last crossing

John Capobianco · Network Quest · December 12, 2026 · Original Codex-assisted Blender models and drawings, CC BY 4.0 · Scripts, Apache-2.0

A local letter has three stopping places. The ferry may carry it across. A repaired jack may let the messenger hear back. At the frontier, the Postmistress can stamp only the delivery that Alder saw. Each bench has its own mechanical vocabulary for those distinctions.

The [31 construction records](C10-C12.json) give the drawing point, anchor, camera and two file digests for every prop. The [field guide](../../../docs/evidence/spec002/T118/instruments.html) locates each one in a playable room. Its outlines enclose the travel of all shutters. The body, moving details and soft floor contact count together as one item. None of the existing room scenery, residents or travel signs enters this count.

## Chain Ferry · PR120–PR131

The hanging M1 bridle and M2 brake follow carrier. The pawl by M1 can engage even when the shared minimum keeps Po7 down. The manifest tubes share a single collar, and a dark pocket above the common gauge shows the minimum only after Read Po7. Separate letter drums give Dock and Quay mode. The wire basket has a numbered flap for each carrying member.

After Send F1–F3, the brass wheel shows which member carried **F1** out of Dock. A dash means no copy left. The sailcloth counts **all three marks at Quay**. Try [desk offline](../../../docs/evidence/spec002/T118/instruments.html#desk-offline). The sail shows three while the desk shows zero. Compare [below minimum](../../../docs/evidence/spec002/T118/instruments.html#below-minimum). The drum still has one eligible link and the sail shows zero.

The ribbed case next to the Diver is a separate optical ticket. Its paper rises on a meter observation and retires with that ticket. The oak landing points toward the Hall exit.

## Hall of Echoes · PR132–PR142

The silver mirror and tabbed docket respond to admission. The engraved turntable follows the messenger's port and VLAN. A bad request can give C5 one copy and the ARP lamp a cross. Change the jack and the counter returns to a question mark. The check and the zero require the retest. A second lamp records the Span crew's completed loss rehearsal. The Courier can finish with just the first lamp.

The packet marked C03 points back to the Exchange. The tied file identifies the inspector's P command. Neither paper asserts an investigation. The closure lever and key tongue stay open through the warning. A signature closes both, removes the witness and stamps the platen. Only [E3](../../../docs/evidence/spec002/T118/instruments.html#courier-closed-closed) lowers the striped barrier. The arms fold around the Messenger lettering.

## Wilderness Postern · PR143–PR150

The sleeve on the existing stamp spindle carries a local receipt window. The cut-glass inkstand and vanes complete the existing quill, leaving the case notebook as the writing surface. The arrow in the right pigeonhole follows the letter from the upper slot to the lower slot on filing. The packet window keeps the supplied remote IPv4 address while a service order is current. In shutdown the window carries a red bar. The archive wheel turns to the current signed ending, keeping the old rolls at rest.

The mural’s road ends at a question. A small wicket bears the same stop in every outcome, even with local service. The return arrow points to the Hall.

## Bench and export

Open any native master in Blender 5.2.1 LTS. The initial camera is the close bench. The second orthographic camera carries the corresponding room name and the room's 20 m width. Its origin and the empty socket are translated into the prop's local frame. The room assembly restores the registered location using that socket and the exported offset. The editable conditional collections show one possible assembly at rest. The game selects the visible groups from the inspected station on each refresh.

[C10_C12.py](C10_C12.py) uses the shared [metalwork](metalwork.py) and [studio](prop_studio.py). The masters retain separate components, bevel modifiers and materials. The export evaluates the bevels and bakes the material colors into indexed meshes, grouped by the visibility of the part. No external image, font, linked library or embedded script is needed. From the repository root, the following read-only check reopens each master, compares a fresh export byte for byte and reimports the shipping geometry.

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
  --disable-autoexec -noaudio -t 2 --python-exit-code 1 \
  --python assets-src/spec002/props/prop_studio.py -- C10-C12 --verify
```

Use `--make` in a private copy to draw new masters and regenerate the batch. This replaces saved sources, including any hand edits. Preserve the reviewed native files for exact source hashes. Check the resulting GLBs and gameplay again after a change.
