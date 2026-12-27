# Network Quest web package · The Underworld, Iron City and Endless Wilderness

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

The combined campaign has six game migrations and nine separately checksummed web migrations. Follow the [campaign upgrade sequence](#three-world-account-saves). Preserve generation 1 in both the SQLite file and the private configuration field `episodeOneLaunchGeneration`. The existing site has already had its one-time reset. Never repeat it, replace an existing slot or change a generation number to pass a check.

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

Verify every PDF response, byte ranges, and the plain-text FAQs in the [guide inventory](#player-guides). Revalidate the shell, release manifest and stable media names on use. Only the fingerprinted JS/CSS names can be cached immutably. Enable mod_headers or implement equivalent response headers. The HTML policy permits same-origin scripts, local media/texture blobs and inline layout styles. OAuth opens a separate window and navigates it to the provider. PHP owns callback-page script policy. Preserve the PHP service's no-store and cookie headers on every API response. Use HTTPS throughout. Limit the website detail entry to a link to the nested game and the integration changes to this game's paths.

## Connect the private service

The archive includes the operator's recovery controller under `tools/operations/recovery-case.py`. Keep it outside the webroot with the private service. The operations guide describes how to issue a recovery case, check its deadline, restore an eligible archive and reclaim the working copy. [Recovery operations](../docs/operations.md)

The service requires the reviewed LiteSpeed HTTPS request boundary in production, PHP 8.4, PDO SQLite and the extensions listed in `private/server/composer.json`. Supply `NQ_CONFIG_FILE` pointing to private JSON conforming to `private/server/config.example.json`, and `NQ_DOCUMENT_ROOTS_JSON` containing every canonical absolute webroot. The configuration is a single-link mode-0600 file in a private mode-0700 directory. Set origin, game path, callback URLs, separate Google/GitHub credentials and a random 32-byte base64url rate key. Use separate mode-0700 data, configuration and ledger directories outside all webroots. Supply the actual rollback roots, reviewed backup lifetime and restoration handling window. Keep the deletion ledger and its lock outside all rollback sets. Use `NQ_REQUEST_LOG_DIR` only for a dedicated, protected metadata directory.

With first-time operator provisioning, explicitly open the dedicated game file through `NetworkQuest\Database::open($path, $documentRoots)` and call `migrate()`. For a new independent deletion ledger, exclusively create empty mode-0600 ledger and sibling .lock files and call `NetworkQuest\DeletionLedger::initialize($file, $documentRoots, $rollbackRoots, $policy)` with the reviewed DeletionRetentionPolicy. Load the classes from `private/server/src/Application.php`. A service request never provisions or migrates storage. Preserve existing data on upgrades. The original two game migrations prepare schema 2. The combined service requires the campaign sequence below and the independent version-1 deletion ledger. The v1 API accepts the existing Level 1 format and the integrated service also supports two-realm save schema 2. Earlier saves can migrate in memory. A player must use the regular conditional save path to replace an existing slot.

Set up encrypted application and independent ledger backups, keys, monitoring, write drain, restore tests and planned rollback using the supplied operations guide and `private/server/bin/{backup,restore}.php`. Keep private state and keys out of both release directories and package archives. Public provider and host validation belongs to the staged candidate. [Operational commands](../docs/operations.md)

## Six commercial web offers

Each offer has one active, operator-verified, one-time USD Price before any applicable tax. Both the product and its Price must match the approved catalog. A store can contain other prices. Bind only the verified one for each offer.

| Required existing ownership | SKU | Price | Grants |
|---|---|---:|---|
| Neither 1 nor 2 | NQ-EP01 | US$4.99 | Level 1 |
| Neither 1 nor 2 | NQ-EP02 | US$6.99 | Level 2 |
| Neither 1 nor 2 | NQ-BUNDLE-EP01-EP02 | US$10.78 | Levels 1 and 2 |
| Level 1 without 2 | NQ-EP02-UPGRADE | US$5.79 | Level 2 |
| Level 2 without 1 | NQ-EP01-UPGRADE | US$3.79 | Level 1 |
| No Level 3 | NQ-EP03 | US$9.99 | Level 3 only |

Level 3 has no bundle or upgrade requirement. Its first three rooms and W03 loan station are free. W04 through W24 are scenic without access. Configure `stripeEpisodeThreePriceId` with the independent `nq_ep03_usd` Price. The server checks the expanded Product, USD amount and tax behavior. The updated client asks for the six-offer catalog with `X-Quest-Levels: 3`. Earlier clients receive their five-offer response. This header only selects the response format.

Either upgrade after the corresponding single totals US$10.78 before tax. Two independent full-price payments total US$11.98. Recheck the first grant before starting a second order. Compare subtotal, automatic tax, displayed and ledger totals, refunds and signed events for every offer. Verify the merchant’s intended no-collection behavior separately from tests with active tax registrations. Hold on a mismatch. Keep the browser, providers, identity and server order bound to one verified account throughout checkout.

Support accepts full refund requests within seven days. Compare the full tax-inclusive refund with the original charge. The service responds to provider events independently of that support window. Reversing a purchase removes only its funding. A bundle funds both levels and each upgrade funds one. Preserve independent grants, account progress, signed choices, event history and order identifiers. Verify open, won and lost disputes with disposable payments. Require separate authorization for each live action. Use the [commercial checks](../specs/003-layer-one-monetization/quickstart.md) and [recovery procedure](../docs/operations.md) with the private runbook for your own installation.

## Player guides

A Spec001a checkout builds the manual, ASCII FAQ, Titan’s printable PDF and illustrated room and instrument plates beneath the game path. All files under `guides/` must match the checkout byte for byte. The inspection bench reads the same three prop GLBs as the game. The editable artwork, generators and provenance are in `assets-src/spec001a/` at the package’s code revision.

In the extracted candidate, open **Guides** from an adventure, follow the current room into its atlas entry, open the foldout and check the FAQ in its own tab. Return to the original notebook and check its contents. Open **The inspection bench** from Contents to check the instrument plates and rotation. Owner review of the local build precedes packaging for public activation.

### Earlier two-volume packages

A checkout that contains the Iron City volume adds `manual/iron-city/`, `guides/iron-city-faq.txt`, `guides/iron-city-field-sheet.pdf` (two Letter landscape pages), the 12 atlas plates and 12 thumbnails in `guides/iron-city/`, the three bench stills in `guides/iron-city/bench/` and the registered Iron City media beneath `assets/spec002/`, including the bench models `props/C03/PR026.glb`, `props/C06/PR067.glb` and `props/C09/PR105.glb`. `release.json` then carries an `inventory` of 36 files (`volumes`, `faq`, `pdf`, `bench`, `atlas`) with path, SHA-256 and size, relative to the game path, and `hashes.inventory` binds that list into the release identity. The atlas, still and model digests must equal the checked-in guide registers. After extraction, `node tools/package-release.mjs --verify-inventory "$EMPTY_DIRECTORY"` rehashes every listed file in addition to the archive-wide check above (add `--game-base` for a non-default prefix).

When that inventory is present the packager also names the release as the two-realm campaign. `release.json` gains `campaign` (`network-quest-underworld-iron-city`, realms `spec001` and `spec002`), the release ID begins `spec002-2.0.0-` instead of `spec001-1.0.0-`, and the archive is `network-quest-spec002-2.0.0-<revision>-<build>.tar.gz`. The campaign id also feeds the identity digest. A game-only checkout keeps the Spec001 name and digest, and `episode` stays `spec001` because the save schema, API and content versions are unchanged.

### Three-volume edition

The ordinary combined build also includes `manual/wilderness/`, its room bookmarks such as `#atlas/W21`, and three downloads in `guides/wilderness/`. Use `faq.txt` for the walkthrough and worksheet keys WS01–06, `route-ticket.pdf` for the map and return ticket, and `worksheets.pdf` for the exercises. The city reader uses `guides/combined/iron-city/C12-{plate,thumbnail}.webp` and `guides/combined/iron-city-field-sheet.pdf`. Keep both earlier C12 images and the earlier sheet at their original URLs.

This package uses the prefix `spec007-3.0.0-` and identifies the three realms in `campaign`. Its 144 entries cover three HTML readers, three FAQs, five PDFs, nine pairs of inspection models and stills, 49 pairs of room plates and thumbnails including both Postern versions, and 17 illustrations. The `illustrations` group includes all three covers, the thirteen Wilderness openers and the original Canopy preview. The packager binds all 135 guide files and the 540 Wilderness media files to the credited edition. Verify a fresh extraction from the development root with the pinned toolchain.

```sh
node tools/package-release.mjs --verify-inventory "$EMPTY_DIRECTORY" --game-base /arcade/play/network-quest/
node tests/release/smoke-package.mjs "$EMPTY_DIRECTORY" /arcade/play/network-quest/
```

The `source-included` record points to the game repository. Check out the manifest's exact `codeRevision` for all three levels and consult `credits/media.html#field-guides`. Keep sources, build tools and private service files outside the document root.

## Three-world account saves

Keep the packaged PHP service, policies, schemas and migrations together. Version 6 of the game ledger adds multipart schema 3 and the Wilderness decision records. The separate web ledger now ends with step 9, `012_web_wilderness.sql`. The deletion ledger remains version 1.

1. Drain writes, take encrypted game and ledger backups and verify both independently. Record migration checksums, generation, integrity, foreign keys, order state and the existing slot and receipt digests. Stop on an unknown starting state.
2. On the existing generation-one two-world store, check game 5 and web 8. Use the issued `Database::migrateWeb()` to install web 9. Supply `Database::migrate($sql)` with files 001–005 unchanged and `wilderness/006_issued.sql` as the sixth entry in an integer-keyed array starting at 1. Each method runs its own transaction. No HTTP request can run a migration. Never use the local fixture chain or change an earlier checksum.
3. With writes still drained, verify game 6, web 9, generation 1, all earlier slot bytes and receipts, order state, foreign keys and integrity. Install the new recovery command and a compatible reader before any new writer. Use private `wildernessRollout` value `read` on the issued chain. This permits authenticated reads of snapshots and decision overlays, including after an access change. Only earlier saves can be written. Check that an earlier client cannot replace a v3 slot. The default `off` expects the earlier game schema and is inappropriate after migration.
4. After both provider restores, staged service checks and a rollback rehearsal, select `write` on the same service. Verify all six offer bindings, updated guides, active webhooks and recovery commands. An old slot upgrades only on the player's explicit Save. Opening an earlier adventure, signing in or signing a choice does not upgrade the save.
5. For rollback after any v3 write, keep the compatible reader and service, switch back to `read` and hold new Level 3 purchases. Continue handling existing payment and reversal events. Retain the current database and every newer account, purchase, deletion, choice and receipt. Reconcile any encrypted recovery image with the independent ledger and live records before promotion. Never point an older writer at a new slot.

## Source and attribution

The game serves the media register and complete software notices at `credits/media.html` and `credits/notices.txt` under its game path. Original materials retain the root LICENSE, LICENSE-ASSETS and NOTICE. From the extraction root, use `node tools/fetch-sources.mjs --list` to list the index, and `node tools/fetch-sources.mjs --dir DIRECTORY` to retrieve the independently versioned media sources into an existing directory. A repeat using `--verify` rehashes the files offline. Use the repository and media commit in the release manifest for the public sources and revision-specific rights records. See [both indexed source sets](../docs/iron-city-sources.md). Check anonymous retrieval independently before public release. The client parity hash includes Vite's private build manifest, distributed as `metadata/vite-manifest.json`. [Retrieval instructions](../docs/source-retrieval.md)

Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
