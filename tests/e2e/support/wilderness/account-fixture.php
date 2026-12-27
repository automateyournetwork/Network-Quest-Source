<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// CLI owns disposable storage. Only this private pipe can choose the seed or inspect rows.

use NetworkQuest\Tests\Support\WildernessChoices;
use NetworkQuest\Router;

if (PHP_SAPI !== 'cli') exit(1);
// Selected only by the owning Playwright process before opening any listener.
// Never accept a pathname from a browser, environment variable or CLI argument.
$extension = match ($argv[1] ?? 'login') {
    'login'=>null,
    'resume'=>__DIR__.'/account-resume.php',
    'transfer'=>__DIR__.'/account-transfer.php',
    default=>throw new LogicException('Unknown local journey.'),
};
if ($extension !== null && (!is_file($extension) || realpath($extension) !== $extension)) {
    throw new LogicException('Local journey unavailable.');
}
$root = dirname(__DIR__, 4);
require_once $root.'/server/vendor/autoload.php';
require_once $root.'/server/tests/Support/WildernessChoices.php';

function reply(mixed $data): void
{
    echo json_encode($data, JSON_THROW_ON_ERROR), PHP_EOL;
    fflush(STDOUT);
}

$choices = new WildernessChoices();
try {
    $fixture = $choices->fixture;
    $router = $fixture->environment->writeFile('account-router.php',
        '<?php $directory=__DIR__; $extension='.var_export($extension, true)
        .'; require '.var_export(__DIR__.'/account-router.php', true).';');
    $pdo = $fixture->database->connection();
    // T077 uses the issued generation-one save headers on this fresh database only.
    if ($extension === __DIR__.'/account-transfer.php') {
        $pdo->exec('PRAGMA user_version = 1');
        $pdo->exec('CREATE TABLE test_transfer_grants(
            account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
            episode INTEGER NOT NULL CHECK (episode IN (1,2)),
            PRIMARY KEY(account_id, episode)) STRICT');
    }
    $owners = [];
    foreach (['google'=>'73', 'github'=>'74'] as $provider=>$number) {
        $owner = $fixture->account($number, $provider);
        $choices->grant($owner['id'], true);
        if ($extension === __DIR__.'/account-transfer.php') {
            $pdo->prepare('INSERT INTO test_transfer_grants VALUES(?,1),(?,2)')->execute([$owner['id'], $owner['id']]);
        }
        $owners[$provider] = ['accountId'=>$owner['id'], 'fields'=>$fixture->fields($owner)];
    }
    reply($router);
    while (($raw = fgets(STDIN)) !== false) {
        $command = json_decode($raw, flags: JSON_THROW_ON_ERROR);
        if ($command->kind === 'origin') {
            if (!preg_match('#^https://127\.0\.0\.1:[1-9][0-9]{0,4}$#D', $command->origin)) {
                throw new LogicException('Expected T056 loopback origin.');
            }
            $config = $fixture->config;
            $config['origin'] = $command->origin;
            foreach ($owners as $provider=>$_) {
                $config[$provider.'Callback'] = $command->origin.Router::API_BASE.'/auth/'.$provider.'/callback';
            }
            file_put_contents($fixture->configFile, json_encode($config, JSON_THROW_ON_ERROR));
            reply(true);
        } elseif ($command->kind === 'seed') {
            reply($choices->seed($owners[$command->provider], $command->image)['status']);
        } elseif ($command->kind === 'inspect') {
            $id = $owners[$command->provider]['accountId'];
            $state = [];
            foreach (['saves', 'write_receipts', 'city_runs', 'city_operations', 'wilderness_segments',
                      'wilderness_operations', 'wilderness_observations', 'campaign_save_parts'] as $table) {
                $q = $pdo->prepare("SELECT * FROM $table WHERE account_id=? ORDER BY 1,2,3");
                $q->execute([$id]);
                $rows = $q->fetchAll(PDO::FETCH_ASSOC);
                $state[$table] = ['rows'=>count($rows), 'digest'=>hash('sha256', serialize($rows))];
                if ($table === 'saves' && $rows) $state['revision'] = $rows[0]['revision'];
            }
            reply($state);
        } elseif ($command->kind === 'sessions') {
            $q = $pdo->prepare('SELECT COUNT(*) FROM sessions WHERE account_id=?');
            $q->execute([$owners[$command->provider]['accountId']]);
            $sessions = $q->fetchColumn();
            $q->closeCursor();
            reply($sessions);
        } else {
            throw new LogicException('Unknown private fixture operation.');
        }
    }
} finally {
    unset($q, $pdo, $fixture);
    $choices->close();
}
