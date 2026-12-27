# Network Quest

One letter passes through three worlds. Repair a physical link in the Underworld, carry a frame through Iron City and find a route across the Endless Wilderness. You can start in any of the three worlds. The gateway you choose, the paths you prove and the promises you sign shape the journey home.

## Build and play from a public checkout

Use Node 26.13.1 with npm 11.20.0, PHP 8.4.28 with SQLite and sodium, Composer 2.11.3, Python 3.14 and Git. A full checkout includes the source art, recordings, music projects, models and three field guides. Some verification commands use earlier revisions in this independent history.

```sh
npm ci --ignore-scripts --no-fund --no-audit
composer --working-dir=server install --no-plugins --no-scripts
npm run check
npm run build
npm run dev:client
```

Open the loopback game URL printed by Vite. Guest play needs no provider keys. Progress in a guest tab lasts until you close or reload it. A configured account has **one save slot** for the whole adventure. Use disposable data for service tests and keep all provider configuration outside the checkout.

### Carry the letter

- **Walk** to a stop. **Look** for evidence, **Talk** to the people you meet and **Use** your tools. Open **Game → Controls** for keyboard and pointer directions in the current world. Open **Guides** to find your place in the books.
- At R12, a working repair opens the route to Threshold Customs. At C12, send the letter to the gateway, check the receipt and file the handover. A signed working route lets you cross the Outer Postern to W01.
- You can also start at W01 with a loaned letter. An independent start replaces the current adventure if you confirm. Choose **Resume** to keep your progress.

The hosted web edition offers the first three rooms of each world free and scenic visits beyond them. Level 3 is a separate one-time US$9.99 purchase before applicable tax. The Levels 1 and 2 bundle covers only those two levels. Sign-in, saving online and purchases require a separately configured service.

## Field guides and sources

The built game serves the three books at `manual/`, `manual/iron-city/` and `manual/wilderness/` under its game URL. **The walkthroughs contain complete solutions.**

| Volume | Walkthrough | Editable sources |
| --- | --- | --- |
| I · The Underworld | [Physical Layer FAQ](public/guides/network-quest-faq.txt) | [Underworld projects](docs/source-retrieval.md) |
| II · Iron City | [Data Link FAQ](public/guides/iron-city-faq.txt) | [Iron City projects](docs/iron-city-sources.md) |
| III · The Endless Wilderness | [Network Layer FAQ](public/guides/wilderness/faq.txt) | [Wilderness projects](docs/wilderness-sources.md) |

[The Kit and the Castle](assets-src/arcade/README.md) is the Arcade cover. The in-game register links artwork and recordings to their editable sources. See the [media register](public/credits/media.html), [software notices](public/credits/notices.txt), [reuse terms](docs/licenses.md), [code license](LICENSE), [asset license](LICENSE-ASSETS), [notice](NOTICE), [third-party terms](THIRD-PARTY-NOTICES.md) and [contribution guide](CONTRIBUTING.md).

## Verify the distribution

```sh
npm run test:domain -- --maxWorkers=4 --testTimeout=30000
npm run test:api
npm run assets:verify -- --mode release
npm run assets:verify -- --wilderness
node tools/fetch-sources.mjs --verify
node tools/fetch-sources.mjs --verify --index assets-src/iron-city-source-index.json
node tools/fetch-sources.mjs --verify --index assets-src/wilderness-source-index.json
python3 -IB tools/credit-register.py --committed
node tools/verify-credit-bundle.mjs
```

The test suite uses PHP CLI, Poppler utilities and the installed development dependencies. Keep Composer 2.11.3 on your path, or set `NQ_TEST_COMPOSER_PHAR` and `NQ_COMPOSER_PHAR` to the absolute path of your verified Composer PHAR. Set `NQ_PHP_BIN` if your default PHP differs. For an offline run, use the Composer cache populated by the install step in `COMPOSER_CACHE_DIR`. Browser journeys also use the Playwright browsers, OpenSSL and NSS certutil. The build runs in a nested game path by default. See [build and service integration](release/INTEGRATION.md) for the archive and [recovery procedures](docs/operations.md) for backup and rollback.

This repository has its own public history. It contains game source, build inputs and selected test records. The site, service configuration, operator records and player data are separate. The [earlier distribution register](docs/source-derivatives.json) and [Wilderness register](docs/wilderness-copies.json) record portable copies. The [earlier production notes](docs/production-notes.html) preserve their contemporary references, including references to internal review material. The [earlier service fixtures](tests/prior-services/manifest.json) support migration and recovery testing.

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
