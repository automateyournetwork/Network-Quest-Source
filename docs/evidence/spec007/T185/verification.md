# Turning the three header models

**For T204: how far each may turn.** The light is painted into the colours for
one camera, so it turns with the model.

- **IPv4.** Keep the camera in front and turn `W24_ipv4_barrel`. A full circle
  works. The TTL, Protocol and Checksum row and the Flags row look dimmer but
  their pips still read.
- **MPLS.** `W24_mpls_stack` can turn a full circle. Label is on the far side
  at rest and is the darkest field, with light pips.
- **IPv6.** Keep the camera's yaw between −30° and +60°, where positive moves
  the camera toward the model's right. The back has no fields. At −45° the first
  extension header's Next Header is hidden. At +60° about a third of the base
  Next Header remains. Lift a field out to name it.

Copyright 2026 John Capobianco and contributors. SPDX-License-Identifier: CC-BY-4.0.
