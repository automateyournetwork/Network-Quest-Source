<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0.
require_once __DIR__ . '/Support/CampaignRace.php';

final class CityChoiceConcurrencyTest extends CampaignRace
{
    public static function choices(): iterable
    {
        yield 'opposite charters' => ['dispatch'];
        yield 'service or isolation' => ['verdict'];
        yield 'replay or open hearing verdict' => ['replay'];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('choices')]
    public function testOneReviewedDecisionCommitsAndBothClientsCanReadIt(string $scenario): void
    {
        $result = $this->playRace($scenario);
        self::assertSame([200, 409], $result['statuses']);
        $receipts = array_column($result['operations'], 'operationId');
        self::assertContains($result['winnerId'], $receipts);
        self::assertNotContains($result['loserId'], $receipts);
        self::assertCount($scenario === 'dispatch' ? 1 : 2, $receipts);
        self::assertSame($scenario === 'dispatch' ? 2 : 3, $result['finalRevision']);
        $original = $result['runs'][0];
        if ($result['winnerAction'] === 'replay') {
            self::assertCount(2, $result['runs']);
            self::assertNull($original['verdict']);
            self::assertSame($result['finalRunId'], $result['runs'][1]['run_id']);
            self::assertNull($result['runs'][1]['dispatch']);
        } else {
            self::assertCount(1, $result['runs']);
            $signature = json_decode($original[$scenario === 'dispatch' ? 'dispatch' : 'verdict'], true, flags: JSON_THROW_ON_ERROR);
            self::assertSame($result['winnerId'], $signature['operationId']);
            self::assertSame($result['winnerOption'], $signature['option']);
        }
    }
}
