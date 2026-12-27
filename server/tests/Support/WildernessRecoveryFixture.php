<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Tests\Support;

use NetworkQuest\Database;
use NetworkQuest\Operations\{Jobs, Settings, WildernessRecovery};
use DirectoryIterator;
use RuntimeException;

if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/WildernessChoices.php';
require_once __DIR__.'/../../src/Operations/Command.php';
require_once __DIR__.'/../../src/Operations/WildernessRecovery.php';

/** Fresh private test paths and keys only. No input config, path or deployed command. */
final class WildernessRecoveryFixture
{
    public readonly WildernessChoices $game;
    public readonly Settings $settings;
    public readonly Jobs $jobs;
    private readonly int $mask;
    private readonly string $root;
    private const DIRS = ['archive', 'external', 'restore'];

    public function __construct()
    {
        $this->mask = umask(0077);
        $this->root = realpath('/tmp').'/nq-t075-'.bin2hex(random_bytes(16));
        if (!mkdir($this->root, 0700)) throw new RuntimeException('Private workspace required.');
        try {
            foreach (self::DIRS as $dir) mkdir($this->root.'/'.$dir, 0700);
            $this->game = new WildernessChoices();
            $f = $this->game->fixture;
            // Grants are supplied by the harness, never included in the archive.
            $f->database->connection()->exec('DROP TABLE test_wilderness_grants;
                CREATE TEMP TABLE test_wilderness_grants(account_id TEXT PRIMARY KEY) STRICT');
            $v = array_intersect_key($f->config, array_flip(['databasePath', 'ledgerFile', 'rollbackRoots',
                'backupSeconds', 'restorationSeconds', 'retentionEvidence']));
            $v['rollbackRoots'][] = $v['archiveDir'] = $this->root.'/archive';
            $v['ledgerArchiveDir'] = $this->root.'/external';
            $v['restoreDir'] = $this->root.'/restore';
            foreach (['keyFile', 'ledgerKeyFile'] as $key) {
                $v[$key] = $this->root.'/'.$key;
                file_put_contents($v[$key], random_bytes(32));
            }
            $path = $this->root.'/jobs.json';
            file_put_contents($path, json_encode($v, JSON_THROW_ON_ERROR));
            $this->settings = Settings::load($path, json_encode($f->roots, JSON_THROW_ON_ERROR), 'game');
            $this->jobs = new Jobs($this->settings, new WildernessRecovery());
        } catch (\Throwable $error) {
            $this->close();
            throw $error;
        }
    }

    public function backup(): string
    {
        return $this->jobs->run(fn () => $this->jobs->backup('game'), 'game')['archive'];
    }

    public function restore(string $archive, string $mode = 'disaster'): Database
    {
        $target = $this->settings->v['restoreDir'].'/copy-'.bin2hex(random_bytes(8)).'.sqlite';
        $this->jobs->run(fn () => $this->jobs->restore($mode, $archive, $target), $mode);
        return Database::open($target, $this->settings->docs);
    }

    public function close(): void
    {
        try {
            if (isset($this->jobs)) $this->jobs->drain(false);
            if (isset($this->game)) $this->game->close();
            foreach ([...self::DIRS, ''] as $dir) {
                $path = $this->root.'/'.$dir;
                if (!is_dir($path)) continue;
                foreach (new DirectoryIterator($path) as $item) {
                    if ($item->isDot()) continue;
                    if (!$item->isFile() || $item->isLink()) throw new RuntimeException('Unexpected test entry.');
                    unlink($item->getPathname());
                }
                rmdir($path);
            }
        } finally {
            umask($this->mask);
        }
    }
}
