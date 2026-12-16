<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0.
require_once __DIR__ . '/Support/CampaignRace.php';

final class CampaignConcurrencyTest extends CampaignRace
{
    public function testTwoSessionsEditingTheSameRevisionReadItsWinnerAndCanSaveAgain(): void
    {
        $result = $this->playRace('save');
        self::assertSame([200, 412], $result['statuses']);
        self::assertSame(3, $result['finalRevision']);
        self::assertSame([], $result['operations']);
        self::assertCount(1, $result['runs']);
    }
}
