# Network Quest backup and recovery operations

The PHP tools protect the game database and its separate deletion ledger. Use disposable accounts for drills. Keep deployment records, job configuration and recovery materials private.

## Provision private storage

Run the commands as the game operator with the release's PHP 8.4 CLI, PDO SQLite, libsodium and production Composer dependencies. Use a filesystem with working SQLite locks, flock, atomic hard links, file synchronization and directory synchronization. Provision each directory with mode 0700 and stable operator-controlled ancestors. Use canonical absolute paths without symlinks. A private regular file has mode 0600, a single link and the directory owner's UID. Test actual ACLs, web denial, quotas and recoverability on the intended host. Separate directory names on a single disk alone cannot establish independent failure domains.

Supply a private flat JSON configuration to both commands. It contains storage settings only. Supply all actual document roots in the JSON array environment variable `NQ_DOCUMENT_ROOTS_JSON`. The operational file, game credentials, keys, databases, journals, logs and recovery material belong outside web roots and public packages.

| JSON field | Value to provision |
| --- | --- |
| `databasePath` | Existing, migrated, dedicated game database. Use the same path as the web service. |
| `ledgerFile` | Current initialized deletion ledger used by the service. Preserve its stable sibling `.lock`. Keep the ledger, its lock and its `.write-drain` marker outside all game rollback sets. |
| `rollbackRoots` | Array of all game backup and rollback roots, including the directories containing the live game DB and the encrypted game archives. |
| `archiveDir` | Private recovery location for encrypted game copies, separate from live storage. |
| `ledgerArchiveDir` | Separately protected recovery location for the ledger, outside every game rollback set. |
| `keyFile`, `ledgerKeyFile` | Two independently generated raw 32-byte keys in separate regular files. Provision protected escrow outside game, ledger, archive, scratch and rollback locations. Archive creation checks both keys differ. Isolated decryption needs the key for that archive kind. |
| `restoreDir` | Private, unserved scratch and review area outside rollback roots with room for an uncompressed snapshot. Each restore target must be a new ordinary filename ending in `.sqlite` directly inside this directory. |
| `backupSeconds` | Reviewed longest lifetime across eligible copies, at least 604800 seconds. Include host, manual, snapshot, downloaded and replicated copies. |
| `restorationSeconds`, `retentionEvidence` | Positive restoration-handling window in seconds and a reference to reviewed retention evidence. These three retention inputs must match the live ledger policy. |
| `logDir` | Optional private directory for bounded request metadata. Set the same directory as `NQ_REQUEST_LOG_DIR` in the web runtime and supply it here for scheduled expiry. |

Keep the game, ledger, game archive, ledger archive, restore and log directories disjoint. Reserve filenames starting with `.nq-` there for these tools. The 30-day maximum in earlier fixtures was synthetic. Use the production policy below for new Spec001 runtime inputs. The public statements must match the adopted operator policy and the release's actual activation evidence. [Account policy](../src/app/account-backup-policy.ts)

For initial provisioning, create each new key exclusively under umask 0077. PHP's `sodium_crypto_secretstream_xchacha20poly1305_keygen()` generates the raw bytes. Write them directly to the file. Keep recovery access to every still-eligible archive's original key. A key change requires a tested key recovery or re-encryption plan for those archives.

## Schedule and monitor the jobs

Verify the intended PHP 8.4 CLI has SQLite and libsodium enabled. Confirm that the scheduler uses the verified binary and environment. Include `-d extension=sodium` only when the extension needs loading.

This cron example assumes the scheduler uses UTC. Substitute the configured PHP binary, private job configuration and release paths. Route nonzero job exits through the operator's private monitoring. A missed job also needs an independent timer alarm in case the scheduler itself stops.

~~~cron
NQ_DOCUMENT_ROOTS_JSON=["/absolute/site/docroot"]
NQ_OPS=/absolute/private/config/recovery.json
15 2 * * * /absolute/php84 /absolute/release/server/bin/backup.php "$NQ_OPS" game
25 * * * * /absolute/php84 /absolute/release/server/bin/backup.php "$NQ_OPS" ledger
0 * * * * /absolute/php84 /absolute/release/server/bin/backup.php "$NQ_OPS" cleanup
45 * * * * /absolute/php84 /absolute/release/server/bin/backup.php "$NQ_OPS" status
~~~

`game` takes a consistent SQLite snapshot of the live database. `ledger` captures the independent store under its own barrier. Each checks the packaged schema and migration checksums, SQLite integrity and foreign keys. Game checks cover account ownership, preference/identity rows, receipt revisions, payload hashes and recognized saved-content structure. Future save versions retain their opaque bytes. Campaign backups verify each part of the committed revision against its account, index, length and full-image digest. City run generations, signed choices and operation receipts are checked under their owning adventure. A save can legitimately precede a later charter, verdict or replay. The checks preserve earlier acknowledgements across semantic policy changes. [SQLite snapshot semantics](https://sqlite.org/lang_vacuum.html)

Each job encrypts its snapshot using libsodium's XChaCha20-Poly1305 secretstream, reads back the ciphertext and matches its decrypted SHA-256 to the verified SQLite bytes. Archive kind, capture timestamp and random basename are authenticated with every frame. A final tag and exact end-of-file are mandatory. Keep the original basename when transporting a copy. The tool syncs and atomically publishes the complete file before rotating encrypted copies of the same kind aged seven days or more. Private locks serialize jobs that share scratch or archive directories. Failed capture/validation retains the previous known-good copy. The next job using that scratch location clears reserved partials while holding the same lock. Account for this scratch data and delayed expiry during an outage. [Libsodium secretstream](https://doc.libsodium.org/secret-key_cryptography/secretstream)

`cleanup` physically expires game save acknowledgements at seven days and external deletion-confirmation bindings at 24 hours using independent transactions. It also clears expired session, reauthentication, OAuth and rate-bucket metadata. Reads already enforce the time limits between sweeps. Marker rows, their completion state and spent confirmation hashes survive the sweep. Current code leaves markers in place even after their recorded minimum. Monitor `ledgerRoomRemaining` and review capacity before intake fills. Any future marker pruning requires proof of the longest eligible backup age plus restoration handling.

The request sink records a fixed route name, status, duration, server-issued request ID and bounded reason. UTC hourly log buckets expire when their start is seven days old. Configure upstream access/error logs separately, especially for OAuth callback queries and deletion-receipt headers. A request-log failure reports a fixed diagnostic and preserves a completed save response.

`status` authenticates the newest archive of each kind and checks each capture age is at most 24 hours. It reads drain state and aggregate remaining ledger capacity. Commands emit one JSON result with elapsed milliseconds on success, or a fixed redacted failure and a nonzero exit. Successful capture returns the archive basename. On failure, check the operation's private paths, permissions, keys, free space, schema and lock availability. Preserve prior copies and rerun after fixing the cause.

## Restore and planned rollback

~~~sh
/absolute/php84 /absolute/release/server/bin/restore.php "$NQ_OPS" disaster "$GAME_ARCHIVE" "$NEW_ISOLATED_DB"
/absolute/php84 /absolute/release/server/bin/restore.php "$NQ_OPS" ledger-inspect "$LEDGER_ARCHIVE" "$NEW_ISOLATED_LEDGER"
/absolute/php84 /absolute/release/server/bin/backup.php "$NQ_OPS" drain
/absolute/php84 /absolute/release/server/bin/backup.php "$NQ_OPS" game
/absolute/php84 /absolute/release/server/bin/restore.php "$NQ_OPS" rollback "$DRAINED_ARCHIVE" "$NEW_ROLLBACK_CANDIDATE"
~~~

1. For disaster recovery, keep game ingress offline. Choose an eligible game archive and establish the authoritative current external ledger. If the ledger itself was lost, inspect its independently recovered copy in isolation. An hourly ledger capture can omit a later authorized deletion. Prove that the recovery chain covers every subsequent intent before reopening accounts. A missing or unverifiable authoritative ledger keeps account access closed. `ledger-inspect` produces a private review file.
2. `disaster` checks integrity, replays both pending and completed markers from that authoritative ledger, invalidates restored sessions and dependent provider transactions, and drops expired write receipts. Under the shared ledger barrier it rechecks ownership, revisions, content and schema before promoting an isolated candidate. The live ledger keeps its real completion state during rehearsal. Recovery supports loss of the live game volume and refuses to overwrite any destination. The operator owns isolation and secure disposal of completed drill outputs.
3. For planned rollback, first block external ingress and quiesce every web worker, scheduler and writer that can bypass the new drain. `drain` serializes with participating account operations and persists across process restarts. Builds predating the drain can still write if exposed. Hold the independent ingress/process boundary throughout the switch, including older-code compatibility testing. Capture current state after the drain. `rollback` requires the drain and compares whole current account, identity, preference, save and unexpired write-receipt rows, applying the latest deletion markers. For a campaign database the comparison also covers committed parts, every run and choice, observation records and city operation receipts. Restoration discards unfinished uploads and keeps the last committed revision. It rejects divergent progress even when revision numbers match.
4. Prefer running compatible code on the current DB. If compatibility fails, keep the site drained for tested forward repair or coordinated migration. Inspect actual surviving accounts and save revisions privately. Keep the external ledger current and outside any database swap. At authorized activation, quiesce old SQLite connections, install the compatible candidate at the private path and recheck ledger authority and backup coverage. `backup.php "$NQ_OPS" resume` releases the game drain. Verify the ordinary application recovery barrier and save/session behavior before restoring public ingress. A restored user signs in again.

Use the current release's compatibility manifest and the [delivery contract](../specs/001-physical-layer-underworld/contracts/delivery.md). Selection, cutover and public ingress remain explicit operator actions.

## Measured scope

The local exercise used PHP 8.4.28, SQLite 3.54.1 and libsodium 1.0.22 on the development Mac. One synthetic account received two successful save acknowledgements around one backup. A simulated volume loss recovered the first revision and its exact payload. The second acknowledgement followed the capture. Planned rollback rejected that stale copy and preserved the newer revision using a fresh drained capture.

The engineering objectives are a recovery point and recovery time of at most 24 hours. Measure actual capture age and full time to usable authenticated service on the intended storage, data size and host, including alerting, key access, deletion-ledger continuity, cutover and post-restore verification.

## Controlled copies and expiry policy

Confirm the actual hosting retention period before scheduling backups. Include every provider snapshot, application archive, replica, key and temporary restore workspace in the recovery review.

Give the game's live DB, ledger, keys, archives, logs and restore workspaces dedicated private locations. Ordinary website staging, release backups, downloads, developer syncs and manual full-home transfers must exclude them. Restrict website rollback to the reviewed public-file allowlist. Before enabling a new backup or transfer job, resolve every source root and link against the private game locations. Any overlap requires a narrower allowlist. Keep the signing authority, its latest verified registry and the current deletion ledger outside game rollback sets. A provider-wide restore can affect all these host locations, so establish the authoritative independent state before serving accounts.

The project authorizes encrypted game and ledger rotation, their designated independent encrypted replicas, separately protected keys, and time-limited recovery cases. Every replica preserves the authenticated original basename and capture time. Use dedicated escrow outside ordinary workstation sync and backups. On a Mac, apply the directory-scoped Time Machine exclusion to every escrow, signing and case root before the first transfer. Verify the exclusion on setup and in monitoring. The controller refuses included Mac locations. Other backup agents require their own verified exclusions before a location can accept game data.

| Controlled interval | Operational rule |
| --- | --- |
| Application and designated encrypted replicas | Rotate after a verified replacement at seven days from original capture. Budget at most 24 hours from eligibility through reclamation. Alert on an eight-day-old file, a missing daily capture or failed rotation. |
| Original game archive admission | Seven days plus 24 hours for reclamation plus one provider day gives nine days. A new signed recovery case requires the original capture to be at most nine days old and strictly later than its issuing authority's commissioning second. |
| Open case | At most 24 hours from first issuance. Every retry and receiving machine uses the same signed deadline. Close replicas immediately after verification or cutover. Allow up to one hour for failed/noisy cleanup to be detected, retried and independently confirmed. |
| Downstream provider copy | A one-day whole-home snapshot could capture temporary work near that last cleanup, giving a normal model of 11 days plus one hour after the original capture. A provider restore or artifact transfer inherits the original eligibility and case deadlines. |
| Production ledger policy | Configure `backupSeconds = 1036800` (12 days, rounded up from the modeled holding window) and `restorationSeconds = 86400` (one day). The resulting recorded marker minimum is 1,123,200 seconds (13 days). Current code keeps the minimal deletion markers indefinitely. The operation-confirmation binding still expires after 24 hours. |

Counted from the last eligible copy containing a confirmed-deleted account, these are operational retention and access rules. An unsuccessful backup deliberately preserves the previous known-good copy. An unreachable disk, missed deletion or failed provider operation can delay physical reclamation beyond the modeled window. Suspend affected restores, preserve deletion protection, alert the operator, reclaim the overdue material when possible and record closure. A schedule or file unlink alone cannot certify physical erasure. Independently held copies outside the verified policy require their actual scope and lifetime before they can be trusted for recovery.

## Recovery case controller

Use the version-matched [operator controller](../tools/operations/recovery-case.py) with a POSIX Python interpreter and OpenSSL. Install it in a non-public tools directory. Configure private absolute paths. The single issuer runs on the independent custodian machine, with a current registry and a separate protected signing-key directory. Each recovery machine keeps its own worker registry and verifier public key. All stores begin as empty mode-0700 directories. Key and ticket files have mode 0600. Issuer and worker directories on the Mac, the signing-key parent and the source archive directory must already be excluded from Time Machine.

Commission the issuer **before the first backup**. Setup creates a fresh RSA-3072 key pair and refuses existing key files. Send only the public verification key to workers. Recover a lost issuer using its original key and verified current registry. When that state is unavailable, keep earlier captures closed. A replacement authority rejects captures at or before its commissioning time, including captures already handled by the lost authority. Protect the issuer's original registry from rollback and verify its last issuance on recovery. Keep system clocks synchronized.

~~~sh
python3 "$CASE_TOOL" init-issuer "$ISSUER" "$NEW_PUBLIC_KEY" "$NEW_SIGNING_KEY"
python3 "$CASE_TOOL" init-worker "$WORKER" "$PUBLIC_KEY"

python3 "$CASE_TOOL" issue "$ISSUER" "$PUBLIC_KEY" "$SIGNING_KEY" "$ORIGINAL_GAME_ARCHIVE" "$TICKET"
python3 "$CASE_TOOL" admit "$WORKER" "$PUBLIC_KEY" "$TICKET"
python3 "$CASE_TOOL" check "$WORKER" "$PUBLIC_KEY" "$CASE_ID"
~~~

The issuer returns a case ID and an absolute deadline. Issuing the same signed archive again returns its original ticket. Transfer that ticket, its exact game archive, and the independently verified ledger/escrow inputs through the private channel. The recipient verifies the signature and returns the same ID and deadline. Put all case-specific copies under `$WORKER/$CASE_ID`, including any staged keys, transfer scratch, inspected ledger and an empty private output directory. Shared authoritative live stores, escrow keys and source archives stay in their designated locations. Check eligibility before each retrieval, ledger inspection, transfer and operator access. Close every admitted worker when the case finishes.

Run the packaged game restore through the guard. Set `NQ_DOCUMENT_ROOTS_JSON` and point the job configuration's `restoreDir` at a private subdirectory of the enrolled case. The guard checks the archive's signed basename and SHA-256, restricts the destination to that case, and terminates an over-deadline process. The PHP service authenticates and validates the encrypted archive and replays the current ledger. Its internal age check is an additional backstop. Normal release cutover still uses the independent ingress/drain and ledger-continuity procedures above.

~~~sh
python3 "$CASE_TOOL" restore "$WORKER" "$PUBLIC_KEY" "$CASE_ID" \
  "$PHP84" "$RELEASE" "$OPS" disaster reviewed.sqlite --load-sodium
python3 "$CASE_TOOL" close "$WORKER" "$PUBLIC_KEY" "$CASE_ID"
~~~

Use `rollback` in place of `disaster` for planned release rollback. A closed workspace cannot be re-admitted. Only the registry-backed case directory and its verified owned subtree may be reclaimed. The controller rejects symlinks, unexpected entries and replacement directories. If a registry, verifier or signing identity is unavailable, suspend the operation. Maintain an independent missed-run alarm and notify the operator on any nonzero monitor or sweep exit.

At activation, run `sweep` and `monitor` on **each** receiving machine every five minutes. Independently run `audit-escrow` for each game/ledger archive mirror and the designated two-key escrow directory at least hourly and after copy/rotation. This read-only audit checks private modes, allowed file kinds, original-name capture ages and the Mac backup exclusion. It expects raw key files named `game` and `ledger` in the separately protected key escrow. Capture verification still requires authenticated archive readback. Restore, transfer and audit failures retain their fixed redacted statuses.

~~~sh
python3 "$CASE_TOOL" sweep "$WORKER" "$PUBLIC_KEY"
python3 "$CASE_TOOL" monitor "$WORKER" "$PUBLIC_KEY"
python3 "$CASE_TOOL" audit-escrow "$GAME_ESCROW" game
python3 "$CASE_TOOL" audit-escrow "$LEDGER_ESCROW" ledger
python3 "$CASE_TOOL" audit-escrow "$KEY_ESCROW" keys
~~~

The case deadline controls admission and supervised execution. Unlinking a file, host-managed backup expiry and underlying storage erasure are separate events. No recurring production job was installed during rehearsal.
