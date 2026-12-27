<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Tests;

use NetworkQuest\Tests\Support\{WildernessHttp as H, WildernessRecoveryFixture, WildernessVerdictCases as Cases};
use PHPUnit\Framework\TestCase;
use stdClass;

require_once __DIR__.'/Support/WildernessHttp.php';
require_once __DIR__.'/Support/WildernessRecoveryFixture.php';
require_once __DIR__.'/Support/WildernessVerdictCases.php';

/** The two decision ledgers can advance independently of one manual save. */
final class WildernessCityTest extends TestCase
{
    private WildernessRecoveryFixture $fixture;
    private H $http;
    private array $owner;

    protected function setUp(): void
    {
        $this->fixture = new WildernessRecoveryFixture();
        $this->http = new H(game: $this->fixture->game);
        $this->owner = $this->http->game->owner('81');
    }

    protected function tearDown(): void
    {
        unset($this->http);
        $this->fixture->close();
    }

    private function post(string $key, array $command, ?string $reviewed = '"save-1"'): array
    {
        $fields = $this->owner['fields'] + ['Idempotency-Key'=>$key];
        if ($reviewed !== null) $fields['If-Match'] = $reviewed;
        return $this->http->request('POST', '/city/choice', $fields, json_encode($command, JSON_THROW_ON_ERROR));
    }

    private function decision(string $cursor): array
    {
        $fields = $this->owner['fields'] + ['X-City-Read'=>$cursor, 'If-Match'=>'"save-1"'];
        unset($fields['Content-Type']);
        return $this->http->request('GET', '/save', $fields);
    }

    public function testWildernessChoiceAndCitySuccessorSurviveRecoveryOverOneSlot(): void
    {
        $db = $this->http->db();
        $game = $this->http->game;
        $hearing = Cases::hearing('DUAL', 2, 'returned');
        $base = Cases::observatory($hearing);
        H::json($game->seed($this->owner, $base), 201);
        $slot = $db->query('SELECT * FROM saves')->fetch();
        $city = $base->episodes->spec002->activeRun;
        $command = ['action'=>'replay', 'episodeId'=>'spec002', 'adventureId'=>$base->adventureId,
            'runId'=>$city->runId, 'roomId'=>$city->roomId, 'safeState'=>$city->safeState,
            'dispatchId'=>$city->choices->{'IC-B1'}->operationId, 'verdictId'=>$city->choices->{'IC-B2'}->operationId];
        $key = '77000100-0000-4000-8000-000000000100';
        $other = '77000100-0000-4000-8000-000000000101';
        H::json($this->post($key, $command, null), 409, 'city-conflict');
        H::json($this->post($key, $command, '"save-2"'), 409, 'city-conflict');
        self::assertSame(0, $db->query('SELECT count(*) FROM city_operations')->fetchColumn());
        $accord = H::json($game->reference($this->owner, Cases::observatory($hearing, true), $slot['payload_hash']), 200);
        $ack = H::json($this->post($key, $command), 200);
        self::assertNotSame($city->runId, $ack->nextRunId);
        H::json($this->post($other, $command), 409, 'city-conflict');
        // A lost acknowledgement still wins before the provisional revision check.
        self::assertEquals($ack, H::json($this->post($key, $command, '"save-9"'), 200));
        $get = $this->http->get($this->owner);
        H::json($get, 200);
        self::assertSame('required', $get['headers']['x-city-reconciliation']);
        self::assertSame('3', $get['headers']['x-city-epoch']);
        H::json($this->decision('2/1/IC-B2'), 409, 'city-conflict');
        self::assertSame($ack->nextRunId, H::json($this->decision('3/1/IC-B2'), 200)->successor);
        $view = H::json($this->http->get($this->owner, '/wilderness/decisions'), 200);
        self::assertEquals([$accord], $view->changes);
        self::assertEquals($base->episodes->spec007->activeRun->origin, $view->active->origin);
        self::assertSame($slot, $db->query('SELECT * FROM saves')->fetch());
        $copy = $this->fixture->restore($this->fixture->backup())->connection();
        foreach (['saves', 'city_runs', 'city_operations', 'wilderness_segments', 'wilderness_operations'] as $table) {
            self::assertSame($db->query("SELECT * FROM $table ORDER BY 1,2,3")->fetchAll(),
                $copy->query("SELECT * FROM $table ORDER BY 1,2,3")->fetchAll());
        }
        // A changed signed prefix is corruption, even with a valid successor.
        $db->exec("UPDATE city_runs SET verdict=json_set(verdict,'$.option','IC-E3') WHERE generation=1");
        H::json($this->http->get($this->owner, '/wilderness/decisions'), 409, 'wilderness-conflict');
    }

    /** The expedition began directly. The player then reaches C09 and C11
     * without saving over W01. Only each cited case accompanies the choice. */
    public function testBothCitySignaturesOnADirectExpedition(): void
    {
        $examples = __DIR__.'/../../specs/';
        $raw = file_get_contents($examples.'007-network-endless-wilderness/contracts/examples/campaign-minimum.json');
        H::json($this->http->put($this->owner, $raw, 0), 201);
        $base = json_decode($raw, flags: JSON_THROW_ON_ERROR);
        $db = $this->http->db();
        $slot = $db->query('SELECT * FROM saves')->fetch();
        $signed = [];
        foreach (['IC-B1'=>'spec002:C09', 'IC-B2'=>'spec002:C11'] as $action=>$room) {
            $proof = json_decode(file_get_contents($examples.'002-data-link-iron-city/contracts/examples/save-v2-maximum.json'),
                flags: JSON_THROW_ON_ERROR);
            $proof->adventureId = $base->adventureId;
            $proof->episodes->spec002->archivedRuns = [];
            $city = $proof->episodes->spec002->activeRun;
            $city->runId = $base->episodes->spec002->activeRun->runId;
            $city->roomId = $room;
            $city->safeState = 'safe-preparation';
            $city->safePositionId = $room.'.entry';
            $city->configurationRevision = $action === 'IC-B1' ? 2 : 1;
            $city->journal->evidence = array_values(array_filter($city->journal->evidence, fn ($e) => $e->roomId === $room));
            $city->journal->personalNotes = $proof->notebook->personalNotes = '';
            $city->journal->assistance = $city->journal->hypotheses = [];
            $proof->notebook->measurements = $proof->notebook->hypotheses = $proof->episodes->spec001->assistance = [];
            $proof->outcomeHistory = array_values(array_filter($proof->outcomeHistory, fn ($e) => $e->episodeId === 'spec001'));
            $command = ['action'=>$action];
            if ($action === 'IC-B1') {
                $city->flags = new stdClass();
                $city->recruits = $city->issuedInventory = $city->completedQuestIds = [];
                $city->achievementIds = $city->dialogueEffectIds = [];
                $city->choices->{'IC-B2'} = null;
                $city->completedObjectiveIds = array_slice($city->completedObjectiveIds, 0, 5);
            } else {
                $command['dispatchId'] = $city->choices->{'IC-B1'}->operationId;
                $city->choices->{'IC-B1'} = null;
                $city->journal->evidence[0]->fields->repair = 'spare-jack';
                $city->choices->{'IC-B2'}->repair = 'spare-jack';
                $city->completedObjectiveIds = array_slice($city->completedObjectiveIds, 0, 7);
                $proof->outcomeHistory[] = (object)['episodeId'=>'spec002', 'runId'=>$city->runId,
                    'operationId'=>$city->choices->{'IC-B2'}->operationId];
            }
            $command['proof'] = json_encode($proof, JSON_THROW_ON_ERROR);
            if ($action === 'IC-B1') {
                $policy = json_decode(file_get_contents(__DIR__.'/../content/save-policy.generated.json'));
                $check = (new \NetworkQuest\SaveValidator($policy->policies))->campaignCandidate($command['proof']);
                self::assertTrue($check->ok, $check->path.' / '.$check->code);
            }
            $signature = $signed[$action] = $city->choices->{$action};
            H::json($this->post($signature->operationId, $command, '"save-9"'), 409, 'city-conflict');
            $ack = H::json($this->post($signature->operationId, $command), 200);
            self::assertSame($action, $ack->action);
        }
        H::json($this->decision('1/1/IC-B2'), 409, 'city-conflict');
        foreach ($signed as $point=>$signature) {
            $read = H::json($this->decision('2/1/'.$point), 200);
            self::assertEquals($signature, $read->signature);
            self::assertSame($signature->evidenceIds, array_column($read->proof->evidence, 'id'));
        }
        $view = H::json($this->http->get($this->owner, '/wilderness/decisions'), 200);
        self::assertSame('direct', $view->active->origin->kind);
        self::assertSame([], $view->changes);
        self::assertSame($slot, $db->query('SELECT * FROM saves')->fetch());
        $copy = $this->fixture->restore($this->fixture->backup())->connection();
        self::assertSame(2, $copy->query('SELECT count(*) FROM city_operations')->fetchColumn());
    }
}
