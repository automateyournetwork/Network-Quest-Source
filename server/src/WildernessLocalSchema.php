<?php

declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use LogicException;

/**
 * Local and test provisioning only. The issued migrations and their checksums are never
 * changed. A database that carries the three-realm slot gets migration 003 with its
 * part_bytes CHECK widened to schema 3, plus the explicit Wilderness migration 006.
 * Application accepts this set only when the private configuration says wildernessSlot
 * and the environment is not production.
 */
final class WildernessLocalSchema
{
    public static function extend(string $sql): string
    {
        $result = preg_replace("/schema_version = 2\s+AND content_version = '2\.0\.0'/",
            "((schema_version = 2 AND content_version = '2.0.0') OR (schema_version = 3 AND content_version = '3.0.0'))",
            $sql, 1, $changed);
        if ($changed !== 1) throw new LogicException('Recheck the issued multipart schema.');
        return $result;
    }

    /** Migration files by version, as installed in a three-realm local database. */
    public static function files(): array
    {
        return Database::MIGRATIONS + [3=>'003_campaign_parts.sql', 4=>'004_city_choices.sql',
            5=>'005_city_observation_freshness.sql', 6=>'wilderness/006_wilderness_choices.sql'];
    }

    public static function sql(): array
    {
        $sql = [];
        foreach (self::files() as $version=>$file) {
            $bytes = file_get_contents(__DIR__.'/../migrations/'.$file);
            if ($bytes === false) throw new LogicException('Packaged migration is unavailable.');
            $sql[$version] = $version === 3 ? self::extend($bytes) : $bytes;
        }
        return $sql;
    }

    /** Expected checksum of migration $version (3 to 6) in the local database. */
    public static function checksum(int $version): string
    {
        return hash('sha256', self::sql()[$version]);
    }
}
