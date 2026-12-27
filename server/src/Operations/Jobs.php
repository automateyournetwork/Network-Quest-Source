<?php

declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Operations;

use NetworkQuest\Database;
use NetworkQuest\RecoveryAccountAccess;
use PDO;

require_once dirname(__DIR__).'/AccountAccess.php';
require_once dirname(__DIR__).'/RecoveryAccountAccess.php';

final readonly class Jobs
{
    // Command never selects the optional local Wilderness schema.
    public function __construct(private Settings $settings, private ?WildernessRecovery $wilderness = null) {}

    /** One operational writer covers verification, directory promotion, rotation and orphan cleanup. */
    public function run(callable $job, string $operation): array
    {
        $v = $this->settings->v;
        $dirs = match ($operation) {
            'game' => [$v['restoreDir'], $v['archiveDir']],
            'ledger' => [dirname($v['ledgerFile']), $v['ledgerArchiveDir']],
            'disaster','rollback','ledger-inspect','episode-one-apply' => [$v['restoreDir']],
            default => []
        };
        sort($dirs);
        $locks = [];
        try {
            foreach ($dirs as $dir) {
                $path = $dir . '/.nq-operations.lock';
                clearstatcache(true, $path);
                if (@lstat($path) === false) {
                    $created = @fopen($path, 'xb');
                    if ($created !== false) fclose($created);
                }
                PrivatePaths::file($path);
                $lock = fopen($path, 'rb');
                $locks[] = $lock;
                PrivatePaths::check(flock($lock, LOCK_EX | LOCK_NB));
            }
            $this->clearInterrupted($dirs);
            try { return $job(); } finally { $this->clearInterrupted($dirs); }
        } finally {
            foreach ($locks as $lock) fclose($lock);
        }
    }

    private function clearInterrupted(array $dirs): void
    {
        foreach ($dirs as $dir) {
            foreach (scandir($dir) as $name) {
                if (!preg_match('/^\.nq-work-[0-9a-f]{24}(?:-journal)?$/D', $name)) continue;
                $path = $dir . '/' . $name;
                $st = lstat($path);
                PrivatePaths::check(($st['mode'] & 0177777) === 0100600 && $st['uid'] === fileowner($dir) && unlink($path));
            }
        }
    }

    private function temporary(string $dir): string
    {
        return $dir . '/.nq-work-' . bin2hex(random_bytes(12));
    }

    public function backup(string $kind): array
    {
        $v = $this->settings->v;
        $this->settings->verifySeparateKeys();
        $ledger = $this->settings->ledger();
        $stage = $this->temporary($kind === 'game' ? $v['restoreDir'] : dirname($v['ledgerFile']));
        $source = $kind === 'game' ? $this->settings->game() : Database::open($v['ledgerFile'], $this->settings->docs);
        $capture = static function () use ($source, $stage): int {
            $now = time();
            $source->connection()->prepare('VACUUM INTO ?')->execute([$stage]);
            return $now;
        };
        // The game snapshot is a single SQLite read point. A concurrent deletion
        // is covered on either side by the separately authoritative live ledger.
        $captured = $kind === 'ledger' ? $ledger->exclusive($capture) : $capture();
        $snapshot = Database::open($stage, $this->settings->docs);
        Snapshot::validate($snapshot, $kind, $this->settings, $this->wilderness);
        unset($snapshot);
        $dir = $this->settings->archiveDir($kind);
        $name = 'nq-' . $kind . '-' . $captured . '-' . bin2hex(random_bytes(12)) . '.nqb';
        $cipher = $this->temporary($dir);
        $key = $this->settings->key($kind);
        Archive::seal($stage, $cipher, $name, $key);
        PrivatePaths::check(hash_equals(hash_file('sha256', $stage), Archive::unseal($cipher, $name, $key)));
        $this->promote($cipher, $dir . '/' . $name);
        $this->rotate($kind, $captured);
        return ['archive' => $name, 'capturedAt' => $captured];
    }

    private function promote(string $source, string $destination): void
    {
        // link is atomic and refuses an existing destination. Both names are in the same filesystem.
        PrivatePaths::check(link($source, $destination));
        PrivatePaths::check(unlink($source));
        PrivatePaths::syncDirectory(dirname($destination));
    }

    private function inventory(string $kind): array
    {
        $files = [];
        foreach (scandir($this->settings->archiveDir($kind)) as $name) {
            if (!str_starts_with($name, 'nq-' . $kind . '-')) continue;
            $files[$name] = Archive::timestamp($name, $kind);
        }
        arsort($files, SORT_NUMERIC);
        return $files;
    }

    private function rotate(string $kind, int $now): void
    {
        $dir = $this->settings->archiveDir($kind);
        foreach ($this->inventory($kind) as $name => $time) {
            if ($time > $now - 604800) continue;
            PrivatePaths::file($dir . '/' . $name);
            PrivatePaths::check(unlink($dir . '/' . $name));
        }
        PrivatePaths::syncDirectory($dir);
    }

    public function status(): array
    {
        $result = [];
        $this->settings->verifySeparateKeys();
        foreach (['game', 'ledger'] as $kind) {
            $files = $this->inventory($kind);
            $name = array_key_first($files);
            PrivatePaths::check($name !== null);
            $age = time() - $files[$name];
            PrivatePaths::check($age >= 0 && $age <= 86400);
            Archive::unseal($this->settings->archiveDir($kind) . '/' . $name, $name, $this->settings->key($kind));
            $result[$kind . 'AgeSeconds'] = $age;
        }
        $ledger = $this->settings->ledger();
        $health = $ledger->exclusive(fn () => ['drained' => $ledger->drained(), 'ledgerRoomRemaining' => $ledger->remainingCapacity()]);
        PrivatePaths::check(min($health['ledgerRoomRemaining']) > 0);
        return $result + $health;
    }

    public function drain(bool $enabled): array
    {
        $ledger = $this->settings->ledger();
        $ledger->exclusive(fn () => $ledger->setDrained($enabled));
        return ['drained' => $enabled];
    }

    /** The external drain fences every game writer while checking the encrypted restore point. */
    public function launchEpisodeOne(?string $archive = null): array
    {
        $database = $this->settings->game();
        $ledger = $this->settings->ledger();
        return $ledger->exclusive(function () use ($database, $ledger, $archive): array {
            return $database->immediate(function (PDO $pdo) use ($database, $ledger, $archive): array {
                $generation = $pdo->query('PRAGMA user_version')->fetchColumn();
                PrivatePaths::check(in_array($generation, [0, 1], true));
                Snapshot::checkSchema($database, 'game');
                if ($generation === 1) {
                    $database->verifyWebSchema();
                    return ['status'=>'already-applied', 'generation'=>1];
                }

                // Unknown campaigns or versions require their own migration. Never infer an
                // episode from a display summary alone or partially reset a mixed database.
                $scope = "schema_version=1 AND content_version IN ('0.9.1','1.0.0')
                    AND json_extract(payload_json,'$.episodeId') IS 'spec001'
                    AND json_extract(summary_json,'$.episodeId') IS 'spec001'
                    AND NOT EXISTS (SELECT 1 FROM json_tree(saves.payload_json) AS node WHERE
                        (node.key GLOB 'spec[0-9][0-9][0-9]:*' AND node.key NOT GLOB 'spec001:*') OR
                        (node.type='text' AND coalesce(node.key,'') NOT IN ('personalNotes','text')
                            AND node.atom GLOB 'spec[0-9][0-9][0-9]:*' AND node.atom NOT GLOB 'spec001:*'))";
                $slots = $pdo->query("SELECT count(*) FROM saves WHERE $scope")->fetchColumn();
                $unknown = $pdo->query('SELECT count(*) FROM saves')->fetchColumn() - $slots;
                $version = $database->webSchemaVersion();
                $report = ['generation'=>0, 'levelOneSlots'=>$slots, 'unrecognizedSlots'=>$unknown,
                    'writeReceipts'=>$pdo->query('SELECT count(*) FROM write_receipts')->fetchColumn(),
                    'accounts'=>$pdo->query('SELECT count(*) FROM accounts')->fetchColumn(),
                    'preferences'=>$pdo->query('SELECT count(*) FROM preferences')->fetchColumn(),
                    'prelaunchOrders'=>$version === 0 ? 0 : $pdo->query('SELECT count(*) FROM web_orders')->fetchColumn(),
                    'webSchemaVersion'=>$version];
                $ready = $unknown === 0 && $version === count(Database::WEB_MIGRATIONS);
                if ($ready) Snapshot::validate($database, 'game', $this->settings);
                if ($archive === null) return ['status'=>$ready ? 'ready' : 'needs-review'] + $report;

                PrivatePaths::check($ready && $ledger->drained());
                // A restore point from an earlier run is insufficient even if its counts match.
                $capture = Archive::timestamp($archive, 'game');
                $now = time();
                PrivatePaths::check($capture <= $now && $now - $capture <= $this->settings->policy->backupSeconds);
                $stage = $this->temporary($this->settings->v['restoreDir']);
                Archive::unseal($this->settings->archiveDir('game') . '/' . $archive, $archive, $this->settings->key('game'), $stage);
                $copy = Database::open($stage, $this->settings->docs);
                Snapshot::validate($copy, 'game', $this->settings);
                Snapshot::matchesCurrent($database, $copy, [], $now);

                $pdo->exec("DELETE FROM write_receipts WHERE account_id IN (SELECT account_id FROM saves WHERE $scope)");
                PrivatePaths::check($pdo->exec("DELETE FROM saves WHERE $scope") === $slots);
                $pdo->exec('PRAGMA user_version=1');
                return ['status'=>'applied', 'generation'=>1, 'archive'=>$archive] + $report;
            });
        });
    }

    public function cleanup(): array
    {
        $db = $this->settings->game();
        $ledger = $this->settings->ledger();
        $ledger->exclusive(function () use ($db, $ledger): void {
            Snapshot::checkSchema($db, 'game', $this->wilderness);
            $now = time();
            $db->immediate(function (PDO $pdo) use ($now): void {
                foreach (['write_receipts', 'operational_counters', 'auth_transactions'] as $table) {
                    $pdo->prepare('DELETE FROM ' . $table . ' WHERE expires_at<=?')->execute([$now]);
                }
                // Reauth proof expiry is inclusive in AccountDeletion, unlike receipt expiry.
                $pdo->prepare('DELETE FROM delete_reauth_proofs WHERE expires_at<?')->execute([$now]);
                $pdo->prepare('DELETE FROM sessions WHERE expires_at<=? OR last_activity<=?')->execute([$now, $now - 7200]);
            });
            // Independently committed operations are safe to retry after a partial cleanup.
            $ledger->expireReceipts($now);
        });
        if (isset($this->settings->v['logDir'])) RequestLog::expire($this->settings->v['logDir'], time());
        return ['cleanup' => 'completed'];
    }

    public function restore(string $mode, string $name, string $destination): array
    {
        $v = $this->settings->v;
        $kind = $mode === 'ledger-inspect' ? 'ledger' : 'game';
        $captured = Archive::timestamp($name, $kind);
        $age = time() - $captured;
        PrivatePaths::check($age >= 0);
        if ($kind === 'game') {
            PrivatePaths::check($age <= $this->settings->policy->backupSeconds + $this->settings->policy->restorationSeconds);
        }
        PrivatePaths::canonical($destination);
        PrivatePaths::check(dirname($destination) === $v['restoreDir']
            && preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]{0,100}\.sqlite$/D', basename($destination)));
        foreach (['','-journal','-wal','-shm'] as $suffix) {
            clearstatcache(true, $destination . $suffix);
            PrivatePaths::check(@lstat($destination . $suffix) === false);
        }
        $stage = $this->temporary($v['restoreDir']);
        Archive::unseal($this->settings->archiveDir($kind) . '/' . $name, $name, $this->settings->key($kind), $stage);
        $candidate = Database::open($stage, $this->settings->docs);
        if ($kind === 'ledger') {
            Snapshot::validate($candidate, $kind, $this->settings);
            $this->promote($stage, $destination);
        } else {
            $version = Snapshot::checkStructure($candidate, 'game', $this->wilderness);
            $ledger = $this->settings->ledger();
            $ledger->exclusive(function () use ($ledger, $candidate, $mode, $stage, $destination, $version): void {
                $now = time();
                $markers = $ledger->markers();
                $candidate->immediate(function (PDO $pdo) use ($now, $ledger, $version): void {
                    RecoveryAccountAccess::applyMarkers($pdo, $ledger, $now);
                    if ($version >= 3) {
                        // Recovery publishes only complete logical revisions. An interrupted upload can restart.
                        $pdo->exec('DELETE FROM campaign_save_parts AS p WHERE NOT EXISTS
                            (SELECT 1 FROM saves s WHERE s.account_id=p.account_id AND s.revision=p.revision
                            AND s.part_bytes IS NOT NULL AND s.payload_hash=p.sha256)');
                    }
                    // Revoked cookies and in-flight provider transactions must never revive after recovery.
                    $pdo->exec('DELETE FROM sessions');
                    $pdo->prepare('DELETE FROM write_receipts WHERE expires_at<=?')->execute([$now]);
                });
                Snapshot::validate($candidate, 'game', $this->settings, $this->wilderness);
                if ($mode === 'rollback') {
                    PrivatePaths::check($ledger->drained());
                    Snapshot::matchesCurrent($this->settings->game(), $candidate, $markers, $now, $this->wilderness);
                }
                $this->promote($stage, $destination);
            });
        }
        return ['capturedAt' => $captured, 'mode' => $mode];
    }
}
