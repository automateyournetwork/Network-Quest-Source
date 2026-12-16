<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0.

use NetworkQuest\Router;
use NetworkQuest\Tests\Support\TestEnvironment;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../ApiContractTest.php';

/** Two TLS entry processes and two real sessions share one disposable database. */
abstract class CampaignRace extends TestCase
{
    protected function playRace(string $scenario): array
    {
        $fixture = new T053ApiFixture();
        $second = TestEnvironment::create();
        $process = null;
        $pipes = [];
        try {
            $migrations = [];
            foreach (array_filter(glob(__DIR__ . '/../../migrations/[0-9][0-9][0-9]_*.sql'), static fn ($f)=>!str_contains(basename($f),'_web_')) as $file) {
                $version = (int)substr(basename($file), 0, 3);
                $migrations[$version] = file_get_contents($file);
            }
            $fixture->database->migrate($migrations);
            $owner = $fixture->account('48');
            $guest = $fixture->sessions->bootstrap(null);
            $other = $fixture->database->immediate(fn (PDO $db) =>
                $fixture->sessions->rotateWithin($db, $guest['context'], $owner['id']));
            $otherCookie = explode(';', $other['setCookie'])[0];
            self::assertNotSame($owner['cookie'], $otherCookie);
            $fixture->startWire();
            $config = $fixture->config;
            $file = $second->writeFile('configuration.json', json_encode($config, JSON_THROW_ON_ERROR));
            $config['origin'] = $second->startConfiguredApi($file);
            foreach (['google', 'github'] as $provider) {
                $config[$provider . 'Callback'] = $config['origin'] . Router::API_BASE . '/auth/' . $provider . '/callback';
            }
            file_put_contents($file, json_encode($config, JSON_THROW_ON_ERROR));
            $clients = [
                ['origin'=>$fixture->origin, 'ca'=>$fixture->environment->directory().'/certificate.pem', 'cookie'=>$owner['cookie']],
                ['origin'=>$config['origin'], 'ca'=>$second->directory().'/certificate.pem', 'cookie'=>$otherCookie],
            ];
            $process = proc_open([TestEnvironment::nodeBinary(), 'tests/fixtures/spec002/campaign-concurrency.mjs', $scenario],
                [0=>['pipe','r'], 1=>['pipe','w'], 2=>['pipe','w']], $pipes, dirname(__DIR__, 3), ['LANG'=>'C','LC_ALL'=>'C']);
            self::assertIsResource($process);
            stream_set_timeout($pipes[1], 25);
            fwrite($pipes[0], json_encode($clients, JSON_THROW_ON_ERROR) . "\n");
            $ready = fgets($pipes[1]);
            self::assertSame("READY\n", $ready, feof($pipes[1]) ? stream_get_contents($pipes[2]) : 'Awaiting both client reads.');
            // The two independent HTTP bodies must leave the clients while the writer is held.
            $fixture->database->immediate(function () use ($pipes) {
                fwrite($pipes[0], "GO\n");
                self::assertSame("SENT\n", fgets($pipes[1]));
            });
            $json = fgets($pipes[1]);
            fclose($pipes[0]);
            unset($pipes[0]);
            self::assertIsString($json, feof($pipes[1]) ? stream_get_contents($pipes[2]) : 'Awaiting race result.');
            self::assertSame('', stream_get_contents($pipes[1]));
            $status = proc_close($process);
            $process = null;
            $pipes = [];
            self::assertSame(0, $status);
            $result = json_decode($json, true, flags: JSON_THROW_ON_ERROR);
            $pdo = $fixture->database->connection();
            $q = $pdo->prepare('SELECT receipt FROM city_operations WHERE account_id=?');
            $q->execute([$owner['id']]);
            $operations = array_map(fn ($row) => json_decode($row, true, flags: JSON_THROW_ON_ERROR), $q->fetchAll(PDO::FETCH_COLUMN));
            $q = $pdo->prepare('SELECT run_id,dispatch,verdict FROM city_runs WHERE account_id=? ORDER BY generation');
            $q->execute([$owner['id']]);
            $result['runs'] = $q->fetchAll(PDO::FETCH_ASSOC);
            $result['operations'] = $operations;
            $q = $pdo->prepare('SELECT revision,payload_hash,payload_json FROM saves WHERE account_id=?');
            $q->execute([$owner['id']]);
            $slots = $q->fetchAll(PDO::FETCH_ASSOC);
            self::assertCount(1, $slots);
            self::assertSame($result['finalRevision'], $slots[0]['revision']);
            self::assertSame(hash('sha256', $slots[0]['payload_json']), $slots[0]['payload_hash']);
            self::assertSame($result['finalHash'], $slots[0]['payload_hash']);
            return $result;
        } finally {
            foreach ($pipes as $pipe) {
                fclose($pipe);
            }
            if (is_resource($process)) {
                if (proc_get_status($process)['running']) {
                    proc_terminate($process);
                }
                proc_close($process);
            }
            $second->close();
            $fixture->close();
        }
    }
}
