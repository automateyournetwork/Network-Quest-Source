<?php

declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// LOCAL AND TEST ONLY. Creates ONE FRESH database in an existing private (mode 0700) directory with the
// three-realm migration set: 1, 2, 3 (part_bytes CHECK widened to schema 3), 4, 5 and the explicit
// Wilderness migration 6. It never opens, upgrades or touches an existing database, and it refuses any
// path that looks like a deployment. Pair it with "wildernessSlot": true in a private configuration file
// and NQ_ENVIRONMENT=local. The issued service still refuses this database and the flag in production.
//   php tools/provision-local-wilderness-db.php /absolute/private/dir/synthetic.sqlite

use NetworkQuest\Database;
use NetworkQuest\WildernessLocalSchema;

if (PHP_SAPI !== 'cli') exit(1);
$root = dirname(__DIR__);
require_once $root.'/server/vendor/autoload.php';
require_once $root.'/server/src/Database.php';
require_once $root.'/server/src/WildernessLocalSchema.php';

$path = $argv[1] ?? '';
$fail = static function (string $why): never {
    fwrite(STDERR, 'Refused: '.$why.PHP_EOL);
    exit(2);
};
if (count($argv) !== 2 || !str_starts_with($path, '/') || str_contains($path, '..')) $fail('give one absolute database path.');
if (getenv('NQ_ENVIRONMENT') === 'production' || getenv('NQ_ENVIRONMENT') === 'staging') $fail('this is a local-only command.');
if (file_exists($path) || is_link($path)) $fail('the path exists. Only a fresh database is created.');
foreach (['/arcade', '/var/www', '/srv', 'production', 'staging', 'live', 'litespeed'] as $marker) {
    if (stripos($path, $marker) !== false) $fail('the path looks like a deployment.');
}
$directory = dirname($path);
if (realpath($directory) !== $directory) $fail('use the canonical path (no symbolic links) of the directory.');
if (!is_dir($directory) || (fileperms($directory) & 0777) !== 0700) $fail('the parent must be an existing directory with mode 0700.');
$roots = [$root, $root.'/server/public'];
$database = Database::open($path, $roots);
$database->migrate(WildernessLocalSchema::sql());
echo 'Created a fresh three-realm local database with migrations 1 to 6 at '.$path.PHP_EOL;
echo 'Set "wildernessSlot": true in the private configuration and run with NQ_ENVIRONMENT=local.'.PHP_EOL;
