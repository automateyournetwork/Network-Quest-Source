# Network Quest

Explore the Physical Layer in the Underworld and the Data Link Layer in Iron City. This distribution contains the browser game, PHP service, guides, source art and audio, licenses and development tests. The web service uses a single account slot. Use disposable data on a development machine.

## Build and play from a public checkout

Use Node 26.13.1 with npm 11.20.0, PHP 8.4 with SQLite and sodium, Composer 2.11.3, Python 3.14 and Git. Start from a full checkout so Git can resolve the media versions used by both guides. No provider credentials are needed for a guest build.

```sh
npm ci --ignore-scripts --no-fund --no-audit
composer --working-dir=server install --no-plugins --no-scripts
npm run check
npm run build
npm run dev:client
```

Open the loopback address printed by Vite. Guest play runs from the client. Sign-in, cloud saves and purchases require a separately configured service. Keep any such configuration outside the source tree. Never use live payment credentials in a test installation.

## Verify the distribution

```sh
npm run test:domain
npm run test:api
npm run assets:verify -- --mode release
node tools/fetch-sources.mjs --verify
node tools/fetch-sources.mjs --verify --index assets-src/iron-city-source-index.json
python3 tools/credit-register.py --committed
```

The full source edition keeps the two levels' production and review hashes intact. The [distribution record](docs/source-derivatives.json) binds the original and distributed identities of 416 files. Portable paths replace local folders in 370 Blender projects, 39 PNGs and three audio records. Four license notices name the independent source repository. Model data, image pixels, mixes, gameplay and license terms are unchanged. The authors' historical reviews apply to the originals. The two indexes verify the actual distribution bytes.

The accompanying history starts with a separate snapshot. It excludes private development history, personal settings, hosted infrastructure, real account data and the closed website. It includes a standalone copy of the Iron City reference cases. The recovery tests use only the [selected historical service inputs](tests/prior-services/manifest.json) from the two earlier revisions, with the original file identities preserved. The private G5 gate record and its internal link test remain with the original development history.

Open the [production notes directory](docs/production-notes.html) in a browser from the full checkout. It locates technical references from both sets of notes and marks private records. Historical documents preserve their original citations. Use the indexes and credits below to verify the released sources.

## Media, contributions and service

- [Underworld sources](docs/source-retrieval.md) and [Iron City sources](docs/iron-city-sources.md)
- [Credits](public/credits/media.html), [reuse](docs/licenses.md) and [contributions](CONTRIBUTING.md)
- [Code license](LICENSE), [asset license](LICENSE-ASSETS), [notice](NOTICE) and [third-party terms](THIRD-PARTY-NOTICES.md)
- [Build and service integration](release/INTEGRATION.md) and [recovery procedures](docs/operations.md)

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
