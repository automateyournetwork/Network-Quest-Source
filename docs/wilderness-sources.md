# The Endless Wilderness · project files

The [source index](../assets-src/wilderness-source-index.json) lists 2,252 files. The 540 delivered files in [the game](../public/assets/spec007) include room models, art, music, voices and effects. Some objects share the same model. The other 1,712 files include working projects, drawings, notes, the [Arcade cover](../assets-src/arcade/README.md) and scripts. The [credit record](../assets-src/spec007/credits.json) and the [three books](../src/manual/) travel with the game code. The credit record includes the file sizes and hashes of the printable downloads.

## Find a source

1. Open **Credits → Media credits and editable sources** in the game and search the Wilderness section by room number or file name.
2. Follow a source link to the media revision. For a packaged edition, the game's `release.json` gives its complete `codeRevision`. Use that revision for the matching program, books and corrections.
3. From the checkout root, check the distributed files without a network connection.

```sh
node tools/fetch-sources.mjs --verify --index assets-src/wilderness-source-index.json
```

For a missing file, use the fetcher with the index from the game checkout or archive. Supply an existing empty directory as the destination. The example retrieves the cover only.

```sh
node tools/fetch-sources.mjs --index assets-src/wilderness-source-index.json --dir ./sources --path assets-src/arcade/kit-and-castle.png
```

## Verify the copies

The [copy register](wilderness-copies.json) records the original and distributed hashes for 375 paths. Portable paths replace workstation references in 89 Blender projects and 23 PNGs. Production metadata is omitted in 262 image records. The reference export script checks the distributed copies. The reviewed models, image pixels and delivered audio are unchanged. The earlier [copy register](source-derivatives.json) covers the Underworld and Iron City.

The Wilderness audit checks the file set, all ten classes of game assets and the references actually used by the build. It verifies the media inputs against the copy register before using original identities for historic credit comparisons. Credits for the original books and the updated web access directions are verified separately. The original design references describe their period of development. Test records include the teaching cases, their locked answers, an extract of the model viewing instructions, a catalog and synthetic save samples. The public lock omits development history identifiers. The answer index records the corresponding lock digest. The case answers are unchanged.

```sh
npm run assets:verify -- --wilderness
python3 -IB tools/credit-register.py --committed
```

Review the [asset license](../LICENSE-ASSETS), [copyright notice](../NOTICE), [software licenses](../THIRD-PARTY-NOTICES.md) and the notices beside the files before reuse.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
