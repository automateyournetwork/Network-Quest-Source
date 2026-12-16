# Reusing Network Quest

Credit Network Quest, John Capobianco and the creators named on the files you use. Preserve the project URL, the applicable notices and the license texts, and identify changes. The [contribution terms](../CONTRIBUTING.md) and [media credits](../public/credits/media.html) identify the separate licenses and third-party materials. Original code and build scripts use Apache-2.0. Original writing, documents and media use CC BY 4.0 to the extent the project controls the rights. Third-party licenses still apply. Generation records describe the tools used and the recorded inputs. No claim of exclusivity is made for machine-generated output.

## Verify the registers

After [installing the locked dependencies](../README.md#build-and-play-from-a-public-checkout), run the following checks in the final checkout.

```sh
python3 tools/credit-register.py --committed
node tools/verify-credit-bundle.mjs
```

Read both [source indexes](source-retrieval.md) and the [Iron City guide](iron-city-sources.md) with the [derivative records](source-derivatives.json). Match each source's distribution hash and byte count before consulting its original production or review hashes. See the [software notices](../public/credits/notices.txt) and [dependencies](../licenses/DEPENDENCIES.md) for redistribution.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
