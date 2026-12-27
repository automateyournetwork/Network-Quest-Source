<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Local and synthetic only. This CLI owns a disposable three-realm database and two synthetic owners
// (google, github). Its stdin/stdout pipe is the only way to inspect rows, expire sessions or simulate
// an outage. No real provider, credential, .env file or live service is ever used.

use NetworkQuest\Tests\Support\WildernessChoices;
use NetworkQuest\{Router, WildernessLocalSchema};

if (PHP_SAPI !== 'cli') exit(1);
$root = dirname(__DIR__, 5);
require_once $root.'/server/vendor/autoload.php';
require_once $root.'/server/tests/Support/WildernessChoices.php';
require_once $root.'/server/src/WildernessLocalSchema.php';

function reply(mixed $data): void
{
    echo json_encode($data, JSON_THROW_ON_ERROR), PHP_EOL;
    fflush(STDOUT);
}

$choices = new WildernessChoices();
try {
    $fixture = $choices->fixture;
    $pdo = $fixture->database->connection();
    // The same migration set the provisioning command applies to a local database.
    $applied = array_column($fixture->database->readMigrationChecksums(), 'checksum', 'version');
    foreach ([3, 6] as $version) {
        if (($applied[$version] ?? null) !== WildernessLocalSchema::checksum($version)) throw new LogicException('Database is not the three-realm local schema.');
    }
    $flag = $fixture->environment->writeFile('outage.flag', 'off');
    $router = $fixture->environment->writeFile('router.php',
        '<?php $directory=__DIR__; require '.var_export(__DIR__.'/router.php', true).';');
    $owners = [];
    foreach (['google'=>'73', 'github'=>'74'] as $provider=>$number) {
        $owner = $fixture->account($number, $provider);
        $owners[$provider] = ['accountId'=>$owner['id'], 'fields'=>$fixture->fields($owner)];
    }
    reply($router);
    $tables = ['saves', 'write_receipts', 'city_runs', 'city_operations', 'wilderness_segments',
        'wilderness_operations', 'wilderness_observations', 'campaign_save_parts'];
    while (($raw = fgets(STDIN)) !== false) {
        $command = json_decode($raw, flags: JSON_THROW_ON_ERROR);
        if ($command->kind === 'origin') {
            if (!preg_match('#^https://127\.0\.0\.1:[1-9][0-9]{0,4}$#D', $command->origin)) {
                throw new LogicException('Expected the loopback origin.');
            }
            $config = $fixture->config;
            $config['origin'] = $command->origin;
            foreach (['google', 'github'] as $provider) {
                $config[$provider.'Callback'] = $command->origin.Router::API_BASE.'/auth/'.$provider.'/callback';
            }
            file_put_contents($fixture->configFile, json_encode($config, JSON_THROW_ON_ERROR));
            reply(true);
        } elseif ($command->kind === 'inspect') {
            $id = $owners[$command->provider]['accountId'];
            $state = [];
            foreach ($tables as $table) {
                $q = $pdo->prepare("SELECT * FROM $table WHERE account_id=? ORDER BY 1,2,3");
                $q->execute([$id]);
                $rows = $q->fetchAll(PDO::FETCH_ASSOC);
                $state[$table] = ['rows'=>count($rows), 'digest'=>hash('sha256', serialize($rows))];
                if ($table === 'saves' && $rows) {
                    $state['revision'] = $rows[0]['revision'];
                    $state['adventureId'] = $rows[0]['adventure_id'];
                    $state['schemaVersion'] = $rows[0]['schema_version'];
                    $state['payloadHash'] = $rows[0]['payload_hash'];
                    $state['partBytes'] = $rows[0]['part_bytes'];
                    $state['roomId'] = json_decode($rows[0]['summary_json'])->roomId;
                    $state['episodeId'] = json_decode($rows[0]['summary_json'])->episodeId;
                    $state['wildernessEpoch'] = $rows[0]['wilderness_epoch'];
                }
            }
            $segments = $pdo->prepare('SELECT ordinal,run_id,segment_id,accord IS NOT NULL AS accord,verdict IS NOT NULL AS verdict,
                returned IS NOT NULL AS returned FROM wilderness_segments WHERE account_id=? ORDER BY adventure_id,ordinal');
            $segments->execute([$id]);
            $state['segments'] = $segments->fetchAll(PDO::FETCH_ASSOC);
            reply($state);
        } elseif ($command->kind === 'saved') {
            // The exact stored bytes of the owner's inline slot, for byte comparisons.
            $q = $pdo->prepare('SELECT payload_json,part_bytes FROM saves WHERE account_id=?');
            $q->execute([$owners[$command->provider]['accountId']]);
            $row = $q->fetch(PDO::FETCH_ASSOC);
            // An unfinished cursor would keep a read lock and make the server answer 503 to the next write.
            $q->closeCursor();
            reply($row && $row['part_bytes'] === null ? $row['payload_json'] : null);
        } elseif ($command->kind === 'sessions') {
            $q = $pdo->prepare('SELECT COUNT(*) FROM sessions WHERE account_id=?');
            $q->execute([$owners[$command->provider]['accountId']]);
            $sessions = $q->fetchColumn();
            $q->closeCursor();
            reply($sessions);
        } elseif ($command->kind === 'expire') {
            // The owner's sessions disappear exactly as an expired or revoked login would.
            $q = $pdo->prepare('DELETE FROM sessions WHERE account_id=?');
            $q->execute([$owners[$command->provider]['accountId']]);
            reply($q->rowCount());
        } elseif ($command->kind === 'outage') {
            file_put_contents($flag, $command->on ? 'on' : 'off');
            reply($command->on === true);
        } elseif ($command->kind === 'preferences') {
            $q = $pdo->prepare('UPDATE preferences SET autosave_enabled=? WHERE account_id=?');
            $q->execute([$command->autosave ? 1 : 0, $owners[$command->provider]['accountId']]);
            reply($q->rowCount());
        } elseif ($command->kind === 'seed') {
            reply($choices->seed($owners[$command->provider], $command->image)['status']);
        } else {
            throw new LogicException('Unknown private fixture operation.');
        }
    }
} finally {
    if (isset($flag) && is_file($flag)) file_put_contents($flag, 'off');
    unset($q, $segments, $pdo, $fixture);
    $choices->close();
}
