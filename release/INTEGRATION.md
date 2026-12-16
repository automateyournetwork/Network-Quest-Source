# Network Quest web package · The Underworld and Iron City

The package contains the browser game, its dedicated PHP service and locked production dependencies. The release ID in the nested `release.json` identifies a candidate build. The manifest records the exact game and service Git commit, editable media revision, API and stored data compatibility, both dependency locks, client build digest and packaging recipe digest.

## Build and inspect

Use the reviewed Git checkout, Node 26.13.1 with npm 11.20.0, PHP 8.4 with the extensions in the service lock, Composer 2.11.3, Git, Python 3.11+ and sufficient temporary disk space for a second checkout. Install the locked root npm dependencies with `npm ci` before running the packager. The packager builds from a detached checkout of the requested commit and installs production PHP dependencies in a new directory. `--ref` defaults to HEAD. Package files and their SHA-256 sidecars default to `.local/releases/`. To build the default edition, run the following command.

```sh
npm run package:release -- --ref HEAD --out .local/releases
```

Set `NQ_PHP_BIN` and `NQ_COMPOSER_PHAR` to absolute executable and PHAR paths if Composer is outside PATH. `npm_config_cache` and `COMPOSER_CACHE_DIR` can point to populated public dependency caches. `npm_config_offline=true` and `COMPOSER_DISABLE_NETWORK=1` build with those caches offline. Choose a different game prefix with `--game-base /nested/game/`. The client, PHP route and both callback URLs use the same prefix.

## Build the commercial web candidate

Select the exact commercial revision and build it explicitly with the web edition enabled.

```sh
npm run package:release -- --edition commercial-web --ref "$revision" --out .local/releases
```

Manifest version 2 identifies the web edition, expected save generation and SHA-256 of each commerce migration in installation order. The commercial client opens the three-room preview at the ordinary game URL. The standard build remains available for prelaunch use. Each package includes the checkout logo and episode illustration when its source revision provides them. Extract the candidate into a private directory, verify it with `python3 tools/release-archive.py verify .` and exercise the extracted game with disposable accounts.

The combined campaign has five game migrations and eight separately checksummed web migrations. Follow the [campaign upgrade sequence](#campaign-service-parts-level-2-account-saves). Preserve generation 1 in both the SQLite file and the private configuration field `episodeOneLaunchGeneration`. The existing site has already had its one-time reset. Never repeat it, replace an existing slot or change a generation number to pass a check.

Keep staging on isolated loopback HTTPS with dedicated test accounts and a sandbox-only integration. Keep all operator credentials, backups and the independent deletion ledger outside the release. Use the five-offer table below for commercial verification. Packaging does not authorize an upload, public release, real payment or configuration change.

Verify the archive sidecar against the checksum received through the release channel. Extract the archive into a new directory with `tar -xzf "$ARCHIVE" -C "$EMPTY_DIRECTORY"`. From the extraction root, `python3 tools/release-archive.py verify .` checks every regular file, the complete path set and the absence of symlinks. The checksum list covers the static game and private code, source retrieval files, notices and this guide. SHA-256 detects differences from the trusted release. Review the gates and rollback evidence before activating a build.

## Place the game

For the default routes, the only directory tree to expose is `public/arcade/play/network-quest/` at `/arcade/play/network-quest/`. Everything else stays outside every document root. The API front controller loads the private PHP entry using the extracted layout. If the webroot is physically separate, configure the trusted PHP process variable `NQ_PACKAGE_ROOT` with the absolute private extraction root. Keep the entire release-private `private/server` and `private/specs` trees together. The save validator resolves its schema relative to the service directory.

The game-local `.htaccess` requires Apache-compatible rewrite rules, DirectoryIndex and disabled indexes and MultiViews. Every request under `api/v1` must reach the supplied PHP entry with its original URI and method, including both provider callbacks. Enable equivalent rules on other supported servers and verify them in staging. Check Content-Type for each served format.

| Extension | Expected media type |
|---|---|
| html | text/html |
| js | text/javascript or application/javascript |
| css | text/css |
| json | application/json |
| txt | text/plain |
| pdf | application/pdf |
| glb | model/gltf-binary |
| mp3 | audio/mpeg |
| jpg | image/jpeg |
| png | image/png |
| webp | image/webp |
| svg | image/svg+xml |

Verify both PDF responses, byte ranges, and the two plain-text FAQs. Revalidate the shell, release manifest and stable media names on use. Only the fingerprinted JS/CSS names can be cached immutably. Enable mod_headers or implement equivalent response headers. The HTML policy permits same-origin scripts, local media/texture blobs and inline layout styles. OAuth opens a separate window and navigates it to the provider. PHP owns callback-page script policy. Preserve the PHP service's no-store and cookie headers on every API response. Use HTTPS throughout. Limit the website detail entry to a link to the nested game and the integration changes to this game's paths.

## Connect the private service

The archive includes the operator's recovery controller under `tools/operations/recovery-case.py`. Keep it outside the webroot with the private service. The operations guide describes how to issue a recovery case, check its deadline, restore an eligible archive and reclaim the working copy. [Recovery operations](../docs/operations.md)

The service requires the reviewed LiteSpeed HTTPS request boundary in production, PHP 8.4, PDO SQLite and the extensions listed in `private/server/composer.json`. Supply `NQ_CONFIG_FILE` pointing to private JSON conforming to `private/server/config.example.json`, and `NQ_DOCUMENT_ROOTS_JSON` containing every canonical absolute webroot. The configuration is a single-link mode-0600 file in a private mode-0700 directory. Set origin, game path, callback URLs, separate Google/GitHub credentials and a random 32-byte base64url rate key. Use separate mode-0700 data, configuration and ledger directories outside all webroots. Supply the actual rollback roots, reviewed backup lifetime and restoration handling window. Keep the deletion ledger and its lock outside all rollback sets. Use `NQ_REQUEST_LOG_DIR` only for a dedicated, protected metadata directory.

With first-time operator provisioning, explicitly open the dedicated game file through `NetworkQuest\Database::open($path, $documentRoots)` and call `migrate()`. For a new independent deletion ledger, exclusively create empty mode-0600 ledger and sibling .lock files and call `NetworkQuest\DeletionLedger::initialize($file, $documentRoots, $rollbackRoots, $policy)` with the reviewed DeletionRetentionPolicy. Load the classes from `private/server/src/Application.php`. A service request never provisions or migrates storage. Preserve existing data on upgrades. The original two game migrations prepare schema 2. The combined service requires the campaign sequence below and the independent version-1 deletion ledger. The v1 API accepts the existing Level 1 format and the integrated service also supports two-realm save schema 2. Earlier saves can migrate in memory. A player must use the regular conditional save path to replace an existing slot.

Set up encrypted application and independent ledger backups, keys, monitoring, write drain, restore tests and planned rollback using the supplied operations guide and `private/server/bin/{backup,restore}.php`. Keep private state and keys out of both release directories and package archives. Public provider and host validation belongs to the staged candidate. [Operational commands](../docs/operations.md)

## Five commercial web offers

Each offer has one active, operator-verified, one-time USD Price before any applicable tax. Both the product and its Price must match the approved catalog. A store can contain other prices. Bind only the verified one for each offer.

| Required existing ownership | SKU | Price | Grants |
|---|---|---:|---|
| Neither | NQ-EP01 | US$4.99 | Level 1 |
| Neither | NQ-EP02 | US$6.99 | Level 2 |
| Neither | NQ-BUNDLE-EP01-EP02 | US$10.78 | Both |
| Level 1 only | NQ-EP02-UPGRADE | US$5.79 | Level 2 |
| Level 2 only | NQ-EP01-UPGRADE | US$3.79 | Level 1 |

Either upgrade after the corresponding single totals US$10.78 before tax. Two independent full-price payments total US$11.98. Recheck the first grant before starting a second order. Compare subtotal, automatic tax, displayed and ledger totals, refunds and signed events for every offer. Verify the merchant’s intended no-collection behavior separately from tests with active tax registrations. Hold on a mismatch. Keep the browser, providers, identity and server order bound to one verified account throughout checkout.

Support accepts full refund requests within seven days. Compare the full tax-inclusive refund with the original charge. The service responds to provider events independently of that support window. Reversing a purchase removes only its funding. A bundle funds both levels and each upgrade funds one. Preserve independent grants, account progress, signed choices, event history and order identifiers. Verify open, won and lost disputes with disposable payments. Require separate authorization for each live action. Use the [commercial checks](../specs/003-layer-one-monetization/quickstart.md) and [recovery procedure](../docs/operations.md) with the private runbook for your own installation.

## Player guides

A Spec001a checkout builds the manual, ASCII FAQ, Titan’s printable PDF and illustrated room and instrument plates beneath the game path. All files under `guides/` must match the checkout byte for byte. The inspection bench reads the same three prop GLBs as the game. The editable artwork, generators and provenance are in `assets-src/spec001a/` at the package’s code revision.

In the extracted candidate, open **Guides** from an adventure, follow the current room into its atlas entry, open the foldout and check the FAQ in its own tab. Return to the original notebook and check its contents. Open **The inspection bench** from Contents to check the instrument plates and rotation. Owner review of the local build precedes packaging for public activation.

### Both volumes

A checkout that contains the Iron City volume adds `manual/iron-city/`, `guides/iron-city-faq.txt`, `guides/iron-city-field-sheet.pdf` (two Letter landscape pages), the 12 atlas plates and 12 thumbnails in `guides/iron-city/`, the three bench stills in `guides/iron-city/bench/` and the registered Iron City media beneath `assets/spec002/`, including the bench models `props/C03/PR026.glb`, `props/C06/PR067.glb` and `props/C09/PR105.glb`. `release.json` then carries an `inventory` of 36 files (`volumes`, `faq`, `pdf`, `bench`, `atlas`) with path, SHA-256 and size, relative to the game path, and `hashes.inventory` binds that list into the release identity. The atlas, still and model digests must equal the checked-in guide registers. After extraction, `node tools/package-release.mjs --verify-inventory "$EMPTY_DIRECTORY"` rehashes every listed file in addition to the archive-wide check above (add `--game-base` for a non-default prefix).

When that inventory is present the packager also names the release as the two-realm campaign. `release.json` gains `campaign` (`network-quest-underworld-iron-city`, realms `spec001` and `spec002`), the release ID begins `spec002-2.0.0-` instead of `spec001-1.0.0-`, and the archive is `network-quest-spec002-2.0.0-<revision>-<build>.tar.gz`. The campaign id also feeds the identity digest. A game-only checkout keeps the Spec001 name and digest, and `episode` stays `spec001` because the save schema, API and content versions are unchanged.

## Campaign service parts (Level 2 account saves)

The release manifest identifies three additional game migrations, campaign policy, campaign schema and `database.campaignCurrent` at 5. Keep the matching PHP service, generated policies and schemas together. The web ledger includes eight migrations named `004_web_orders.sql` through `011_web_reverse_upgrade.sql`. The web and game files with the same leading number belong to separate ledgers. Never apply a combined alphabetical sequence.

1. Drain writes and verify an encrypted game backup paired with the independently retained deletion ledger. Check integrity, foreign keys, both lists of migration digests and generation. Record counts and the last reconciled payment event. Stop on an unknown starting state.
2. For the existing generation-one Level 1 store at game 2 and web 6, use the package’s `Database::migrate()` without arguments to check game migrations 1 and 2 and advance the independent web ledger to 8. Verify both histories again. For a previously migrated game 5 store, use `Database::migrateWeb()` for outstanding web migrations only. Never call the argument-less game method over a campaign store.
3. For the game 2 upgrade, use reviewed campaign code under the write drain. Pass the packaged game SQL contents to `Database::migrate($sql)` as an integer-keyed array starting at 1. First check the reader through 4, then extend through 5 to enable campaign writes. The files in order are `001_game.sql`, `002_delete_reauth.sql`, `003_campaign_parts.sql`, `004_city_choices.sql` and `005_city_observation_freshness.sql`. Preserve old saves, orders, disputes, receipts, events and deletion markers.
4. Confirm game 5, web 8 and generation 1. Verify the separate reverse-upgrade binding `stripeEpisodeOneUpgradePriceId`, the other four prices, both callbacks, the webhook, recovery and save compatibility before admitting traffic. An HTTP request cannot provision storage.
5. On failure keep writes drained. A previous service may reject the new ledgers. Use a compatible service or perform the rehearsed recovery with newer writes, deletions and payments reconciled. Never overwrite a newer purchase or slot by switching back to an older database.

## Source and attribution

The game serves the media register and complete software notices at `credits/media.html` and `credits/notices.txt` under its game path. Original materials retain the root LICENSE, LICENSE-ASSETS and NOTICE. From the extraction root, use `node tools/fetch-sources.mjs --list` to list the index, and `node tools/fetch-sources.mjs --dir DIRECTORY` to retrieve the independently versioned media sources into an existing directory. A repeat using `--verify` rehashes the files offline. Use the repository and media commit in the release manifest for the public sources and revision-specific rights records. See [both indexed source sets](../docs/iron-city-sources.md). Check anonymous retrieval independently before public release. The client parity hash includes Vite's private build manifest, distributed as `metadata/vite-manifest.json`. [Retrieval instructions](../docs/source-retrieval.md)

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
