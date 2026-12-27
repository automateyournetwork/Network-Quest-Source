<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T060 local capacity experiment. Never use a projected image as a save.

use NetworkQuest\WildernessJournalProjection;
use NetworkQuest\WildernessImageReader;

if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__ . '/../../server/vendor/autoload.php';
require_once __DIR__ . '/../../server/src/WildernessJournalProjection.php';

/** Inspect immutable local drafts. Return original ranges and digest only. */
final class WildernessBoundedReader
{
    public static function inspect(string $file): array
    {
        if (!stream_is_local($file) || str_contains($file, '://') || !is_file($file)) {
            throw new InvalidArgumentException('Expected a local draft.');
        }
        $stream = fopen($file, 'rb');
        if (!$stream) throw new RuntimeException('Could not open draft.');
        try {
            $draft = WildernessJournalProjection::project(static function () use ($stream): ?string {
                $chunk = fread($stream, WildernessJournalProjection::WINDOW);
                if ($chunk === false || ($chunk === '' && !feof($stream))) {
                    throw new RuntimeException('Interrupted draft read.');
                }
                return $chunk === '' ? null : $chunk;
            });
            if ($draft['bytes'] !== fstat($stream)['size']) {
                throw new UnexpectedValueException('Unexpected bytes outside the image.');
            }
        } finally {
            fclose($stream);
        }
        $check = WildernessImageReader::readNative($draft['working']);
        if (!$check->validation->ok || !$check->validation->provisional || $check->canReplace || $check->canAutosave) {
            throw new UnexpectedValueException('Invalid image or unsafe authority.');
        }
        $image = $check->validation->candidate();
        return [
            'bytes' => $draft['bytes'],
            'sha256' => $draft['sha256'],
            'adventureId' => $image->adventureId,
            'sharedAllowed' => !isset($image->entry) && !isset($image->episodes->spec007->entry),
            'notes' => $draft['notes'],
        ];
    }

    /** Validate a single unchanged or replacement JSON personalNotes token. */
    public static function note(string $token): string
    {
        return WildernessJournalProjection::note($token);
    }
}
