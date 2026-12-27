# The Kit and the Castle

Network Quest · December 26, 2026 · John Capobianco and contributors

This is the dedicated main Arcade listing picture. The card shows the Apprentice’s inspection kit and the castle beyond the bridge. The commissioned 16-bit style refers to the illustration. The original game, room plates and catalog measurements keep their own art. This file is separate from in-game and guide exports.

The [unmodified original](kit-and-castle.png) came from OpenAI image generation with [this prompt](kit-and-castle.prompt.txt). Reference images in order were the Apprentice, Photon, the power and link lamps, and the Physical Layer cover. Only the web format is different in the [site file](kit-and-castle.webp). The [source register](art.sha256) uses paths relative to the repository root. The image has no text or added marks. The HTML supplies the title and alternative description.

For the project’s prior review of OpenAI image-generation terms, see the [December 12 tool terms](../spec002/images/canopy/NOTICE.md#tool-terms-reviewed-december-12). This December 26 illustration is credited separately from the game art.

Rebuild the delivery file with the installed WebP encoder from the project root.

```sh
cwebp -quiet -m 6 -sharp_yuv -q 96 assets-src/arcade/kit-and-castle.png -o assets-src/arcade/kit-and-castle.webp
shasum -a 256 -c assets-src/arcade/art.sha256
```

Copyright 2026 John Capobianco. CC BY 4.0 to the extent the project controls the rights. See [LICENSE-ASSETS](../../LICENSE-ASSETS).
