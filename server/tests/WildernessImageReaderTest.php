<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\SaveValidator;
use NetworkQuest\WildernessImageReader;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../src/WildernessImageReader.php';

final class WildernessImageReaderTest extends TestCase
{
    private const BASE = __DIR__ . '/../../specs/007-network-endless-wilderness/contracts/examples/campaign-';
    private const ENCODE = JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES;
    private const ACCORD = 'spec007:EW-B1';
    private const VERDICT = 'spec007:EW-B2';
    private const NEW_ID = 'a1b2c3d4-0061-4000-8000-000000000001';

    private static function sample(string $name): stdClass
    {
        return json_decode(file_get_contents(self::BASE . $name . '.json'), false, 32, JSON_THROW_ON_ERROR);
    }

    private static function check(string|stdClass $input, ?string $failure = null): void
    {
        $bytes = is_string($input) ? $input : json_encode($input, self::ENCODE);
        $read = WildernessImageReader::readNative($bytes);
        $result = $read->validation;
        self::assertFalse($read->canReplace);
        self::assertFalse($read->canAutosave);
        self::assertTrue($result->provisional);
        self::assertSame($bytes, $read->originalBytes);
        self::assertSame($failure, $result->code, $result->path);
        self::assertSame($failure === null, $result->ok);
        self::assertSame($failure === null ? $bytes : null, $result->candidateJson);
        if ($failure !== null) {
            self::assertNull($result->candidate());
            return;
        }
        $first = $result->candidate();
        $first->episodes->spec007->collection->itemIds[] = 'changed';
        self::assertEquals(json_decode($bytes, flags: JSON_THROW_ON_ERROR), $result->candidate());
    }

    public static function examples(): iterable
    {
        foreach (['unstarted','minimum','postern','archive','compact','hearing','returned','replayed','maximum'] as $name) {
            yield $name => [$name];
        }
    }

    #[DataProvider('examples')]
    public function testNativeImagesNeverSelectAnEarlierPolicy(string $name): void
    {
        $bytes = file_get_contents(self::BASE . $name . '.json');
        self::check($bytes);
        self::assertSame('schema-version', SaveValidator::readHistorical($bytes)->validation->code);
    }

    public function testOldOrUnknownImagesPreserveTheOriginal(): void
    {
        foreach (['001-physical-layer-underworld/contracts/examples/save-v1.json',
            '002-data-link-iron-city/contracts/examples/save-v2-maximum.json'] as $path) {
            $bytes = file_get_contents(__DIR__ . '/../../specs/' . $path);
            self::check($bytes, 'schema-version');
            self::assertTrue(SaveValidator::readHistorical($bytes)->validation->ok);
        }
        $image = self::sample('minimum');
        $image->saveSchemaVersion = 4;
        self::check($image, 'schema-version');
        $image->saveSchemaVersion = 3;
        $image->contentVersion = '2.0.0';
        self::check($image, 'content-version');
        $image->contentVersion = "3.0.0\n";
        self::check($image, 'schema');
    }

    public function testDecodedMemberIdentityAndNumericSpellings(): void
    {
        $bytes = file_get_contents(self::BASE . 'minimum.json');
        self::check(str_replace(['"saveSchemaVersion":3','"attempt":1','"configurationRevision":0'],
            ['"saveSchema\u0056ersion":3.0','"attempt":1e0','"configurationRevision":-0.0'], $bytes));
        foreach ([
            str_replace('"saveSchemaVersion":3', '"saveSchema\u0056ersion":2,"saveSchemaVersion":3', $bytes),
            str_replace('"segmentId":', '"segmen\u0074Id":null,"segmentId":', $bytes),
            str_replace('"personalNotes":""', '"personalNotes":"\udc00"', $bytes),
            str_replace('"evidence":[]', '"evidence":' . str_repeat('[', 32) . str_repeat(']', 32), $bytes),
            "\xef\xbb\xbf" . $bytes, "\x80" . $bytes, $bytes . '{}',
        ] as $invalid) self::check($invalid, 'json');
        foreach (['1e9999','true','"3"','3.01','9007199254740992'] as $value) {
            self::check(str_replace('"saveSchemaVersion":3', '"saveSchemaVersion":' . $value, $bytes), 'schema');
        }
    }

    public function testAssembledUnicodeSnapshotUsesLogicalBounds(): void
    {
        $image = self::sample('minimum');
        $journal = $image->episodes->spec007->activeRun->activeSegment->journal;
        $journal->personalNotes = str_repeat('🦌', 4096);
        for ($n = 0; $n < 144; $n++) {
            $journal->hypotheses[] = (object)['id' => sprintf('00000061-0000-4000-8000-%012d', $n),
                'attempt' => 1, 'roomId' => 'spec007:W01', 'configurationRevision' => 0,
                'text' => str_repeat('🦌', 512), 'assessment' => null];
        }
        $bytes = json_encode($image, self::ENCODE);
        self::assertGreaterThan(SaveValidator::MAX_BYTES, strlen($bytes));
        self::check($bytes);
        $journal->personalNotes .= 'x';
        self::check($image, 'schema');
    }

    private static function step(stdClass $segment, string $name): stdClass
    {
        return array_find($segment->journal->evidence, static fn ($row) => $row->stepId === $name);
    }

    public function testEquivalentValuesRequireTheSameSiteAndUnits(): void
    {
        $image = self::sample('hearing');
        $segment = $image->episodes->spec007->activeRun->activeSegment;
        self::step($segment, 'field-08')->fields->routes = ['172.16.1.0/255.255.255.0','172.16.2.0  255.255.255.0'];
        self::step($segment, 'field-04')->fields->repairs = ['trunk','helper','fiber'];
        self::step($segment, 'field-21')->fields->mac = '3333.FFCD.1234';
        self::step($segment, 'field-23')->fields->synth = '2001:0DB8:23:64::198.51.100.7';
        $f = self::step($segment, 'field-02')->fields;
        $f->Bridge = '10.20.0.240/28';
        $f->unused = [];
        $f->pair = array_reverse($f->pair);
        $f->cottage = ' 10.20.0.129 ';
        $f->broadcast = '10.20.0.191';
        self::check($image);
        $f->Bridge = '10.20.0.240/29';
        $f->unused = array_map(static fn ($i) => "10.20.0.$i/32", range(255, 248));
        self::check($image);
        array_pop($f->unused);
        self::check($image, 'measurement');
    }

    public static function changedReadings(): iterable
    {
        yield 'host bits' => ['field-08','routes',['172.16.1.1/24','172.16.2.0/24']];
        yield 'noncontiguous mask' => ['field-08','routes',['172.16.1.0/255.0.255.0','172.16.2.0/24']];
        yield 'omitted area' => ['field-09','area',false];
        yield 'array member type' => ['field-15','asymmetric',[0,true]];
        yield 'set duplicate' => ['field-04','repairs',['fiber','fiber','helper']];
        yield 'mixed MAC' => ['field-21','mac','33:33-ff:cd:12:34'];
        yield 'canonical exercise' => ['field-19','canonical','2001:0db8:19:0:200:5eff:fe00:530a'];
        yield 'truncated literal' => ['field-21','slaac',"2001:db8:21::10\0x"];
        yield 'scope qualifier' => ['field-20','neighbor','fe80::e1%eth0'];
        yield 'numeric port' => ['field-23','request',['2001:db8:23:1::10','50023']];
        yield 'attempt predecessor' => ['retest','previousAttempt',2];
        yield 'overlap' => ['field-02','Herons','10.20.0.64/26'];
        yield 'outside' => ['field-02','unused',['0.0.0.0/0']];
        yield 'cottage' => ['field-02','cottage','10.20.0.127'];
        yield 'pair' => ['field-02','pair',['10.20.0.240','10.20.0.242']];
        yield 'pair broadcast' => ['field-02','pairBroadcast','10.20.0.241'];
    }

    #[DataProvider('changedReadings')]
    public function testWrongReading(string $step, string $field, mixed $value): void
    {
        $image = self::sample('hearing');
        self::step($image->episodes->spec007->activeRun->activeSegment, $step)->fields->$field = $value;
        self::check($image, 'measurement');
    }

    public function testReplacementByFailureWithdrawsAProof(): void
    {
        $image = self::sample('hearing');
        $segment = $image->episodes->spec007->activeRun->activeSegment;
        $prior = self::step($segment, 'postern-2#18');
        $failed = clone $prior;
        $prior->staleReason = 'superseded';
        $failed->id = self::NEW_ID;
        $failed->kind = 'failed';
        $failed->basisIds = [];
        $failed->fields = (object)['ttlPredicted' => 64, 'ttlMeasured' => 63];
        array_splice($segment->journal->evidence, 6, 0, [$failed]);
        self::check($image, 'objective');
        unset($segment->proofs->{'spec007:O01'});
        self::check($image);
        $prior->staleReason = 'retry';
        self::check($image, 'measurement');
    }

    public function testEveryOrderedObjectiveAndTheAccordRemainRequired(): void
    {
        $image = self::sample('maximum');
        $segment = $image->episodes->spec007->activeRun->activeSegment;
        $verdict = $segment->choices->{self::VERDICT};
        $ids = $verdict->proofIds;
        self::assertCount(23, $ids);
        foreach ($ids as $i => $id) {
            $verdict->proofIds[$i] = self::NEW_ID;
            self::check($image, 'relationship');
            $verdict->proofIds[$i] = $id;
        }
        $verdict->accordOperationId = self::NEW_ID;
        $segment->choices->{self::ACCORD}->operationId = strtoupper(self::NEW_ID);
        self::check($image);
        $verdict->operationId = self::NEW_ID;
        $image->outcomeHistory[6]->operationId = self::NEW_ID;
        self::check($image, 'relationship');
    }

    public static function changes(): iterable
    {
        yield 'direct shell' => ['minimum','safe-state',static fn ($r,$s,$i) => $i->episodes->spec001->configurationRevision++];
        yield 'earlier ID' => ['minimum','relationship',static fn ($r,$s,$i) => $s->segmentId = strtoupper($i->adventureId)];
        yield 'active roster' => ['minimum','reference',static fn ($r,$s,$i) => $i->player->activeAllyIds[] = 'spec007:CHAR-atlas-the-antlered-moose'];
        yield 'unknown migration objective' => ['postern','reference',static fn ($r,$s,$i) => $i->episodes->spec002->activeRun->completedObjectiveIds[] = 'spec002:O09'];
        yield 'no filing' => ['postern','reference',static fn ($r,$s,$i) => array_pop($i->episodes->spec002->activeRun->completedObjectiveIds)];
        yield 'different transmission' => ['postern','reference',static fn ($r) => $r->origin->leadId = self::NEW_ID];
        yield 'archived transmission' => ['archive','reference',static fn ($r) => $r->origin->shutdownVerdictId = $r->origin->verdictId];
        yield 'compact source' => ['compact','reference',static fn ($r) => $r->origin->sourceRunId = $r->origin->shutdownRunId];
        yield 'replay of current' => ['replayed','relationship',static fn ($r) => $r->replay->fromRunId = $r->runId];
        yield 'replay without eligibility' => ['replayed','relationship',static fn ($r) => $r->replay->dispatch = 'eligible'];
        yield 'skipped segment' => ['returned','relationship',static fn ($r,$s) => $s->return->fromSegmentId = self::NEW_ID];
        yield 'changed retained proof' => ['returned','objective',static fn ($r,$s) => $s->proofs->{'spec007:O01'} = self::NEW_ID];
        yield 'retired trial' => ['returned','measurement',static fn ($r) => self::step($r->archivedSegments[0], 'field-15')->observer = 'other'];
        yield 'disconnected map' => ['minimum','reference',static fn ($r,$s) => $s->journal->mapRoomIds[] = 'spec007:W04'];
        yield 'unsafe anchor' => ['hearing','safe-state',static fn ($r) => $r->safeState = 'safe-continue'];
        yield 'changed assessment' => ['hearing','reference',static fn ($r,$s) => $s->journal->hypotheses[0]->attempt++];
        yield 'skipped disclosure' => ['hearing','reference',static fn ($r,$s) => $s->journal->assistance[0]->level = 'worked'];
        yield 'changed fixture' => ['hearing','measurement',static fn ($r,$s) => self::step($s, 'field-03')->fixtureHash = str_repeat('a',64)];
        yield 'basis order' => ['hearing','measurement',static fn ($r,$s) => self::step($s, 'lease')->basisIds = array_reverse(self::step($s, 'lease')->basisIds)];
        yield 'unearned Invitation' => ['hearing','reference',static fn ($r,$s,$i) => $i->episodes->spec007->collection->itemIds[] = 'spec007:item-quartermasters-invitation'];
        yield 'wrong X6 scope' => ['maximum','measurement',static fn ($r,$s) => self::step($s, 'tunnel-v6')->scope = 'station'];
        yield 'other ticket' => ['maximum','relationship',static fn ($r,$s) => $s->choices->{self::VERDICT}->ticketIds->{'spec007:X6'} = $s->proofs->{'spec007:X7'}];
        yield 'other assignment' => ['maximum','relationship',static fn ($r,$s) => $s->choices->{self::VERDICT}->assignmentId = $s->proofs->{'spec007:O10'}];
        yield 'hearing order' => ['maximum','measurement',static fn ($r,$s) => self::step($s, 'bundles')->basisIds = array_reverse(self::step($s, 'bundles')->basisIds)];
        yield 'other hearing' => ['maximum','relationship',static fn ($r,$s) => $s->choices->{self::VERDICT}->hearing->translationId = $s->proofs->{'spec007:O23'}];
        yield 'missing outcome' => ['maximum','relationship',static fn ($r,$s,$i) => array_pop($i->outcomeHistory)];
        yield 'stale event' => ['maximum','relationship',static fn ($r,$s,$i) => $i->outcomeHistory[6]->segmentId = $r->archivedSegments[0]->segmentId];
    }

    #[DataProvider('changes')]
    public function testRelationshipChanges(string $name, string $code, Closure $change): void
    {
        $image = self::sample($name);
        $run = $image->episodes->spec007->activeRun;
        $change($run, $run->activeSegment, $image);
        self::check($image, $code);
    }
}
