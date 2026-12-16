<?php
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
declare(strict_types=1);

use NetworkQuest\CampaignSaveParts;
use NetworkQuest\RecoveryAccountAccess;
use NetworkQuest\RequestRejected;
use NetworkQuest\Routes\Save;
use NetworkQuest\SaveRepository;
use NetworkQuest\Security;
use NetworkQuest\SaveValidator;

require 'server/vendor/autoload.php';
require 'server/tests/ApiContractTest.php';
require_once 'server/src/CampaignSaveParts.php';

// CLI fixture only. Each line carries one client request to the configured application,
// or inspects the disposable database at an explicitly selected transaction boundary.
$fixture = new T053ApiFixture();
try {
    $migrations = [];
    foreach (['001_game', '002_delete_reauth', '003_campaign_parts'] as $i => $name) {
        $migrations[$i + 1] = file_get_contents("server/migrations/$name.sql");
    }
    if (in_array('--campaign-writes',$argv,true)) {
        $migrations[4] = file_get_contents('server/migrations/004_city_choices.sql');
        $migrations[5] = file_get_contents('server/migrations/005_city_observation_freshness.sql');
    }
    $fixture->database->migrate($migrations);
    $reader = $fixture->environment->connect();
    $owner = $fixture->account('41');
    $other = $fixture->account('42', 'github');
    // Test-only clock for the actual per-part limiter. No host clock or counter rows are changed.
    $timedRoute = null;
    if (($argv[1] ?? null) === '--rate-clock') {
        $rateNow = 600;
        $security = new Security($fixture->database, $fixture->origin, $fixture->config['rateKey'],
            static function () use (&$rateNow): int { return $rateNow; });
        $access = new RecoveryAccountAccess($fixture->database, $fixture->ledger);
        $repository = new SaveRepository($fixture->database, $fixture->sessions, $security, new SaveValidator([]), [], $access);
        $timedRoute = new Save($fixture->database, $fixture->sessions, $security, $repository, $access);
    }
    while (($line = fgets(STDIN)) !== false) {
        $call = json_decode($line, flags: JSON_THROW_ON_ERROR);
        if ($call->kind === 'advance-clock' && $timedRoute !== null) {
            $rateNow += $call->seconds;
            $response = ['advanced'=>$call->seconds];
        } elseif ($call->kind === 'legacy-city-receipts') {
            // Model the T047 receipt format, which retained the signature's IDs but not its cited readings.
            $legacy = $reader->prepare("UPDATE city_operations SET receipt=json_remove(receipt,'$.proof') WHERE account_id=?");
            $legacy->execute([$owner['id']]);
            $response = ['converted'=>$legacy->rowCount()];
        } elseif ($call->kind === 'interrupt-receipt') {
            $reader->exec('DROP TRIGGER IF EXISTS fixture_interrupt_receipt');
            $table = match ($call->receipt) {
                'city' => 'city_operations', 'save' => 'write_receipts', null => null,
            };
            if ($table !== null) {
                $reader->exec("CREATE TRIGGER fixture_interrupt_receipt BEFORE INSERT ON $table
                    BEGIN SELECT RAISE(ABORT, 'fixture interruption'); END");
            }
            $response = ['ok'=>true];
        } elseif ($call->kind === 'record-counts') {
            $response = [];
            foreach (['city_runs','city_operations','write_receipts','saves'] as $table) {
                $query = $reader->prepare("SELECT COUNT(*) FROM $table WHERE account_id=?");
                $query->execute([$owner['id']]);
                $response[$table] = (int)$query->fetchColumn();
                $query->closeCursor();
            }
        } elseif ($call->kind === 'request') {
            $auth = ($call->other ?? false) ? $other : $owner;
            $headers = ['Cookie'=>$auth['cookie'], 'Origin'=>$fixture->origin] + (array)$call->headers;
            if ($timedRoute !== null && $call->method === 'PUT' && $call->path === '/save/part') {
                $headers['Content-Length'] = (string)strlen($call->body);
                $pairs = array_map(static fn ($name) => [$name, $headers[$name]], array_keys($headers));
                $stream = fopen('php://memory', 'w+b');
                fwrite($stream, $call->body);
                rewind($stream);
                try { $response = $timedRoute->handle('PUT', '/save/part', '', $pairs, $stream, '192.0.2.53'); }
                finally { fclose($stream); }
            } else {
                $response = $fixture->request($call->method, $call->path, $headers, $call->body);
            }
            unset($response['headers']['set-cookie']);
        } else {
            $manifest = new CampaignSaveParts($call->manifest->bytes, $call->manifest->sha256);
            try {
                $raw = $manifest->candidate($fixture->database->connection(), $owner['id'], $call->expected);
                $checked = (new SaveValidator([]))->validateAssembledCampaign($raw, $call->authority);
                if (!$checked->ok) throw new RequestRejected('invalid-request');
                $seen = null;
                $revision = $fixture->database->immediate(function (PDO $db) use ($reader, &$seen, $manifest, $owner, $call, $checked): int {
                    if ($call->kind === 'changed-after-validation') {
                        // Model a competing same-length part delivery after the provisional read.
                        $part = json_encode(['data'=>base64_encode(str_repeat(' ', 192000))], JSON_THROW_ON_ERROR);
                        $manifest->stage($db, $owner['id'], $call->expected, 0, $part);
                    }
                    $revision = $manifest->publish($db, $owner['id'], $call->expected, $checked, time());
                    // An independent connection observes the prior pointer after replacement SQL and before COMMIT.
                    $query = $reader->prepare('SELECT revision,payload_hash FROM saves WHERE account_id=?');
                    $query->execute([$owner['id']]);
                    $seen = $query->fetch(PDO::FETCH_ASSOC);
                    if ($call->kind === 'rollback') throw new RuntimeException('simulated-interruption');
                    return $revision;
                });
                $response = ['revision'=>$revision, 'during'=>$seen];
            } catch (RequestRejected $error) {
                $response = ['rejected'=>$error->reason];
            } catch (RuntimeException $error) {
                if ($error->getMessage() !== 'simulated-interruption') throw $error;
                $response = ['rolledBack'=>true, 'during'=>$seen];
            }
        }
        echo json_encode($response, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES) . "\n";
    }
} finally { $fixture->close(); }
