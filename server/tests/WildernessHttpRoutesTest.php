<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\Tests\Support\{WildernessChoices, WildernessHttp as H, WildernessReplays, WildernessVerdictCases as Cases};
use NetworkQuest\{Configuration, WildernessLocalSchema, WildernessRecords};
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/Support/WildernessHttp.php';
require_once __DIR__.'/Support/WildernessReplays.php';
require_once __DIR__.'/Support/WildernessVerdictCases.php';

/** The three Wilderness routes, and the production refusal of the whole local capability. */
final class WildernessHttpRoutesTest extends TestCase
{
    private const JSON = JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION;
    private const ACCORD = 'spec007:EW-B1';
    private H $http;
    private array $owner;

    protected function setUp(): void
    {
        $this->http = new H();
        $this->owner = $this->http->owner('94');
    }

    protected function tearDown(): void
    {
        unset($this->owner);
        $this->http->close();
    }

    private function signed(): array
    {
        $hearing = Cases::hearing('DUAL', 4, 'postern');
        return [Cases::observatory($hearing), Cases::observatory($hearing, true), $hearing];
    }

    private function choice(array $owner, stdClass $image, string $action = self::ACCORD, int $revision = 1, ?string $key = null): array
    {
        $key ??= $image->episodes->spec007->activeRun->activeSegment->choices->$action->operationId;
        return $this->http->request('POST', '/wilderness/choice', $owner['fields'] + ['Idempotency-Key'=>$key],
            WildernessChoices::command($image, $action, $revision));
    }

    public function testASignedAccordIsRecordedOnceAndRestoredAsADecisionNewerThanTheSave(): void
    {
        [$open, $signed] = $this->signed();
        H::json($this->http->put($this->owner, json_encode($open, self::JSON), 0), 201);
        $receipt = H::json($this->choice($this->owner, $signed), 200);
        self::assertSame(self::ACCORD, $receipt->action);
        $key = $receipt->operationId;
        // A lost reply: the same key and bytes give the same receipt without a second record.
        self::assertEquals($receipt, H::json($this->choice($this->owner, $signed), 200));
        self::assertSame(1, (int)$this->http->db()->query('SELECT COUNT(*) FROM wilderness_operations')->fetchColumn());
        $overlay = H::json($this->http->request('GET', '/wilderness/decisions', $this->owner['fields']), 200);
        self::assertSame(1, $overlay->revision);
        self::assertSame(self::ACCORD, $overlay->changes[0]->action);
        self::assertSame($key, $overlay->changes[0]->operationId);
        self::assertSame($overlay->savedEpoch + 1, $overlay->epoch);
        // A different body under the same key is a conflict.
        H::json($this->choice($this->owner, Cases::hearing('Link-State', 3, 'postern'), self::ACCORD, 1, $key), 409);
    }

    public function testDecisionsAreScopedToTheSessionAndRequireTheNormalChecks(): void
    {
        [$open, $signed] = $this->signed();
        $other = $this->http->owner('95', false);
        H::json($this->http->put($this->owner, json_encode($open, self::JSON), 0), 201);
        // Another account has no slot to decide on.
        self::assertGreaterThanOrEqual(400, $this->choice($other, $signed)['status']);
        self::assertGreaterThanOrEqual(400, $this->http->request('GET', '/wilderness/decisions', $other['fields'])['status']);
        // No session.
        self::assertSame(401, $this->http->request('GET', '/wilderness/decisions', ['Origin'=>$this->owner['fields']['Origin']])['status']);
        // No CSRF token on a mutation.
        $fields = $this->owner['fields'];
        unset($fields['X-CSRF-Token']);
        $reply = $this->http->request('POST', '/wilderness/choice', $fields + ['Idempotency-Key'=>'94000000-0000-4000-8000-000000000001'],
            WildernessChoices::command($signed, self::ACCORD, 1));
        self::assertContains($reply['status'], [400, 403]);
        // An expired session.
        $this->http->db()->exec('DELETE FROM sessions');
        self::assertSame(401, $this->choice($this->owner, $signed)['status']);
        self::assertSame(1, (int)$this->http->db()->query('SELECT COUNT(*) FROM saves')->fetchColumn());
        self::assertSame(0, (int)$this->http->db()->query('SELECT COUNT(*) FROM wilderness_operations')->fetchColumn());
    }

    public function testAReturnIsARecordedSegmentAndTheStaleSaveCannotUndoIt(): void
    {
        [$open, $signed, $hearing] = $this->signed();
        H::json($this->http->put($this->owner, json_encode($open, self::JSON), 0), 201);
        H::json($this->choice($this->owner, $signed), 200);
        H::json($this->choice($this->owner, $hearing, WildernessRecords::VERDICT), 200);
        $replays = new WildernessReplays($this->http->game);
        $raw = WildernessReplays::command($hearing, 'return', '94000000-0000-4000-8000-0000000000a2');
        $reply = $this->http->request('POST', '/wilderness/replay', $this->owner['fields'] + ['Idempotency-Key'=>'94000000-0000-4000-8000-0000000000a1'], $raw);
        self::assertSame(200, $reply['status'], $reply['body']);
        $overlay = H::json($this->http->request('GET', '/wilderness/decisions', $this->owner['fields']), 200);
        self::assertSame([self::ACCORD, WildernessRecords::VERDICT, 'return'], array_column($overlay->changes, 'action'));
        // The earlier save cannot replace the later record: its history is one segment short.
        H::json($this->http->put($this->owner, json_encode($signed, self::JSON), 1), 409, 'wilderness-conflict');
        unset($replays);
    }

    private function configured(T053ApiFixture $fixture, bool $flag, string $path = '/save', string $digits = '96'): array
    {
        $config = $fixture->config;
        if ($flag) $config['wildernessSlot'] = true;
        file_put_contents($fixture->configFile, json_encode($config, JSON_THROW_ON_ERROR));
        $account = $fixture->account($digits);
        $fields = $fixture->fields($account);
        unset($fields['Content-Type']);
        return $fixture->request('GET', $path, $fields);
    }

    public function testApplicationComposesTheFlagOnlyOutsideProduction(): void
    {
        foreach (['production'=>503, 'local'=>404] as $environment=>$status) {
            $fixture = new T053ApiFixture($environment);
            try {
                $fixture->database->migrate(WildernessLocalSchema::sql());
                $reply = $this->configured($fixture, true);
                self::assertSame($status, $reply['status'], $environment.': '.$reply['body']);
                if ($environment === 'local') {
                    self::assertSame('2', $reply['headers']['x-campaign-writes']);
                    self::assertSame('1', $reply['headers']['x-wilderness-writes']);
                    self::assertSame('save-not-found', json_decode($reply['body'])->code);
                    // The Wilderness routes exist only here. They still need a session.
                    $anonymous = $fixture->request('GET', '/wilderness/decisions', ['Origin'=>$fixture->origin]);
                    self::assertSame(401, $anonymous['status'], $anonymous['body']);
                }
            } finally {
                $fixture->close();
            }
        }
    }

    public function testTheIssuedConfigurationNeverSeesThreeRealmRoutesOrDatabases(): void
    {
        $fixture = new T053ApiFixture('local');
        try {
            $fixture->database->migrate(WildernessLocalSchema::sql());
            // The extended database is refused without the flag: the issued service checks every checksum.
            self::assertSame(503, $this->configured($fixture, false)['status']);
        } finally {
            $fixture->close();
        }
        $plain = new T053ApiFixture('local');
        try {
            $files = \NetworkQuest\Database::MIGRATIONS + [3=>'003_campaign_parts.sql', 4=>'004_city_choices.sql', 5=>'005_city_observation_freshness.sql'];
            foreach ($files as $i=>$file) $sql[$i] = file_get_contents(__DIR__.'/../migrations/'.$file);
            $plain->database->migrate($sql);
            $reply = $this->configured($plain, false, digits:'97');
            self::assertSame(404, $reply['status']);
            self::assertSame('2', $reply['headers']['x-campaign-writes']);
            self::assertArrayNotHasKey('x-wilderness-writes', $reply['headers']);
            $route = $plain->request('GET', '/wilderness/decisions', ['Origin'=>$plain->origin]);
            self::assertSame(404, $route['status']);
        } finally {
            $plain->close();
        }
        // The flag with the issued database (no Wilderness migration) fails closed.
        $issued = new T053ApiFixture('local');
        try {
            foreach ($files as $i=>$file) $sql[$i] = file_get_contents(__DIR__.'/../migrations/'.$file);
            $issued->database->migrate($sql);
            self::assertSame(503, $this->configured($issued, true, digits:'98')['status']);
        } finally {
            $issued->close();
        }
    }

    public function testTheConfigurationKeyIsABooleanOrAbsent(): void
    {
        $fixture = new T053ApiFixture('local');
        try {
            foreach ([true, false] as $value) {
                $config = $fixture->config + ['wildernessSlot'=>$value];
                file_put_contents($fixture->configFile, json_encode($config, JSON_THROW_ON_ERROR));
                self::assertSame($value, Configuration::load($fixture->configFile, $fixture->roots)->wildernessSlot);
            }
            file_put_contents($fixture->configFile, json_encode($fixture->config, JSON_THROW_ON_ERROR));
            self::assertFalse(Configuration::load($fixture->configFile, $fixture->roots)->wildernessSlot);
            foreach (['yes', 1, null] as $bad) {
                file_put_contents($fixture->configFile, json_encode($fixture->config + ['wildernessSlot'=>$bad], JSON_THROW_ON_ERROR));
                try { Configuration::load($fixture->configFile, $fixture->roots); self::fail('Expected rejection.'); }
                catch (InvalidArgumentException) { self::assertTrue(true); }
            }
        } finally {
            $fixture->close();
        }
    }

    public function testTheProvisioningCommandCreatesOnlyAFreshLocalDatabase(): void
    {
        $environment = \NetworkQuest\Tests\Support\TestEnvironment::create();
        try {
            $path = $environment->directory().'/fresh.sqlite';
            $run = static function (array $argv, array $env = []) {
                $process = proc_open([PHP_BINARY, __DIR__.'/../../tools/provision-local-wilderness-db.php', ...$argv],
                    [1=>['pipe', 'w'], 2=>['pipe', 'w']], $pipes, null, ['PATH'=>getenv('PATH') ?: '', 'LANG'=>'C'] + $env);
                $out = stream_get_contents($pipes[1]).stream_get_contents($pipes[2]);
                return [proc_close($process), $out];
            };
            [$status, $out] = $run(['/relative.sqlite']);
            self::assertSame(2, $status, $out);
            [$status, $out] = $run([$path], ['NQ_ENVIRONMENT'=>'production']);
            self::assertSame(2, $status, $out);
            self::assertFileDoesNotExist($path);
            [$status, $out] = $run([$path]);
            self::assertSame(0, $status, $out);
            [$status, $out] = $run([$path]);
            self::assertSame(2, $status, $out);
            $checks = new PDO('sqlite:'.$path);
            self::assertSame(range(1, 6), array_map('intval', $checks->query('SELECT version FROM schema_migrations ORDER BY version')->fetchAll(PDO::FETCH_COLUMN)));
            foreach ([3, 6] as $version) {
                self::assertSame(WildernessLocalSchema::checksum($version),
                    $checks->query('SELECT checksum FROM schema_migrations WHERE version='.$version)->fetchColumn());
            }
            $checks = null;
            foreach (glob($path.'*') as $file) unlink($file);
        } finally {
            $environment->close();
        }
    }
}
