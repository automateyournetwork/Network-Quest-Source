<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\CityRuns;
use NetworkQuest\HistoricalSaveRead;
use NetworkQuest\SaveValidator;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../src/SaveValidator.php';

/** Synthetic source bytes only. Reading an existing image grants no authority. */
final class HistoricalSaveReaderTest extends TestCase
{
    private const V1 = 'specs/001-physical-layer-underworld/contracts/examples/save-v1.json';
    private const V2 = 'specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
    private const DIRECT = 'desktop/tests/fixtures/direct-c03-free.json';
    private const ENCODE = JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES;

    private static function bytes(string $path): string
    {
        return file_get_contents(__DIR__ . '/../../' . $path);
    }

    private static function sample(string $path): stdClass
    {
        return json_decode(self::bytes($path), false, 64, JSON_THROW_ON_ERROR);
    }

    private static function released(): SaveValidator
    {
        return new SaveValidator(self::sample('server/content/save-policy.generated.json')->policies);
    }

    private static function read(string $bytes): HistoricalSaveRead
    {
        $result = SaveValidator::readHistorical($bytes);
        self::assertSame($bytes, $result->originalBytes);
        self::assertFalse($result->canAutosave);
        self::assertFalse($result->canReplace);
        self::assertTrue($result->validation->provisional);
        self::assertSame($result->validation->ok ? $bytes : null, $result->validation->candidateJson);
        return $result;
    }

    private static function refused(string $bytes, ?string $code = null): void
    {
        $result = self::read($bytes);
        self::assertFalse($result->validation->ok);
        self::assertNull($result->validation->candidate());
        self::assertNull($result->forMigration());
        self::assertNotNull($result->migrationBlock);
        if ($code !== null) self::assertSame($code, $result->validation->code);
    }

    /** Reproduce the T142 two-space wire recipe and the compact chained input. */
    private static function recordedImages(): array
    {
        $chain = 'tests/fixtures/migrations/spec002-chain.json';
        $bodies = [$chain . '#input/JSON.stringify' => json_encode(self::sample($chain)->input, self::ENCODE)];
        $cases = self::sample('tests/fixtures/migrations/spec001.json');
        foreach (['prior' => 'input', 'expected' => 'expected'] as $label => $key) {
            $source = $cases->{$key};
            foreach (['balcony', 'arrival'] as $room) {
                if ($room === 'arrival') {
                    $changes = $cases->revisit->{$key . 'Overrides'};
                    $source->safeState = $changes->safeState;
                    foreach ($changes->world as $name => $value) $source->world->{$name} = $value;
                    $source->notebook->measurements[] = $changes->appendMeasurement;
                }
                $pretty = json_encode($source, self::ENCODE | JSON_PRETTY_PRINT);
                $twoSpaces = preg_replace_callback('/^ +/m', static fn ($m) => str_repeat(' ', intdiv(strlen($m[0]), 2)), $pretty);
                $bodies["T142/$room/$label"] = "\n  " . $twoSpaces . "\r\n";
            }
        }
        return $bodies;
    }

    public function testAllElevenOriginalImagesAndFreshViews(): void
    {
        $recorded = self::recordedImages();
        $pins = self::sample('docs/evidence/spec007/T003/baseline.json')->snapshots;
        self::assertCount(11, (array)$pins);
        foreach ($pins as $key => $pin) {
            $bytes = $recorded[$key] ?? self::bytes($key);
            self::assertSame($pin->sha256, hash('sha256', $bytes), $key);
            $read = self::read($bytes);
            self::assertTrue($read->validation->ok, $key);
            self::assertNull($read->migrationBlock, $key);
            $source = json_decode($bytes, false, SaveValidator::MAX_JSON_DEPTH, JSON_THROW_ON_ERROR);
            $copy = $read->forMigration();
            self::assertEquals($source, $copy, $key);
            $copy->notebook->personalNotes = 'Changed only in a working copy';
            self::assertEquals($source, $read->forMigration(), $key);
            self::assertEquals($source, $read->validation->candidate(), $key);
        }
    }

    public function testEarlierPoliciesAreIsolatedFromCurrentWriterAndWrongCatalogs(): void
    {
        foreach (['0.9.1', '1.0.0'] as $version) {
            self::assertSame(self::bytes("src/state/migrations/spec001-$version.json"),
                self::bytes("server/content/history/spec001-$version.json"));
        }
        $cases = self::sample('tests/fixtures/migrations/spec001.json');
        $writer = self::released();
        $prior = json_encode($cases->input, self::ENCODE);
        self::assertSame('content-version', $writer->validateNewWrite($prior)->code);
        self::assertSame('spec001:R12.signal-ledge', self::read($prior)->forMigration()->world->position->safePositionId);
        self::assertSame('content-version', $writer->validateNewWrite($prior)->code);
        self::assertTrue($writer->validateNewWrite(json_encode($cases->expected, self::ENCODE))->ok);
        $cases->input->contentVersion = '1.0.0';
        $cases->expected->contentVersion = '0.9.1';
        self::refused(json_encode($cases->input, self::ENCODE), 'reference');
        self::refused(json_encode($cases->expected, self::ENCODE), 'reference');
    }

    public static function unsupported(): iterable
    {
        foreach ([[1, '2.0.0'], [2, '0.9.1'], [2, '1.0.0'], [2, '3.0.0'], [3, '3.0.0'],
            [1, '1.0.1'], [1, null], ['1', '1.0.0'], [true, '1.0.0'], [1.5, '1.0.0']] as [$schema, $content]) {
            $image = self::sample($schema === 2 ? self::V2 : self::V1);
            $image->saveSchemaVersion = $schema;
            $image->contentVersion = $content;
            yield json_encode([$schema, $content]) => [json_encode($image, self::ENCODE)];
        }
        yield 'three realms' => [self::bytes('specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json')];
        $body = self::bytes(self::V1);
        yield 'interrupted' => [substr($body, 0, -2)];
        yield 'BOM' => ["\xef\xbb\xbf" . $body];
        yield 'UTF-8 error' => [str_replace('"personalNotes": ""', '"personalNotes": "' . "\xff" . '"', $body)];
        yield 'lone surrogate' => [str_replace('"personalNotes": ""', '"personalNotes": "\ud800"', $body)];
        yield 'second root' => [$body . '{}'];
        yield 'too deep' => [str_repeat('[', 32) . $body . str_repeat(']', 32)];
        yield 'empty' => [''];
    }

    #[DataProvider('unsupported')]
    public function testUnknownPairsAndMalformedImagesAreNeverAnEmptyGame(string $raw): void
    {
        self::refused($raw);
    }

    public function testAlternateSpellingsAndUnicodeBoundariesKeepExactBytes(): void
    {
        foreach ([self::V1, self::V2] as $file) {
            $source = self::sample($file);
            $source->notebook->personalNotes = str_repeat('🗺', 4096);
            $text = json_encode(array_reverse((array)$source), self::ENCODE);
            $version = $source->saveSchemaVersion;
            $changed = str_replace(['"saveSchemaVersion":' . $version, '"contentVersion"'],
                ['"saveSchemaVers\u0069on":' . $version . '.0', '"contentVers\u0069on"'], $text);
            $raw = "\r\n " . $changed . "\t ";
            self::assertEquals($source, self::read($raw)->forMigration());
            $source->notebook->personalNotes .= 'a';
            self::refused(json_encode($source, self::ENCODE), 'schema');
        }
    }

    public function testDuplicateNamesRetainEachPriorVerdictAndBlockMigration(): void
    {
        foreach ([self::V1, self::V2] as $file) {
            $body = self::bytes($file);
            foreach (['{"saveSchemaVers\u0069on":3,' . substr($body, 1),
                str_replace('"personalNotes":', '"personal\u004eotes":"prior","personalNotes":', $body)] as $ambiguous) {
                if ($file === self::V2) {
                    self::refused($ambiguous, 'json');
                    continue;
                }
                $read = self::read($ambiguous);
                self::assertTrue($read->validation->ok);
                self::assertSame('duplicate-key', $read->migrationBlock);
                self::assertNull($read->forMigration());
            }
        }
    }

    public function testMarkedCityMustHavePristineEarlierWorldAndARealArrival(): void
    {
        $direct = self::sample(self::DIRECT);
        $retained = self::read(json_encode($direct, self::ENCODE))->forMigration();
        self::assertSame('direct', $retained->entry);
        self::assertSame([], $retained->episodes->spec001->completedObjectiveIds);

        $changed = clone $direct;
        $changed->episodeId = 'spec001';
        self::refused(json_encode($changed, self::ENCODE), 'safe-state');
        unset($direct->entry);
        self::refused(json_encode($direct, self::ENCODE), 'safe-state');
        $direct->entry = 'direct';
        $direct->episodes->spec002->activeRun->journal->mapRoomIds = [];
        self::refused(json_encode($direct, self::ENCODE), 'relationship');

        $earned = self::sample(self::V2);
        $earned->entry = 'direct';
        self::refused(json_encode($earned, self::ENCODE), 'safe-state');
    }

    public function testClaimsPreserveBothVerdictsButCannotAuthenticateOrBorrowAnotherRunsEvidence(): void
    {
        $snapshot = self::sample(self::V2);
        $active = $snapshot->episodes->spec002->activeRun;
        $archive = $snapshot->episodes->spec002->archivedRuns[0];
        $body = json_encode($snapshot, self::ENCODE);
        $read = self::read($body);
        self::assertEquals($snapshot, $read->forMigration());
        self::assertSame('IC-E1', $active->choices->{'IC-B2'}->option);
        self::assertSame('IC-E2', $archive->choices->{'IC-B2'}->option);
        self::assertNotContains('gateway-received', array_column($active->journal->evidence, 'stepId'));

        $writer = self::released();
        $authority = CityRuns::claimed($read->forMigration());
        $authority->adventureId = '00000000-0000-4000-8000-000000000000';
        self::assertSame('/adventureId', $writer->validateAssembledCampaign($body, $authority)->path);
        $authority = CityRuns::claimed($read->forMigration());
        $authority->activeRun->choices->{'IC-B2'}->repair = 'spare-jack';
        self::assertSame('/episodes/spec002/activeRun/choices/IC-B2', $writer->validateAssembledCampaign($body, $authority)->path);
        self::assertEquals($snapshot, $read->forMigration());

        $active->choices->{'IC-B2'}->evidenceIds = $archive->choices->{'IC-B2'}->evidenceIds;
        self::refused(json_encode($snapshot, self::ENCODE), 'relationship');
        $snapshot = self::sample(self::V2);
        $snapshot->episodes->spec002->activeRun->journal->evidence[2]->observerId = 'spec002:unrelated';
        self::refused(json_encode($snapshot, self::ENCODE), 'relationship');
    }

    public function testUnknownCityProgressRemainsReadableOnlyUnderTheOriginalPolicy(): void
    {
        foreach ([self::DIRECT, self::V2] as $file) {
            $source = self::sample($file);
            $run = $source->episodes->spec002->activeRun;
            $run->issuedInventory[] = (object)['itemId' => 'spec002:ITEM-port-mirror', 'quantity' => 1];
            self::assertEquals($source, self::read(json_encode($source, self::ENCODE))->forMigration());
            foreach (['unknown-city-objective', 'unknown-city-item'] as $issue) {
                if ($issue === 'unknown-city-objective') $run->completedObjectiveIds[] = 'spec002:O99';
                else $run->issuedInventory[] = (object)['itemId' => 'spec002:ITEM-unregistered', 'quantity' => 1];
                $body = json_encode($source, self::ENCODE);
                self::assertTrue(self::released()->campaignCandidate($body)->ok);
                $read = self::read($body);
                self::assertTrue($read->validation->ok);
                self::assertEquals($source, $read->validation->candidate());
                self::assertSame($issue, $read->migrationBlock);
                self::assertNull($read->forMigration());
                if ($issue === 'unknown-city-objective') array_pop($run->completedObjectiveIds);
            }
        }
    }

    public function testOnlyWholeV2CanExceedTheSingleRequestLimit(): void
    {
        $boundary = str_pad(self::bytes(self::V1), SaveValidator::MAX_BYTES);
        self::assertNotNull(self::read($boundary)->forMigration());
        self::refused($boundary . ' ', 'body-too-large');
        $snapshot = self::sample(self::V2);
        $notebooks = [$snapshot->notebook, $snapshot->episodes->spec002->activeRun->journal,
            $snapshot->episodes->spec002->archivedRuns[0]->journal];
        $number = 0;
        foreach ($notebooks as $notebook) {
            $notebook->personalNotes = str_repeat('🗺', 4096);
            $template = $notebook->hypotheses[0];
            $notebook->hypotheses = [];
            for ($n = 0; $n < 64; $n++) {
                $row = clone $template;
                $row->text = str_repeat('🧵', 512);
                $row->id = sprintf('00000057-0000-4000-8000-%012d', ++$number);
                $notebook->hypotheses[] = $row;
            }
        }
        $raw = json_encode($snapshot, self::ENCODE);
        self::assertGreaterThan(SaveValidator::MAX_BYTES, strlen($raw));
        $read = self::read($raw);
        self::assertEquals($snapshot, $read->forMigration());
        $writer = self::released();
        self::assertSame('body-too-large', $writer->validateCampaignChoices($raw, CityRuns::claimed($snapshot))->code);
        self::assertTrue($writer->validateAssembledCampaign($raw, CityRuns::claimed($snapshot))->ok);
        self::refused(substr($raw, 0, 192000), 'json');
    }
}
